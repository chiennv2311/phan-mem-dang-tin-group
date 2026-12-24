// Giả lập Google Apps Script, Gemini và Facebook để kiểm thử trên máy, không đụng tới dữ liệu thật.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
export const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

export function backend() {
  const tabs = {}, props = {}, files = {}, mails = [], cache = {}, sim = { gemini: 'ok', clock: null, calls: 0 };
  const sheet = name => {
    const d = []; let max = 1000;
    return {
      getLastRow: () => { let i = d.length; while (i && !(d[i - 1] || []).some(v => v !== '' && v !== undefined)) i--; return i; },
      getMaxRows: () => max, insertRowsAfter: (_, n) => { max += n; }, setFrozenRows() {}, hideSheet() {},
      deleteRow: r => { d.splice(r - 1, 1); max--; },
      getRange: (r, c, n, m) => { const g = {
        getValues: () => Array.from({ length: n }, (_, i) => Array.from({ length: m }, (_, j) => d[r - 1 + i]?.[c - 1 + j] ?? '')),
        setValues: v => { if (v.length !== n || v[0].length !== m || r + n - 1 > max) throw new Error('Sai kích thước vùng ' + name); v.forEach((row, i) => { const t = d[r - 1 + i] ||= []; row.forEach((x, j) => { t[c - 1 + j] = String(x).replace(/^'/, ''); }); }); return g; },
        setNumberFormat: () => g, setFontWeight: () => g, setBackground: () => g, setFontColor: () => g }; return g; },
    };
  };
  const book = { getId: () => 'S', getUrl: () => 'https://docs.google.com/spreadsheets/d/S', setSpreadsheetTimeZone() {}, getSheetByName: n => tabs[n] || null, insertSheet: n => (tabs[n] = sheet(n)) };
  const reply = (code, o) => ({ getResponseCode: () => code, getContentText: () => JSON.stringify(o) });
  class SimDate extends Date { constructor(...a) { if (a.length) super(...a); else super(SimDate.now()); } static now() { return sim.clock ?? Date.now(); } }
  const ctx = vm.createContext({
    console: { log() {}, warn() {}, error() {} }, Date: SimDate,
    SpreadsheetApp: { getActiveSpreadsheet: () => book, openById: () => book, flush() {} },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] ?? null, setProperty: (k, v) => { props[k] = String(v); }, deleteProperty: k => { delete props[k]; } }) },
    CacheService: { getScriptCache: () => ({ get: k => cache[k] ?? null, put: (k, v) => { cache[k] = v; }, remove: k => { delete cache[k]; } }) },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
    Utilities: {
      getUuid: () => crypto.randomUUID(), DigestAlgorithm: { SHA_256: 1 }, computeDigest: (_, s) => [...crypto.createHash('sha256').update(s).digest()].map(b => b > 127 ? b - 256 : b),
      formatDate: (d, tz) => new Date(+d + 7 * 36e5).toISOString().slice(0, 19).replace('T', ' '),
      base64Decode: s => Buffer.from(s, 'base64'), base64Encode: b => Buffer.from(b).toString('base64'), newBlob: (b, t, n) => ({ b, n }),
    },
    DriveApp: { createFolder: () => ({ getId: () => 'F' }), getFolderById: () => ({ createFile: bl => { const id = 'f' + Object.keys(files).length; files[id] = bl.b; return { getId: () => id }; } }),
      getFileById: id => ({ setTrashed: () => { delete files[id]; }, getBlob: () => ({ getBytes: () => files[id] }) }) },
    MailApp: { getRemainingDailyQuota: () => 100, sendEmail: m => mails.push(m) },
    Session: { getEffectiveUser: () => ({ getEmail: () => 'chu@example.com' }) },
    ScriptApp: { getProjectTriggers: () => [], newTrigger: () => ({ timeBased: () => ({ everyMinutes: () => ({ create() {} }) }) }) },
    ContentService: { MimeType: { JSON: 1 }, createTextOutput: t => ({ setMimeType: () => t }) },
    UrlFetchApp: { fetch: (url, o) => {
      if (url.includes('tokeninfo')) {
        const [email, aud] = decodeURIComponent(url.split('id_token=')[1]).split('|');
        return reply(200, { email, aud: aud || '1045186964567-ld7t6k9vhq4qe8tmbr51baq4uodn5tl2.apps.googleusercontent.com', iss: 'https://accounts.google.com', email_verified: 'true', exp: String(Date.now() / 1000 + 3600) });
      }
      const p = JSON.parse(o.payload).contents[0].parts[0].text; sim.calls++;
      if (sim.gemini === 'down') return reply(503, { error: { message: 'quá tải' } });
      const src = p.split('--- TIN GỐC ---\n')[1].split('\n--- CÁC BẢN')[0];
      return reply(200, { candidates: [{ finishReason: 'STOP', content: { parts: [{ text: `Bản AI ${sim.calls === 1 ? 'một' : 'x'.repeat(sim.calls)}\n` + (sim.gemini === 'sai' ? src.replace(/\d/, '9') + ' 777' : src) }] } }] });
    } },
  });
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'backend/Code.gs'), 'utf8'), ctx);
  const get = s => vm.runInContext(s, ctx);
  get('caiDatLanDau()');
  return { sim, props, cache, tabs, mails, files, get, call: q => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(q) } })), rows: t => get(`rows_('${t}')`) };
}

