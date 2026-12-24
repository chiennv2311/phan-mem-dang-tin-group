/**
 * MAI HOME AUTO - Bộ não (Google Apps Script gắn với Google Sheet dữ liệu).
 * Lần đầu: chạy hàm caiDatLanDau(), sau đó Triển khai > Ứng dụng web (Thực thi: Tôi, Truy cập: Bất kỳ ai).
 */
const CLIENT_ID = '1045186964567-ld7t6k9vhq4qe8tmbr51baq4uodn5tl2.apps.googleusercontent.com';
const TZ = 'Asia/Ho_Chi_Minh';
const MAX_ACCOUNTS = 10, MAX_IMAGES = 10, MIN_DELAY = 30;
const PW_MIN = 8, PW_TRIES = 5, PW_WAIT_MIN = 15;
const DAY_MAX = 300, DAY_DEFAULT = 100; // số bài đăng mỗi ngày, cộng tất cả tài khoản Facebook
const REST_MIN = [30, 60, 120, 240], MAX_REPEAT = 10; // phút nghỉ giữa hai lượt, số lần lặp tối đa
const SESSION_DAYS = 365, GRACE_MIN = 60, OFFLINE_MS = 90 * 1000;
const DEFAULT_MODEL = 'gemini-flash-latest';

// Thứ tự cột là cố định; tên hiển thị trên Sheet là phần tử thứ hai.
const TABS = {
  Users: [['email', 'Email'], ['name', 'Tên'], ['addedBy', 'Người thêm'], ['addedAt', 'Ngày thêm'], ['lastLogin', 'Đăng nhập gần nhất'], ['username', 'Tên đăng nhập'], ['password', 'Mật khẩu']],
  TaiKhoanFB: [['id', 'Mã'], ['name', 'Tên gợi nhớ'], ['uid', 'Facebook UID'], ['status', 'Trạng thái'], ['selected', 'Dùng để đăng'], ['command', 'Lệnh chờ máy trạm'], ['note', 'Ghi chú'], ['addedBy', 'Người thêm'], ['addedAt', 'Ngày thêm'], ['host', 'Nơi chạy (ext = tiện ích Chrome)'], ['key', 'Mã băm khoá tiện ích']],
  Nhom: [['id', 'Mã nhóm'], ['name', 'Tên nhóm'], ['url', 'Link'], ['accounts', 'Tài khoản là thành viên'], ['selected', 'Chọn đăng'], ['addedAt', 'Ngày thêm']],
  TinMau: [['id', 'Mã'], ['name', 'Tên tin'], ['content', 'Nội dung'], ['selected', 'Dùng để đăng'], ['updatedBy', 'Người sửa'], ['updatedAt', 'Ngày sửa']],
  Anh: [['id', 'Mã'], ['templateId', 'Mã tin mẫu'], ['fileId', 'Mã file Drive'], ['name', 'Tên ảnh'], ['thumb', 'Ảnh thu nhỏ'], ['addedAt', 'Ngày thêm']],
  Lich: [['id', 'Mã'], ['name', 'Tên lịch'], ['time', 'Giờ'], ['days', 'Thứ (1=T2..7=CN)'], ['date', 'Ngày (nếu chạy 1 lần)'], ['enabled', 'Bật'], ['owner', 'Người đặt'], ['lastFired', 'Chạy gần nhất']],
  BaiDang: [['id', 'Mã bài'], ['runId', 'Mã lượt'], ['time', 'Thời gian'], ['status', 'Trạng thái'], ['groupId', 'Mã nhóm'], ['groupName', 'Tên nhóm'], ['groupUrl', 'Link nhóm'], ['accountId', 'Mã tài khoản'], ['accountName', 'Tài khoản'], ['templateId', 'Mã tin mẫu'], ['templateName', 'Tin mẫu'], ['content', 'Nội dung bài'], ['ai', 'AI viết lại'], ['error', 'Lỗi'], ['owner', 'Người đăng'], ['approvedBy', 'Người duyệt nội dung'], ['tried', 'Đã thử lại']],
  BanNhap: [['id', 'Mã'], ['status', 'Trạng thái (writing, ready, approved)'], ['time', 'Thời gian'], ['groupId', 'Mã nhóm'], ['groupName', 'Tên nhóm'], ['groupUrl', 'Link nhóm'], ['accountId', 'Mã tài khoản'], ['accountName', 'Tài khoản'], ['templateId', 'Mã tin mẫu'], ['templateName', 'Tin mẫu'], ['content', 'Nội dung'], ['ai', 'AI viết lại'], ['note', 'Ghi chú'], ['owner', 'Người soạn'], ['repeat', 'Lặp lại (phút nghỉ|số lần)']],
  Loi: [['time', 'Thời gian'], ['kind', 'Loại'], ['owner', 'Người đăng'], ['message', 'Nội dung lỗi'], ['notified', 'Đã gửi email']],
  CaiDat: [['key', 'Mục'], ['value', 'Giá trị']],
  PhienDangNhap: [['hash', 'Mã băm phiên'], ['email', 'Email'], ['createdAt', 'Tạo lúc'], ['lastSeen', 'Dùng gần nhất'], ['via', 'Mã băm mật khẩu lúc đăng nhập']],
};

/* ---------- Tiện ích ---------- */
const props_ = () => PropertiesService.getScriptProperties();
const now_ = () => Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm:ss');
const id_ = p => p + Utilities.getUuid().replace(/-/g, '').slice(0, 10);
const yes_ = v => v === true || String(v).toLowerCase() === 'true';
const fail_ = msg => { const e = new Error(msg); e.user = true; throw e; };
const mail_ = v => String(v || '').trim().toLowerCase();
const isMail_ = v => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

function locked_(fn) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) fail_('Hệ thống đang bận, vui lòng thử lại sau vài giây.');
  try { const r = fn(); SpreadsheetApp.flush(); return r; } finally { lock.releaseLock(); }
}

