import test from 'node:test';
import assert from 'node:assert/strict';
import { backend } from './gia-lap.js';

const eq = (a, b) => assert.deepEqual(JSON.parse(JSON.stringify(a)), b);
function ready({ groups = 4, accounts = 2, templates = 2 } = {}) {
  const be = backend();
  const login = be.call({ action: 'login', idToken: 'chu@example.com' }), token = login.data.token;
  const u = (action, d = {}) => be.call({ ...d, action, token }), w = (action, d = {}) => be.call({ ...d, action, secret: be.props.KET_NOI });
  const must = r => { assert.ok(r.ok, r.error); return r.data; };
  for (let i = 0; i < accounts; i++) must(u('addAccount', { name: 'FB' + i }));
  must(w('poll')).commands.forEach(c => must(w('commandDone', { id: c.id, command: c.command, status: 'active', uid: '1' })));
  for (let i = 0; i < templates; i++) must(u('saveTemplate', { name: 'Tin ' + i, content: `Bán căn ${70 + i}m2 giá 3,5 tỷ` }));
  must(u('addGroups', { text: Array.from({ length: groups }, (_, i) => `Nhóm ${i} https://www.facebook.com/groups/g${i}/`).join('\n') }));
  must(w('syncGemini', { apiKey: 'k' }));
  const step = (status = 'success', extra = {}) => { be.props.STATE = JSON.stringify({ ...JSON.parse(be.props.STATE), nextAt: 0 }); const c = must(w('claim')); if (!c?.job) return null; must(w('result', { id: c.job.id, status, ...extra })); return c.job; };
  return { be, u, w, must, step };
}

test('khoảng thời gian báo cáo', () => {
  const { get } = backend(), r = (k, d) => get(`range_('${k}','${d}')`);
  eq(r('today', '2026-12-22'), ['2026-12-22', '2026-12-22']);
  eq(r('yesterday', '2027-01-01'), ['2026-12-31', '2026-12-31']);
  eq(r('week', '2026-12-27'), ['2026-12-21', '2026-12-27']); // chủ nhật thuộc tuần bắt đầu thứ hai
  eq(r('lastWeek', '2026-12-22'), ['2026-12-14', '2026-12-20']);
  eq(r('lastMonth', '2027-01-15'), ['2026-12-01', '2026-12-31']);
  eq(r('3months', '2026-05-31'), ['2026-02-28', '2026-05-31']);
  eq(r('3months', '2026-12-22'), ['2026-09-22', '2026-12-22']);
  eq(r('lastYear', '2026-12-22'), ['2025-01-01', '2025-12-31']);
});

test('chỉ email được cấp quyền mới vào được, xoá quyền là mất phiên', () => {
  const { be, u, must } = ready();
  assert.match(be.call({ action: 'login', idToken: 'la@example.com' }).error, /chưa được cấp quyền/);
  assert.equal(be.call({ action: 'login', idToken: 'chu@example.com|app-khac' }).ok, false);
  assert.equal(be.call({ action: 'bootstrap', token: 'x' }).auth, true);
  assert.equal(be.call({ action: 'poll', secret: 'sai' }).ok, false);
  assert.equal(be.call({ action: 'constructor', token: 'x' }).ok, false);
  must(u('addUser', { email: 'B@example.com' }));
  const t2 = be.call({ action: 'login', idToken: 'b@example.com' }).data.token;
  assert.ok(be.call({ action: 'status', token: t2 }).ok);
  must(u('removeUser', { email: 'b@example.com' }));
  assert.equal(be.call({ action: 'status', token: t2 }).auth, true);
  assert.match(u('removeUser', { email: 'chu@example.com' }).error, /chính mình/);
});

test('xoay vòng tài khoản và tin đăng, lượt sau đổi tin trong cùng nhóm', () => {
  const { u, must, step, be } = ready();
  const runOnce = () => { must(u('start')); const j = []; for (let x; (x = step());) j.push(x); return j; };
  const a = runOnce();
  assert.equal(new Set(a.map(j => j.groupId)).size, 4);
  a.slice(1).forEach((j, i) => assert.notEqual(j.accountId, a[i].accountId));
  assert.equal(new Set(a.map(j => j.content)).size, 4);
  assert.equal(JSON.parse(be.props.STATE).status, 'idle');
  runOnce();
});

test('giãn cách tối thiểu 30 giây do máy chủ giữ', () => {
  const { u, w, must } = ready();
  must(u('start')); const j = must(w('claim')).job; must(w('result', { id: j.id, status: 'success' }));
  const c = must(w('claim')); assert.ok(c.wait > 29000 && c.wait <= 30000, JSON.stringify(c));
  assert.match(u('saveSettings', { settings: { delaySec: 5, alertEmail: 'a@b.co' } }).error, /30/);
});

