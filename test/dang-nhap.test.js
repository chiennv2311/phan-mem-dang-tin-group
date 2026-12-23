// Trang đăng nhập trên trình duyệt thật: vào bằng tên và mật khẩu, kể cả khi không tải được nút Google.
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
import { backend, server, ROOT } from './gia-lap.js';
const { chromium } = createRequire(path.join(ROOT, 'worker/package.json'))('playwright-core');

test('đăng nhập bằng mật khẩu trên máy tính và điện thoại', { timeout: 60000 }, async () => {
  const be = backend(), sv = await server(be), br = await chromium.launch({ executablePath: process.env.CHROME || '/opt/pw-browsers/chromium' });
  try {
    be.tabs.Users.getRange(2, 6, 1, 2).setValues([['mai', 'matkhau99']]);
    for (const [w, h] of [[1366, 768], [390, 844]]) {
      const ctx = await br.newContext({ viewport: { width: w, height: h } }), pg = await ctx.newPage(), errors = []; pg.on('pageerror', e => errors.push(e.message));
      await ctx.route('https://accounts.google.com/**', r => w > 500 ? r.fulfill({ contentType: 'text/javascript', body: "window.google={accounts:{id:{initialize(){},renderButton(e){e.innerHTML='<button>Đăng nhập bằng Google</button>'}}}}" }) : r.abort());
      await pg.goto(sv.url); await pg.locator('#pwform').waitFor();
      await pg.waitForTimeout(900); if (process.env.SHOT) await pg.screenshot({ path: path.join(process.env.SHOT, 'dang-nhap-' + w + '.png') });
      assert.ok(await pg.evaluate(() => document.documentElement.scrollHeight <= innerHeight && document.documentElement.scrollWidth <= innerWidth), 'phải cuộn trang');
      await pg.fill('[name=username]', 'Mai'); await pg.fill('[name=password]', 'saibet12'); await pg.keyboard.press('Enter'); await pg.getByText('không đúng').waitFor();
      await pg.fill('[name=password]', 'matkhau99'); await pg.click('#pwform button'); await pg.locator('.shell').waitFor();
      await pg.reload(); await pg.locator('.shell').waitFor();
      if (w > 500) { await pg.locator('nav').getByRole('button', { name: 'Người dùng' }).click(); await pg.getByText('Tên đăng nhập: mai').waitFor(); }
      assert.deepEqual(errors, []); await ctx.close();
    }
    // Apps Script chưa cập nhật
    const pg = await br.newPage(); await pg.route('**/api', r => r.fulfill({ json: { ok: false, error: 'Thao tác không hợp lệ.' } })); await pg.route('https://accounts.google.com/**', r => r.abort());
    await pg.goto(sv.url); await pg.fill('[name=username]', 'mai'); await pg.fill('[name=password]', 'matkhau99'); await pg.click('#pwform button'); await pg.getByText('cần cập nhật bản mới').waitFor();
  } finally { await br.close(); sv.close(); }
});
