import fs from 'node:fs/promises';
import os from 'node:os';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Facebook } from './facebook.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const sleep = ms => new Promise(r => setTimeout(r, ms));

export function connect(url, secret) {
  return async (action, data = {}) => {
    const r = await fetch(url, { method: 'POST', body: JSON.stringify({ ...data, action, secret }), signal: AbortSignal.timeout(120000) });
    const text = await r.text();
    let j;
    try { j = JSON.parse(text); } catch { throw new Error('Máy chủ trả lời không hợp lệ (HTTP ' + r.status + ')'); }
    if (!j.ok) throw new Error(j.error);
    return j.data;
  };
}

export class MayTram {
  constructor({ api, fb, dir, log = console.log, idleMs = 20000, busyMs = 5000 }) {
    Object.assign(this, { api, fb, dir, log, idleMs, busyMs, busy: new Set(), run: true });
  }
  /** Kết quả bắt buộc phải tới máy chủ, nên thử lại tới khi được. */
  async sure(action, data) {
    for (let wait = 3000; ; wait = Math.min(wait * 2, 60000)) {
      try { return await this.api(action, data); } catch (e) {
        this.log(action + ' lỗi, thử lại: ' + e.message);
        if (!this.run) return;
        await sleep(wait);
      }
    }
  }
  async command(c) {
    const key = c.id + c.command;
    if (this.busy.has(key)) return;
    this.busy.add(key);
    this.log('Lệnh ' + c.command + ' cho ' + c.name);
    const out = { id: c.id, command: c.command };
    try {
      if (c.command === 'login') Object.assign(out, { uid: await this.fb.login(c.id), status: 'active' });
      else if (c.command === 'scan') out.groups = await this.fb.scan(c.id);
      else { await this.fb.logout(c.id); out.status = 'logged_out'; }
    } catch (e) {
      out.error = e.message.split('\n')[0];
      out.status = e.accountStatus || (c.command === 'login' ? 'logged_out' : '');
    }
    await this.sure('commandDone', out);
    this.busy.delete(key);
  }
  async job(j) {
    this.log('Đăng nhóm: ' + j.groupName);
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'mha-'));
    const out = { id: j.id };
    try {
      const files = [];
      for (const [i, id] of j.images.entries()) {
        const f = path.join(tmp, (i + 1) + '.jpg');
        await fs.writeFile(f, Buffer.from((await this.api('image', { id })).data, 'base64'));
        files.push(f);
      }
      const shots = path.join(this.dir, 'anh-loi');
      await fs.mkdir(shots, { recursive: true });
      out.status = await this.fb.post(j.accountId, { groupId: j.groupId, content: j.content, files }, path.join(shots, j.id + '.png'));
    } catch (e) {
      Object.assign(out, { status: 'failed', error: e.message.split('\n')[0], accountStatus: e.accountStatus });
    }
    await fs.rm(tmp, { recursive: true, force: true }).catch(() => {});
    this.log('  -> ' + out.status + (out.error ? ': ' + out.error : ''));
    await this.sure('result', out);
  }
  /** Khi đăng bài hoặc chờ, vẫn báo tín hiệu và nhận lệnh đều đặn. */
  async loop() {
    let posting = null, lastError = '';
    while (this.run) {
      let status = 'idle';
      try {
        const p = await this.api('poll');
        status = p.status;
        p.commands.forEach(c => this.command(c).catch(e => this.log(e.message)));
        if (status === 'running' && !posting) {
          posting = this.next().catch(e => this.log('Lượt đăng lỗi: ' + e.message)).finally(() => { posting = null; });
        }
        lastError = '';
      } catch (e) {
        if (e.message !== lastError) this.log('Mất kết nối máy chủ: ' + e.message);
        lastError = e.message;
      }
      await sleep(status === 'running' ? this.busyMs : this.idleMs);
    }
    await posting;
  }
  async next() {
    const r = await this.api('claim');
    if (r?.wait) await sleep(Math.min(r.wait, 60000));
    if (r?.job) await this.job(r.job);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const cfg = JSON.parse(await fs.readFile(path.join(HERE, 'cau-hinh.json'), 'utf8'));
  // Chặn chạy hai bản cùng lúc trên một máy.
  await new Promise(ok => net.createServer().once('error', () => { console.log('Máy trạm đang chạy rồi.'); process.exit(0); }).listen(47613, '127.0.0.1', ok));
  const dir = path.join(process.env.LOCALAPPDATA || os.homedir(), 'MaiHomeAuto');
  await fs.mkdir(dir, { recursive: true });
  const logFile = path.join(dir, 'nhat-ky.txt');
  if ((await fs.stat(logFile).catch(() => ({ size: 0 }))).size > 5e6) await fs.rename(logFile, logFile + '.cu');
  const log = m => { const s = new Date().toLocaleString('vi-VN') + '  ' + m; console.log(s); fs.appendFile(logFile, s + '\n').catch(() => {}); };
  const api = connect(cfg.apiUrl, cfg.secret);
  process.on('unhandledRejection', e => { log('Lỗi: ' + (e?.stack || e)); api('techError', { message: String(e?.message || e) }).catch(() => {}); });
  log('Máy trạm Mai Home Auto đã khởi động.');
  await new MayTram({ api, dir, log, fb: new Facebook({ dir: path.join(dir, 'tai-khoan') }) }).loop();
}