/* ---------- Google Sheet ---------- */
function book_() {
  const id = props_().getProperty('SHEET_ID');
  return id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActiveSpreadsheet();
}
function sheet_(name) {
  return book_().getSheetByName(name) || makeSheet_(book_(), name); // bản nâng cấp có thêm trang tính thì tự tạo
}
function makeSheet_(ss, name) {
  const s = ss.getSheetByName(name) || ss.insertSheet(name), n = TABS[name].length;
  s.getRange(1, 1, s.getMaxRows(), n).setNumberFormat('@');
  s.getRange(1, 1, 1, n).setValues([TABS[name].map(c => c[1])]).setFontWeight('bold').setBackground('#0D47A1').setFontColor('#FFFFFF');
  s.setFrozenRows(1);
  if (name === 'PhienDangNhap') s.hideSheet();
  return s;
}
function rows_(name, tail) {
  const s = sheet_(name), last = s.getLastRow(), cols = TABS[name];
  if (last < 2) return [];
  const from = tail ? Math.max(2, last - tail + 1) : 2;
  return s.getRange(from, 1, last - from + 1, cols.length).getValues().map((v, i) => {
    const o = { _row: from + i };
    cols.forEach((c, j) => { o[c[0]] = v[j] instanceof Date ? Utilities.formatDate(v[j], TZ, 'yyyy-MM-dd HH:mm:ss') : v[j]; });
    return o;
  }).filter(o => o[cols[0][0]] !== '');
}
function line_(name, o) {
  return TABS[name].map(c => {
    const v = o[c[0]] === undefined || o[c[0]] === null ? '' : String(o[c[0]]);
    return v.charAt(0) === '=' ? "'" + v : v; // không để nội dung biến thành công thức
  });
}
function add_(name, list) {
  if (!list.length) return;
  const s = sheet_(name), from = s.getLastRow() + 1, need = from + list.length - 1 - s.getMaxRows();
  if (need > 0) s.insertRowsAfter(s.getMaxRows(), need + 200);
  s.getRange(from, 1, list.length, TABS[name].length).setNumberFormat('@').setValues(list.map(o => line_(name, o)));
}
function save_(name, o, patch) {
  Object.assign(o, patch);
  sheet_(name).getRange(o._row, 1, 1, TABS[name].length).setValues([line_(name, o)]);
}
function drop_(name, test) {
  const s = sheet_(name);
  rows_(name).filter(test).reverse().forEach(o => s.deleteRow(o._row));
}
function one_(name, id, label) {
  return rows_(name).find(o => o.id === id) || fail_('Không tìm thấy ' + label + '. Hãy tải lại trang.');
}
function settings_() {
  const s = { contactName: '', hotline: '', delaySec: String(MIN_DELAY), alertEmail: '', aiStyle: '', repeat: '', repeatRest: '30', repeatTimes: '1', maxPerDay: String(DAY_DEFAULT) };
  rows_('CaiDat').forEach(r => { if (r.key in s && r.value !== '') s[r.key] = String(r.value); });
  s.delaySec = Math.max(MIN_DELAY, Number(s.delaySec) || MIN_DELAY);
  if (!dayOk_(s.maxPerDay)) s.maxPerDay = String(DAY_DEFAULT);
  if (REST_MIN.indexOf(Number(s.repeatRest)) < 0) s.repeatRest = '30'; // giá trị lưu từ bản cũ
  if (!timesOk_(s.repeatTimes)) s.repeatTimes = '1';
  return s;
}
/* Lặp lại lượt đăng: chỉ đăng lại đúng những bài đã duyệt, đúng nhóm. Lựa chọn được chốt lúc duyệt, dạng "phút nghỉ|số lần". */
const timesOk_ = v => /^\d{1,2}$/.test(v) && Number(v) >= 1 && Number(v) <= MAX_REPEAT;
const repeatKey_ = s => yes_(s.repeat) ? s.repeatRest + '|' + s.repeatTimes : '';
function repeatAsked_(want, rows) {
  const w = String(want || '');
  if (w && w !== repeatKey_(settings_()) && !rows.every(d => d.repeat === w)) fail_('Cài đặt lặp lại vừa thay đổi. Hãy tải lại trang và duyệt lại.');
  return w;
}
const dayOk_ = v => /^\d{1,3}$/.test(v) && Number(v) >= 1 && Number(v) <= DAY_MAX;
/** Số bài đã đăng hôm nay, cộng tất cả tài khoản. Đếm riêng nên xoá dòng trong Sheet không làm giảm số này. */
function usedToday_() {
  const d = String(props_().getProperty('DEM_NGAY') || '').split('|'), today = now_().slice(0, 10);
  if (d[0] === today) return Number(d[1]);
  return d[0] ? 0 : rows_('BaiDang', 2000).filter(r => ['success', 'pending'].indexOf(r.status) >= 0 && String(r.time).slice(0, 10) === today).length; // lần đầu cập nhật: đếm từ Sheet
}
function countPost_() { props_().setProperty('DEM_NGAY', now_().slice(0, 10) + '|' + (usedToday_() + 1)); }
/** Dừng hẳn lượt đăng, kể cả đang lặp lại, khi đủ số bài trong ngày. */
function stopFull_(st, queued, keep) {
  queued.forEach(r => save_('BaiDang', r, { status: 'cancelled' }));
  logError_('post', st.owner, 'Đã đủ ' + settings_().maxPerDay + ' bài hôm nay nên phần mềm dừng đăng' + (queued.length ? ', bỏ qua ' + queued.length + ' nhóm còn lại' : '') + (st.repeat ? ' và dừng lặp lại' : '') + '.');
  setState_(Object.assign(st, keep ? { repeat: '' } : { status: 'idle' })); // keep: còn bài chờ thử lại, đã tính lượt từ lần đầu
}
const isFull_ = () => usedToday_() >= Number(settings_().maxPerDay);
function state_() { return JSON.parse(props_().getProperty('STATE') || '{"status":"idle"}'); }
function setState_(s) { props_().setProperty('STATE', JSON.stringify(s)); return s; }
function logError_(kind, owner, message) {
  add_('Loi', [{ time: now_(), kind: kind, owner: owner || '', message: String(message).slice(0, 1000), notified: 'false' }]);
}

/* ---------- Cổng API ---------- */
function doGet() { return out_({ ok: true, app: 'Mai Home Auto' }); }
function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

function doPost(e) {
  let action = '';
  try {
    const q = JSON.parse(e.postData.contents);
    action = String(q.action || '');
    if (action === 'login') return out_({ ok: true, data: login_(q) });
    if (action === 'loginUser') return out_({ ok: true, data: loginUser_(q) });
    if (Object.prototype.hasOwnProperty.call(WORKER, action)) {
      return out_({ ok: true, data: WORKER[action](q, workerAuth_(action, q)) });
    }
    if (!Object.prototype.hasOwnProperty.call(USER, action)) fail_('Thao tác không hợp lệ.');
    const me = auth_(q.token);
    if (!me) return out_({ ok: false, auth: true, error: 'Phiên đăng nhập không còn hiệu lực.' });
    return out_({ ok: true, data: USER[action](q, me) });
  } catch (err) {
    if (!err.user) { try { locked_(() => logError_('tech', '', 'Máy chủ (' + action + '): ' + (err.stack || err))); } catch (x) { console.error(x); } }
    return out_({ ok: false, error: err.user ? err.message : 'Lỗi kỹ thuật, hệ thống đã ghi nhận: ' + err.message });
  }
}

/** Trả về null nếu là máy trạm, hoặc tài khoản tương ứng nếu là tiện ích Chrome (chỉ được đụng tới đúng tài khoản đó). */
function workerAuth_(action, q) {
  if (q.browserKey) {
    const h = hash_(q.browserKey), a = rows_('TaiKhoanFB').find(x => x.host === 'ext' && x.key === h);
    if (!a || ['poll', 'claim', 'image', 'result', 'commandDone'].indexOf(action) < 0) fail_('Trình duyệt chưa được kết nối.');
    return a;
  }
  const secret = props_().getProperty('KET_NOI');
  if (!secret || q.secret !== secret) fail_('Mã kết nối không đúng.');
  return null;
}
const mine_ = who => a => who ? a.id === who.id : a.host !== 'ext';
const hbKey_ = a => a && a.host === 'ext' ? 'HB_' + a.id : 'HB';
const seen_ = a => Number(props_().getProperty(hbKey_(a)) || 0);
const online_ = a => Date.now() - seen_(a) < OFFLINE_MS;

/* ---------- Đăng nhập ---------- */
function hash_(t) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(t)).map(b => ('0' + (b & 255).toString(16)).slice(-2)).join('');
}
function login_(q) {
  const r = UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(q.idToken || ''), { muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) fail_('Google không xác nhận được phiên đăng nhập. Hãy thử lại.');
  const t = JSON.parse(r.getContentText());
  if (t.aud !== CLIENT_ID || ['accounts.google.com', 'https://accounts.google.com'].indexOf(t.iss) < 0 || !yes_(t.email_verified) || Number(t.exp) * 1000 < Date.now()) fail_('Thông tin đăng nhập Google không hợp lệ.');
  const email = mail_(t.email);
  return locked_(() => {
    const u = rows_('Users').find(x => mail_(x.email) === email);
    if (!u) fail_('Email ' + email + ' chưa được cấp quyền sử dụng phần mềm.');
    save_('Users', u, { name: u.name || t.name || '', lastLogin: now_() });
    return newSession_(email, '');
  });
}
function newSession_(email, via) {
  const token = Utilities.getUuid() + Utilities.getUuid();
  add_('PhienDangNhap', [{ hash: hash_(token), email: email, createdAt: now_(), lastSeen: now_(), via: via }]);
  return { token: token };
}

