import { chromium } from 'playwright-core';
import path from 'node:path';
import fs from 'node:fs/promises';
import { NHAN_DIEN as ND } from './nhan-dien.js';

export class LoiTaiKhoan extends Error {
  constructor(msg, status) { super(msg); this.accountStatus = status; }
}

/** Mỗi tài khoản Facebook là một hồ sơ Chrome riêng, nên phiên đăng nhập còn nguyên sau khi tắt máy. */
export class Facebook {
  constructor({ dir, base = 'https://www.facebook.com', launch = {}, waitMs = 20000 }) {
    this.dir = dir; this.base = base; this.launch = launch; this.waitMs = waitMs; this.locks = new Map();
  }
  profile(id) {
    if (!/^[\w-]+$/.test(id)) throw new Error('Mã tài khoản không hợp lệ');
    return path.join(this.dir, id);
  }
  /** Một hồ sơ Chrome chỉ được mở một lần tại một thời điểm. */
  async use(id, opts, fn) {
    const before = this.locks.get(id) || Promise.resolve();
    const mine = before.catch(() => {}).then(async () => {
      const ctx = await this.open(id, opts);
      try { return await fn(ctx, ctx.pages()[0] || await ctx.newPage()); } finally { await ctx.close().catch(() => {}); }
    });
    this.locks.set(id, mine);
    return mine;
  }
  async open(id, { visible = false } = {}) {
    const opts = { headless: false, viewport: null, locale: 'vi-VN', args: visible ? ['--start-maximized'] : ['--start-minimized'], ...this.launch };
    const tries = this.launch.executablePath ? [{}] : [{ channel: 'chrome' }, { channel: 'msedge' }];
    let err;
    for (const t of tries) {
      try { return await chromium.launchPersistentContext(this.profile(id), { ...opts, ...t }); } catch (e) { err = e; }
    }
    throw new Error('Không mở được Chrome hoặc Edge trên máy này: ' + err.message.split('\n')[0]);
  }
  async uid(ctx) {
    const c = await ctx.cookies(this.base);
    return c.some(x => x.name === 'xs') ? c.find(x => x.name === 'c_user')?.value || '' : '';
  }

  /** Mở cửa sổ Facebook thật để người dùng tự đăng nhập. Phần mềm không nhìn thấy, không lưu mật khẩu. */
  login(id, timeoutMs = 10 * 60000) {
    return this.use(id, { visible: true }, async (ctx, page) => {
      await page.goto(this.base + '/', { waitUntil: 'domcontentloaded' });
      const end = Date.now() + timeoutMs;
      while (Date.now() < end) {
        if (page.isClosed()) throw new LoiTaiKhoan('Cửa sổ đăng nhập đã bị đóng trước khi hoàn tất.', 'logged_out');
        const uid = await this.uid(ctx).catch(() => '');
        if (uid && !ND.trangKhoa.test(page.url())) { await page.waitForTimeout(3000).catch(() => {}); return uid; }
        await new Promise(r => setTimeout(r, 1500));
      }
      throw new LoiTaiKhoan('Quá 10 phút chưa đăng nhập xong Facebook.', 'logged_out');
    });
  }
  async logout(id) {
    await (this.locks.get(id) || Promise.resolve()).catch(() => {});
    await fs.rm(this.profile(id), { recursive: true, force: true, maxRetries: 5, retryDelay: 1000 });
  }
  async check(ctx, page) {
    if (/checkpoint/i.test(page.url())) throw new LoiTaiKhoan('Facebook yêu cầu xác minh tài khoản. Hãy bấm Đăng nhập lại và xử lý trên máy tính.', 'blocked');
    if (ND.trangKhoa.test(page.url()) || !await this.uid(ctx)) throw new LoiTaiKhoan('Phiên đăng nhập Facebook đã hết hạn. Hãy đăng nhập lại.', 'logged_out');
  }

  /** Đọc danh sách nhóm mà tài khoản đã tham gia. */
  scan(id) {
    return this.use(id, {}, async (ctx, page) => {
      await page.goto(this.base + '/groups/joins/', { waitUntil: 'domcontentloaded' });
      await this.check(ctx, page);
      const found = new Map();
      for (let still = 0, i = 0; still < 4 && i < 80; i++) {
        await page.waitForTimeout(1500);
        const items = await page.$$eval('a[href*="/groups/"]', as => as.map(a => ({ href: a.href, text: (a.innerText || '').trim().split('\n')[0] })));
        const n = found.size;
        for (const { href, text } of items) {
          const m = href.match(/\/groups\/([\w.-]+)\/?(?:\?.*)?$/);
          if (!m || ['joins', 'feed', 'discover', 'create', 'search', 'notifications'].includes(m[1]) || !text || /^(xem nhóm|view group|truy cập)/i.test(text)) continue;
          if (!found.has(m[1])) found.set(m[1], { id: m[1], name: text });
        }
        still = found.size === n ? still + 1 : 0;
        await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
        await page.mouse.wheel(0, 3000);
      }
      return [...found.values()];
    });
  }

