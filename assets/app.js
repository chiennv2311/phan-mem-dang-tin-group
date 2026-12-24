'use strict';
(() => {
  const CFG = window.MHA_CONFIG, KEY = 'mha_session';
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const app = $('#app'), modal = $('#modal');
  const PAGES = { post: 'Đăng bài', tpl: 'Tin đăng', rep: 'Báo cáo', group: 'Nhóm', acc: 'Tài khoản FB', cal: 'Lịch đăng', user: 'Người dùng', set: 'Cài đặt', guide: 'Hướng dẫn' };
  const MAINS = ['post', 'tpl', 'rep'];
  const RANGES = { today: 'Hôm nay', yesterday: 'Hôm qua', week: 'Tuần này', lastWeek: 'Tuần trước', month: 'Tháng này', lastMonth: 'Tháng trước', '3months': 'Trong vòng 3 tháng', year: 'Năm nay', lastYear: 'Năm trước' };
  const DAYS = ['', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
  const REST = [30, 60, 120, 240].map(n => [n, n + ' phút']);
  const TIMES = Array.from({ length: 10 }, (_, i) => [i + 1, i + 1 + ' lần']);
  const on = v => String(v) === 'true', opts = (l, v) => l.map(([k, t]) => `<option value="${k}" ${String(k) === String(v) ? 'selected' : ''}>${t}</option>`).join('');
  const POST = { success: ['Đã đăng', ''], pending: ['Chờ duyệt', 'wait'], failed: ['Thất bại', 'bad'] };
  const ACC = { active: ['Đang đăng nhập', ''], logging_in: ['Chờ đăng nhập trên máy tính', 'wait'], logged_out: ['Đã đăng xuất', 'bad'], blocked: ['Bị Facebook hạn chế', 'bad'] };
  const LIST = { TaiKhoanFB: () => D.status.accounts, Nhom: () => D.groups, TinMau: () => D.templates };
  const GUIDE = window.MHA_GUIDE;
  let guideId = '', D = null, page = 'post', tplId = null, draft = null, filter = '', range = 'today', timer = 0, token = localStorage.getItem(KEY);

  /* ---- Kết nối ---- */
  async function api(action, data = {}) {
    let j;
    try {
      const r = await fetch(CFG.API_URL, { method: 'POST', body: JSON.stringify({ ...data, action, token }) });
      j = await r.json();
    } catch { throw new Error('Không kết nối được máy chủ. Hãy kiểm tra mạng rồi thử lại.'); }
    if (j.auth) { signOut(j.error); throw new Error(j.error); }
    if (!j.ok) throw new Error(j.error);
    return j.data;
  }
  let toastTimer;
  function toast(m) { $('#toast').textContent = m; clearTimeout(toastTimer); toastTimer = setTimeout(() => { $('#toast').textContent = ''; }, 5000); }
  /** Hiện vòng quay trong lúc fn chạy. Việc xong trong 0,2 giây thì không hiện để khỏi chớp màn hình. */
  let busyN = 0, busyTimer;
  async function busy(fn) {
    if (!busyN++) busyTimer = setTimeout(() => { $('#busy').hidden = false; }, 200);
    try { return await fn(); } finally { if (!--busyN) { clearTimeout(busyTimer); $('#busy').hidden = true; } }
  }
  /** Chạy một thao tác: khoá nút, hiện vòng quay, báo lỗi. */
  async function act(btn, fn, done) {
    if (btn) btn.disabled = true;
    try { await busy(fn); if (done) toast(done); return true; } catch (e) { toast(e.message); return false; } finally { if (btn?.isConnected) btn.disabled = false; }
  }
  /** Apps Script bản cũ chưa có bước duyệt: vẫn chạy như trước và nhắc cập nhật. */
  async function load() { const d = await api('bootstrap'); d.old = !d.drafts; d.drafts ||= []; return d; }
  async function reload() { await flush(); D = await load(); render(); } // lưu lựa chọn vừa bấm trước, kẻo bị dữ liệu cũ đè mất
  function signOut(msg = '') { token = null; D = null; localStorage.removeItem(KEY); clearTimeout(timer); modal.close(); login(msg); }

  /* ---- Đăng nhập ---- */
  function login(msg = '') {
    app.innerHTML = `<section class="login"><img src="assets/icon.svg" alt=""><h1>Mai Home Auto</h1>
      <p>Xin chào! Đăng nhập để bắt đầu.</p>
      <form id="pwform"><label class="f">Tên đăng nhập<input name="username" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="100" required></label>
      <label class="f">Mật khẩu<input name="password" type="password" autocomplete="current-password" maxlength="200" required></label><button class="main">Đăng nhập</button></form>
      <p class="or">hoặc dùng Gmail đã được cấp quyền</p><div id="g"></div><p class="err" role="alert">${esc(msg)}</p></section>`;
    if (!CFG.API_URL) { $('.err').textContent = 'Phần mềm chưa được nối với máy chủ dữ liệu. Hãy điền API_URL trong file config.js.'; return; }
    const show = () => {
      google.accounts.id.initialize({ client_id: CFG.CLIENT_ID, callback: onGoogle });
      if ($('#g')) google.accounts.id.renderButton($('#g'), { theme: 'filled_blue', size: 'large', text: 'signin_with', locale: 'vi' });
    };
    if (window.google?.accounts) return show();
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client'; s.onload = show;
    s.onerror = () => { if ($('.err')) $('.err').textContent = 'Không tải được nút đăng nhập Google. Hãy kiểm tra mạng rồi tải lại trang.'; };
    document.head.append(s);
  }
  const onGoogle = r => enter('login', { idToken: r.credential });
  async function enter(action, data) {
    const b = $('#pwform button'); b.disabled = true;
    $('.err').textContent = 'Đang đăng nhập...';
    try {
      token = (await api(action, data)).token;
      localStorage.setItem(KEY, token);
      await open();
    } catch (e) {
      if ($('.err')) $('.err').textContent = action === 'loginUser' && e.message === 'Thao tác không hợp lệ.' ? 'Đăng nhập bằng mật khẩu chưa được bật: Apps Script cần cập nhật bản mới.' : e.message;
      b.disabled = false;
    }
  }
  async function open() {
    app.innerHTML = '<p class="boot">Đang tải dữ liệu...</p>';
    try { D = await load(); } catch (e) {
      if (token) { app.innerHTML = `<div class="boot"><p>${esc(e.message)}</p><br><button class="main" id="again">Thử lại</button></div>`; $('#again').onclick = open; }
      return;
    }
    if (hasExt()) extId = await ext('info', {}, 3000).then(i => i.id, () => null);
    shell(); render(); tick();
  }
  function shell() {
    app.innerHTML = `<div class="shell"><header><img src="assets/icon.svg" alt=""><h1>Mai Home Auto</h1><span class="who">${esc(D.me)}</span><button data-do="logout">Đăng xuất</button></header>
      <nav aria-label="Menu chính">${Object.entries(PAGES).map(([k, v]) => `<button data-page="${k}" class="${MAINS.includes(k) ? '' : 'extra'}">${v}</button>`).join('')}<button class="more" data-do="more">Thêm</button></nav><main></main></div>`;
  }
  /** Cập nhật trạng thái định kỳ; chỉ vẽ lại phần thay đổi. */
  /** Nhận trạng thái mới từ máy chủ nhưng giữ lựa chọn tài khoản vừa bấm mà chưa kịp lưu. */
  function setStatus(s) {
    if (dirty.has('TaiKhoanFB')) s.accounts.forEach(a => { const o = D.status.accounts.find(x => x.id === a.id); if (o) a.selected = o.selected; });
    D.status = s;
  }
  function tick() {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      if (!document.hidden && D) {
        try {
          const s = await api('status');
          if (!D) return;
          const before = JSON.stringify(D.status.accounts);
          setStatus(s);
          if (page === 'post') { live(); if (before !== JSON.stringify(s.accounts)) { fill('#accs', pickList('TaiKhoanFB')); showGroups(); } }
          if (page === 'acc' && before !== JSON.stringify(s.accounts)) { D.groups = (await api('bootstrap')).groups; render(); }
        } catch { /* lần sau thử lại */ }
      }
      if (D) tick();
    }, D?.status.status === 'running' ? 8000 : 15000);
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && D) { api('status').then(s => { if (D) { setStatus(s); if (page === 'post') { live(); fill('#accs', pickList('TaiKhoanFB')); showGroups(); } } }).catch(() => {}); } });

  /* ---- Lựa chọn (tự lưu) ---- */
  const dirty = new Map();
  let saving = Promise.resolve();
  function markDirty(tab) { clearTimeout(dirty.get(tab)); dirty.set(tab, setTimeout(() => flush().catch(e => toast(e.message)), 900)); }
  function flush() {
    const tabs = [...dirty.keys()];
    tabs.forEach(t => { clearTimeout(dirty.get(t)); });
    saving = saving.catch(() => {}).then(async () => {
      for (const t of tabs) { await api('select', { tab: t, on: (t === 'Nhom' ? picked() : LIST[t]().filter(x => x.selected)).map(x => x.id) }); dirty.delete(t); }
    });
    return saving;
  }
  const pickList = (tab, only = () => true) => LIST[tab]().filter(only).map(x => {
    const sub = tab === 'TaiKhoanFB' ? tag(ACC[x.status]) : tab === 'TinMau' ? `<span class="hint">${x.images.length} ảnh</span>` : '';
    return `<label class="item"><input type="checkbox" data-tab="${tab}" value="${esc(x.id)}" ${x.selected ? 'checked' : ''}><span class="t"><span>${esc(x.name)}</span>${sub}</span></label>`;
  }).join('') || `<p class="empty">${{ TaiKhoanFB: 'Chưa có tài khoản nào. Thêm trong mục Tài khoản FB.', TinMau: 'Chưa có tin nào. Soạn trong mục Tin đăng.', Nhom: !D.status.accounts.some(a => a.selected) ? 'Hãy tích chọn tài khoản để hiện nhóm của tài khoản đó.' : filter ? 'Không có nhóm khớp.' : D.groups.length ? 'Tài khoản đang chọn chưa có nhóm nào. Bấm Quét nhóm trong mục Nhóm.' : 'Chưa có nhóm nào. Thêm trong mục Nhóm.' }[tab]}</p>`;
  const when = t => t.slice(0, 16).replace(/(\d+)-(\d+)-(\d+) (.*)/, '$4 ngày $3/$2/$1');
  const tag = ([t, c] = ['', '']) => `<span class="tag ${c}">${esc(t)}</span>`;
  const fill = (s, h) => { const e = $(s); if (e) e.innerHTML = h; };
  // Trang Đăng bài chỉ hiện, đếm và lưu nhóm của các tài khoản đang được tích.
  const ofPicked = g => D.status.accounts.some(a => a.selected && (g.accounts === '*' || g.accounts.split(',').includes(a.id)));
  const picked = () => D.groups.filter(g => g.selected && ofPicked(g));
  const match = g => ofPicked(g) && g.name.toLowerCase().includes(filter.toLowerCase());
  const count = () => `${picked().length}/${D.groups.filter(ofPicked).length}`;
  const showGroups = () => { fill('#groups', pickList('Nhom', match)); fill('#gc', count()); };
  const row = r => `<div class="item"><span class="t"><a href="${esc(r.groupUrl)}" target="_blank" rel="noopener">${esc(r.groupName)}</a><span class="hint">${esc(when(r.time))} · ${esc(r.accountName || '-')} · ${esc(r.templateName || '-')}</span>${r.error ? `<span>${esc(r.error)}</span>` : ''}</span>${tag(POST[r.status])}${r.content ? `<button class="link" data-do="view" data-id="${esc(r.id)}">Xem</button>` : ''}</div>`;

  /** Lựa chọn lặp lại sẽ áp dụng cho các bài đang xem, dạng "phút nghỉ|số lần"; rỗng là không lặp. */
  const waiting = () => D.drafts.length && D.drafts.every(d => d.status === 'approved');
  const repeatOf = () => waiting() ? D.drafts[0].repeat || '' : on(D.settings.repeat) ? D.settings.repeatRest + '|' + D.settings.repeatTimes : '';
  const repeatText = () => { const [r, n] = repeatOf().split('|'); return r ? `<p class="note"><b>Đang bật lặp lại:</b> sau mỗi lượt, nghỉ ${esc(r)} phút rồi đăng lại đúng các bài này, thêm ${esc(n)} lần. Đổi trong mục Cài đặt.</p>` : ''; };

  /* ---- Các trang ---- */
  const VIEW = {
    post: () => `<div class="page p-post"><section class="card ctrl" id="ctrl"></section>
      <div class="side"><section class="card"><h2>Tài khoản</h2><div class="scroll" id="accs">${pickList('TaiKhoanFB')}</div></section>
      <section class="card"><div class="head"><h2>Tin đăng</h2><button class="link" data-do="allTpl">Chọn tất cả</button><button class="link" data-do="noneTpl">Bỏ chọn</button></div><p class="hint">Mỗi nhóm nhận ngẫu nhiên một trong các tin đã chọn.</p><div class="scroll" id="tpls">${pickList('TinMau')}</div></section></div>
      <section class="card"><div class="head"><h2>Nhóm <span id="gc">${count()}</span></h2><button class="link" data-do="all">Chọn tất cả</button><button class="link" data-do="none">Bỏ chọn</button></div>
        <input type="search" id="find" placeholder="Tìm nhóm" aria-label="Tìm nhóm" value="${esc(filter)}"><div class="scroll" id="groups">${pickList('Nhom', match)}</div></section>
      <section class="card recent"><h2>Vừa đăng</h2><div class="scroll" id="recent"></div></section></div>`,

    review: () => {
      const l = D.drafts, done = l.filter(d => d.status !== 'writing').length, wait = l.length && l.every(d => d.status === 'approved');
      return `<div class="page p-review"><section class="card"><div class="head"><h2>${wait ? 'Đã duyệt, chờ lịch' : 'Duyệt bài trước khi đăng'} (${l.length})</h2><button data-do="discard">Huỷ tất cả</button>${done < l.length ? '<button data-do="approveNow">Đăng luôn không chờ duyệt</button>' : ''}<button data-do="approveWait" ${done < l.length || !l.length || wait ? 'disabled' : ''}>Duyệt, chờ lịch</button><button class="main" data-do="approve" ${done < l.length || !l.length ? 'disabled' : ''}>Duyệt ${l.length} bài và đăng</button></div>
        <p id="prog">${done < l.length ? `AI đang viết ${done}/${l.length} bài...` : 'Phần mềm chỉ đăng đúng nội dung và đúng nhóm hiển thị dưới đây. Có thể sửa hoặc bỏ từng bài.'}</p>${repeatText()}
        <div class="scroll drafts">${l.map(draftCard).join('') || '<p class="empty">Không còn bài nào.</p>'}</div></section></div>`;
    },

    tpl: () => {
      const t = D.templates.find(x => x.id === tplId) || (tplId === 'new' ? null : D.templates[0]);
      tplId = t ? t.id : 'new';
      const v = draft || t || { name: '', content: '' };
      return `<div class="page p-tpl"><section class="card"><h2>Tin đăng (${D.templates.length})</h2><div class="scroll">${D.templates.map(x => `<button class="pick" data-tpl="${esc(x.id)}" aria-current="${x.id === tplId}">${esc(x.name)}</button>`).join('')}</div>
        <button class="pick add" data-tpl="new" aria-current="${tplId === 'new'}">+ Thêm tin</button></section>
        <section class="card"><form class="edit" id="tplform"><label class="f">Tên tin<input name="name" maxlength="100" required value="${esc(v.name)}"></label>
        <label class="f body">Nội dung <span class="hint">AI viết lại từ bản này và giữ nguyên số liệu. Có thể dùng {ten} và {hotline}.</span><textarea name="content" maxlength="8000" required>${esc(v.content)}</textarea></label>
        ${t ? `<div class="imgs">${t.images.map(i => `<figure><img src="${esc(i.thumb)}" alt="${esc(i.name)}"><button type="button" data-do="delimg" data-id="${esc(i.id)}" aria-label="Xoá ảnh ${esc(i.name)}">✕</button></figure>`).join('') || '<span>Chưa có ảnh.</span>'}</div>` : '<p>Lưu tin trước, sau đó thêm ảnh.</p>'}
        <div class="foot">${t ? `<button type="button" data-do="deltpl">Xoá tin</button><button type="button" data-do="pickimg" ${t.images.length >= 10 ? 'disabled' : ''}>Thêm ảnh (${t.images.length}/10)</button><button type="button" data-do="preview">Thử AI viết lại</button><input type="file" id="files" accept="image/*" multiple hidden>` : ''}<button class="main">Lưu tin</button></div></form></section></div>`;
    },

    rep: () => `<div class="page p-rep"><section class="card top"><select id="range" aria-label="Thời gian">${Object.entries(RANGES).map(([k, v]) => `<option value="${k}" ${k === range ? 'selected' : ''}>${v}</option>`).join('')}</select><div id="sum" class="head">Đang tải...</div></section>
      <section class="card"><h2>Theo tài khoản</h2><div class="scroll" id="byacc"></div></section><section class="card"><h2>Theo tin đăng</h2><div class="scroll" id="bytpl"></div></section>
      <section class="card"><div class="head"><h2>Chi tiết</h2><a href="${esc(D.sheetUrl)}" target="_blank" rel="noopener">Mở Google Sheet</a></div><div class="scroll" id="replist"></div></section></div>`,

    group: () => `<div class="page p-two"><section class="card"><div class="head"><h2>Danh sách nhóm (${D.groups.length})</h2><button data-do="delgroups">Xoá nhóm đã đánh dấu</button></div>
      <div class="scroll">${D.groups.map(g => `<label class="item"><input type="checkbox" class="mark" value="${esc(g.id)}"><span class="t"><span>${esc(g.name)}</span><span class="hint">${esc(members(g))}</span></span><a href="${esc(g.url)}" target="_blank" rel="noopener">Mở</a></label>`).join('') || '<p class="empty">Chưa có nhóm nào.</p>'}</div></section>
      <section class="card"><h2>Thêm nhóm</h2><form class="form" id="groupform"><label class="f">Dán link nhóm, mỗi dòng một nhóm<textarea name="text" rows="7" required placeholder="Nhà đất Hà Nội https://www.facebook.com/groups/..."></textarea></label>
      <label class="f">Tài khoản là thành viên<select name="accountId"><option value="">Tất cả tài khoản</option>${D.status.accounts.map(a => `<option value="${esc(a.id)}">${esc(a.name)}</option>`).join('')}</select></label><div class="foot"><button class="main">Thêm nhóm</button></div></form>
      <h2>Quét nhóm đã tham gia</h2><div>${D.status.accounts.map(a => `<div class="item"><span class="t"><span>${esc(a.name)}</span><span class="hint">${esc(a.command === 'scan' ? 'Đang quét trên máy tính...' : a.note)}</span></span><button data-do="cmd" data-cmd="scan" data-id="${esc(a.id)}" ${a.status !== 'active' || a.command ? 'disabled' : ''}>Quét nhóm</button></div>`).join('') || '<p class="empty">Hãy thêm tài khoản Facebook trước.</p>'}</div></section></div>`,

    acc: () => `<div class="page p-two"><section class="card"><h2>Tài khoản Facebook ${D.status.accounts.length}/10</h2><div class="scroll">${D.status.accounts.map(a => `<div class="item" style="flex-wrap:wrap"><span class="t"><b>${esc(a.name)}</b>${tag(ACC[a.status])}<span class="hint">${esc({ login: 'Cửa sổ Facebook sẽ mở trên máy tính.', scan: 'Đang quét nhóm...', logout: 'Đang đăng xuất...', delete: 'Đang xoá khỏi máy tính...' }[a.command] || a.note)}</span>${a.host === 'ext' ? `<span class="hint">${a.online ? 'Chạy bằng Chrome, đang kết nối' : 'Chrome chưa mở, chưa đăng được'}</span>` : ''}</span>
      <span>${a.host === 'ext' ? (a.status === 'active' ? '' : cmd(a, 'login', 'Kiểm tra lại')) + ' ' + cmd(a, 'delete', 'Ngắt kết nối') : a.status === 'active' ? cmd(a, 'logout', 'Đăng xuất') + ' ' + cmd(a, 'delete', 'Xoá') : cmd(a, 'login', 'Đăng nhập') + ' ' + cmd(a, 'delete', 'Xoá')}</span></div>`).join('') || '<p class="empty">Chưa có tài khoản nào.</p>'}</div></section>
      <section class="card"><div class="scroll form"><h2>Dùng Facebook đang mở trên Chrome này</h2>${browserBox()}
      <details><summary>Cách khác: đăng nhập trong cửa sổ riêng</summary><form class="form" id="accform" style="margin-top:10px"><label class="f">Tên gợi nhớ<input name="name" maxlength="60" required></label><p>Cửa sổ Facebook mở trên máy tính chạy phần mềm. Hãy đăng nhập tại đó trong 10 phút. Phần mềm không lưu mật khẩu.</p><div class="foot"><button ${full()}>Mở cửa sổ đăng nhập</button></div></form></details></div></section></div>`,

    cal: () => `<div class="page p-two"><section class="card"><h2>Lịch đăng</h2><div class="scroll">${D.schedules.map(l => `<div class="item"><input type="checkbox" data-sched="${esc(l.id)}" aria-label="Bật lịch ${esc(l.name)}" ${l.enabled ? 'checked' : ''}><span class="t"><b>${esc(l.time)} · ${esc(l.name)}</b><span class="hint">${esc(l.date ? 'Một lần, ngày ' + l.date.split('-').reverse().join('/') : l.days.split(',').length === 7 ? 'Hằng ngày' : l.days.split(',').map(d => DAYS[d]).join(', '))} · ${esc(l.owner)}</span></span><button class="link" data-do="delsched" data-id="${esc(l.id)}">Xoá</button></div>`).join('') || '<p class="empty">Chưa có lịch nào.</p>'}</div></section>
      <section class="card"><h2>Thêm lịch</h2><form class="form" id="schedform"><div class="cols"><label class="f">Tên lịch<input name="name" maxlength="80" required value="Đăng buổi sáng"></label><label class="f">Giờ đăng<input type="time" name="time" required value="08:30"></label></div>
      <div><b>Lặp lại vào</b><div class="days" style="margin-top:6px">${DAYS.slice(1).map((d, i) => `<label><input type="checkbox" name="days" value="${i + 1}" checked>${d}</label>`).join('')}</div></div>
      <label class="f">Hoặc chạy một lần vào ngày <span class="hint">(bỏ chọn hết các thứ ở trên)</span><input type="date" name="date"></label><p>Đến giờ, phần mềm đăng các bài anh/chị đã bấm <b>Duyệt, chờ lịch</b>. Mỗi lượt duyệt dùng cho một lần chạy. Chưa duyệt thì phần mềm gửi email nhắc và không đăng bằng tiện ích Chrome.</p><div class="foot"><button class="main">Lưu lịch</button></div></form></section></div>`,

    user: () => `<div class="page p-two"><section class="card"><h2>Người dùng (${D.users.length})</h2><div class="scroll">${D.users.map(u => `<div class="item"><span class="t"><b>${esc(u.email)}</b><span class="hint">${u.hasPw ? 'Tên đăng nhập: ' + esc(u.username) + ' · ' : ''}${esc(u.name)} ${u.lastLogin ? '· Đăng nhập ' + esc(when(u.lastLogin)) : '· Chưa đăng nhập'}</span></span>${u.email === D.me ? tag(['Đang dùng', '']) : `<button class="link" data-do="deluser" data-id="${esc(u.email)}">Xoá</button>`}</div>`).join('')}</div></section>
      <section class="card"><h2>Cấp quyền cho Gmail mới</h2><form class="form" id="userform"><label class="f">Email<input type="email" name="email" required></label><label class="f">Tên<input name="name" maxlength="80"></label><p>Mọi người dùng đều có quyền quản trị.</p><div class="foot"><button class="main">Thêm người dùng</button></div></form></section></div>`,

    guide: () => { const g = GUIDE.find(x => x[0] === guideId) || GUIDE[0]; return `<div class="page p-guide"><section class="card"><h2>Hướng dẫn</h2><div class="scroll">${GUIDE.map(x => `<button class="pick" data-guide="${x[0]}" aria-current="${x === g}">${x[1]}</button>`).join('')}</div></section>
      <section class="card guide" id="guide"><div class="head"><h2>${g[1]}</h2><button data-page="${g[2]}">Mở mục ${PAGES[g[2]]}</button></div><div class="scroll">${g[3]}</div></section></div>`; },

    set: () => { const s = D.settings; return `<form class="page p-two" id="setform"><section class="card"><h2>Thông tin đăng bài</h2><div class="scroll form"><div class="cols"><label class="f">Tên liên hệ<input name="contactName" value="${esc(s.contactName)}"></label><label class="f">Số hotline<input name="hotline" type="tel" value="${esc(s.hotline)}"></label></div>
      <label class="f">Khoảng cách giữa hai nhóm (giây, tối thiểu 30)<input name="delaySec" type="number" min="30" max="3600" required value="${esc(s.delaySec)}"></label>${s.maxPerDay ? `<label class="f">Số bài đăng tối đa trong 1 ngày<input name="maxPerDay" type="number" min="1" max="300" required value="${esc(s.maxPerDay)}"></label><p class="hint">Tối đa 300, cộng tất cả nick Facebook. Đủ số này thì phần mềm dừng, kể cả đang bật lặp lại.</p>` : ''}<label class="f">Email nhận báo lỗi<input name="alertEmail" type="email" required value="${esc(s.alertEmail)}"></label>
      ${s.repeatRest ? `<fieldset class="rep"><label class="tick"><input type="checkbox" name="repeat" value="true" ${on(s.repeat) ? 'checked' : ''}>Cho phép lặp lại quá trình đăng trên các nhóm đã chọn</label>
      <div class="cols"><label class="f">Thời gian nghỉ trước khi chạy lại<select name="repeatRest" ${on(s.repeat) ? '' : 'disabled'}>${opts(REST, s.repeatRest)}</select></label><label class="f">Số lần lặp lại<select name="repeatTimes" ${on(s.repeat) ? '' : 'disabled'}>${opts(TIMES, s.repeatTimes)}</select></label></div>
      <p class="hint">Chưa tính lượt đăng đầu. Áp dụng cho các bài duyệt sau khi lưu; mỗi lượt đăng lại đúng nội dung đã duyệt. Đăng trùng quá dày dễ bị Facebook hạn chế.</p></fieldset>` : ''}
      </div></section>
      <section class="card"><h2>AI viết nội dung</h2><div class="scroll form"><label class="f">Gemini API key<input name="apiKey" type="password" autocomplete="off" placeholder="${s.hasKey ? 'Đã lưu. Chỉ nhập khi muốn đổi' : 'Chưa có'}"></label><label class="f">Model<input name="model" value="${esc(s.model)}"></label>
      <label class="f">Phong cách viết<textarea name="aiStyle" rows="3" placeholder="Ví dụ: ngắn gọn, thân thiện">${esc(s.aiStyle)}</textarea></label></div><div class="foot"><button class="main">Lưu cài đặt</button></div></section></form>`; },
  };
  const draftCard = d => {
    const t = D.templates.find(x => x.id === d.templateId);
    return `<article class="draft" data-draft="${esc(d.id)}"><div class="head"><a href="${esc(d.groupUrl)}" target="_blank" rel="noopener">${esc(d.groupName)}</a><button class="link" data-do="dropDraft" data-id="${esc(d.id)}">Bỏ bài này</button></div><p class="hint">${esc(d.accountName)} · ${esc(d.templateName)}${d.note ? ' · ' + esc(d.note) : ''}</p>
      <textarea rows="7" maxlength="8000" aria-label="Nội dung đăng nhóm ${esc(d.groupName)}" ${d.status === 'writing' ? 'disabled' : ''}>${esc(d.status === 'writing' ? 'AI đang viết...' : d.content)}</textarea>${t?.images.length ? `<div class="imgs">${t.images.map(i => `<img src="${esc(i.thumb)}" alt="${esc(i.name)}">`).join('')}</div>` : ''}</article>`;
  };
  /** Viết lần lượt, 3 bài một lúc; bài nào xong hiện ngay bài đó. */
  async function writeDrafts() {
    const l = D.drafts, todo = l.filter(d => d.status === 'writing');
    const one = async () => {
      for (let d; (d = todo.shift());) {
        if (!D || D.drafts !== l) return;
        try { Object.assign(d, await api('draftWrite', { id: d.id })); } catch (e) { if (D?.drafts === l) toast(e.message); return; }
        if (page !== 'review' || !D || D.drafts !== l) continue;
        const el = $(`[data-draft="${d.id}"]`); if (el) el.outerHTML = draftCard(d);
        const n = l.filter(x => x.status !== 'writing').length;
        if (n < l.length) fill('#prog', `AI đang viết ${n}/${l.length} bài...`); else render();
      }
    };
    await Promise.all([one(), one(), one()]);
  }
  async function approve(b, wait, now = false) {
    const l = D.drafts;
    if (now) D.drafts = [...l]; // dừng việc viết nháp trên trang; máy chủ viết tiếp trong lúc đăng
    const ok = await act(b, async () => {
      await api('draftApprove', { wait, now, repeat: repeatOf(), items: l.map(d => ({ id: d.id, content: d.content, writing: d.status === 'writing' })) });
      await reload(); await go('post');
    }, wait ? 'Đã duyệt. Bài sẽ đăng vào lịch gần nhất của anh/chị.' : 'Đã bắt đầu. Giữ máy tính và Chrome luôn mở.');
    if (!ok && now && page === 'review') writeDrafts();
  }
  const cmd = (a, c, t) => `<button data-do="cmd" data-cmd="${c}" data-id="${esc(a.id)}" ${a.command && !(a.command === 'login' && c === 'delete') ? 'disabled' : ''}>${t}</button>`;
  const full = () => D.status.accounts.length >= 10 ? 'disabled' : '';
  /* Tiện ích Chrome: trao đổi qua cầu nối cau-noi.js mà tiện ích gắn vào trang này. */
  const EXT_VERSION = '1.3.0'; // phải trùng extension/manifest.json
  let extId = null;
  const hasExt = () => !!document.documentElement.dataset.mhaExt;
  function ext(type, data = {}, ms = 60000) {
    return new Promise((ok, no) => {
      const n = crypto.randomUUID(), end = setTimeout(() => { removeEventListener('message', on); no(new Error('Tiện ích Chrome không trả lời. Hãy tải lại trang.')); }, ms);
      const on = e => { if (e.source !== window || e.data?.mhaReply !== n) return; clearTimeout(end); removeEventListener('message', on); e.data.error ? no(new Error(e.data.error)) : ok(e.data.data); };
      addEventListener('message', on);
      postMessage({ mha: n, type, data }, location.origin);
    });
  }
  function browserBox() {
    if (!hasExt() && CFG.STORE_URL) return `<ol class="steps"><li><a href="${esc(CFG.STORE_URL)}" target="_blank" rel="noopener">Cài tiện ích từ Chrome Web Store</a>.</li><li>Tải lại trang này.</li></ol><p>Chỉ làm trên Chrome máy tính đang đăng nhập Facebook. Tiện ích tự cập nhật.</p>`;
    if (!hasExt()) return `<ol class="steps"><li><a href="tien-ich.zip" download>Tải tiện ích</a> và giải nén vào thư mục cố định.</li><li>Mở <b>chrome://extensions</b>, bật <b>Chế độ dành cho nhà phát triển</b>.</li><li>Bấm <b>Tải tiện ích đã giải nén</b>, chọn thư mục vừa giải nén.</li><li>Tải lại trang này.</li></ol><p>Chỉ làm trên Chrome máy tính đang đăng nhập Facebook.</p>`;
    const el = document.documentElement.dataset, old = !el.mhaStore && el.mhaExt !== EXT_VERSION ? `<p><b>Tiện ích có bản mới ${EXT_VERSION}.</b></p><ol class="steps"><li><a href="tien-ich.zip" download>Tải bản mới</a>, giải nén và chép đè vào đúng thư mục tiện ích cũ.</li><li>Mở <b>chrome://extensions</b>, bấm nút tải lại (mũi tên tròn) ở ô Mai Home Auto.</li><li>Tải lại trang này.</li></ol>` : '';
    const a = D.status.accounts.find(x => x.id === extId);
    if (a) return old + `<p>Chrome này đã kết nối với <b>${esc(a.name)}</b>.</p><p>Muốn thêm Facebook khác: tạo hồ sơ Chrome mới, đăng nhập Facebook đó và cài tiện ích tương tự.</p>`;
    return old + `<form class="form" id="extform"><label class="f">Tên gợi nhớ<input name="name" maxlength="60" required placeholder="Ví dụ: Facebook Mai"></label><p>Giữ Chrome mở khi đăng bài. Mỗi bài sẽ mở một cửa sổ nhỏ rồi tự đóng.</p><p>Tiện ích đọc mã Facebook (UID), tên các nhóm khi quét, kết quả và thông báo lỗi khi đăng. Không đọc mật khẩu hay tin nhắn. <a href="quyen-rieng-tu.html" target="_blank">Chính sách quyền riêng tư</a></p><div class="foot"><button class="main" ${full()}>Kết nối Facebook này</button></div></form>`;
  }
  const online = () => D.status.workerOnline ? 'Nơi chạy: đang kết nối.' : 'Nơi chạy: chưa kết nối. Hãy bật máy tính và mở Chrome.';
  const members = g => g.accounts === '*' ? 'Tất cả tài khoản' : g.accounts.split(',').map(i => D.status.accounts.find(a => a.id === i)?.name).filter(Boolean).join(', ') || 'Chưa gán tài khoản';

  function live() {
    const s = D.status, sum = s.done + s.failed, w = s.total ? Math.round(sum / s.total * 100) : 0;
    const title = { idle: s.total ? 'Đã dừng' : 'Sẵn sàng', running: 'Đang đăng bài', paused: 'Đang tạm dừng' }[s.status];
    const wait = Math.ceil((s.nextAt - Date.now()) / 1000), times = Number((s.repeat || '').split('|')[1]), round = s.repeat ? `Lượt ${s.round}${times ? '/' + (times + 1) : ''}. ` : '';
    const rest = s.status === 'running' && s.restUntil ? `Lượt ${s.round + 1}${times ? '/' + (times + 1) : ''} bắt đầu lúc ${new Date(s.restUntil).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' })}. Giữ Chrome luôn mở.` : '';
    const line = s.status === 'running' ? (s.current ? 'Đang đăng: ' + s.current : wait > 0 ? `Nhóm tiếp theo sau khoảng ${wait} giây` : 'Đang chuẩn bị nhóm tiếp theo') : s.total ? 'Lượt gần nhất: ' + when(s.startedAt) : 'Chọn tài khoản, tin đăng và nhóm rồi bấm Bắt đầu.';
    fill('#ctrl', `<div class="row"><div class="now"><h2>${rest ? 'Đang nghỉ giữa hai lượt' : title}</h2><p>${esc(rest || line)}</p></div><div class="btns">${s.status === 'paused' ? '<button class="main" data-do="resume">Tiếp tục đăng</button>' : `<button class="main" data-do="start" ${s.status !== 'idle' ? 'disabled' : ''}>Bắt đầu đăng bài</button>`}${s.status === 'idle' && !D.old ? '<button data-do="postNow">Đăng ngay không chờ duyệt</button>' : ''}
      <button data-do="pause" ${s.status !== 'running' ? 'disabled' : ''}>Tạm dừng</button><button data-do="stop" ${s.status === 'idle' ? 'disabled' : ''}>Dừng lại</button></div></div>
      <div class="bar" role="progressbar" aria-label="Tiến độ" aria-valuenow="${w}" aria-valuemin="0" aria-valuemax="100"><i style="width:${w}%"></i></div>
      <p>${s.total ? `${round}Đã đăng ${s.done}, thất bại ${s.failed}, còn ${s.left} / ${s.total} nhóm. ${s.retry ? `Có ${s.retry} bài lỗi chờ thử lại cuối lượt. ` : ''}` : ''}${s.today ? `Hôm nay đã đăng ${s.today.used}/${s.today.max} bài. ` : ''}${online()}${D.drafts.length ? ` <button class="link" data-do="review">${D.drafts.every(d => d.status === 'approved') ? `${D.drafts.length} bài đã duyệt, chờ lịch` : `Xem ${D.drafts.length} bài chờ duyệt`}</button>` : ''}</p>`);
    fill('#recent', s.recent.map(row).join('') || '<p class="empty">Chưa có bài nào.</p>');
  }
  let repList = [];
  async function report() {
    const mine = range;
    try {
      const r = await api('report', { range });
      if (page !== 'rep' || mine !== range) return;
      repList = r.list;
      const vn = d => d.split('-').reverse().join('/');
      fill('#sum', `<span class="num"><b>${r.ok}</b>thành công${r.pending ? ` (${r.pending} chờ duyệt)` : ''}</span><span class="num"><b>${r.failed}</b>thất bại</span><span>${vn(r.from)}${r.from === r.to ? '' : ' - ' + vn(r.to)}</span>`);
      const bars = l => { const max = Math.max(1, ...l.map(x => x.ok + x.failed)); return l.length ? '<div class="legend"><span><i></i>Thành công</span><span><i></i>Thất bại</span></div>' + l.map(x => `<div class="stat"><b>${esc(x.name)}</b><br>${x.ok} thành công, ${x.failed} thất bại<div class="bar"><i style="width:${x.ok / max * 100}%"></i><i style="width:${x.failed / max * 100}%"></i></div></div>`).join('') : '<p class="empty">Chưa có dữ liệu.</p>'; };
      fill('#byacc', bars(r.byAccount)); fill('#bytpl', bars(r.byTemplate));
      fill('#replist', r.list.map(row).join('') || '<p class="empty">Không có bài đăng trong thời gian này.</p>');
    } catch (e) { fill('#sum', esc(e.message)); }
  }
  function render() {
    if (!D) return;
    const m = $('main'); if (!m) return;
    m.innerHTML = VIEW[page](); m.scrollTop = 0;
    $$('nav button').forEach(b => (b.dataset.page === page || (b.classList.contains('more') && !MAINS.includes(page))) ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
    if (page === 'post') live();
    if (page === 'rep') busy(report);
  }

  /* ---- Hộp thoại ---- */
  function box(title, body, buttons) {
    modal.innerHTML = `<h2>${esc(title)}</h2>${body}<div class="foot">${buttons.map(([t, main], i) => `<button data-i="${i}" class="${main ? 'main' : ''}">${esc(t)}</button>`).join('')}</div>`;
    modal.showModal();
    return new Promise(ok => {
      modal.onclick = e => { const b = e.target.closest('[data-i]'); if (b) { modal.close(); ok(+b.dataset.i); } const p = e.target.closest('[data-page]'); if (p) { modal.close(); go(p.dataset.page); } };
      modal.onclose = () => ok(-1);
    });
  }
  const ask = async (title, text, yes) => await box(title, `<p style="margin:12px 0">${esc(text)}</p>`, [['Quay lại'], [yes, true]]) === 1;
  async function go(p) {
    if (draft && !await ask('Chưa lưu tin đăng', 'Nội dung vừa sửa sẽ mất nếu rời đi.', 'Bỏ thay đổi')) return false;
    draft = null; page = p; render(); return true;
  }

  /* ---- Ảnh: thu nhỏ ngay trên trình duyệt trước khi tải lên ---- */
  async function shrink(file, max, q) {
    const b = await createImageBitmap(file), k = Math.min(1, max / Math.max(b.width, b.height)), c = document.createElement('canvas');
    c.width = Math.round(b.width * k); c.height = Math.round(b.height * k);
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(b, 0, 0, c.width, c.height); b.close();
    return c.toDataURL('image/jpeg', q);
  }
  async function upload(files) {
    const t = D.templates.find(x => x.id === tplId), list = [...files].slice(0, 10 - t.images.length);
    for (const [i, f] of list.entries()) {
      toast(`Đang tải ảnh ${i + 1}/${list.length}...`);
      let full, thumb;
      try { full = await shrink(f, 1920, .88); thumb = await shrink(f, 200, .6); } catch { toast('Không đọc được ảnh ' + f.name); continue; }
      try { t.images.push(await api('addImage', { templateId: t.id, name: f.name, data: full.split(',')[1], thumb })); } catch (e) { toast(e.message); break; }
      if (page === 'tpl' && tplId === t.id) render();
    }
    if (files.length > list.length) toast('Mỗi tin tối đa 10 ảnh.');
    else if (/^Đang tải/.test($('#toast').textContent)) toast('Đã tải ảnh.');
  }

  /* ---- Nút bấm ---- */
  const DO = {
    allTpl: () => pickTpl(true), noneTpl: () => pickTpl(false),
    logout: async b => { if (await ask('Đăng xuất', 'Bài đang đăng vẫn tiếp tục chạy trên máy tính.', 'Đăng xuất')) { await act(b, () => api('logout')); signOut(); } },
    more: () => box('Mục khác', `<div style="margin:12px 0">${Object.keys(PAGES).filter(k => !MAINS.includes(k)).map(k => `<button class="pick" data-page="${k}">${PAGES[k]}</button>`).join('')}</div>`, [['Đóng']]),
    start: async b => {
      if (D.groups.some(g => g.selected && !ofPicked(g))) markDirty('Nhom'); // bỏ các nhóm chọn từ trước của tài khoản không còn tích
      if (D.drafts.length && !await ask('Soạn lượt mới', `Đang có ${D.drafts.length} bài soạn trước đó. Soạn lại sẽ thay thế các bài này.`, 'Soạn mới')) return;
      if (D.old) return act(b, async () => { await flush(); await api('start'); D.status = await api('status'); live(); tick(); }, 'Đã bắt đầu. Apps Script chưa cập nhật nên chưa có bước duyệt bài.');
      act(b, async () => { await flush(); const r = await api('draftNew'); D.drafts = r.drafts; await go('review'); if (r.skipped) toast(`Bỏ qua ${r.skipped} nhóm chưa có tài khoản tham gia.`); writeDrafts(); });
    },
    postNow: async b => {
      if (!D.now) return toast('Apps Script chưa cập nhật bản mới nhất nên chưa dùng được nút này.');
      const n = picked().length, names = D.templates.filter(t => t.selected).map(t => t.name), repeat = on(D.settings.repeat) ? D.settings.repeatRest + '|' + D.settings.repeatTimes : '', rep = repeat.split('|');
      if (!n || !names.length) return toast(n ? 'Hãy tích chọn ít nhất một tin đăng.' : 'Hãy tích chọn tài khoản và ít nhất một nhóm.');
      if (!await ask('Đăng ngay không chờ duyệt', `Đăng ngay vào ${n} nhóm từ ${names.length > 3 ? names.length + ' tin đã chọn' : 'tin: ' + names.join(', ')}. AI viết từng bài ngay trước lúc đăng, giữ nguyên số liệu, anh/chị sẽ không đọc trước được.${rep[1] ? ` Đăng xong sẽ lặp lại thêm ${rep[1]} lần, mỗi lần nghỉ ${rep[0]} phút.` : ''}${D.drafts.length ? ` ${D.drafts.length} bài soạn trước đó sẽ bị thay thế.` : ''} Hãy chắc chắn tin đăng và danh sách nhóm đã đúng.`, 'Đăng ngay')) return;
      if (D.groups.some(g => g.selected && !ofPicked(g))) markDirty('Nhom');
      act(b, async () => {
        await flush(); const r = await api('draftNew'); D.drafts = r.drafts; live();
        await api('draftApprove', { wait: false, now: true, repeat, items: r.drafts.map(d => ({ id: d.id, content: '', writing: true })) });
        await reload(); await go('post'); toast(`Đã bắt đầu đăng vào ${r.drafts.length} nhóm.${r.skipped ? ` Bỏ qua ${r.skipped} nhóm chưa có tài khoản tham gia.` : ''} Giữ máy tính và Chrome luôn mở.`);
      });
    },
    review: async () => { await go('review'); if (D.drafts.some(d => d.status === 'writing')) writeDrafts(); },
    approveNow: async b => {
      if (!D.now) return toast('Apps Script chưa cập nhật bản mới nhất nên chưa dùng được nút này.');
      const n = D.drafts.length, names = [...new Set(D.drafts.map(d => d.templateName))].join(', ');
      if (await ask('Đăng luôn không chờ duyệt', `Đăng ngay vào ${n} nhóm từ tin: ${names}. AI viết từng bài ngay trước lúc đăng, giữ nguyên số liệu, anh/chị sẽ không đọc trước được. Hãy chắc chắn tin đăng và danh sách nhóm đã đúng.`, 'Đăng luôn')) approve($('[data-do=approveNow]') || b, false, true);
    },
    approve: b => approve(b, false), approveWait: b => approve(b, true),
    dropDraft: b => { const i = D.drafts.findIndex(d => d.id === b.dataset.id), top = $('.drafts').scrollTop; D.drafts.splice(i, 1); render(); $('.drafts').scrollTop = top; },
    discard: async b => { if (await ask('Huỷ các bài đã soạn', 'Chưa có bài nào được đăng.', 'Huỷ tất cả')) act(b, async () => { await api('draftDiscard'); D.drafts = []; await go('post'); }); },
    pause: b => run(b, 'pause', 'Đã tạm dừng. Bài đang đăng dở sẽ hoàn tất.'),
    resume: b => run(b, 'resume', 'Tiếp tục đăng bài.'),
    stop: async b => { if (await ask('Dừng lượt đăng', 'Các nhóm chưa đăng sẽ bị bỏ qua.', 'Dừng lại')) run(b, 'stop', 'Đã dừng.'); },
    all: () => pickAll(true), none: () => pickAll(false),
    view: b => { const r = [...repList, ...D.status.recent].find(x => x.id === b.dataset.id); box(r.groupName, `<pre>${esc(r.content)}</pre>`, [['Đóng']]); },
    pickimg: () => $('#files').click(),
    delimg: async b => { if (await ask('Xoá ảnh', 'Ảnh sẽ bị xoá khỏi tin đăng.', 'Xoá ảnh')) act(b, async () => { await api('deleteImage', { id: b.dataset.id }); const t = D.templates.find(x => x.id === tplId); t.images = t.images.filter(i => i.id !== b.dataset.id); render(); }); },
    deltpl: async b => { if (await ask('Xoá tin đăng', 'Nội dung và ảnh của tin sẽ bị xoá.', 'Xoá tin')) act(b, async () => { await api('deleteTemplate', { id: tplId }); draft = null; tplId = null; await reload(); }, 'Đã xoá tin.'); },
    preview: b => draft ? toast('Hãy lưu tin trước khi thử.') : act(b, async () => { toast('AI đang viết...'); const r = await api('preview', { id: tplId }); toast(''); box(r.ai ? 'Bản AI viết lại' : 'Nội dung gốc', `${r.error ? `<p>${esc(r.error)}</p>` : ''}<pre>${esc(r.content)}</pre>`, [['Đóng']]); }),
    delgroups: async b => { const ids = $$('.mark:checked').map(x => x.value); if (!ids.length) return toast('Hãy đánh dấu nhóm cần xoá.'); if (await ask('Xoá nhóm', `Xoá ${ids.length} nhóm khỏi danh sách.`, 'Xoá nhóm')) act(b, async () => { await api('deleteGroups', { ids }); await reload(); }, 'Đã xoá nhóm.'); },
    cmd: async b => {
      const { cmd: c, id } = b.dataset;
      if ((c === 'logout' || c === 'delete') && !await ask(c === 'logout' ? 'Đăng xuất Facebook' : 'Xoá tài khoản', D.status.accounts.find(a => a.id === id)?.host === 'ext' ? 'Phần mềm ngừng dùng tài khoản này. Facebook trên Chrome vẫn đăng nhập.' : 'Phiên đăng nhập Facebook trên máy tính sẽ bị xoá.', c === 'logout' ? 'Đăng xuất' : 'Xoá')) return;
      act(b, async () => { await api('accountCommand', { id, command: c }); D.status = await api('status'); render(); }, c === 'login' ? 'Hãy xem cửa sổ Facebook mở trên máy tính.' : 'Đã gửi lệnh tới máy tính.');
    },
    delsched: async b => { if (await ask('Xoá lịch', 'Lịch này sẽ không chạy nữa.', 'Xoá lịch')) act(b, async () => { await api('deleteSchedule', { id: b.dataset.id }); await reload(); }); },
    deluser: async b => { if (await ask('Xoá người dùng', b.dataset.id + ' sẽ bị đăng xuất ngay.', 'Xoá')) act(b, async () => { await api('removeUser', { email: b.dataset.id }); await reload(); }); },
  };
  const run = (b, a, msg) => act(b, async () => { await api(a); D.status = await api('status'); if (page === 'post') live(); }, msg);
  function pickTpl(on) { D.templates.forEach(t => { t.selected = on; }); $('#tpls').innerHTML = pickList('TinMau'); markDirty('TinMau'); }
  function pickAll(on) { D.groups.filter(match).forEach(g => { g.selected = on; }); showGroups(); markDirty('Nhom'); }

  const FORM = {
    tplform: f => ({ action: 'saveTemplate', data: { id: tplId === 'new' ? '' : tplId, name: f.get('name'), content: f.get('content') }, done: 'Đã lưu tin.', after: r => { tplId = r.id; draft = null; } }),
    groupform: f => ({ action: 'addGroups', data: Object.fromEntries(f), done: r => `Đã thêm ${r.added} nhóm mới.` }),
    accform: f => ({ action: 'addAccount', data: Object.fromEntries(f), done: 'Hãy đăng nhập trong cửa sổ vừa mở trên máy tính.' }),
    schedform: f => ({ action: 'addSchedule', data: { name: f.get('name'), time: f.get('time'), date: f.get('date'), days: f.getAll('days') }, done: 'Đã lưu lịch.' }),
    userform: f => ({ action: 'addUser', data: Object.fromEntries(f), done: 'Đã thêm người dùng.' }),
    setform: f => ({ action: 'saveSettings', data: { settings: Object.fromEntries(f) }, done: 'Đã lưu cài đặt.' }),
  };
  document.addEventListener('submit', e => {
    if (e.target.id === 'pwform') { e.preventDefault(); if (CFG.API_URL) enter('loginUser', Object.fromEntries(new FormData(e.target))); return; }
    if (e.target.id === 'extform') {
      e.preventDefault();
      const name = new FormData(e.target).get('name');
      act(e.submitter, async () => {
        toast('Đang kiểm tra Facebook trên Chrome này...');
        const { uid } = await ext('probe');
        const link = await api('addBrowserAccount', { name, uid });
        await ext('link', { ...link, apiUrl: new URL(CFG.API_URL, location.href).href });
        extId = link.id; await reload();
      }, 'Đã kết nối. Có thể đăng bài ngay.');
      return;
    }
    const f = FORM[e.target.id]; if (!f) return;
    e.preventDefault();
    const q = f(new FormData(e.target));
    act(e.submitter, async () => { const r = await api(q.action, q.data); q.after?.(r); await reload(); toast(typeof q.done === 'function' ? q.done(r) : q.done); });
  });
  document.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b || b.disabled || modal.contains(b)) return;
    if (b.dataset.do) return DO[b.dataset.do](b);
    if (b.dataset.guide) { guideId = b.dataset.guide; render(); if (innerWidth <= 900) $('#guide').scrollIntoView(); return; }
    if (b.dataset.page) return go(b.dataset.page);
    if (b.dataset.tpl) { const id = b.dataset.tpl, old = tplId; tplId = id; if (!await go('tpl')) tplId = old; }
  });
  document.addEventListener('input', e => {
    const dr = e.target.closest('[data-draft]'); if (dr) { const d = D.drafts.find(x => x.id === dr.dataset.draft); d.content = e.target.value; if (d.status === 'approved') { d.status = 'ready'; $('[data-do=approveWait]').disabled = false; } }
    if (e.target.id === 'find') { filter = e.target.value; fill('#groups', pickList('Nhom', match)); }
    const f = e.target.closest('#tplform'); if (f && e.target.name) draft = { name: f.elements.name.value, content: f.elements.content.value };
  });
  document.addEventListener('change', e => {
    const t = e.target;
    if (t.dataset.tab) { LIST[t.dataset.tab]().find(x => x.id === t.value).selected = t.checked; markDirty(t.dataset.tab); if (t.dataset.tab === 'TaiKhoanFB') { showGroups(); markDirty('Nhom'); } else fill('#gc', count()); }
    if (t.dataset.sched) act(null, () => api('toggleSchedule', { id: t.dataset.sched, enabled: t.checked }), t.checked ? 'Đã bật lịch.' : 'Đã tắt lịch.').then(() => reload().catch(() => {}));
    if (t.name === 'repeat') $$('.rep select').forEach(x => { x.disabled = !t.checked; });
    if (t.id === 'range') { range = t.value; busy(report); }
    if (t.id === 'files') busy(() => upload(t.files));
  });
  window.addEventListener('beforeunload', e => { if (draft || dirty.size) e.preventDefault(); });

  if (token && CFG.API_URL) open(); else login();
})();
