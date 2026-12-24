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
    // thao tác chậm thì hiện vòng quay, xong thì tắt
    const cham = async r => { await new Promise(k => setTimeout(k, 700)); await r.fallback(); }, menu = t => pg.locator('nav').getByRole('button', { name: t, exact: true }).click(); await pg.route('**/*', cham); await menu('Báo cáo'); await pg.getByText('Đang xử lý yêu cầu, vui lòng đợi trong giây lát').waitFor(); await pg.locator('#busy').waitFor({ state: 'hidden' }); await pg.unroute('**/*', cham); await menu('Đăng bài');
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
    await pg.locator('nav').getByRole('button', { name: 'Đăng bài' }).click(); await acc('Phương'); await pg.click('[data-do=all]');
    // Nhiều tin đăng: danh sách cuộn trong khung, chọn hoặc bỏ chọn tất cả được
    for (let i = 1; i <= 25; i++) await pg.evaluate(async i => fetch(MHA_CONFIG.API_URL, { method: 'POST', body: JSON.stringify({ action: 'saveTemplate', token: localStorage.mha_session || localStorage.mha_auto_session, name: 'Cho thuê căn hộ số ' + i, content: 'Giá 7,5 triệu' }) }), i);
    await pg.waitForTimeout(900); await pg.reload(); await pg.locator('#tpls').waitFor(); const tich = () => pg.locator('#tpls input:checked').count(); assert.equal(await tich(), 26); await pg.click('[data-do=noneTpl]'); assert.equal(await tich(), 0); await pg.click('[data-do=allTpl]'); assert.equal(await tich(), 26); await pg.waitForTimeout(900);
    if (process.env.SHOT) await pg.screenshot({ path: path.join(process.env.SHOT, 'dt-post.png') });
    await pg.locator('nav').getByRole('button', { name: 'Tin đăng', exact: true }).click(); await pg.getByText('Tin đăng (26)').waitFor(); assert.ok(await pg.locator('.pick.add').isEnabled()); assert.ok((await pg.locator('.pick.add').boundingBox()).y < 768); assert.ok(await pg.evaluate(() => document.documentElement.scrollHeight <= innerHeight));
    if (process.env.SHOT) await pg.screenshot({ path: path.join(process.env.SHOT, 'dt-tin.png') });
    await pg.locator('nav').getByRole('button', { name: 'Đăng bài', exact: true }).click();
    // Cài đặt lặp lại: hai lựa chọn sau chỉ bật khi tích lựa chọn đầu; trang duyệt nói rõ sẽ lặp thế nào
    const muc = t => pg.locator('nav').getByRole('button', { name: t, exact: true }).click(), rest = pg.locator('[name=repeatRest]'), times = pg.locator('[name=repeatTimes]');
    await muc('Cài đặt'); assert.ok(await rest.isDisabled() && await times.isDisabled());
    assert.deepEqual(await rest.locator('option').allInnerTexts(), [30, 60, 120, 240].map(n => n + ' phút')); assert.equal((await times.locator('option').allInnerTexts()).at(-1), '10 lần'); assert.equal(await times.locator('option').count(), 10);
    await pg.check('[name=repeat]'); assert.ok(await rest.isEnabled() && await times.isEnabled()); assert.equal(await pg.inputValue('[name=maxPerDay]'), '100'); assert.equal(await pg.getAttribute('[name=maxPerDay]', 'max'), '300'); await pg.fill('[name=maxPerDay]', '301'); assert.equal(await pg.$eval('#setform', x => x.checkValidity()), false); await pg.fill('[name=maxPerDay]', '150'); await rest.selectOption('60'); await times.selectOption('3'); await pg.click('#setform .main'); await pg.getByText('Đã lưu cài đặt').waitFor();
    await pg.waitForTimeout(300); await pg.reload(); await pg.locator('#groups').waitFor(); await muc('Cài đặt'); assert.equal(await rest.inputValue(), '60'); assert.equal(await pg.inputValue('[name=maxPerDay]'), '150'); assert.equal(await times.inputValue(), '3'); await pg.locator('.rep').scrollIntoViewIfNeeded();
    if (process.env.SHOT) await pg.screenshot({ path: path.join(process.env.SHOT, 'dt-lap.png') });
    assert.ok(await pg.evaluate(() => document.documentElement.scrollHeight <= innerHeight)); await muc('Đăng bài');
    await pg.click('[data-do=start]'); if (await pg.locator('dialog[open] .main').count()) await pg.locator('dialog .main').click();
    await pg.getByText('nghỉ 60 phút rồi đăng lại đúng các bài này, thêm 3 lần').waitFor(); await pg.locator('[data-do=approve]:enabled').click(); await pg.locator('#ctrl', { hasText: 'Lượt 1/4' }).waitFor(); await pg.getByText('Hôm nay đã đăng 0/150 bài').waitFor();
    be.props.STATE = JSON.stringify({ ...JSON.parse(be.props.STATE), restUntil: Date.now() + 9e5 });
    await pg.reload(); await pg.getByText('Đang nghỉ giữa hai lượt').waitFor(); await pg.getByText(/Lượt 2\/4 bắt đầu lúc \d\d:\d\d/).waitFor(); assert.ok(await pg.locator('[data-do=stop]').isEnabled());
    if (process.env.SHOT) await pg.screenshot({ path: path.join(process.env.SHOT, 'dt-nghi.png') });
    // Hướng dẫn: đủ mục, bấm mục nào hiện mục đó, không cuộn trang
    const chup = async n => { if (process.env.SHOT) await pg.screenshot({ path: path.join(process.env.SHOT, n + '.png') }); }, ten = ['Soạn tin đăng', 'Thêm tài khoản FB', 'Quét nhóm FB', 'Đăng bài', 'Lên lịch đăng'];
    await muc('Hướng dẫn'); assert.deepEqual(await pg.locator('[data-guide]').allInnerTexts(), ten);
    for (const [i, t] of ten.entries()) { await pg.locator('[data-guide]').nth(i).click(); assert.equal(await pg.locator('#guide h2').innerText(), t); assert.ok(await pg.evaluate(() => document.documentElement.scrollHeight <= innerHeight)); await chup('dt-hd-' + i); }
    await pg.getByRole('button', { name: 'Mở mục Lịch đăng' }).click(); await pg.locator('#schedform').waitFor(); await muc('Đăng bài');
    // Đăng luôn không chờ duyệt, lúc AI còn đang viết
    await pg.click('[data-do=stop]'); if (await pg.locator('dialog[open] .main').count()) await pg.locator('dialog .main').click(); await pg.locator('[data-do=start]:enabled').waitFor();
    let nha; const giu = new Promise(k => { nha = k; }); await pg.route('**/*', async r => { if (/"draftWrite"/.test(r.request().postData() || '')) await giu; await r.fallback(); });
    await pg.click('[data-do=start]'); await pg.locator('[data-do=approveNow]').waitFor(); assert.ok(await pg.locator('[data-do=approve]').isDisabled()); await chup('dt-dang-luon');
    await pg.click('[data-do=approveNow]'); await pg.locator('dialog').getByText('Đăng ngay vào').waitFor(); await chup('dt-dang-luon-hoi'); await pg.locator('dialog .main').click(); await pg.locator('#ctrl').waitFor(); nha(); await pg.waitForTimeout(500);
    assert.equal(JSON.parse(be.props.STATE).status, 'running'); assert.ok(be.rows('BaiDang').some(r => r.status === 'queued' && r.approvedBy && !r.content)); assert.equal(be.rows('BanNhap').length, 0); assert.ok(!/không còn/.test(await pg.locator('#toast').innerText()));
    // Đăng ngay từ trang Đăng bài: huỷ thì không đăng, đồng ý thì chạy thẳng, không qua trang duyệt
    await pg.click('[data-do=stop]'); if (await pg.locator('dialog[open] .main').count()) await pg.locator('dialog .main').click(); const ngay = pg.locator('[data-do=postNow]'); await ngay.waitFor(); await chup('dt-ngay'); const cu = be.rows('BaiDang').length;
    await ngay.click(); await pg.locator('dialog').getByText('Đăng xong sẽ lặp lại thêm 3 lần, mỗi lần nghỉ 60 phút').waitFor(); await chup('dt-ngay-hoi'); await pg.locator('dialog button:not(.main)').first().click(); await pg.waitForTimeout(300); assert.equal(JSON.parse(be.props.STATE).status, 'idle'); assert.equal(be.rows('BaiDang').length, cu);
    await ngay.click(); await pg.locator('dialog .main').click(); await pg.getByText('Đã bắt đầu đăng vào 3 nhóm.').waitFor(); assert.equal(await pg.locator('.draft').count(), 0); assert.equal(await ngay.count(), 0); assert.equal(JSON.parse(be.props.STATE).status, 'running'); assert.equal(be.rows('BanNhap').length, 0);
    const moi = be.rows('BaiDang').slice(cu); assert.equal(moi.length, 3); assert.ok(moi.every(r => r.status === 'queued' && r.approvedBy && !r.content));
    await pg.click('[data-do=stop]'); if (await pg.locator('dialog[open] .main').count()) await pg.locator('dialog .main').click(); await ngay.waitFor();
    await pg.setViewportSize({ width: 390, height: 844 }); await chup('dt-ngay-dt'); assert.ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); await pg.click('[data-do=more]'); await pg.locator('dialog').getByText('Hướng dẫn').click(); await pg.locator('[data-guide=lich]').click(); assert.ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); await chup('dt-hd-dt');
    assert.deepEqual(errors, []);
  } finally { await br.close(); sv.close(); }
});