  /** Đăng một bài. Trả về 'success' hoặc 'pending'; ném lỗi nếu thất bại. */
  post(id, { groupId, content, files = [] }, shot) {
    return this.use(id, {}, async (ctx, page) => {
      page.setDefaultTimeout(this.waitMs);
      try {
        return await this.compose(ctx, page, groupId, content, files);
      } catch (e) {
        if (shot) await page.screenshot({ path: shot }).catch(() => {});
        throw e;
      }
    });
  }
  async compose(ctx, page, groupId, content, files) {
    const url = this.base + '/groups/' + encodeURIComponent(groupId);
    const opener = page.getByRole('button', { name: ND.moSoanBai }).or(page.getByText(ND.moSoanBai)).first();
    let ready = false;
    for (const u of [url, url + '/buy_sell_discussion']) { // nhóm mua bán để ô viết bài ở tab Thảo luận
      await page.goto(u, { waitUntil: 'domcontentloaded' });
      await this.check(ctx, page);
      ready = await opener.waitFor({ state: 'visible' }).then(() => true, () => false);
      if (ready) break;
    }
    if (!ready) throw new Error('Không thấy ô viết bài. Có thể tài khoản chưa là thành viên, nhóm không cho đăng, hoặc Facebook đổi giao diện.');
    await opener.click();

    const dialog = page.getByRole('dialog').filter({ has: page.getByRole('textbox') }).last();
    const box = dialog.getByRole('textbox').first();
    await box.waitFor({ state: 'visible' });
    await box.click();
    const lines = content.replace(/\r/g, '').split('\n');
    for (let i = 0; i < lines.length; i++) {
      if (lines[i]) await page.keyboard.insertText(lines[i] + (/[#@]\S*$/.test(lines[i]) ? ' ' : '')); // dấu cách đóng gợi ý hashtag
      if (i < lines.length - 1) await page.keyboard.press('Shift+Enter');
    }
    const flat = s => s.normalize('NFC').replace(/[\s\u200b\ufeff]+/g, '');
    const typed = flat(await box.innerText());
    if (!typed.includes(flat(content))) throw new Error('Nội dung nhập vào ô viết bài không khớp, đã dừng trước khi đăng.');

    if (files.length) {
      const input = dialog.locator('input[type=file]').first();
      if (!await input.count()) await dialog.getByRole('button', { name: ND.nutAnh }).first().click();
      await input.waitFor({ state: 'attached' });
      await input.setInputFiles(files);
      await page.waitForTimeout(2000 + files.length * 1000);
      await dialog.getByRole('progressbar').first().waitFor({ state: 'hidden', timeout: 120000 });
    }

    const send = dialog.getByRole('button', { name: ND.nutDang }).last();
    await send.waitFor({ state: 'visible' });
    const end = Date.now() + 60000;
    while (await send.getAttribute('aria-disabled') === 'true') {
      if (Date.now() > end) throw new Error('Nút Đăng không sáng lên sau 60 giây.');
      await page.waitForTimeout(500);
    }
    await send.click();

    // Từ đây không bao giờ thử lại, để tránh đăng trùng.
    const notices = async () => (await page.locator('[role=dialog],[role=alert],[role=alertdialog]').allInnerTexts()).join('\n').replace(content, '');
    const stop = Date.now() + this.waitMs * 5;
    for (;;) {
      if (ND.trangKhoa.test(page.url())) await this.check(ctx, page);
      if (ND.biChan.test(await notices())) throw new LoiTaiKhoan('Facebook đang hạn chế tài khoản này đăng bài.', 'blocked');
      if (!await dialog.isVisible()) break;
      if (Date.now() > stop) throw new Error('Đã bấm Đăng nhưng Facebook không xác nhận. Hãy kiểm tra lại trong nhóm.');
      await page.waitForTimeout(700);
    }
    await page.waitForTimeout(3000);
    if (ND.biChan.test(await notices())) throw new LoiTaiKhoan('Facebook đang hạn chế tài khoản này đăng bài.', 'blocked');
    const body = await page.locator('body').innerText();
    return ND.choDuyet.test(body) ? 'pending' : 'success';
  }
}