test('tạm dừng, tiếp tục, dừng', () => {
  const { u, w, must, step } = ready();
  must(u('start')); assert.equal(u('start').ok, false); step();
  must(u('pause')); assert.equal(must(w('claim')), null);
  must(u('resume')); assert.ok(step());
  must(u('stop')); assert.equal(must(w('claim')), null);
  const s = must(u('status')); assert.equal(s.status, 'idle'); assert.equal(s.done, 2); assert.equal(s.left, 0);
  must(u('start'));
});

test('tài khoản bị chặn thì dừng dùng, nhóm còn lại chuyển sang tài khoản khác, email đúng người', () => {
  const { be, u, must, step } = ready();
  must(u('saveSettings', { settings: { delaySec: 30, alertEmail: 'quantri@example.com' } }));
  must(u('start'));
  const bad = step('failed', { error: 'bị chặn', accountStatus: 'blocked' });
  for (let j; (j = step());) assert.notEqual(j.accountId, bad.accountId);
  assert.equal(be.rows('TaiKhoanFB').find(a => a.id === bad.accountId).status, 'blocked');
  be.get('dinhKy()');
  assert.deepEqual(be.mails.map(m => m.to).sort(), ['chu@example.com', 'quantri@example.com']);
  be.get('dinhKy()'); assert.equal(be.mails.length, 2);
  const r = must(u('report', { range: 'today' })); assert.equal(r.ok, 3); assert.equal(r.failed, 1);
});

test('máy trạm chết giữa chừng: không đăng lại bài đó', () => {
  const { u, w, must } = ready();
  must(u('start')); const a = must(w('claim')).job, b = must(w('claim')).job;
  assert.notEqual(a.groupId, b.groupId);
  assert.equal(must(u('status')).failed, 1);
});

test('AI giữ số liệu; sai hoặc lỗi thì dùng tin gốc', () => {
  const { be, u, must } = ready();
  const id = be.rows('TinMau')[0].id, pv = () => must(u('preview', { id }));
  must(u('saveSettings', { settings: { delaySec: 30, alertEmail: 'a@b.co', hotline: '0912 345 678', contactName: 'Mai' } }));
  let r = pv(); assert.ok(r.ai); assert.match(r.content, /0912 345 678/);
  be.sim.gemini = 'sai'; r = pv(); assert.equal(r.ai, false); assert.match(r.content, /70m2 giá 3,5 tỷ/);
  be.sim.gemini = 'down'; r = pv(); assert.equal(r.ai, false); assert.match(r.error, /quá tải/);
  const same = (a, b) => be.get(`sameFacts_(${JSON.stringify(a)},${JSON.stringify(b)})`);
  assert.ok(same('giá 3.5 tỷ, gọi 0912345678', 'Gọi 0912.345.678, giá 3,5 tỷ'));
  assert.ok(!same('giá 3.5 tỷ', 'giá 3 tỷ')); assert.ok(!same('giá 5 tỷ', 'giá 5 tỷ, diện tích 80m2'));
});

test('lịch đăng: đúng giờ, một lần mỗi ngày, lỡ giờ thì báo', () => {
  const { be, u, w, must } = ready();
  const at = s => { be.sim.clock = Date.parse(s + '+07:00'); };
  at('2026-12-22T08:00:00');
  must(u('addSchedule', { name: 'Sáng', time: '08:30', days: [2] }));
  must(w('poll')); assert.equal(must(u('status')).status, 'idle');
  at('2026-12-22T08:31:00'); assert.equal(must(w('poll')).status, 'running');
  must(u('stop')); at('2026-12-22T08:40:00'); assert.equal(must(w('poll')).status, 'idle');
  at('2026-12-29T10:00:00'); must(w('poll')); assert.equal(must(u('status')).status, 'idle');
  assert.match(be.rows('Loi').at(-1).message, /bị lỡ/);
  must(u('addSchedule', { name: 'Một lần', time: '11:00', date: '2026-12-29', days: [] }));
  at('2026-12-29T11:00:00'); assert.equal(must(w('poll')).status, 'running');
  assert.equal(be.rows('Lich').at(-1).enabled, 'false');
});

test('máy trạm mất kết nối khi đang đăng: báo email một lần', () => {
  const { be, u, must } = ready();
  must(u('start')); be.sim.clock = Date.now() + 11 * 60000;
  be.get('dinhKy()'); be.get('dinhKy()');
  assert.equal(be.mails.filter(m => /mất kết nối/.test(m.body)).length, 1);
});