/* Đăng nhập bằng tên và mật khẩu khai báo ở tab Users. Mật khẩu gõ trên Sheet được đổi thành mã băm; muốn đổi thì gõ đè mật khẩu mới. */
const PW_TAG = 'mh1$';
function pwHash_(salt, pw) {
  const p = props_();
  let pepper = p.getProperty('KHOA_MAT_KHAU'); // không nằm trên Sheet, nên lộ Sheet cũng không dò được mật khẩu
  if (!pepper) p.setProperty('KHOA_MAT_KHAU', pepper = Utilities.getUuid() + Utilities.getUuid());
  return PW_TAG + salt + '$' + hash_(pepper + ':' + salt + ':' + escape(pw.normalize('NFC')));
}
const isSealed_ = v => String(v).indexOf(PW_TAG) === 0;
const viaOf_ = u => hash_(String(u.username).trim().toLowerCase() + ':' + u.password);
function pwOk_(u, pw) {
  const saved = String(u.password).trim();
  if (!saved || !pw) return false;
  return isSealed_(saved) ? pwHash_(saved.split('$')[1], pw) === saved : saved.normalize('NFC') === pw.normalize('NFC');
}
const sealPw_ = u => save_('Users', u, { password: pwHash_(id_(''), String(u.password).trim()) });
/** Thêm hai cột cho Sheet cũ và băm các mật khẩu vừa gõ. */
function sealUsers_() {
  Object.keys(TABS).forEach(name => { // Sheet cũ: thêm các cột mới
    const n = TABS[name].length;
    if (sheet_(name).getRange(1, 1, 1, n).getValues()[0][n - 1] !== TABS[name][n - 1][1]) makeSheet_(book_(), name);
  });
  rows_('Users').filter(u => !isSealed_(u.password) && String(u.password).trim().length >= PW_MIN).forEach(sealPw_);
}
function loginUser_(q) {
  const name = String(q.username || '').trim().toLowerCase().slice(0, 100), pw = String(q.password || '').trim().slice(0, 200);
  if (!name || !pw) fail_('Hãy nhập tên đăng nhập và mật khẩu.');
  const cache = CacheService.getScriptCache(), key = 'SAI_' + hash_(escape(name)), tries = () => Number(cache.get(key) || 0);
  const wait = 'Nhập sai quá ' + PW_TRIES + ' lần. Hãy thử lại sau ' + PW_WAIT_MIN + ' phút hoặc đăng nhập bằng Gmail.';
  if (tries() >= PW_TRIES) fail_(wait);
  return locked_(() => {
    if (tries() >= PW_TRIES) fail_(wait);
    const u = rows_('Users').find(x => String(x.username).trim().toLowerCase() === name && pwOk_(x, pw));
    if (!u) { cache.put(key, String(tries() + 1), PW_WAIT_MIN * 60); fail_('Tên đăng nhập hoặc mật khẩu không đúng.'); }
    if (pw.length < PW_MIN) fail_('Mật khẩu cần ít nhất ' + PW_MIN + ' ký tự. Hãy đổi mật khẩu trong tab Users của Google Sheet.');
    cache.remove(key);
    if (!isSealed_(u.password)) sealPw_(u);
    save_('Users', u, { lastLogin: now_() });
    return newSession_(mail_(u.email), viaOf_(u));
  });
}
function auth_(token) {
  if (!token) return null;
  const h = hash_(token), s = rows_('PhienDangNhap').find(x => x.hash === h);
  if (!s) return null;
  const today = now_().slice(0, 10);
  if (dayDiff_(String(s.lastSeen).slice(0, 10), today) > SESSION_DAYS) return null;
  const u = rows_('Users').find(x => mail_(x.email) === mail_(s.email));
  if (!u || (s.via && s.via !== viaOf_(u))) return null; // đổi hoặc xoá mật khẩu thì phiên cũ hết hiệu lực
  if (String(s.lastSeen).slice(0, 10) !== today) locked_(() => {
    const again = rows_('PhienDangNhap').find(x => x.hash === h);
    if (again) save_('PhienDangNhap', again, { lastSeen: now_() });
  });
  return mail_(u.email);
}

/* ---------- Thao tác của người dùng ---------- */
const pub_ = o => { const c = Object.assign({}, o); delete c._row; return c; };
const bool_ = keys => o => { const c = pub_(o); keys.forEach(k => { c[k] = yes_(c[k]); }); return c; };

function status_() {
  const st = state_(), list = rows_('BaiDang', (st.total || 0) + 50), run = list.filter(r => r.runId === st.runId && st.runId);
  const n = k => run.filter(r => k.indexOf(r.status) >= 0).length;
  const accounts = rows_('TaiKhoanFB').map(a => { const c = bool_(['selected'])(a); delete c.key; c.online = online_(a); return c; });
  return {
    status: st.status, startedAt: st.startedAt || '', owner: st.owner || '', nextAt: st.nextAt || 0,
    today: { used: usedToday_(), max: Number(settings_().maxPerDay) },
    repeat: st.repeat || '', round: st.round || 1, restUntil: st.status === 'idle' ? 0 : st.restUntil || 0,
    total: run.length, done: n(['success', 'pending']), failed: n(['failed']), left: n(['queued', 'posting']), retry: st.status === 'idle' ? 0 : run.filter(r => r.status === 'queued' && r.tried).length,
    workerOnline: online_(null) || accounts.some(a => a.online),
    current: run.filter(r => r.status === 'posting').map(r => r.groupName + ' (' + r.accountName + ')')[0] || '',
    recent: list.filter(r => ['success', 'pending', 'failed'].indexOf(r.status) >= 0).slice(-30).reverse().map(brief_),
    accounts: accounts,
  };
}
const brief_ = r => ({ id: r.id, time: r.time, status: r.status, groupName: r.groupName, groupUrl: r.groupUrl, accountName: r.accountName, templateName: r.templateName, content: r.content, error: r.error, ai: yes_(r.ai) });

