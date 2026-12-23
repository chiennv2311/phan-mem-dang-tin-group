// Trang Đăng bài chỉ hiện nhóm của tài khoản đang tích; nhóm bị ẩn không bao giờ được đăng.
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
import { backend, server, ROOT } from './gia-lap.js';
const { chromium } = createRequire(path.join(ROOT, 'worker/package.json'))('playwright-core');

test('danh sách nhóm theo tài khoản đang chọn', { timeout: 60000 }, async () => {
  const be = backend(), sv = await server(be), br = await chromium.launch({ executablePath: process.env.CHROME || '/opt/pw-browsers/chromium' });
  try {
    be.get(`add_('TaiKhoanFB', ['Chiến', 'Mai', 'Phương'].map((n, i) => ({ id: 'fb' + i, name: n, uid: '1' + i, status: 'active', selected: String(i === 2) })));
      add_('Nhom', [['a', 'Nhóm Chiến', 'fb0'], ['b', 'Nhóm Mai', 'fb1'], ['c', 'Nhóm Phương', 'fb2'], ['d', 'Nhóm Mai và Phương', 'fb1,fb2'], ['e', 'Nhóm chung', '*'], ['f', 'Nhóm lẻ', '']].map(g => ({ id: g[0], name: g[1], url: 'https://www.facebook.com/groups/' + g[0], accounts: g[2], selected: String('abc'.includes(g[0])) })));
      add_('TinMau', [{ id: 't', name: 'Tin', content: 'Cho thuê 7,5 triệu', selected: 'true' }]);
      save_('Users', rows_('Users')[0], { username: 'mai', password: 'matkhau99' });`);
    const pg = await br.newPage({ viewport: { width: 1366, height: 768 } }), errors = []; pg.on('pageerror', e => errors.push(e.message)); await pg.route('https://accounts.google.com/**', r => r.abort());
    const list = () => pg.locator('#groups .item').allInnerTexts(), gc = () => pg.locator('#gc').innerText(), acc = n => pg.locator('#accs').getByText(n, { exact: true }).click();
    const saved = async (...ids) => { for (let i = 0; i < 40; i++) { if (be.rows('Nhom').filter(g => g.selected === 'true').map(g => g.id).join() === ids.join()) return; await pg.waitForTimeout(100); } assert.equal(be.rows('Nhom').filter(g => g.selected === 'true').map(g => g.id).join(), ids.join()); };
    await pg.goto(sv.url); await pg.fill('[name=username]', 'mai'); await pg.fill('[name=password]', 'matkhau99'); await pg.click('#pwform button'); await pg.locator('.shell').waitFor();
    assert.deepEqual(await list(), ['Nhóm Phương', 'Nhóm Mai và Phương', 'Nhóm chung']); assert.equal(await gc(), '1/3');
    if (process.env.SHOT) await pg.screenshot({ path: path.join(process.env.SHOT, 'loc-nhom.png') });
    // nhóm chọn sẵn của nick khác không lọt vào bản nháp
    await pg.click('[data-do=start]'); await pg.locator('.draft').first().waitFor(); assert.deepEqual(be.rows('BanNhap').map(d => d.groupName), ['Nhóm Phương']); await saved('c');
    await pg.reload(); await pg.locator('.shell').waitFor(); await pg.locator('nav').getByRole('button', { name: 'Đăng bài' }).click();
    if (await pg.locator('#groups').count() === 0) { await pg.locator('[data-do=discard]').click(); if (await pg.locator('dialog .main').count()) await pg.locator('dialog .main').click(); await pg.locator('#groups').waitFor(); }
    // Chọn tất cả chỉ tác động nhóm đang hiện
    await pg.click('[data-do=all]'); assert.equal(await gc(), '3/3'); await saved('c', 'd', 'e');
    // đổi tài khoản: danh sách đổi ngay; tích lại thì lựa chọn cũ còn
    await acc('Mai'); assert.equal(await gc(), '3/4'); await acc('Phương'); assert.deepEqual(await list(), ['Nhóm Mai', 'Nhóm Mai và Phương', 'Nhóm chung']); assert.equal(await gc(), '2/3'); await saved('d', 'e');
    await acc('Phương'); assert.equal(await gc(), '3/4'); await saved('c', 'd', 'e');
    await pg.fill('#find', 'chung'); assert.deepEqual(await list(), ['Nhóm chung']); await pg.fill('#find', '');
    await acc('Mai'); await acc('Phương'); await pg.getByText('Hãy tích chọn tài khoản').waitFor(); assert.equal(await gc(), '0/0'); await saved();
    await pg.locator('nav').getByRole('button', { name: 'Nhóm', exact: true }).click(); await pg.getByText('Danh sách nhóm (6)').waitFor();
    assert.deepEqual(errors, []);
  } finally { await br.close(); sv.close(); }
});