test('tối đa 10 tài khoản, không giới hạn tin đăng, mỗi nhóm nhận ngẫu nhiên một tin đã chọn', () => {
  const { be, u, must } = ready({ groups: 200, accounts: 10, templates: 30 });
  assert.match(u('addAccount', { name: 'x' }).error, /Tối đa 10/); assert.match(u('addBrowserAccount', { name: 'x', uid: '99999' }).error, /Tối đa 10/);
  const t = must(u('bootstrap')).templates; assert.equal(t.length, 30); const on = t.slice(0, 4).map(x => x.id); must(u('select', { tab: 'TinMau', on }));
  const xem = () => must(u('draftNew')).drafts, d = xem(), dem = on.map(i => d.filter(x => x.templateId === i).length);
  assert.equal(d.length, 200); assert.equal(dem.reduce((a, b) => a + b), 200); assert.ok(dem.every(n => n > 15 && n < 95), dem.join()); // chỉ tin đã chọn, tin nào cũng có
  assert.equal(new Set(d.map(x => x.accountId)).size, 10);
  const nhom = l => Object.fromEntries(l.map(x => [x.groupId, x.templateId])), a = nhom(d), b = nhom(xem()); assert.ok(Object.keys(a).filter(g => a[g] !== b[g]).length > 100); // soạn lại thì chia khác
});

test('cài đặt chạy lại không mất dữ liệu', () => {
  const { be } = ready(); const n = be.rows('Nhom').length, k = be.props.KET_NOI;
  be.get('caiDatLanDau()'); assert.equal(be.rows('Nhom').length, n); assert.equal(be.props.KET_NOI, k);
});

test('nhiều nơi chạy: xoay vòng đúng tài khoản, không đụng bài của nhau, khoá riêng từng Chrome', () => {
  const { be, u, w, must } = ready({ accounts: 1 });
  const k = must(u('addBrowserAccount', { name: 'Chrome', uid: '12345' })), x = (action, d = {}) => be.call({ ...d, action, browserKey: k.key });
  const approve = (extra = {}) => { must(u('draftNew')).drafts.forEach(d => must(u('draftWrite', { id: d.id }))); must(u('draftApprove', { ...extra, items: be.rows('BanNhap').map(d => ({ id: d.id, content: d.content })) })); };
  assert.equal(x('syncGemini', { apiKey: 'z' }).ok, false); assert.equal(be.call({ action: 'poll', browserKey: 'sai' }).ok, false);
  const go = () => { be.props.STATE = JSON.stringify({ ...JSON.parse(be.props.STATE), nextAt: 0 }); };
  assert.match(u('start').error, /phải được duyệt/);
  approve();
  const got = [];
  for (let i = 0; i < 20 && JSON.parse(be.props.STATE).status === 'running'; i++) {
    for (const call of [w, x]) {
      go(); const c = must(call('claim')); if (!c?.job) continue;
      const other = call === w ? x : w;
      assert.ok(must(other('claim')).wait); // nơi kia phải chờ, không đánh hỏng bài đang đăng
      must(other('result', { id: c.job.id, status: 'failed' }));
      if (other === x) assert.equal(be.rows('BaiDang').find(r => r.id === c.job.id).status, 'posting');
      must(call('result', { id: c.job.id, status: 'success' })); got.push(c.job.accountId);
    }
  }
  assert.equal(got.length + be.rows('BaiDang').filter(r => r.status === 'failed').length, 4);
  got.slice(1).forEach((a, i) => assert.notEqual(a, got[i]));
});

test('Chrome tắt: tài khoản khác vẫn chạy phần của mình, bài của Chrome thì chờ', () => {
  const { be, u, w, must, step } = ready({ accounts: 1 });
  const k = must(u('addBrowserAccount', { name: 'Chrome', uid: '12345' }));
  const d = must(u('draftNew')).drafts;
  must(u('draftApprove', { items: d.map(x => ({ id: x.id, content: 'Bài của ' + x.groupId })) }));
  be.props['HB_' + k.id] = '1';
  let n = 0; while (step()) n++; assert.equal(n, 2);
  assert.equal(must(u('status')).left, 2);
  const j = be.call({ action: 'claim', browserKey: k.key }).data.job; assert.equal(j.content, 'Bài của ' + j.groupId);
  must(u('accountCommand', { id: k.id, command: 'delete' })); assert.equal(be.rows('TaiKhoanFB').length, 1);
});

test('duyệt bài: chỉ đăng bài đã duyệt, chỉ duyệt được bài của mình', () => {
  const { be, u, w, must, step } = ready();
  const d = must(u('draftNew')).drafts; assert.equal(d.length, 4);
  assert.equal(must(w('claim')), null);
  assert.match(u('draftApprove', { items: [{ id: d[0].id, content: ' ' }] }).error, /trống/);
  must(u('addUser', { email: 'b@example.com' })); const t2 = be.call({ action: 'login', idToken: 'b@example.com' }).data.token;
  assert.equal(be.call({ action: 'draftApprove', token: t2, items: [{ id: d[0].id, content: 'x' }] }).ok, false);
  must(u('draftApprove', { items: [{ id: d[0].id, content: 'đã sửa' }] })); // bỏ 3 bài còn lại
  const calls = be.sim.calls, j = step(); assert.equal(j.content, 'đã sửa'); assert.equal(j.groupId, d[0].groupId); assert.equal(be.sim.calls, calls);
  assert.equal(step(), null); assert.equal(be.rows('BanNhap').length, 0); assert.equal(be.rows('BaiDang').at(-1).approvedBy, 'chu@example.com');
});