const USER = {
  bootstrap: (q, me) => {
    const images = rows_('Anh'), p = props_();
    return {
      me: me, now: true, status: status_(), sheetUrl: book_().getUrl(),
      templates: rows_('TinMau').map(bool_(['selected'])).map(t => Object.assign(t, { images: images.filter(i => i.templateId === t.id).map(i => ({ id: i.id, name: i.name, thumb: i.thumb })) })),
      groups: rows_('Nhom').map(bool_(['selected'])),
      schedules: rows_('Lich').map(bool_(['enabled'])),
      users: rows_('Users').map(u => { const c = pub_(u); c.hasPw = !!(c.username && c.password); delete c.password; return c; }),
      drafts: drafts_(me).map(bool_(['ai'])),
      settings: Object.assign(settings_(), { hasKey: !!p.getProperty('GEMINI_API_KEY'), model: p.getProperty('GEMINI_MODEL') || DEFAULT_MODEL }),
    };
  },
  status: () => status_(),
  logout: q => locked_(() => { const h = hash_(q.token); drop_('PhienDangNhap', s => s.hash === h); }),

  // Soạn và duyệt bài: người dùng xem đúng nội dung và nhóm sẽ đăng rồi mới chạy
  draftNew: (q, me) => locked_(() => draftNew_(me)),
  draftWrite: (q, me) => {
    const d = drafts_(me).find(x => x.id === q.id) || fail_('Bản nháp không còn. Hãy soạn lại.');
    const t = one_('TinMau', d.templateId, 'tin đăng');
    const recent = drafts_(me).filter(x => x.templateId === t.id && x.content).slice(-3).map(x => x.content);
    const w = write_(t, recent, settings_());
    return locked_(() => {
      const r = drafts_(me).find(x => x.id === q.id && x.status !== 'approved');
      if (!r) fail_('Bản nháp không còn. Hãy soạn lại.');
      save_('BanNhap', r, { status: 'ready', content: w.text, ai: String(w.ai), note: w.error || '' });
      return bool_(['ai'])(r);
    });
  },
  draftApprove: (q, me) => locked_(() => {
    const text = {}, list = Array.isArray(q.items) ? q.items : [];
    list.forEach(i => { text[i.id] = String(i.content || '').trim(); });
    const rows = drafts_(me).filter(d => text[d.id] !== undefined), now = q.now && !q.wait;
    // Đăng luôn: người dùng duyệt tin gốc và danh sách nhóm; bài AI chưa viết xong để trống, máy chủ viết ngay trước lúc đăng.
    if (now) rows.forEach(d => { if (d.status === 'ready' && list.some(i => i.id === d.id && i.writing)) text[d.id] = d.content; }); // AI vừa viết xong mà trang chưa kịp nhận
    if (!rows.length || rows.length !== list.length) fail_('Danh sách bài đã thay đổi. Hãy tải lại trang và duyệt lại.');
    if (rows.some(d => !text[d.id] && !(now && d.status === 'writing'))) fail_('Có bài đang trống nội dung.');
    if (rows.some(d => text[d.id].length > 8000)) fail_('Có bài dài quá 8.000 ký tự.');
    if (!q.wait && state_().status !== 'idle') fail_('Đang có một lượt đăng chưa kết thúc.');
    const max = Number(settings_().maxPerDay), left = Math.max(0, max - usedToday_());
    if (!q.wait && rows.length > left) fail_('Hôm nay còn đăng được ' + left + ' bài (tối đa ' + max + ' bài/ngày). Hãy bỏ bớt.');
    const repeat = repeatAsked_(q.repeat, rows);
    const ok = rows.map(d => Object.assign({}, d, { content: text[d.id], status: 'approved', time: now_(), repeat: repeat }));
    drop_('BanNhap', d => mail_(d.owner) === me);
    if (q.wait) add_('BanNhap', ok); else startApproved_(me, ok, { repeat: repeat });
  }),
  draftDiscard: (q, me) => locked_(() => drop_('BanNhap', d => mail_(d.owner) === me)),

  // Chạy / tạm dừng / dừng
  start: (q, me) => locked_(() => start_(me)),
  pause: () => locked_(() => { const s = state_(); if (s.status !== 'running') fail_('Không có lượt đăng nào đang chạy.'); setState_(Object.assign(s, { status: 'paused' })); }),
  resume: () => locked_(() => { const s = state_(); if (s.status !== 'paused') fail_('Lượt đăng không ở trạng thái tạm dừng.'); setState_(Object.assign(s, { status: 'running' })); }),
  stop: () => locked_(() => {
    const s = state_();
    if (s.status === 'idle') return;
    setState_(Object.assign(s, { status: 'idle' }));
    rows_('BaiDang', (s.total || 0) + 50).filter(r => r.runId === s.runId && r.status === 'queued').forEach(r => r.tried ? close_(r, { status: 'failed', error: r.error }) : save_('BaiDang', r, { status: 'cancelled' })); // bài chờ thử lại đã đăng hỏng một lần
  }),

  // Tin mẫu
  saveTemplate: (q, me) => locked_(() => {
    const name = String(q.name || '').trim(), content = String(q.content || '').trim();
    if (!name || !content) fail_('Hãy nhập tên tin và nội dung.');
    if (content.length > 8000) fail_('Nội dung dài quá 8.000 ký tự.');
    const patch = { name: name.slice(0, 100), content: content, updatedBy: me, updatedAt: now_() };
    if (q.id) { save_('TinMau', one_('TinMau', q.id, 'tin đăng'), patch); return { id: q.id }; }
    const id = id_('tm_');
    add_('TinMau', [Object.assign({ id: id, selected: 'true' }, patch)]);
    return { id: id };
  }),
  deleteTemplate: q => locked_(() => {
    rows_('Anh').filter(i => i.templateId === q.id).forEach(trash_);
    drop_('Anh', i => i.templateId === q.id);
    drop_('TinMau', t => t.id === q.id);
  }),
  addImage: q => locked_(() => {
    one_('TinMau', q.templateId, 'tin đăng');
    if (rows_('Anh').filter(i => i.templateId === q.templateId).length >= MAX_IMAGES) fail_('Mỗi tin tối đa ' + MAX_IMAGES + ' ảnh.');
    if (!/^data:image\/jpeg;base64,[A-Za-z0-9+\/=]+$/.test(q.thumb || '') || q.thumb.length > 45000) fail_('Ảnh thu nhỏ không hợp lệ.');
    const name = String(q.name || 'anh').replace(/[^\p{L}\p{N}_. -]/gu, '').replace(/\.\w+$/, '').slice(0, 80) + '.jpg';
    const file = folder_().createFile(Utilities.newBlob(Utilities.base64Decode(q.data), 'image/jpeg', name));
    const img = { id: id_('a_'), templateId: q.templateId, fileId: file.getId(), name: name, thumb: q.thumb, addedAt: now_() };
    add_('Anh', [img]);
    return { id: img.id, name: name, thumb: img.thumb };
  }),
  deleteImage: q => locked_(() => { trash_(one_('Anh', q.id, 'ảnh')); drop_('Anh', i => i.id === q.id); }),
  preview: q => {
    const t = one_('TinMau', q.id, 'tin đăng'), r = write_(t, [], settings_());
    return { content: r.text, ai: r.ai, error: r.error || '' };
  },

  // Chọn / bỏ chọn hàng loạt cho tài khoản, nhóm, tin mẫu
  select: q => locked_(() => {
    if (['TaiKhoanFB', 'Nhom', 'TinMau'].indexOf(q.tab) < 0) fail_('Danh sách không hợp lệ.');
    const on = {}; (q.on || []).forEach(i => { on[i] = 1; });
    rows_(q.tab).forEach(r => { if (yes_(r.selected) !== !!on[r.id]) save_(q.tab, r, { selected: String(!!on[r.id]) }); });
  }),

  // Tài khoản Facebook
  addAccount: (q, me) => locked_(() => {
    const name = String(q.name || '').trim().slice(0, 60);
    if (!name) fail_('Hãy nhập tên gợi nhớ cho tài khoản.');
    if (rows_('TaiKhoanFB').length >= MAX_ACCOUNTS) fail_('Tối đa ' + MAX_ACCOUNTS + ' tài khoản Facebook.');
    add_('TaiKhoanFB', [{ id: id_('fb_'), name: name, status: 'logging_in', selected: 'true', command: 'login', addedBy: me, addedAt: now_() }]);
  }),
  /** Gắn Facebook đang đăng nhập sẵn trong Chrome của người dùng, qua tiện ích Chrome. */
  addBrowserAccount: (q, me) => locked_(() => {
    const uid = String(q.uid || ''), list = rows_('TaiKhoanFB');
    if (!/^\d{3,25}$/.test(uid)) fail_('Chưa thấy Facebook đăng nhập trên trình duyệt này.');
    const key = Utilities.getUuid() + Utilities.getUuid(), old = list.find(a => a.uid === uid && a.host === 'ext');
    const patch = { uid: uid, status: 'active', command: '', note: '', host: 'ext', key: hash_(key) };
    if (old) { save_('TaiKhoanFB', old, patch); props_().setProperty(hbKey_(old), String(Date.now())); return { id: old.id, key: key, uid: uid }; }
    if (list.some(a => a.uid === uid)) fail_('Facebook này đã có trong danh sách. Hãy xoá tài khoản cũ trước.');
    if (list.length >= MAX_ACCOUNTS) fail_('Tối đa ' + MAX_ACCOUNTS + ' tài khoản Facebook.');
    const name = String(q.name || '').trim().slice(0, 60);
    if (!name) fail_('Hãy nhập tên gợi nhớ cho tài khoản.');
    const a = Object.assign({ id: id_('fb_'), name: name, selected: 'true', addedBy: me, addedAt: now_() }, patch);
    add_('TaiKhoanFB', [a]);
    props_().setProperty(hbKey_(a), String(Date.now()));
    return { id: a.id, key: key, uid: uid };
  }),
  accountCommand: q => locked_(() => {
    const a = one_('TaiKhoanFB', q.id, 'tài khoản');
    if (a.host === 'ext' && (q.command === 'delete' || q.command === 'logout')) return removeAccount_(a); // chỉ ngắt kết nối, Facebook trong Chrome vẫn đăng nhập
    if (a.host !== 'ext' && q.command === 'delete' && a.status !== 'active' && !a.uid && !online_(a)) return removeAccount_(a); // chưa từng đăng nhập, không có gì để xoá trên máy
    if (['login', 'logout', 'scan', 'delete'].indexOf(q.command) < 0) fail_('Lệnh không hợp lệ.');
    if (q.command === 'scan' && a.status !== 'active') fail_('Tài khoản chưa đăng nhập Facebook.');
    save_('TaiKhoanFB', a, Object.assign({ command: q.command, note: '' }, q.command === 'login' ? { status: 'logging_in' } : q.command === 'scan' ? {} : { status: 'logged_out' }));
  }),

  // Nhóm
  addGroups: q => locked_(() => {
    const found = {};
    String(q.text || '').split(/[\n,;]+/).forEach(line => {
      const m = line.match(/facebook\.com\/groups\/([\w.-]+)/i);
      if (m) found[m[1]] = { id: m[1], name: line.replace(/https?:\/\/\S+|(www\.|m\.)?facebook\.com\S*/gi, '').replace(/[|\t-]+\s*$|^\s*[|-]+/g, '').trim() || m[1] };
    });
    const list = Object.keys(found).map(k => found[k]);
    if (!list.length) fail_('Không thấy link nhóm hợp lệ (dạng facebook.com/groups/...).');
    const acc = q.accountId ? one_('TaiKhoanFB', q.accountId, 'tài khoản').id : '*';
    return { added: mergeGroups_(list, acc, true) };
  }),
  deleteGroups: q => locked_(() => { const ids = q.ids || []; drop_('Nhom', g => ids.indexOf(g.id) >= 0); }),

  // Lịch
  addSchedule: (q, me) => locked_(() => {
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(q.time || '')) fail_('Giờ đăng không hợp lệ.');
    const days = (q.days || []).map(Number).filter(d => d >= 1 && d <= 7), date = q.date || '', n = now_();
    if (!days.length && !/^\d{4}-\d\d-\d\d$/.test(date)) fail_('Hãy chọn thứ lặp lại hoặc một ngày cụ thể.');
    if (!days.length && date + ' ' + q.time <= n.slice(0, 16)) fail_('Thời điểm đã qua, hãy chọn giờ khác.');
    add_('Lich', [{ id: id_('l_'), name: String(q.name || 'Lịch đăng').slice(0, 80), time: q.time, days: days.join(','), date: days.length ? '' : date, enabled: 'true', owner: me, lastFired: q.time <= n.slice(11, 16) && days.length ? n.slice(0, 10) : '' }]);
  }),
  toggleSchedule: (q, me) => locked_(() => {
    const l = one_('Lich', q.id, 'lịch'), n = now_(), on = !!q.enabled;
    if (on && l.date && l.date + ' ' + l.time <= n.slice(0, 16)) fail_('Lịch một lần này đã qua. Hãy tạo lịch mới.');
    save_('Lich', l, { enabled: String(on), owner: on ? me : l.owner, lastFired: on && !l.date && l.time <= n.slice(11, 16) ? n.slice(0, 10) : l.lastFired });
  }),
  deleteSchedule: q => locked_(() => drop_('Lich', l => l.id === q.id)),

  // Người dùng
  addUser: (q, me) => locked_(() => {
    const email = mail_(q.email);
    if (!isMail_(email)) fail_('Email không hợp lệ.');
    if (rows_('Users').some(u => mail_(u.email) === email)) fail_('Email này đã có trong danh sách.');
    add_('Users', [{ email: email, name: String(q.name || '').slice(0, 80), addedBy: me, addedAt: now_() }]);
  }),
  removeUser: (q, me) => locked_(() => {
    const email = mail_(q.email);
    if (email === me) fail_('Không thể tự xoá chính mình.');
    drop_('Users', u => mail_(u.email) === email);
    drop_('PhienDangNhap', s => mail_(s.email) === email);
  }),

  // Cài đặt
  saveSettings: q => locked_(() => {
    const s = q.settings || {}, delay = Number(s.delaySec);
    if (!(delay >= MIN_DELAY && delay <= 3600)) fail_('Khoảng cách giữa hai nhóm từ ' + MIN_DELAY + ' đến 3600 giây.');
    if (!isMail_(mail_(s.alertEmail))) fail_('Email nhận báo lỗi không hợp lệ.');
    const have = rows_('CaiDat'), fresh = [], keys = ['contactName', 'hotline', 'delaySec', 'alertEmail', 'aiStyle', 'repeat'];
    if (s.maxPerDay !== undefined) { // trang cũ chưa có ô này thì giữ nguyên
      if (!dayOk_(s.maxPerDay)) fail_('Số bài đăng tối đa trong 1 ngày từ 1 đến ' + DAY_MAX + '.');
      keys.push('maxPerDay');
    }
    s.repeat = String(yes_(s.repeat));
    if (yes_(s.repeat)) {
      if (REST_MIN.indexOf(Number(s.repeatRest)) < 0) fail_('Thời gian nghỉ trước khi chạy lại không hợp lệ.');
      if (!timesOk_(s.repeatTimes)) fail_('Số lần lặp lại không hợp lệ.');
      keys.push('repeatRest', 'repeatTimes');
    }
    keys.forEach(k => {
      const v = String(s[k] === undefined ? '' : s[k]).trim().slice(0, 1000), r = have.find(x => x.key === k);
      if (r) save_('CaiDat', r, { value: v }); else fresh.push({ key: k, value: v });
    });
    add_('CaiDat', fresh);
    setGemini_(s.apiKey, s.model);
  }),

  report: q => {
    const today = now_().slice(0, 10), r = range_(q.range, today);
    return Object.assign({ from: r[0], to: r[1] }, summary_(rows_('BaiDang'), r[0], r[1]));
  },
};

