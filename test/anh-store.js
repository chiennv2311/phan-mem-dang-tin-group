// Chụp bộ ảnh nộp Chrome Web Store bằng dữ liệu mẫu. Chạy: node test/anh-store.js
import path from 'node:path';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { backend, server, ROOT } from './gia-lap.js';
const { chromium } = createRequire(path.join(ROOT, 'worker/'))('playwright-core');
const out = n => path.join(ROOT, 'store', n);
const be = backend(), sv = await server(be);
const token = be.call({ action: 'login', idToken: 'chu@example.com' }).data.token;
const u = (action, d = {}) => { const r = be.call({ ...d, action, token }); if (!r.ok) throw new Error(action + ': ' + r.error); return r.data; };
const room = (a, b) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 120"><rect width="160" height="120" fill="${a}"/><rect y="88" width="160" height="32" fill="#d7b98e"/><rect x="92" y="16" width="52" height="44" fill="#fff"/><rect x="95" y="19" width="46" height="38" fill="${b}"/><rect x="14" y="62" width="70" height="20" rx="6" fill="#0D47A1"/><rect x="10" y="74" width="78" height="20" rx="6" fill="#2196F3"/></svg>`);
const posts = {
  a: ['Căn hộ 2 phòng ngủ', 'Cho thuê căn hộ 2 phòng ngủ, diện tích 74m2, nội thất mới hoàn thiện.\nGiá thuê 11,5 triệu/tháng.\n\nLiên hệ Mai Home: 0900 000 000'],
  b: ['Căn hộ 1 phòng ngủ', 'Căn 1 phòng ngủ đầy đủ đồ, vào ở ngay.\nGiá thuê 7,5 triệu/tháng, đã gồm phí dịch vụ.\n\nLiên hệ Mai Home: 0900 000 000'],
};
be.get(`(v => { add_('TinMau', v.t); add_('Anh', v.i); add_('Nhom', v.g); add_('TaiKhoanFB', v.a); })`)({
  t: Object.entries(posts).map(([id, [name, content]]) => ({ id, name, content, selected: 'true' })),
  i: ['a', 'b'].flatMap(t => [['#E3F2FD', '#90CAF9'], ['#fff3e0', '#a5d6a7']].map(([x, y], n) => ({ id: t + n, templateId: t, name: `Ảnh ${n + 1}`, fileId: 'x', thumb: room(x, y) }))),
  g: ['Chợ nhà đất khu Tây', 'Cho thuê căn hộ Hà Nội', 'Hội cư dân Sông Xanh', 'Mua bán nhà phố', 'Môi giới chung cư'].map((name, n) => ({ id: 'nhom' + n, name, url: 'https://www.facebook.com/groups/nhom' + n, accounts: '*', selected: String(n < 4) })),
  a: [{ id: 'fb1', name: 'Facebook Mai Home', uid: '1000', status: 'active', selected: 'true', owner: 'chu@example.com' }],
});
be.get('write_ = t => ({ text: t.content, ai: true, error: "" })');
const br = await chromium.launch({ executablePath: process.env.CHROME || '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
try {
  const ctx = await br.newContext({ viewport: { width: 1280, height: 800 } }), pg = await ctx.newPage();
  await ctx.route('https://accounts.google.com/**', r => r.fulfill({ contentType: 'text/javascript', body: `window.google={accounts:{id:{initialize(o){window.cb=o.callback},renderButton(e){e.innerHTML='<button id=gg>Google</button>';gg.onclick=()=>cb({credential:'chu@example.com'})}}}}` }));
  const v = JSON.parse(fs.readFileSync(path.join(ROOT, 'extension/manifest.json'), 'utf8')).version;
  await ctx.addInitScript(x => { new MutationObserver((_, o) => { if (document.documentElement) { document.documentElement.dataset.mhaExt = x; o.disconnect(); } }).observe(document, { childList: true }); }, v);
  const nav = t => pg.locator('nav').getByRole('button', { name: t, exact: true }).click();
  const shot = async n => { await pg.evaluate(() => { document.querySelector('#toast').textContent = ''; }); await pg.waitForTimeout(300); await pg.screenshot({ path: out(n) }); };
  await pg.goto(sv.url); await pg.click('#gg'); await pg.locator('.shell').waitFor();
  await shot('anh-2.png');
  await nav('Tin đăng'); await shot('anh-3.png');
  await nav('Tài khoản FB'); await pg.locator('#extform').waitFor(); await shot('anh-4.png');
  await nav('Đăng bài'); await pg.click('[data-do=start]'); await pg.locator('[data-do=approve]:enabled').waitFor(); await shot('anh-1.png');
  await pg.click('[data-do=approve]'); await pg.locator('#ctrl').waitFor();
  be.get(`rows_('BaiDang').forEach((r, i) => save_('BaiDang', r, { status: i === 1 ? 'pending' : 'success' })); setState_({ status: 'idle' })`);
  await nav('Báo cáo'); await pg.locator('.num').first().waitFor(); await shot('anh-5.png');
  const icon = fs.readFileSync(path.join(ROOT, 'extension/icon.png')).toString('base64');
  await pg.setViewportSize({ width: 440, height: 280 });
  await pg.setContent(`<body style="margin:0;height:280px;background:#0D47A1;color:#fff;font-family:Arial;display:grid;place-content:center;justify-items:center;gap:14px;text-align:center"><img src="data:image/png;base64,${icon}" width="96" style="border-radius:20px"><b style="font-size:34px">Mai Home Auto</b><span style="font-size:18px;color:#E3F2FD">Xem và duyệt từng bài trước khi đăng</span>`);
  await pg.screenshot({ path: out('quang-ba-440x280.png') });
  await pg.setViewportSize({ width: 128, height: 128 });
  await pg.setContent(`<body style="margin:0"><img src="data:image/png;base64,${icon}" width="96" style="margin:16px;display:block">`);
  await pg.screenshot({ path: out('icon-128.png'), omitBackground: true });
} finally { await br.close(); sv.close(); }