test('duyệt chờ lịch: đăng một lần đúng giờ, hôm sau chưa duyệt thì báo', () => {
  const { be, u, w, must } = ready(), at = s => { be.sim.clock = Date.parse(s + '+07:00'); };
  at('2026-12-22T08:00:00'); const k = must(u('addBrowserAccount', { name: 'Chrome', uid: '12345' }));
  must(u('addSchedule', { name: 'Sáng', time: '08:30', days: [1, 2, 3, 4, 5, 6, 7] }));
  const d = must(u('draftNew')).drafts; must(u('draftApprove', { wait: true, items: d.map(x => ({ id: x.id, content: 'ok' })) }));
  assert.equal(must(u('status')).status, 'idle');
  at('2026-12-22T08:31:00'); assert.equal(must(w('poll')).status, 'running'); must(u('stop'));
  at('2026-12-23T08:31:00'); assert.equal(must(w('poll')).status, 'idle'); assert.match(be.rows('Loi').at(-1).message, /phải được duyệt/);
});

test('đăng nhập bằng tên và mật khẩu khai báo trên Sheet', () => {
  const { be, u, must } = ready(), users = () => be.rows('Users'), set = (i, col, v) => { be.tabs.Users.getRange(i + 2, col, 1, 1).setValues([[v]]); };
  const vao = (username, password) => be.call({ action: 'loginUser', username, password });
  // Sheet cũ chưa có hai cột: định kỳ tự thêm, dữ liệu giữ nguyên
  be.tabs.Users.getRange(1, 6, 1, 2).setValues([['', '']]); be.get('dinhKy()');
  assert.equal(be.tabs.Users.getRange(1, 7, 1, 1).getValues()[0][0], 'Mật khẩu'); assert.equal(users()[0].email, 'chu@example.com');
  assert.equal(vao('', '').ok, false); assert.match(vao('mai', 'x').error, /không đúng/); assert.equal(vao('chu@example.com', '').ok, false);
  must(u('addUser', { email: 'mai@example.com' })); assert.equal(users()[1].password, '');
  set(1, 6, ' Mai '); set(1, 7, 'Mật khẩu 1');
  const t = must(vao('mai', 'Mật khẩu 1')).token, saved = users()[1].password;
  assert.match(saved, /^mh1\$\w+\$[0-9a-f]{64}$/); assert.equal(vao('mai', saved).ok, false); assert.equal(vao('mai', 'M?t kh?u 1').ok, false);
  const d = must(be.call({ action: 'bootstrap', token: t })); assert.equal(d.me, 'mai@example.com'); assert.equal(JSON.stringify(d).includes('mh1$'), false); assert.equal(d.users[1].hasPw, true);
  must(vao('MAI', 'Mật khẩu 1'));
  // đổi mật khẩu: phiên cũ mất, phiên Gmail còn, định kỳ băm mật khẩu mới
  const g = must(be.call({ action: 'login', idToken: 'mai@example.com' })).token;
  set(1, 7, '00123456'); assert.equal(be.call({ action: 'status', token: t }).auth, true); assert.ok(be.call({ action: 'status', token: g }).ok);
  be.get('dinhKy()'); assert.match(users()[1].password, /^mh1/); const t2 = must(vao('mai', '00123456')).token; assert.ok(be.call({ action: 'status', token: t2 }).ok);
  // quá ngắn thì không cho vào; sai nhiều lần thì khoá kể cả gõ đúng, Gmail vẫn vào được
  set(0, 6, 'chu'); set(0, 7, '1234'); be.get('dinhKy()'); assert.equal(users()[0].password, '1234'); assert.match(vao('chu', '1234').error, /ít nhất 8/);
  for (let i = 0; i < 5; i++) assert.match(vao('mai', 'sai' + i).error, /không đúng/);
  assert.match(vao('mai', '00123456').error, /quá 5 lần/); assert.ok(be.call({ action: 'login', idToken: 'mai@example.com' }).ok);
  delete be.cache[Object.keys(be.cache).find(k => be.cache[k] === '5')]; must(vao('mai', '00123456'));
  must(u('removeUser', { email: 'mai@example.com' })); assert.equal(be.call({ action: 'status', token: t2 }).auth, true); assert.equal(vao('mai', '00123456').ok, false);
});