function setGemini_(key, model) {
  if (key) props_().setProperty('GEMINI_API_KEY', String(key).trim());
  if (model) {
    const m = String(model).trim().replace(/^models\//, '');
    if (!/^[\w.-]+$/.test(m)) fail_('Tên model Gemini không hợp lệ.');
    props_().setProperty('GEMINI_MODEL', m);
  }
}
function removeAccount_(a) {
  rows_('Nhom').forEach(g => {
    const ids = String(g.accounts).split(',');
    if (ids.indexOf(a.id) >= 0) save_('Nhom', g, { accounts: ids.filter(i => i !== a.id).join(',') });
  });
  drop_('TaiKhoanFB', x => x.id === a.id);
  props_().deleteProperty('HB_' + a.id);
}
function folder_() {
  const id = props_().getProperty('THU_MUC_ANH');
  if (id) try { return DriveApp.getFolderById(id); } catch (e) { /* thư mục bị xoá: tạo lại */ }
  const f = DriveApp.createFolder('Mai Home Auto - Ảnh tin mẫu');
  props_().setProperty('THU_MUC_ANH', f.getId());
  return f;
}
function trash_(img) { try { DriveApp.getFileById(img.fileId).setTrashed(true); } catch (e) { console.warn('Không xoá được ảnh ' + img.fileId); } }
function mergeGroups_(list, acc, selected) {
  const have = {}, fresh = [];
  rows_('Nhom').forEach(g => { have[g.id] = g; });
  list.forEach(g => {
    const old = have[g.id];
    if (!old) { fresh.push({ id: g.id, name: String(g.name).slice(0, 150), url: 'https://www.facebook.com/groups/' + g.id, accounts: acc, selected: String(selected), addedAt: now_() }); return; }
    const ids = String(old.accounts).split(',').filter(String);
    const accounts = acc === '*' || ids[0] === '*' ? '*' : ids.indexOf(acc) < 0 ? ids.concat(acc).join(',') : old.accounts;
    const name = old.name === old.id ? g.name : old.name;
    if (accounts !== old.accounts || name !== old.name) save_('Nhom', old, { accounts: accounts, name: name });
  });
  add_('Nhom', fresh);
  return fresh.length;
}

/* ---------- Lượt đăng ---------- */
function start_(owner) {
  const st = state_();
  if (st.status !== 'idle') fail_('Đang có một lượt đăng chưa kết thúc.');
  const c = chosen_(), groups = c.groups;
  if (c.accounts.some(a => a.host === 'ext')) fail_('Bài đăng bằng tiện ích Chrome phải được duyệt trước. Hãy tải lại trang, bấm Bắt đầu đăng bài và duyệt nội dung.');
  shuffle_(groups);
  const runId = id_('r_'), t = now_();
  add_('BaiDang', groups.map(g => ({ id: id_('b_'), runId: runId, time: t, status: 'queued', groupId: g.id, groupName: g.name, groupUrl: g.url, owner: owner })));
  setState_({ status: 'running', runId: runId, owner: owner, startedAt: t, total: groups.length, nextAt: 0 });
}

function chosen_() {
  const c = { groups: rows_('Nhom').filter(g => yes_(g.selected)), accounts: rows_('TaiKhoanFB').filter(a => yes_(a.selected) && a.status === 'active'), templates: rows_('TinMau').filter(t => yes_(t.selected)) };
  if (!c.accounts.length) fail_('Chưa chọn tài khoản Facebook nào đang đăng nhập.');
  if (!c.templates.length) fail_('Chưa chọn tin đăng nào.');
  if (!c.groups.length) fail_('Chưa chọn nhóm nào.');
  return c;
}
const drafts_ = me => rows_('BanNhap').filter(d => mail_(d.owner) === me);
/** Chia sẵn nhóm, tài khoản, tin mẫu; nội dung được viết ở bước sau. */
function draftNew_(me) {
  const c = chosen_(), history = rows_('BaiDang', 2000), out = [];
  shuffle_(c.groups).forEach(g => {
    const can = c.accounts.filter(a => memberOf_(g, a)), ready = can.filter(online_);
    if (!can.length) return;
    const p = pick_(ready.length ? ready : can, c.templates, history);
    const d = { id: id_('n_'), status: 'writing', time: now_(), groupId: g.id, groupName: g.name, groupUrl: g.url, accountId: p.account.id, accountName: p.account.name, templateId: p.template.id, templateName: p.template.name, content: '', ai: 'false', note: '', owner: me };
    out.push(d);
    history.push(Object.assign({}, d, { status: 'success' }));
  });
  if (!out.length) fail_('Không tài khoản nào đang chọn là thành viên các nhóm này. Hãy quét nhóm trước.');
  drop_('BanNhap', d => mail_(d.owner) === me);
  add_('BanNhap', out);
  return { drafts: out.map(bool_(['ai'])), skipped: c.groups.length - out.length };
}
function startApproved_(owner, list, more) {
  const runId = id_('r_'), t = now_();
  add_('BaiDang', list.map(d => ({ id: id_('b_'), runId: runId, time: t, status: 'queued', groupId: d.groupId, groupName: d.groupName, groupUrl: d.groupUrl, accountId: d.accountId, accountName: d.accountName, templateId: d.templateId, templateName: d.templateName, content: d.content, ai: d.ai, owner: owner, approvedBy: owner })));
  setState_(Object.assign({ status: 'running', runId: runId, owner: owner, startedAt: t, total: list.length, nextAt: 0, round: 1 }, more));
}
/** Hết một lượt: nghỉ rồi đăng lại nếu người dùng đã chọn lặp, không thì kết thúc. */
function endRound_(st, run) {
  const rep = String(st.repeat || '').split('|').map(Number), more = st.repeat && st.round <= Math.min(rep[1], MAX_REPEAT) && run.some(r => r.approvedBy && (r.status === 'success' || r.status === 'pending'));
  if (more && isFull_()) return stopFull_(st, []);
  setState_(Object.assign(st, more ? { restUntil: Math.max(Date.now() + Math.max(rep[0], REST_MIN[0]) * 60000, st.nextAt || 0) } : { status: 'idle' }));
}
/** Lượt kế tiếp: bỏ bài đã thất bại (tránh đăng trùng hoặc cố đăng vào nhóm không cho), tài khoản đã ngừng, nhóm và tin đã xoá. */
function nextRound_(st, run) {
  const ids = (tab, test) => rows_(tab).filter(test || (() => true)).map(x => x.id), accs = ids('TaiKhoanFB', a => a.status === 'active'), groups = ids('Nhom'), tpls = ids('TinMau');
  if (isFull_()) return stopFull_(st, []);
  const again = run.filter(r => r.approvedBy && (r.status === 'success' || r.status === 'pending') && accs.indexOf(r.accountId) >= 0 && groups.indexOf(r.groupId) >= 0 && tpls.indexOf(r.templateId) >= 0);
  if (again.length) startApproved_(st.owner, shuffle_(again), { repeat: st.repeat, round: st.round + 1, nextAt: st.nextAt || 0 });
  else { setState_(Object.assign(st, { status: 'idle' })); logError_('post', st.owner, 'Đã dừng lặp lại vì không còn bài nào đăng tiếp được.'); }
}

/** Chọn tài khoản lâu chưa dùng nhất và tin mẫu lâu chưa xuất hiện nhất trong đúng nhóm đó. */
/** Tài khoản lâu chưa dùng nhất; tin mẫu ngẫu nhiên trong các tin đã chọn. */
function pick_(accounts, templates, history) {
  let account = accounts[0], old = Infinity;
  accounts.forEach(a => {
    let i = history.length - 1;
    while (i >= 0 && !(history[i].accountId === a.id && ['success', 'pending', 'failed', 'posting'].indexOf(history[i].status) >= 0)) i--;
    if (i < old) { old = i; account = a; }
  });
  return { account: account, template: templates[Math.floor(Math.random() * templates.length)] };
}
function shuffle_(l) { for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)), x = l[i]; l[i] = l[j]; l[j] = x; } return l; }
const memberOf_ = (g, a) => g.accounts === '*' || String(g.accounts).split(',').indexOf(a.id) >= 0;