const FB = id => `<!DOCTYPE html><meta charset=utf-8><body>
<div id=c role=button tabindex=0 ${id === 'khonglathanhvien' ? 'hidden' : ''}>Bạn viết gì đi...</div><div id=m></div>
<script>c.onclick=()=>{m.innerHTML='<div role=dialog><div role=textbox contenteditable=true style="min-height:50px;white-space:pre-wrap"></div><div role=button id=p>Ảnh/video</div><div role=button id=d aria-disabled=true>Đăng</div></div>';
const b=m.querySelector('[role=textbox]');b.oninput=()=>d.setAttribute('aria-disabled',b.innerText.trim()?'false':'true');
p.onclick=()=>{const f=document.createElement('input');f.type='file';f.multiple=true;f.hidden=true;m.firstChild.append(f)};
d.onclick=async()=>{const f=m.querySelector('input');await fetch('/fbpost',{method:'POST',body:JSON.stringify({group:'${id}',text:b.innerText,files:f?f.files.length:0})});
${id === 'treo' ? "m.firstChild.append(Object.assign(document.createElement('div'),{role:'alert',textContent:'Hãy xác nhận trước khi đăng'}))" : id === 'bichan' ? "m.innerHTML='<div role=alertdialog>Bạn tạm thời bị chặn đăng bài</div>'" : id === 'choduyet' ? "m.innerHTML='<div role=alert>Bài viết của bạn đang chờ phê duyệt</div>'" : "m.innerHTML=''"}}}</script>`;

export function server(be, port = 0) {
  const posts = [];
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/json' };
  const s = http.createServer(async (q, r) => {
    const u = new URL(q.url, 'http://x'); let body = ''; for await (const c of q) body += c;
    const html = (h, head = {}) => { r.writeHead(200, { 'content-type': 'text/html; charset=utf-8', ...head }); r.end(h); };
    if (u.pathname === '/api') { r.setHeader('content-type', 'application/json'); return r.end(JSON.stringify(be.call(JSON.parse(body)))); }
    if (u.pathname === '/fbpost') { posts.push({ ...JSON.parse(body), uid: /c_user=(\w+)/.exec(q.headers.cookie)?.[1], at: Date.now() }); return r.end(); }
    if (u.pathname === '/fb/') return html('Facebook', { 'set-cookie': ['c_user=' + (/c_user=(\w+)/.exec(q.headers.cookie)?.[1] || 1000 + Math.floor(Math.random() * 9e6)) + '; Max-Age=99999; Path=/', 'xs=1; Max-Age=99999; Path=/'] });
    if (u.pathname === '/fb/groups/joins/') return html('<a href="/fb/groups/111/">Nhà đất Cầu Giấy</a><a href="/fb/groups/222/?x=1">=HYPERLINK("x")</a><a href="/fb/groups/feed/">Bảng tin</a><a href="/fb/groups/111/posts/9">bài</a>');
    const xem = /^\/fb\/groups\/([\w.-]+)\/(user\/\d+\/|my_pending_content)$/.exec(u.pathname);
    if (xem && !s.hong) return html(`<div role=main>Bài viết trong nhóm ${posts.filter(p => p.group === xem[1] && (p.group === 'choduyet') === (xem[2] === 'my_pending_content')).map(p => `<div role=article>${p.text.replace(/</g, '&lt;')}</div>`).join('') || 'Chưa có bài viết nào'}</div>`);
    if (u.pathname.startsWith('/fb/groups/')) return html(FB(u.pathname.split('/')[3]));
    if (u.pathname === '/config.js') return r.end(fs.readFileSync(path.join(ROOT, 'config.js'), 'utf8').replace(/API_URL: '[^']*'/, "API_URL: '/api'"));
    const f = path.join(ROOT, u.pathname === '/' ? 'index.html' : path.normalize(u.pathname));
    if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'content-type': types[path.extname(f)] || 'text/plain' }); r.end(fs.readFileSync(f));
  });
  return new Promise(ok => s.listen(port, '127.0.0.1', () => ok({ posts, http: s, url: 'http://127.0.0.1:' + s.address().port, close: () => s.close() })));
}