test('lặp lại lượt đăng: nghỉ đúng giờ, đủ số lần, chỉ bài đã duyệt, bỏ bài lỗi, dừng được', () => {
  const { be, u, w, must } = ready({ groups: 3, accounts: 1, templates: 1 }), st = () => JSON.parse(be.props.STATE), T0 = Date.now();
  be.sim.clock = T0; const qua = ph => { be.sim.clock += ph * 60000; must(w('poll')); };
  const luu = (d = {}) => u('saveSettings', { settings: { delaySec: 30, alertEmail: 'chu@example.com', repeat: 'true', repeatRest: '30', repeatTimes: '2', ...d } });
  assert.match(luu({ repeatRest: '25' }).error, /nghỉ/); assert.match(luu({ repeatTimes: '11' }).error, /Số lần/); assert.match(luu({ repeatTimes: '0' }).error, /Số lần/); assert.match(luu({ repeatTimes: '' }).error, /Số lần/); must(luu());
  eq(Object.entries(must(u('bootstrap')).settings).filter(([k]) => k.startsWith('repeat')), [['repeat', 'true'], ['repeatRest', '30'], ['repeatTimes', '2']]);
  const duyet = (repeat, x = {}) => { const l = must(u('draftNew')).drafts; return u('draftApprove', { items: l.map(d => ({ id: d.id, content: 'Bài ' + d.groupId })), repeat, ...x }); };
  const luot = (xau = '') => { const out = []; for (let i = 0; i < 12; i++) { const c = must(w('claim')); if (c?.job) { out.push(c.job.groupId + ':' + c.job.content); must(w('result', { id: c.job.id, status: c.job.groupId === xau ? 'failed' : 'success', error: 'x' })); } else if (!c || st().restUntil > be.sim.clock) break; qua(0.6); } return out.sort(); };
  assert.match(duyet('60|2').error, /vừa thay đổi/); must(duyet('30|2'));
  assert.equal(luot('g1').length, 3); let s = must(u('status')); assert.equal(s.status, 'running'); assert.equal(s.round, 1); assert.ok(s.restUntil - be.sim.clock > 29 * 60000 && s.restUntil - be.sim.clock <= 30 * 60000);
  qua(25); assert.ok(must(w('claim')).wait > 0); assert.equal(be.rows('BaiDang').length, 3);
  // tạm dừng trong lúc nghỉ thì không chạy, tiếp tục thì chạy
  must(u('pause')); qua(6); assert.equal(must(w('claim')), null); must(u('resume'));
  assert.deepEqual(luot(), ['g0:Bài g0', 'g2:Bài g2']); assert.equal(st().round, 2); qua(30.1); assert.deepEqual(luot(), ['g0:Bài g0', 'g2:Bài g2']); assert.equal(st().status, 'idle'); assert.equal(must(u('status')).restUntil, 0);
  qua(30); assert.equal(must(w('claim')), null); assert.equal(be.rows('BaiDang').length, 7); assert.ok(be.rows('BaiDang').every(r => r.approvedBy));
  // nhiều lượt: xoá nhóm thì lượt sau bỏ nhóm đó; bấm Dừng lúc nghỉ thì thôi hẳn
  must(luu({ repeatTimes: '10' })); must(duyet('30|10')); for (let i = 0; i < 4; i++) { assert.equal(luot().length, 3); qua(30.1); }
  must(u('stop')); assert.equal(must(w('claim')), null); assert.equal(st().status, 'idle');
  // không gửi lựa chọn lặp (trang cũ) hoặc tắt: đăng một lượt; tắt vẫn nhớ lựa chọn
  must(duyet('')); luot(); assert.equal(st().status, 'idle'); must(luu({ repeat: undefined, repeatRest: undefined, repeatTimes: undefined })); assert.equal(must(u('bootstrap')).settings.repeatTimes, '10'); assert.match(duyet('30|10').error, /vừa thay đổi/);
  // mọi bài lỗi thì không lặp; tài khoản ngừng thì báo và dừng
  must(luu()); must(duyet('30|2')); for (let i = 0; i < 3; i++) { must(w('result', { id: must(w('claim')).job.id, status: 'failed', error: 'x' })); qua(0.6); } must(w('claim')); assert.equal(st().status, 'idle');
  must(duyet('30|2')); luot(); be.get(`save_('TaiKhoanFB', rows_('TaiKhoanFB')[0], { status: 'blocked' })`); qua(30.1); must(w('claim')); assert.equal(st().status, 'idle'); assert.ok(be.rows('Loi').some(l => /dừng lặp lại/.test(l.message)));
});