function reserve_(who, check) {
  const st = state_();
  if (st.status !== 'running') return null;
  if (Date.now() < (st.nextAt || 0)) return { wait: st.nextAt - Date.now() };
  if (st.restUntil && Date.now() < st.restUntil) return { wait: st.restUntil - Date.now() };
  const list = rows_('BaiDang', (st.total || 0) + 2000), run = list.filter(r => r.runId === st.runId);
  if (st.restUntil) { nextRound_(st, run); return { wait: 1000 }; }
  const all = rows_('TaiKhoanFB'), isMine = mine_(who);
  // Mỗi nơi chạy chỉ làm từng bài một, nên bài của chính nó còn "đang đăng" lúc này là bài bị ngắt giữa chừng.
  // Bài do nơi khác đang đăng thì chờ, quá 15 phút mới coi là bị ngắt.
  for (const r of run.filter(x => x.status === 'posting')) {
    const a = all.find(x => x.id === r.accountId), age = Date.now() - Date.parse(String(r.time).replace(' ', 'T') + '+07:00');
    if (a && !isMine(a) && age < 15 * 60000) return { wait: 5000 };
    if (retry_(st, r, 'Bị ngắt giữa chừng, không rõ đã lên bài chưa. Hãy kiểm tra nhóm.', check && a && isMine(a))) { setState_(Object.assign(st, { nextAt: Date.now() + settings_().delaySec * 1000 })); return { wait: 1000 }; }
  }
  const fresh = run.filter(x => x.status === 'queued' && !x.tried), again = run.filter(x => x.status === 'queued' && x.tried); // bài thử lại để cuối danh sách
  if (fresh.length && isFull_()) { stopFull_(st, fresh, again.length > 0); if (!again.length) return null; }
  const groups = rows_('Nhom'), accounts = all.filter(a => yes_(a.selected) && a.status === 'active' && a.host !== 'ext'); // chưa duyệt thì chỉ máy trạm được đăng
  let waiting = false;
  const templates = rows_('TinMau').filter(t => yes_(t.selected)), recent = id => list.filter(x => x.templateId === id && x.content).slice(-3).map(x => x.content);
  for (const r of fresh.filter(x => x.status === 'queued').concat(again)) {
    if (r.approvedBy) { // đã duyệt: đăng đúng nội dung, đúng nhóm, đúng tài khoản người dùng đã xem
      const a = all.find(x => x.id === r.accountId);
      if (!a || a.status !== 'active') { close_(r, { status: 'failed', error: r.tried ? r.error : 'Tài khoản Facebook này không còn hoạt động, chưa đăng.' }); continue; }
      if (!online_(a)) { waiting = true; continue; }
      if (!isMine(a)) return { wait: 5000 };
      const t = r.content ? null : rows_('TinMau').find(x => x.id === r.templateId);
      if (!r.content && !t) { close_(r, { status: 'failed', error: 'Tin đăng đã bị xoá trước khi AI viết bài, chưa đăng.' }); continue; }
      save_('BaiDang', r, { status: 'posting', time: now_() });
      return { row: r, template: t, recent: t ? recent(t.id) : [] };
    }
    const g = groups.find(x => x.id === r.groupId), can = g ? accounts.filter(a => memberOf_(g, a)) : [];
    if (!g || !can.length || !templates.length) {
      close_(r, { status: 'failed', error: !g ? 'Nhóm đã bị xoá khỏi danh sách.' : !templates.length ? 'Không còn tin đăng nào được chọn.' : 'Không còn tài khoản Facebook hoạt động nào là thành viên nhóm này.' });
      continue;
    }
    const ready = can.filter(online_);
    if (!ready.length) { waiting = true; continue; } // máy hoặc Chrome giữ tài khoản này đang tắt: để dành
    const p = pick_(ready, templates, list);
    if (!isMine(p.account)) return { wait: 5000 }; // tới lượt tài khoản ở nơi khác
    save_('BaiDang', r, { status: 'posting', time: now_(), accountId: p.account.id, accountName: p.account.name, templateId: p.template.id, templateName: p.template.name });
    return { row: r, template: p.template, recent: recent(p.template.id) };
  }
  if (waiting) return { wait: 20000 };
  endRound_(st, run);
  return null;
}
const SURE_ = /chưa đăng|dừng trước khi đăng|Nút Đăng không sáng|Không thấy (ô viết bài|chỗ thêm ảnh)|Ảnh tải lên/; // lỗi chắc chắn bài chưa lên
/** Bài hỏng lần đầu được xếp xuống cuối danh sách để thử lại đúng một lần (trả về true), không thì chốt là thất bại.
 *  Lỗi không rõ bài đã lên chưa thì chỉ thử lại khi tiện ích kiểm tra được trong nhóm (nội dung AI viết riêng, lượt đầu), để không đăng trùng. */
function retry_(st, r, error, check) {
  const sure = SURE_.test(error.split(' [Facebook hiện')[0]), a = rows_('TaiKhoanFB').find(x => x.id === r.accountId);
  const ok = r.approvedBy && !r.tried && r.runId === st.runId && st.status !== 'idle' && a && a.status === 'active' && rows_('Nhom').some(g => g.id === r.groupId) && (sure || (check && yes_(r.ai) && (st.round || 1) === 1));
  if (ok) save_('BaiDang', r, { status: 'queued', tried: sure ? '1' : 'check', error: error });
  else close_(r, { status: 'failed', error: (r.tried ? 'Đã thử lại 1 lần. ' : '') + error });
  return !!ok;
}
function close_(r, patch) {
  save_('BaiDang', r, Object.assign({ time: now_() }, patch));
  if (patch.status === 'failed') logError_('post', r.owner, 'Nhóm "' + r.groupName + '", tài khoản "' + (r.accountName || '-') + '": ' + patch.error);
}

