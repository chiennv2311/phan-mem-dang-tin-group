// Chạy thật: giao diện web + máy trạm + Facebook giả lập. Cần CHROME=/đường/dẫn/chrome
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { backend, server, ROOT } from './gia-lap.js';
import { MayTram, connect } from '../worker/may-tram.js';
import { Facebook } from '../worker/facebook.js';
const { chromium } = createRequire(path.join(ROOT, 'worker/'))('playwright-core');
const exe = { executablePath: process.env.CHROME || '/opt/pw-browsers/chromium', headless: true, args: ['--no-sandbox'] };
const SHOT = process.env.SHOT;

test('từ đăng nhập tới báo cáo', { timeout: 240000 }, async () => {
  const be = backend(), sv = await server(be), dir = await fs.mkdtemp(path.join(os.tmpdir(), 'mha-test-'));
  const api = connect(sv.url + '/api', be.props.KET_NOI);
  await api('syncGemini', { apiKey: 'k', model: 'gemini-flash-latest' });
  const mt = new MayTram({ api, dir, log: SHOT ? console.log : () => {}, idleMs: 300, busyMs: 300, fb: new Facebook({ dir: path.join(dir, 'tk'), base: sv.url + '/fb', launch: exe, waitMs: 4000 }) });
  const loop = mt.loop();
  const br = await chromium.launch(exe), ctx = await br.newContext({ viewport: { width: 1366, height: 768 } }), pg = await ctx.newPage();
  const errors = []; pg.on('pageerror', e => errors.push(e.message));
  await ctx.route('https://accounts.google.com/**', r => r.fulfill({ contentType: 'text/javascript', body: `window.google={accounts:{id:{initialize(o){window.cb=o.callback},renderButton(e){e.innerHTML='<button id=gg>Đăng nhập bằng Google</button>';gg.onclick=()=>cb({credential:window.who||'chu@example.com'})}}}}` }));
  const shot = async n => { if (SHOT) await pg.screenshot({ path: path.join(SHOT, n + '.png') }); };
  const nav = t => pg.locator('nav').getByRole('button', { name: t, exact: true }).click();
  const fits = async n => assert.ok(await pg.evaluate(() => document.documentElement.scrollHeight <= innerHeight && document.documentElement.scrollWidth <= innerWidth), n + ' phải cuộn trang');
  try {
    await pg.goto(sv.url);
    await pg.evaluate(() => { window.who = 'la@example.com'; });
    await pg.click('#gg'); await pg.getByText('chưa được cấp quyền').waitFor(); await shot('01-dang-nhap');
    await pg.evaluate(() => { window.who = ''; });
    await pg.click('#gg'); await pg.locator('.shell').waitFor();

    await nav('Tài khoản FB');
    for (const n of ['Facebook Mai', 'Facebook Chiến']) { await pg.locator('details:not([open]) summary').click(); await pg.fill('#accform [name=name]', n); await pg.click('#accform button'); await pg.locator('.item', { hasText: n }).first().waitFor(); }
    await pg.waitForFunction(() => document.querySelectorAll('.tag').length === 2 && [...document.querySelectorAll('.tag')].every(t => t.textContent === 'Đang đăng nhập'), null, { timeout: 40000 }); await shot('02-tai-khoan');

    await nav('Tin đăng');
    const img = await pg.screenshot();
    for (const [n, c] of [['Căn hộ 2 ngủ Cầu Giấy', 'Bán căn hộ 72m2, 2 phòng ngủ.\nGiá 3,5 tỷ, sổ đỏ chính chủ.\n\n#canho #caugiay\nLiên hệ {ten}: {hotline}'], ['Nhà phố An Khánh', 'Nhà 5 tầng 60m2, giá 8,2 tỷ <b>mặt đường</b>.\nÔ tô đỗ cửa.']]) {
      await pg.click('[data-tpl=new]'); await pg.fill('#tplform [name=name]', n); await pg.fill('#tplform textarea', c); await pg.click('#tplform .main');
      await pg.locator('[data-do=pickimg]').waitFor(); await pg.setInputFiles('#files', [1, 2].map(i => ({ name: `ảnh ${i}.png`, mimeType: 'image/png', buffer: img })));
      await pg.waitForFunction(() => document.querySelectorAll('.imgs img').length === 2);
    }
    await shot('03-tin-mau'); await fits('Tin đăng');
    await pg.click('[data-do=preview]'); await pg.locator('dialog pre').waitFor(); await shot('04-thu-ai'); await pg.locator('dialog button').click();

    await nav('Cài đặt'); await pg.fill('[name=contactName]', 'Mai Home'); await pg.fill('[name=hotline]', '0912 345 678'); await pg.click('#setform .main'); await pg.getByText('Đã lưu cài đặt').waitFor(); await shot('05-cai-dat'); await fits('Cài đặt');

    await nav('Nhóm');
    await pg.fill('#groupform textarea', ['Nhà đất Hà Nội https://www.facebook.com/groups/hanoi/', 'Chợ BĐS Cầu Giấy facebook.com/groups/choduyet', 'https://facebook.com/groups/khonglathanhvien?ref=1'].join('\n')); await pg.click('#groupform .main'); await pg.getByText('Danh sách nhóm (3)').waitFor();
    await pg.locator('[data-cmd=scan]').first().click();
    for (let i = 0; i < 100 && be.rows('Nhom').length < 5; i++) await new Promise(r => setTimeout(r, 300));
    assert.equal(be.rows('Nhom').length, 5);
    await nav('Đăng bài'); await nav('Nhóm'); await shot('06-nhom'); await fits('Nhóm');

    // Tải lại trang: vẫn đăng nhập
    await pg.reload(); await pg.locator('.shell').waitFor();
    await fits('Đăng bài');
    if (process.env.THU_TU) be.get(`Math.random = () => ${Number(process.env.THU_TU)}`); // cố định thứ tự nhóm khi cần tái hiện
    await pg.click('[data-do=start]'); await pg.locator('[data-do=approve]:enabled').waitFor();
    assert.equal(be.rows('BaiDang').length, 0); // chưa duyệt thì chưa có bài nào
    await fits('Duyệt bài'); await shot('07-duyet');
    const card = pg.locator('.draft', { hasText: 'Nhà đất Hà Nội' }), mine = await card.locator('textarea').inputValue() + '\nXem nhà cuối tuần.';
    await card.locator('textarea').fill(mine);
    await pg.click('[data-do=approve]'); await pg.getByText('Đang đăng bài').waitFor(); await shot('07-dang-chay');
    assert.ok(await pg.locator('[data-do=start]').isDisabled());
    const skip = setInterval(() => { const s = JSON.parse(be.props.STATE); if (s.nextAt) { s.nextAt = 0; be.props.STATE = JSON.stringify(s); } }, 100); // bỏ qua 30 giây chờ
    for (let i = 0; i < 300 && JSON.parse(be.props.STATE).status !== 'idle'; i++) await new Promise(r => setTimeout(r, 300));
    clearInterval(skip);

    const st = Object.fromEntries(be.rows('BaiDang').map(r => [r.groupId, r]));
    assert.equal(st.hanoi.status, 'success', st.hanoi.error); assert.equal(st.choduyet.status, 'pending', st.choduyet.error); assert.equal(st.khonglathanhvien.status, 'failed');
    assert.match(sv.posts.find(p => p.group === 'hanoi').text, /Xem nhà cuối tuần/); // đúng bản đã sửa
    assert.equal(sv.posts.length, 2); 
    const uidOf = Object.fromEntries(be.rows('TaiKhoanFB').map(a => [a.id, a.uid]));
    assert.equal(new Set(Object.values(uidOf)).size, 2); // hai hồ sơ Chrome tách biệt
    for (const p of sv.posts) assert.equal(p.uid, uidOf[st[p.group].accountId]); // đúng tài khoản được phân
    for (const p of sv.posts) { assert.equal(p.files, 2); assert.match(p.text, /0912 345 678/); }

    // Tài khoản bị Facebook hạn chế
    await api('poll'); be.get(`rows_('Nhom').forEach(g => save_('Nhom', g, { selected: String(g.id === 'x') }))`);
    be.get(`mergeGroups_([{ id: 'bichan', name: 'Nhóm chặn' }], '*', true)`);
    await pg.reload(); await pg.locator('[data-do=start]:enabled').click(); await pg.locator('[data-do=approve]:enabled').click(); await pg.locator('#ctrl').waitFor();
    for (let i = 0; i < 100 && JSON.parse(be.props.STATE).status !== 'idle' || i < 5; i++) { const s = JSON.parse(be.props.STATE); s.nextAt = 0; be.props.STATE = JSON.stringify(s); await new Promise(r => setTimeout(r, 300)); }
    assert.ok(be.rows('TaiKhoanFB').some(a => a.status === 'blocked'));

    await nav('Báo cáo'); await pg.locator('.num').first().waitFor(); assert.match(await pg.locator('#sum').innerText(), /2\s*thành công/); await shot('08-bao-cao'); await fits('Báo cáo');
    await nav('Lịch đăng'); await pg.click('#schedform .main'); await pg.getByText('Hằng ngày').waitFor(); await shot('09-lich'); await fits('Lịch');
    await nav('Người dùng'); await fits('Người dùng');

    await pg.setViewportSize({ width: 390, height: 844 });
    for (const [t, n] of [['Đăng bài', '10-dt-dang'], ['Tin đăng', '11-dt-tin'], ['Báo cáo', '12-dt-bao-cao']]) { await nav(t); await pg.waitForTimeout(400); await shot(n); await fits(n); }
    await nav('Thêm'); await pg.locator('dialog').getByRole('button', { name: 'Cài đặt' }).click(); await shot('13-dt-cai-dat');
    // Đăng xuất Facebook xoá hồ sơ trên máy
    const id = be.rows('TaiKhoanFB')[0].id; await fs.stat(path.join(dir, 'tk', id));
    be.get(`save_('TaiKhoanFB', rows_('TaiKhoanFB')[0], { command: 'delete' })`);
    for (let i = 0; i < 40 && be.rows('TaiKhoanFB').length > 1; i++) await new Promise(r => setTimeout(r, 200));
    await assert.rejects(fs.stat(path.join(dir, 'tk', id)));
    assert.deepEqual(errors, []);
  } catch (e) { await shot('loi'); throw e; } finally { mt.run = false; await loop; await br.close(); sv.close(); await fs.rm(dir, { recursive: true, force: true }); }
});