test('giá trị lặp lại lưu từ bản cũ (nghỉ 10 phút, đến khi dừng) được đưa về giới hạn mới', () => {
  const { be, u, w, must } = ready({ groups: 1, accounts: 1, templates: 1 }), dat = o => be.get(`Object.entries(${JSON.stringify(o)}).forEach(([k, v]) => { const r = rows_('CaiDat').find(x => x.key === k); if (r) save_('CaiDat', r, { value: v }); else add_('CaiDat', [{ key: k, value: v }]); })`);
  dat({ repeat: 'true', repeatRest: '10', repeatTimes: '0' }); const s = must(u('bootstrap')).settings; assert.equal(s.repeatRest, '30'); assert.equal(s.repeatTimes, '1');
  const l = must(u('draftNew')).drafts; must(u('draftApprove', { repeat: '30|1', items: l.map(d => ({ id: d.id, content: 'x' })) }));
  const st = () => JSON.parse(be.props.STATE); be.sim.clock = Date.now(); const dang = () => { must(w('poll')); let c = must(w('claim')); if (!c.job) { be.sim.clock += 2000; c = must(w('claim')); } must(w('result', { id: c.job.id, status: 'success' })); be.sim.clock += 40000; must(w('claim')); };
  be.props.STATE = JSON.stringify({ ...st(), repeat: '10|0' }); dang(); assert.equal(st().status, 'idle'); // lượt cũ "đến khi dừng" thì thôi lặp
  must(u('draftNew')); must(u('draftApprove', { repeat: '30|1', items: must(u('bootstrap')).drafts.map(d => ({ id: d.id, content: 'x' })) })); be.props.STATE = JSON.stringify({ ...st(), repeat: '10|1' }); dang(); assert.ok(st().restUntil - be.sim.clock > 29 * 60000);
});

test('duyệt chờ lịch giữ nguyên lựa chọn lặp lại; Sheet cũ được thêm cột', () => {
  const { be, u, must } = ready({ groups: 1, accounts: 1, templates: 1 }); const n = 15;
  be.tabs.BanNhap.getRange(1, n, 1, 1).setValues([['']]); be.get('dinhKy()'); assert.match(be.tabs.BanNhap.getRange(1, n, 1, 1).getValues()[0][0], /^Lặp lại/);
  must(u('saveSettings', { settings: { delaySec: 30, alertEmail: 'chu@example.com', repeat: 'true', repeatRest: '30', repeatTimes: '1' } }));
  const l = must(u('draftNew')).drafts; must(u('draftApprove', { wait: true, repeat: '30|1', items: l.map(d => ({ id: d.id, content: 'x' })) }));
  assert.equal(must(u('bootstrap')).drafts[0].repeat, '30|1');
  be.sim.clock = Date.parse('2027-01-05T08:00:00+07:00'); must(u('addSchedule', { name: 'S', time: '08:30', days: ['1', '2', '3', '4', '5', '6', '7'] })); be.sim.clock += 31 * 60000; be.get('dinhKy()');
  assert.equal(JSON.parse(be.props.STATE).repeat, '30|1'); assert.equal(JSON.parse(be.props.STATE).status, 'running');
});

test('số bài tối đa trong 1 ngày: kiểm tra giá trị, cộng mọi tài khoản, dừng cả khi đang lặp, sang ngày đăng tiếp', () => {
  const { be, u, w, must } = ready({ groups: 4, accounts: 2, templates: 1 }), st = () => JSON.parse(be.props.STATE), T0 = be.sim.clock = Date.parse('2027-01-05T08:00:00+07:00');
  const luu = (n, d = {}) => u('saveSettings', { settings: { delaySec: 30, alertEmail: 'chu@example.com', maxPerDay: n, ...d } }), lap = { repeat: 'true', repeatRest: '30', repeatTimes: '10' };
  must(w('poll')); assert.equal(must(u('bootstrap')).settings.maxPerDay, '100'); for (const n of ['0', '301', '', '1.5', 'abc', '-5']) assert.match(luu(n).error, /từ 1 đến 300/, n); must(luu('300')); must(luu(undefined)); assert.equal(must(u('bootstrap')).settings.maxPerDay, '300');
  const duyet = (repeat = '', x = {}) => u('draftApprove', { items: must(u('draftNew')).drafts.map(d => ({ id: d.id, content: 'x' })), repeat, ...x });
  const chay = () => { const nick = []; for (let i = 0; i < 40 && st().status === 'running'; i++) { be.sim.clock += st().restUntil > be.sim.clock ? 31 * 60000 : 40000; must(w('poll')); const c = must(w('claim')); if (c?.job) { nick.push(c.job.accountId); must(w('result', { id: c.job.id, status: nick.length === 2 ? 'failed' : 'success', error: 'x' })); } } return nick; };
  must(luu('3')); assert.match(duyet().error, /còn đăng được 3 bài/);
  must(luu('9', lap)); must(duyet('30|10')); const nick = chay(); assert.equal(nick.length, 9); assert.equal(new Set(nick).size, 2); assert.equal(st().status, 'idle'); // 4 + 3 + 2, rồi dừng
  assert.deepEqual({ ...must(u('status')).today }, { used: 9, max: 9 }); assert.ok(be.rows('Loi').some(l => /Đã đủ 9 bài hôm nay.*bỏ qua 1 nhóm còn lại và dừng lặp lại/.test(l.message))); assert.equal(be.rows('BaiDang').filter(r => r.status === 'queued').length, 0);
  assert.match(duyet().error, /còn đăng được 0 bài/);
  // đủ đúng lúc hết lượt thì không nghỉ chờ lượt sau; chờ lịch: tới giờ mà đã đủ thì cũng không đăng
  be.sim.clock = T0 + 864e5; must(w('poll')); assert.equal(must(u('status')).today.used, 0); must(luu('4', lap)); must(duyet('30|10')); assert.equal(chay().length, 4); assert.equal(st().status, 'idle'); assert.ok(!st().restUntil);
  must(duyet('', { wait: true })); must(u('addSchedule', { name: 'S', time: '10:00', days: ['1', '2', '3', '4', '5', '6', '7'] })); be.sim.clock = Date.parse('2027-01-06T10:01:00+07:00'); must(w('poll')); assert.equal(st().status, 'running'); assert.equal(must(w('claim')), null); assert.equal(st().status, 'idle');
  // bản mới cập nhật giữa ngày: đếm tiếp từ các bài đã có trong Sheet
  delete be.props.DEM_NGAY; assert.equal(must(u('status')).today.used, 3);
});