/* ---------- AI viết lại nội dung ---------- */
function base_(t, s) {
  let c = String(t.content).replace(/\{ten\}/gi, s.contactName).replace(/\{hotline\}/gi, s.hotline);
  if (s.hotline && digits_(c).indexOf(digits_(s.hotline)) < 0) c += '\n\nLiên hệ: ' + (s.contactName ? s.contactName + ' - ' : '') + s.hotline;
  return c;
}
const digits_ = v => String(v).replace(/\D/g, '');
/** Các con số trong bài (giá, diện tích, điện thoại); bỏ số thứ tự đầu dòng. */
function numbers_(text) {
  return (String(text).replace(/^\s*\d+[.)]\s/gm, '').replace(/(\d)[ .,-](?=\d)/g, '$1').match(/\d+/g) || []);
}
/** AI không được làm mất hay bịa thêm con số nào. */
function sameFacts_(source, text) {
  const a = numbers_(source), b = numbers_(text);
  return a.every(n => b.indexOf(n) >= 0) && b.every(n => n.length < 2 || a.indexOf(n) >= 0);
}
function write_(t, recent, s) {
  const source = base_(t, s), key = props_().getProperty('GEMINI_API_KEY');
  if (!key) return { text: source, ai: false, error: 'Chưa cấu hình Gemini API key, dùng nguyên nội dung gốc.' };
  const from = Date.now();
  let error = '';
  for (let i = 0; i < 2 && Date.now() - from < 40000; i++) { // nơi đăng bài chỉ chờ tối đa 120 giây
    try {
      const text = gemini_(key, source, recent, s);
      if (sameFacts_(source, text)) return { text: text, ai: true };
      error = 'AI làm sai lệch số liệu so với tin đăng, dùng nguyên nội dung gốc.';
    } catch (e) { error = 'Gemini lỗi, dùng nguyên nội dung gốc: ' + e.message; }
  }
  return { text: source, ai: false, error: error };
}
function gemini_(key, source, recent, s) {
  const prompt = [
    'Bạn là môi giới bất động sản viết bài đăng nhóm Facebook bằng tiếng Việt có dấu.',
    'Viết lại TIN GỐC thành một bài mới: đổi câu mở đầu, cách diễn đạt và thứ tự ý.',
    'Bắt buộc: giữ đúng mọi thông tin và viết mọi con số (giá, diện tích, số phòng, điện thoại) bằng chữ số y như tin gốc; không thêm thông tin, con số hay cam kết không có trong tin gốc.',
    'Chỉ trả về nội dung bài đăng, văn bản thuần, không markdown, không lời dẫn.',
    s.aiStyle ? 'Phong cách: ' + s.aiStyle : '',
    '--- TIN GỐC ---', source,
    recent.length ? '--- CÁC BẢN GẦN ĐÂY, HÃY VIẾT KHÁC ĐI ---\n' + recent.join('\n---\n') : '',
  ].filter(String).join('\n');
  const model = props_().getProperty('GEMINI_MODEL') || DEFAULT_MODEL;
  const r = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent', {
    method: 'post', contentType: 'application/json', headers: { 'x-goog-api-key': key }, muteHttpExceptions: true,
    payload: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { temperature: 1 } }),
  });
  const j = JSON.parse(r.getContentText() || '{}');
  if (r.getResponseCode() !== 200) throw new Error((j.error && j.error.message) || 'HTTP ' + r.getResponseCode());
  const c = (j.candidates || [])[0] || {};
  const text = ((c.content && c.content.parts) || []).filter(p => !p.thought).map(p => p.text || '').join('').replace(/\*\*/g, '').trim();
  if (!text || (c.finishReason && c.finishReason !== 'STOP')) throw new Error('AI trả về nội dung không trọn vẹn.');
  return text;
}

/* ---------- Máy trạm ---------- */
const WORKER = {
  poll: (q, who) => {
    props_().setProperty(hbKey_(who), String(Date.now()));
    if (scheduleDue_()) locked_(runSchedules_);
    return { status: state_().status, commands: rows_('TaiKhoanFB').filter(a => a.command && mine_(who)(a)).map(a => ({ id: a.id, name: a.name, command: a.command })) };
  },
  claim: (q, who) => {
    props_().setProperty(hbKey_(who), String(Date.now()));
    const job = locked_(() => reserve_(who, q.check === true));
    if (!job || job.wait) return job;
    const w = !job.template ? { text: job.row.content, ai: yes_(job.row.ai) } : write_(job.template, job.recent, settings_()); // gọi AI ngoài khoá để không chặn người dùng
    return locked_(() => {
      const st = state_(), r = rows_('BaiDang', (st.total || 0) + 50).find(x => x.id === job.row.id);
      if (!r || r.status !== 'posting') return null;
      if (st.status !== 'running' || st.runId !== r.runId) { // người dùng vừa bấm Dừng hoặc Tạm dừng
        if (r.tried && st.status === 'idle') { close_(r, { status: 'failed', error: r.error }); return null; }
        save_('BaiDang', r, Object.assign({ status: st.status === 'paused' && st.runId === r.runId ? 'queued' : 'cancelled' }, r.approvedBy ? {} : { accountId: '', accountName: '', templateId: '', templateName: '' }));
        return null;
      }
      if (!r.tried) countPost_(); // thử lại vẫn là một bài
      save_('BaiDang', r, { content: w.text, ai: String(w.ai) });
      if (w.error && st.aiError !== w.error) { logError_('tech', r.owner, w.error); setState_(Object.assign(st, { aiError: w.error })); }
      return { job: { id: r.id, accountId: r.accountId, groupId: r.groupId, groupName: r.groupName, content: w.text, check: r.tried === 'check', images: rows_('Anh').filter(i => i.templateId === r.templateId).map(i => i.id) } };
    });
  },
  image: q => {
    const f = DriveApp.getFileById(one_('Anh', q.id, 'ảnh').fileId);
    return { data: Utilities.base64Encode(f.getBlob().getBytes()) };
  },
  result: (q, who) => locked_(() => {
    const st = state_(), r = rows_('BaiDang', (st.total || 0) + 500).find(x => x.id === q.id);
    if (!r || r.status !== 'posting') return;
    const owner = rows_('TaiKhoanFB').find(x => x.id === r.accountId);
    if (owner && !mine_(who)(owner)) return; // bài của nơi chạy khác
    if (['success', 'pending', 'failed'].indexOf(q.status) < 0) fail_('Kết quả không hợp lệ.');
    if (q.accountStatus) {
      const a = rows_('TaiKhoanFB').find(x => x.id === r.accountId);
      if (a) save_('TaiKhoanFB', a, { status: q.accountStatus === 'blocked' ? 'blocked' : 'logged_out', note: String(q.error || '').slice(0, 300) });
      logError_('account', r.owner, 'Tài khoản Facebook "' + r.accountName + '" đã ngừng đăng: ' + q.error);
    }
    if (q.status === 'failed') retry_(st, r, String(q.error || 'Không rõ lỗi').slice(0, 500), q.check === true); else close_(r, { status: q.status, error: '' });
    if (st.runId === r.runId) setState_(Object.assign(st, { nextAt: Date.now() + settings_().delaySec * 1000 }));
  }),
  commandDone: (q, who) => locked_(() => {
    const a = rows_('TaiKhoanFB').find(x => x.id === q.id);
    if (!a || a.command !== q.command || !mine_(who)(a)) return; // người dùng đã ra lệnh khác
    if (q.command === 'delete' && !q.error) {
      removeAccount_(a);
      return;
    }
    const patch = { command: '', note: String(q.error || '').slice(0, 300) };
    if (['active', 'logged_out', 'blocked'].indexOf(q.status) >= 0) patch.status = q.status;
    if (q.uid) patch.uid = q.uid;
    if (q.groups) patch.note = 'Quét được ' + q.groups.length + ' nhóm, thêm mới ' + mergeGroups_(q.groups.filter(g => /^[\w.-]+$/.test(g.id)), a.id, false) + '.';
    save_('TaiKhoanFB', a, patch);
    if (q.error) logError_('account', a.addedBy, 'Tài khoản Facebook "' + a.name + '": ' + q.error);
  }),
  techError: q => locked_(() => logError_('tech', '', 'Máy trạm: ' + q.message)),
  /** GitHub Actions gọi để chuyển secret Gemini sang đây. */
  syncGemini: q => { if (!q.apiKey && !q.model) fail_('Chưa có secret GEMINI_API_KEY hoặc GEMINI_MODEL.'); setGemini_(q.apiKey, q.model); return { model: props_().getProperty('GEMINI_MODEL') || DEFAULT_MODEL }; },
};

