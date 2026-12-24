// Chạy bên trong trang Facebook. Khi Facebook đổi giao diện, sửa phần NHAN_DIEN (giống worker/nhan-dien.js).
globalThis.MHA ||= (() => {
  const NHAN_DIEN = {
    moSoanBai: /bạn viết gì đi|bạn đang nghĩ gì|viết gì đó|tạo bài viết công khai|write something|what's on your mind|create a public post/i,
    nutAnh: /ảnh\/video|photo\/video/i,
    nutDang: /^(đăng|post)$/i,
    choDuyet: /bài viết (của bạn )?đang chờ|đang chờ (quản trị viên )?phê duyệt|đã gửi.{0,40}phê duyệt|post is pending|submitted for (admin )?approval/i,
    biChan: /tạm thời bị chặn|bị hạn chế|không thể sử dụng tính năng này|temporarily blocked|can't use this feature|restricted from posting|account restricted/i,
    trangKhoa: /\/checkpoint|\/login|\/two_step_verification/i,
  };
  const ND = NHAN_DIEN;
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const seen = e => !!e && e.getClientRects().length > 0;
  const name = e => (e.getAttribute('aria-label') || e.innerText || '').trim();
  const button = (re, root = document) => [...root.querySelectorAll('[role=button],button')].filter(e => seen(e) && re.test(name(e)));
  const flat = s => s.normalize('NFC').replace(/[\s\u200b\ufeff]+/g, '');
  const stop = (msg, account) => { throw Object.assign(new Error(msg), { account }); };
  async function until(fn, ms) { for (const end = Date.now() + ms; ;) { const v = fn(); if (v) return v; if (Date.now() > end) return null; await sleep(400); } }
  const box = () => [...document.querySelectorAll('[role=dialog] [role=textbox][contenteditable=true]')].filter(seen).pop();
  const notices = skip => [...document.querySelectorAll('[role=dialog],[role=alert],[role=alertdialog]')].map(e => e.innerText).join('\n').replace(skip, '');
  const opener = () => button(ND.moSoanBai)[0];

  /** Mô tả những gì đang thấy trên màn hình khi bài lỗi, để biết nguyên nhân thật. Bỏ nội dung bài đăng ra. */
  let wasHidden = false;
  function detail(text = '') {
    const lines = new Set(text.split('\n').map(s => s.trim()).filter(Boolean)), out = new Set();
    document.querySelectorAll('[role=dialog],[role=alertdialog],[role=alert],[role=status]').forEach(e => {
      if (seen(e)) e.innerText.split('\n').map(s => s.trim()).filter(s => s.length > 1 && !lines.has(s)).forEach(s => out.add(s));
    });
    const shown = [...out].join(' / ').slice(0, 280);
    return ` [Facebook hiện: ${shown || 'không có thông báo'}] [Cửa sổ: ${hidden() ? 'đang bị che hoặc khoá màn hình' : wasHidden ? 'có lúc bị che' : 'hiển thị bình thường'}]`;
  }
  const hidden = () => { const h = document.visibilityState === 'hidden'; wasHidden ||= h; return h; };

  /** Đúng tài khoản đã kết nối thì trả về UID. */
  function check(uid) {
    if (/checkpoint/i.test(location.href)) stop('Facebook yêu cầu xác minh tài khoản. Hãy mở Facebook trên Chrome để xử lý.', 'blocked');
    const now = document.cookie.match(/(?:^|; )c_user=(\d+)/)?.[1] || '';
    if (!now || ND.trangKhoa.test(location.pathname)) stop('Facebook chưa đăng nhập trên Chrome này. Hãy đăng nhập Facebook rồi thử lại.', 'logged_out');
    if (uid && uid !== now) stop('Chrome đang đăng nhập một Facebook khác với tài khoản đã kết nối.', 'logged_out');
    return now;
  }
  const ready = async () => !!await until(opener, 15000);

  async function type(el, text) {
    el.focus();
    const ok = () => flat(el.innerText).includes(flat(text));
    const dt = new DataTransfer(); dt.setData('text/plain', text);
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
    if (await until(ok, 3000)) return;
    if (flat(el.innerText)) stop('Nội dung nhập vào ô viết bài không khớp, đã dừng trước khi đăng.');
    text.split('\n').forEach((line, i) => { if (i) document.execCommand('insertLineBreak'); if (line) document.execCommand('insertText', false, line); });
    if (!await until(ok, 3000)) stop('Nội dung nhập vào ô viết bài không khớp, đã dừng trước khi đăng.');
  }
  async function attach(dialog, images) {
    const find = () => dialog.querySelector('input[type=file]');
    if (!find()) button(ND.nutAnh, dialog)[0]?.click();
    const input = await until(find, 10000);
    if (!input) stop('Không thấy chỗ thêm ảnh trong ô viết bài.');
    const dt = new DataTransfer();
    images.forEach((b64, i) => dt.items.add(new File([Uint8Array.from(atob(b64), c => c.charCodeAt(0))], (i + 1) + '.jpg', { type: 'image/jpeg' })));
    input.files = dt.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    await sleep(2000 + images.length * 1000);
    if (!await until(() => ![...dialog.querySelectorAll('[role=progressbar]')].some(seen), 120000)) stop('Ảnh tải lên Facebook quá lâu.');
  }
  async function post(text, images) {
    text = text.replace(/\r/g, '');
    const open = await until(opener, 15000);
    if (!open && button(/^(tham gia nhóm|join group)$/i).length) stop('Tài khoản chưa là thành viên nhóm này, chưa đăng.');
    if (!open) stop('Không thấy ô viết bài, chưa đăng. Có thể nhóm không cho đăng hoặc Facebook đổi giao diện.' + detail());
    open.click();
    const el = await until(box, 20000);
    if (!el) stop('Facebook không mở ô viết bài, chưa đăng.' + detail());
    const dialog = el.closest('[role=dialog]');
    await sleep(800);
    await type(el, text);
    if (images.length) await attach(dialog, images);
    const send = await until(() => button(ND.nutDang, dialog).filter(b => b.getAttribute('aria-disabled') !== 'true' && !b.disabled).pop(), 60000);
    if (!send) stop('Nút Đăng không sáng lên sau 60 giây, chưa đăng.' + detail(text));
    if (!flat(el.innerText).includes(flat(text))) stop('Nội dung nhập vào ô viết bài không khớp, đã dừng trước khi đăng.');
    send.click();
    // Từ đây không được bấm lại, để tránh đăng trùng. Lần thử lại ở cuối lượt phải qua look() trước.
    const blocked = () => { if (ND.biChan.test(notices(text))) stop('Facebook đang hạn chế tài khoản này đăng bài.', 'blocked'); };
    const closed = await until(() => { hidden(); blocked(); return !dialog.isConnected || !seen(dialog); }, 90000);
    if (!closed) stop('Đã bấm Đăng nhưng Facebook không xác nhận. Hãy kiểm tra lại trong nhóm.' + detail(text));
    await sleep(3000);
    blocked();
    return ND.choDuyet.test(document.body.innerText) ? 'pending' : 'success';
  }
  /** Tìm bài của mình trong trang đang mở, so theo chữ và số ở đầu bài. co: thấy; khong: trang mở được mà không có; khongro: không xác định được. */
  async function look(text) {
    const norm = s => s.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ''), key = norm(text).slice(0, 60), main = () => document.querySelector('[role=main]');
    if (key.length < 20 || !await until(() => main() && norm(main().innerText), 15000)) return 'khongro';
    for (let i = 0; i < 5; i++) { await sleep(1500); if (norm(document.body.innerText).includes(key)) return 'co'; scrollTo(0, document.body.scrollHeight); }
    return 'khong';
  }
  async function scan() {
    const found = new Map(), skip = ['joins', 'feed', 'discover', 'create', 'search', 'notifications'];
    for (let still = 0, i = 0; still < 4 && i < 80; i++) {
      await sleep(1500);
      const n = found.size;
      document.querySelectorAll('a[href*="/groups/"]').forEach(a => {
        const m = a.href.match(/\/groups\/([\w.-]+)\/?(?:\?.*)?$/), t = (a.innerText || '').trim().split('\n')[0];
        if (m && t && !skip.includes(m[1]) && !/^(xem nhóm|view group|truy cập)/i.test(t) && !found.has(m[1])) found.set(m[1], { id: m[1], name: t });
      });
      still = found.size === n ? still + 1 : 0;
      scrollTo(0, document.body.scrollHeight);
    }
    return [...found.values()];
  }
  return { check, ready, post, look, scan, hidden };
})();
