// Chạy thật tiện ích Chrome với Facebook giả lập.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { backend, server, ROOT } from './gia-lap.js';
const { chromium } = createRequire(path.join(ROOT, 'worker/'))('playwright-core');

test('dấu hiệu nhận diện của tiện ích và máy trạm giống nhau', async () => {
  const re = async f => (await fs.readFile(path.join(ROOT, f), 'utf8')).match(/^\s+\w+: \/.*\/i,$/gm).map(s => s.trim());
  assert.deepEqual(await re('extension/facebook.js'), await re('worker/nhan-dien.js'));
});
test('tien-ich.zip khớp thư mục extension', async () => {
  for (const f of await fs.readdir(path.join(ROOT, 'extension'))) assert.deepEqual(execFileSync('unzip', ['-p', path.join(ROOT, 'tien-ich.zip'), 'mai-home-auto-tien-ich/' + f]), await fs.readFile(path.join(ROOT, 'extension', f)), f);
});
test('phiên bản tiện ích trên web khớp manifest', async () => {
  const v = JSON.parse(await fs.readFile(path.join(ROOT, 'extension/manifest.json'), 'utf8')).version;
  assert.ok((await fs.readFile(path.join(ROOT, 'assets/app.js'), 'utf8')).includes(`EXT_VERSION = '${v}'`));
});
test('kết nối Facebook sẵn có trong Chrome rồi đăng bài', { timeout: 170000 }, async () => {
  const be = backend(), sv = await server(be), dir = await fs.mkdtemp(path.join(os.tmpdir(), 'mha-ext-')), ex = path.join(dir, 'ext');
  await fs.cp(path.join(ROOT, 'extension'), ex, { recursive: true });
  const edit = async (f, ...p) => { let s = await fs.readFile(path.join(ex, f), 'utf8'); for (const [a, b] of p) { assert.ok(s.includes(a)); s = s.replace(a, b); } await fs.writeFile(path.join(ex, f), s); };
  await edit('nen.js', ["'https://www.facebook.com'", `'${sv.url}/fb'`]);
  await edit('facebook.js', ['}, 90000)', '}, 4000)']);
  await edit('manifest.json', ['https://www.facebook.com/*', 'http://127.0.0.1/*'], ['https://dangtin.maihome.net/*', 'http://127.0.0.1/*']);
  const ctx = await chromium.launchPersistentContext(path.join(dir, 'p'), { executablePath: process.env.CHROME || '/opt/pw-browsers/chromium', headless: true, args: ['--no-sandbox', '--disable-extensions-except=' + ex, '--load-extension=' + ex], ignoreDefaultArgs: ['--disable-extensions'] });
  const errors = [];
  try {
    const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker', { timeout: 15000 });
    await ctx.route('https://accounts.google.com/**', r => r.fulfill({ contentType: 'text/javascript', body: `window.google={accounts:{id:{initialize(o){window.cb=o.callback},renderButton(e){e.innerHTML='<button id=gg>G</button>';gg.onclick=()=>cb({credential:'chu@example.com'})}}}}` }));
    const pg = await ctx.newPage(); pg.on('pageerror', e => errors.push(e.message)); await pg.setViewportSize({ width: 1366, height: 768 });
    await pg.goto(sv.url); await pg.click('#gg');
    await pg.locator('nav').getByRole('button', { name: 'Tài khoản FB' }).click();
    await pg.fill('#extform [name=name]', 'Nguyễn Chiến'); await pg.click('#extform .main');
    await pg.getByText('Chrome này đã kết nối với').waitFor({ timeout: 20000 });
    if (process.env.SHOT) await pg.screenshot({ path: path.join(process.env.SHOT, 'ext.png') });
    const acc = be.rows('TaiKhoanFB')[0]; assert.equal(acc.status, 'active'); assert.equal(acc.host, 'ext');
    const boot = await pg.evaluate(async () => (await fetch('/api', { method: 'POST', body: JSON.stringify({ action: 'bootstrap', token: localStorage.mha_session }) })).text());
    assert.ok(!boot.includes(acc.key)); // không lộ khoá

    const S = JSON.stringify, img = Buffer.from('/9j/').toString('base64');
    be.get(`add_('TinMau', [{ id: 'tm', name: 'Tin', content: 'Bán căn 72m2\\n\\nGiá 3,5 tỷ #canho\\nSổ đỏ', selected: 'true' }])`);
    be.files.f1 = Buffer.from(img, 'base64'); be.get(`add_('Anh', [{ id: 'a1', templateId: 'tm', fileId: 'f1' }])`);
    be.get(`mergeGroups_(${S(['hanoi', 'choduyet', 'khonglathanhvien', 'bichan'].map(id => ({ id, name: id })))}, '*', true)`);
    const one = async g => {
      be.get(`rows_('Nhom').forEach(x => save_('Nhom', x, { selected: String(x.id === '${g}') })); draftNew_('chu@example.com'); USER.draftApprove({ items: drafts_('chu@example.com').map(d => ({ id: d.id, content: 'Bán căn 72m2\\n\\nGiá 3,5 tỷ #canho\\nSổ đỏ' })) }, 'chu@example.com')`);
      await sw.evaluate(() => tick());
      return be.rows('BaiDang').at(-1);
    };
    assert.equal((await one('hanoi')).status, 'success', S(be.rows('BaiDang').at(-1)));
    assert.equal(sv.posts[0].files, 1); assert.equal(sv.posts[0].uid, acc.uid); assert.match(sv.posts[0].text, /Bán căn 72m2\s+Giá 3,5 tỷ #canho\s+Sổ đỏ/);
    await sw.evaluate(() => tick()); assert.equal(JSON.parse(be.props.STATE).status, 'running'); // còn trong 30 giây giãn cách
    be.props.STATE = '{"status":"idle"}';
    assert.equal((await one('choduyet')).status, 'pending'); be.props.STATE = '{"status":"idle"}';
    be.get(`mergeGroups_([{ id: 'treo', name: 'treo' }], '*', true)`);
    const stuck = (await one('treo')).error; be.props.STATE = '{"status":"idle"}';
    assert.match(stuck, /không xác nhận.*Hãy xác nhận trước khi đăng.*Cửa sổ: hiển thị bình thường/); assert.ok(!stuck.includes('72m2'), stuck);
    // thử lại bài không rõ đã lên chưa: có rồi thì không đăng lại, chưa có mới đăng, không kiểm tra được thì thôi
    const AI = 'Bản AI viết riêng cho nhóm này: căn 72m2 giá 3,5 tỷ, sổ đỏ, xem nhà ngay', job = (groupId, content = AI) => sw.evaluate(j => post(j).catch(e => 'lỗi: ' + e.message), { groupId, content, images: [], check: true }), so = () => sv.posts.length;
    let m = so(); assert.equal(await job('hanoi'), 'success'); assert.equal(so(), m + 1); assert.equal(await job('hanoi'), 'success'); assert.equal(so(), m + 1);
    assert.equal(await job('choduyet'), 'pending'); assert.equal(so(), m + 2); assert.equal(await job('choduyet'), 'pending'); assert.equal(so(), m + 2);
    // cả vòng: Facebook không xác nhận, cuối lượt tìm thấy bài thì tính là đã đăng
    be.props.STATE = '{"status":"idle"}'; be.get(`rows_('Nhom').forEach(x => save_('Nhom', x, { selected: String(x.id === 'treo') })); draftNew_('chu@example.com'); save_('BanNhap', rows_('BanNhap')[0], { ai: 'true', status: 'ready' }); USER.draftApprove({ items: drafts_('chu@example.com').map(d => ({ id: d.id, content: ${S(AI)} })) }, 'chu@example.com')`);
    m = so(); await sw.evaluate(() => tick()); assert.equal(be.rows('BaiDang').at(-1).status, 'queued'); assert.equal(so(), m + 1); be.props.STATE = S({ ...JSON.parse(be.props.STATE), nextAt: 0 });
    await sw.evaluate(() => tick()); assert.equal(be.rows('BaiDang').at(-1).status, 'success'); assert.equal(so(), m + 1); be.props.STATE = '{"status":"idle"}';
    sv.http.hong = true; assert.match(await job('hanoi'), /Không kiểm tra được/); assert.equal(so(), m + 1); sv.http.hong = false;
    // đổi sang Facebook khác: không được đăng nhầm
    const n = sv.posts.length; await sw.evaluate(async () => { const { link } = await chrome.storage.local.get('link'); globalThis.old = link; await chrome.storage.local.set({ link: { ...link, uid: '999' } }); });
    assert.match((await one('hanoi')).error, /Facebook khác/); assert.equal(sv.posts.length, n); assert.equal(be.rows('TaiKhoanFB')[0].status, 'logged_out');
    await sw.evaluate(() => chrome.storage.local.set({ link: globalThis.old }));
    be.get(`save_('TaiKhoanFB', rows_('TaiKhoanFB')[0], { command: 'login' })`); await sw.evaluate(() => tick()); assert.equal(be.rows('TaiKhoanFB')[0].status, 'active');
    be.get(`save_('TaiKhoanFB', rows_('TaiKhoanFB')[0], { command: 'scan' })`); await sw.evaluate(() => tick()); assert.equal(be.rows('Nhom').length, 7);
    be.props.STATE = '{"status":"idle"}'; assert.match((await one('bichan')).error, /hạn chế/); assert.equal(be.rows('TaiKhoanFB')[0].status, 'blocked');
    assert.equal(ctx.pages().length, 2); // các cửa sổ đăng bài đã tự đóng
    be.get(`removeAccount_(rows_('TaiKhoanFB')[0])`); await sw.evaluate(() => safeTick());
    assert.deepEqual(await sw.evaluate(() => chrome.storage.local.get('link')), {});
    assert.deepEqual(errors, []);
  } finally { await ctx.close(); sv.close(); await fs.rm(dir, { recursive: true, force: true }); }
});