test('đăng luôn không chờ duyệt: AI viết ngay trước lúc đăng, sai số liệu thì dùng tin gốc, dừng và lặp lại đều đúng', () => {
  const { be, u, w, must } = ready({ groups: 5, accounts: 1, templates: 1 }), st = () => JSON.parse(be.props.STATE), T0 = be.sim.clock = Date.parse('2027-01-05T08:00:00+07:00'); must(w('poll'));
  const claim = () => { be.sim.clock += 40000; must(w('poll')); return must(w('claim'))?.job; }, xong = j => must(w('result', { id: j.id, status: 'success' }));
  must(u('saveSettings', { settings: { delaySec: 30, alertEmail: 'chu@example.com', repeat: 'true', repeatRest: '30', repeatTimes: '1' } })); assert.equal(must(u('bootstrap')).now, true);
  const l = must(u('draftNew')).drafts; must(u('draftWrite', { id: l[0].id })); must(u('draftWrite', { id: l[1].id }));
  const d = must(u('bootstrap')).drafts, items = l.map(x => ({ id: x.id, content: d.find(y => y.id === x.id).content })), sai = /trống nội dung/;
  assert.match(u('draftApprove', { items }).error, sai); assert.match(u('draftApprove', { items, now: true, wait: true }).error, sai); assert.match(u('draftApprove', { items: items.map(i => ({ ...i, content: '' })), now: true }).error, sai);
  const san = [items[0].content, items[1].content], n0 = be.sim.calls; items[1] = { id: items[1].id, content: '', writing: true }; // AI vừa viết xong mà trang chưa kịp nhận
  must(u('draftApprove', { items, now: true, repeat: '30|1' })); assert.equal(st().status, 'running'); assert.equal(be.sim.calls, n0); assert.equal(must(u('bootstrap')).drafts.length, 0);
  for (const c of san) { const j = claim(); assert.equal(j.content, c); xong(j); } assert.equal(be.sim.calls, n0);
  const j3 = claim(); assert.match(j3.content, /^Bản AI/); assert.equal(be.sim.calls, n0 + 1); xong(j3);
  be.sim.gemini = 'sai'; const j4 = claim(); assert.equal(j4.content, 'Bán căn 70m2 giá 3,5 tỷ'); xong(j4);
  be.sim.gemini = 'down'; const j5 = claim(); assert.equal(j5.content, 'Bán căn 70m2 giá 3,5 tỷ'); xong(j5); be.sim.gemini = 'ok';
  // lượt lặp dùng lại nội dung đã viết, không gọi AI nữa
  claim(); be.sim.clock += 31 * 60000; claim(); const n1 = be.sim.calls, lap = []; for (let i = 0; i < 8; i++) { const j = claim(); if (j) { lap.push(j.content); xong(j); } } const dau = [...san, j3.content, j4.content, j5.content];
  assert.ok(lap.length >= 4 && lap.every(c => dau.includes(c))); assert.equal(be.sim.calls, n1);
  // dừng thì bài chưa viết không đăng; xoá tin thì báo thất bại, không gọi AI
  be.sim.clock = T0 + 864e5; must(w('poll')); if (st().status !== 'idle') must(u('stop')); const moi = () => must(u('draftApprove', { items: must(u('draftNew')).drafts.map(x => ({ id: x.id, content: '', writing: true })), now: true }));
  moi(); must(u('stop')); assert.ok(!claim()); assert.equal(be.sim.calls, n1);
  moi(); must(u('deleteTemplate', { id: be.rows('TinMau')[0].id })); assert.ok(!claim()); assert.equal(be.sim.calls, n1); assert.equal(st().status, 'idle'); assert.equal(be.rows('BaiDang').filter(r => /đã bị xoá trước khi AI viết/.test(r.error)).length, 5);
});