/* ---------- Lịch và email ---------- */
function clock_() { const n = now_(); return { date: n.slice(0, 10), min: toMin_(n.slice(11, 16)), dow: dow_(n.slice(0, 10)) }; }
const toMin_ = hm => Number(String(hm).slice(0, 2)) * 60 + Number(String(hm).slice(3, 5));
/** '' chưa tới giờ | 'due' tới giờ | 'missed' lỡ giờ */
function dueState_(l, c) {
  if (!yes_(l.enabled) || l.lastFired === c.date) return '';
  if (l.date) { if (l.date < c.date) return 'missed'; if (l.date > c.date) return ''; }
  else if (String(l.days).split(',').indexOf(String(c.dow)) < 0) return '';
  const late = c.min - toMin_(l.time);
  return late < 0 ? '' : late <= GRACE_MIN ? 'due' : 'missed';
}
function scheduleDue_() { const c = clock_(); return rows_('Lich').some(l => dueState_(l, c)); }
function runSchedules_() {
  const c = clock_();
  rows_('Lich').forEach(l => {
    const d = dueState_(l, c);
    if (!d || (d === 'due' && state_().status !== 'idle')) return; // đang bận: chờ trong 60 phút
    save_('Lich', l, { lastFired: c.date, enabled: String(!l.date) });
    if (d === 'missed') { logError_('post', l.owner, 'Lịch "' + l.name + '" lúc ' + l.time + ' bị lỡ vì có lượt đăng khác chưa xong hoặc hệ thống gián đoạn.'); return; }
    try {
      const ok = drafts_(mail_(l.owner)).filter(x => x.status === 'approved');
      if (ok.length) { drop_('BanNhap', x => mail_(x.owner) === mail_(l.owner)); startApproved_(mail_(l.owner), ok, { repeat: ok[0].repeat }); } else start_(l.owner);
    } catch (e) { logError_('post', l.owner, 'Lịch "' + l.name + '" không chạy được: ' + e.message); }
  });
}
/** Chạy tự động mỗi 5 phút. */
function dinhKy() {
  locked_(() => {
    if (scheduleDue_()) runSchedules_();
    const p = props_(), off = state_().status === 'running' && rows_('TaiKhoanFB').filter(a => yes_(a.selected) && a.status === 'active' && Date.now() - seen_(a) > 10 * 60000).map(a => a.name).join(', ');
    if (off && !p.getProperty('DA_BAO_MAT_MAY')) { logError_('tech', state_().owner, 'Tài khoản ' + off + ' mất kết nối hơn 10 phút trong khi đang có lượt đăng. Hãy kiểm tra máy tính, Chrome và mạng.'); p.setProperty('DA_BAO_MAT_MAY', '1'); }
    if (!off) p.deleteProperty('DA_BAO_MAT_MAY');
    sendErrors_();
    sealUsers_();
  });
}
/** Gom lỗi thành một email: người quản trị nhận mọi lỗi, người đăng nhận lỗi tài khoản và lỗi đăng bài của mình. */
function sendErrors_() {
  const list = rows_('Loi', 500).filter(r => !yes_(r.notified));
  if (!list.length) return;
  const admin = mail_(settings_().alertEmail) || mail_(Session.getEffectiveUser().getEmail()), box = {};
  list.forEach(r => {
    const to = [admin];
    if (r.kind !== 'tech' && r.owner && to.indexOf(mail_(r.owner)) < 0) to.push(mail_(r.owner));
    to.filter(String).forEach(m => { (box[m] = box[m] || []).push(r); });
  });
  if (MailApp.getRemainingDailyQuota() < Object.keys(box).length) return;
  const label = { tech: 'Lỗi kỹ thuật', post: 'Lỗi đăng bài', account: 'Lỗi tài khoản Facebook' };
  Object.keys(box).forEach(m => MailApp.sendEmail({
    to: m, name: 'Mai Home Auto', subject: '[Mai Home Auto] ' + box[m].length + ' lỗi cần kiểm tra',
    body: box[m].map(r => r.time + '  ' + (label[r.kind] || r.kind) + '\n' + r.message).join('\n\n') + '\n\nXem chi tiết trong mục Báo cáo của phần mềm.',
  }));
  list.forEach(r => save_('Loi', r, { notified: 'true' }));
}

/* ---------- Báo cáo ---------- */
const utc_ = d => new Date(d + 'T00:00:00Z');
const iso_ = d => d.toISOString().slice(0, 10);
const dow_ = d => utc_(d).getUTCDay() || 7;
const plus_ = (d, n) => { const x = utc_(d); x.setUTCDate(x.getUTCDate() + n); return iso_(x); };
const dayDiff_ = (a, b) => Math.round((utc_(b) - utc_(a)) / 864e5);
function range_(key, today) {
  const y = Number(today.slice(0, 4)), m = Number(today.slice(5, 7)), first = (yy, mm) => iso_(new Date(Date.UTC(yy, mm - 1, 1)));
  const mon = plus_(today, 1 - dow_(today));
  switch (key) {
    case 'yesterday': return [plus_(today, -1), plus_(today, -1)];
    case 'week': return [mon, today];
    case 'lastWeek': return [plus_(mon, -7), plus_(mon, -1)];
    case 'month': return [first(y, m), today];
    case 'lastMonth': return [first(y, m - 1), plus_(first(y, m), -1)];
    case '3months': {
      const end = plus_(first(y, m - 2), -1), d = Math.min(Number(today.slice(8)), Number(end.slice(8))); // 31/5 lùi 3 tháng = ngày cuối tháng 2
      return [end.slice(0, 8) + ('0' + d).slice(-2), today];
    }
    case 'year': return [y + '-01-01', today];
    case 'lastYear': return [(y - 1) + '-01-01', (y - 1) + '-12-31'];
    default: return [today, today];
  }
}
function summary_(rows, from, to) {
  const list = rows.filter(r => { const d = String(r.time).slice(0, 10); return d >= from && d <= to && ['success', 'pending', 'failed'].indexOf(r.status) >= 0; });
  const group = (idKey, nameKey) => {
    const m = {};
    list.forEach(r => {
      const k = r[idKey] || '-', g = m[k] = m[k] || { name: '', ok: 0, failed: 0 };
      g.name = r[nameKey] || '(chưa gán)';
      if (r.status === 'failed') g.failed++; else g.ok++;
    });
    return Object.keys(m).map(k => m[k]).sort((a, b) => b.ok + b.failed - a.ok - a.failed);
  };
  const n = s => list.filter(r => r.status === s).length;
  return { ok: n('success') + n('pending'), pending: n('pending'), failed: n('failed'), byAccount: group('accountId', 'accountName'), byTemplate: group('templateId', 'templateName'), list: list.slice(-100).reverse().map(brief_) };
}

/* ---------- Cài đặt lần đầu (chạy lại bao nhiêu lần cũng không mất dữ liệu) ---------- */
function caiDatLanDau() {
  const p = props_(), ss = SpreadsheetApp.getActiveSpreadsheet() || book_();
  p.setProperty('SHEET_ID', ss.getId());
  ss.setSpreadsheetTimeZone(TZ);
  Object.keys(TABS).forEach(name => makeSheet_(ss, name));
  const me = mail_(Session.getEffectiveUser().getEmail());
  if (!rows_('Users').length) add_('Users', [{ email: me, name: '', addedBy: 'Cài đặt lần đầu', addedAt: now_() }]);
  if (!rows_('CaiDat').some(r => r.key === 'alertEmail')) add_('CaiDat', [{ key: 'alertEmail', value: me }]);
  if (!p.getProperty('KET_NOI')) p.setProperty('KET_NOI', (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ''));
  folder_();
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'dinhKy').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('dinhKy').timeBased().everyMinutes(5).create();
  console.log('Cài đặt xong. MÃ KẾT NỐI (giữ kín): ' + p.getProperty('KET_NOI'));
}
function onOpen() { SpreadsheetApp.getUi().createMenu('Mai Home Auto').addItem('Xem mã kết nối', 'xemMaKetNoi').addToUi(); }
function xemMaKetNoi() { SpreadsheetApp.getUi().alert('Mã kết nối (giữ kín):\n\n' + (props_().getProperty('KET_NOI') || 'Chưa có. Hãy chạy hàm caiDatLanDau trước.')); }