test('bài lỗi được thử lại đúng 1 lần sau khi hết danh sách, không rõ đã lên chưa thì phải kiểm tra trước', () => {
  const { be, u, w, must } = ready({ groups: 3, accounts: 1, templates: 1 }), st = () => JSON.parse(be.props.STATE), T0 = be.sim.clock = Date.parse('2027-01-05T08:00:00+07:00'); must(w('poll'));
  const CHUA = 'Nút Đăng không sáng lên sau 60 giây, chưa đăng.', MO = 'Đã bấm Đăng nhưng Facebook không xác nhận. Hãy kiểm tra lại trong nhóm. [Facebook hiện: chưa đăng]';
  const bat = () => { if (be.props.STATE && st().status !== 'idle') must(u('stop')); const l = must(u('draftNew')).drafts; l.forEach(d => must(u('draftWrite', { id: d.id }))); must(u('draftApprove', { items: must(u('bootstrap')).drafts.map(d => ({ id: d.id, content: d.content })) })); };
  const claim = (d = { check: true }) => { be.sim.clock += 40000; must(w('poll')); return must(w('claim', d))?.job; }, tra = (j, status, d = {}) => must(w('result', { id: j.id, status, check: true, ...d })), loi = () => be.rows('Loi').length, bai = j => be.rows('BaiDang').find(r => r.id === j.id);
  // lỗi chắc chắn chưa đăng: để cuối, chưa báo lỗi, không tính thêm lượt trong ngày
  bat(); const a = claim(); tra(a, 'failed', { error: CHUA }); assert.equal(bai(a).status, 'queued'); assert.equal(loi(), 0); assert.equal(must(u('status')).retry, 1); assert.equal(must(u('status')).failed, 0);
  const b = claim(); tra(b, 'success'); const c = claim(); assert.ok(b.id !== a.id && c.id !== a.id); tra(c, 'failed', { error: MO });
  const a2 = claim(); assert.equal(a2.id, a.id); assert.equal(a2.content, a.content); assert.equal(a2.check, false); tra(a2, 'success'); assert.equal(bai(a).status, 'success'); assert.equal(bai(a).error, '');
  const c2 = claim(); assert.equal(c2.id, c.id); assert.equal(c2.check, true); tra(c2, 'failed', { error: MO }); assert.equal(bai(c).status, 'failed'); assert.match(bai(c).error, /^Đã thử lại 1 lần/); assert.equal(loi(), 1);
  assert.ok(!claim()); assert.equal(st().status, 'idle'); assert.equal(must(u('status')).today.used, 3); assert.equal(must(u('report', { range: 'today' })).failed, 1);
  // tiện ích cũ không kiểm tra được: không rõ thì không thử lại; tài khoản bị chặn: không thử lại
  bat(); const d = claim({}); must(w('result', { id: d.id, status: 'failed', error: MO })); assert.equal(bai(d).status, 'failed');
  // Dừng lại: bài chờ thử lại chốt là thất bại, giữ lỗi gốc
  const e = claim(); tra(e, 'failed', { error: CHUA }); must(u('stop')); assert.equal(bai(e).status, 'failed'); assert.equal(bai(e).error, CHUA); assert.ok(!claim());
  // bị ngắt giữa chừng: bản mới thử lại có kiểm tra
  bat(); const f = claim(); let g = claim(); assert.ok(!g); assert.equal(bai(f).tried, 'check'); tra(claim(), 'success'); tra(claim(), 'success'); g = claim(); assert.equal(g.id, f.id); assert.equal(g.check, true); tra(g, 'pending'); assert.ok(!claim()); assert.equal(st().status, 'idle');
  // đủ số bài trong ngày: bài chờ thử lại vẫn được thử, nhóm còn lại bị bỏ
  be.sim.clock = T0 + 864e5; must(w('poll')); bat(); must(u('saveSettings', { settings: { delaySec: 30, alertEmail: 'chu@example.com', maxPerDay: '1' } }));
  const h = claim(); tra(h, 'failed', { error: CHUA }); const h2 = claim(); assert.equal(h2.id, h.id); tra(h2, 'success'); assert.ok(!claim()); assert.equal(st().status, 'idle'); assert.equal(must(u('status')).today.used, 1);
  be.sim.clock += 864e5; must(w('poll')); must(u('saveSettings', { settings: { delaySec: 30, alertEmail: 'chu@example.com', maxPerDay: '100' } })); bat(); const k = claim(); tra(k, 'failed', { error: CHUA, accountStatus: 'blocked' }); assert.equal(bai(k).status, 'failed');
});
