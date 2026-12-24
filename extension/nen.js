// Tiến trình nền: mỗi 30 giây hỏi máy chủ có việc không, có thì mở cửa sổ Facebook để đăng rồi đóng lại.
const FB = 'https://www.facebook.com';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const link_ = async () => (await chrome.storage.local.get('link')).link || null;
let busy = false;

let opening;
async function api(action, data = {}) {
  const l = await link_();
  if (!l) throw new Error('Chưa kết nối');
  if (!await chrome.offscreen.hasDocument()) {
    opening ||= chrome.offscreen.createDocument({ url: 'mang.html', reasons: ['WORKERS'], justification: 'Gọi máy chủ Mai Home Auto' }).finally(() => { opening = null; });
    await opening;
  }
  const r = await chrome.runtime.sendMessage({ to: 'mang', url: l.apiUrl, body: JSON.stringify({ ...data, action, browserKey: l.key }) });
  if (r.error) throw new Error(r.error);
  let j;
  try { j = JSON.parse(r.text); } catch { throw new Error('Máy chủ trả lời không hợp lệ (HTTP ' + r.status + ')'); }
  if (!j.ok) {
    if (j.error === 'Trình duyệt chưa được kết nối.') await chrome.storage.local.remove('link'); // đã ngắt kết nối trên web
    throw new Error(j.error);
  }
  return j.data;
}
async function sure(action, data) {
  for (let i = 0; ; i++) {
    try { return await api(action, data); } catch (e) { if (i >= 8 || !await link_()) throw e; await sleep(Math.min(3000 * 2 ** i, 20000)); }
  }
}

/** Mở một cửa sổ riêng, không cướp con trỏ. Tab ẩn sẽ bị Chrome ngừng vẽ nên không dùng được. */
async function inWindow(path, fn, focused = false) {
  const w = await chrome.windows.create({ url: FB + path, focused, type: 'popup', width: 1100, height: 820 });
  const alive = setInterval(() => chrome.runtime.getPlatformInfo(), 20000);
  try {
    const tab = w.tabs[0].id;
    await loaded(tab);
    if (await call(tab, 'hidden').catch(() => false)) { await chrome.windows.update(w.id, { focused: true }); await sleep(1000); } // bị cửa sổ khác che kín: đưa lên trước
    return await fn(tab);
  } finally { clearInterval(alive); await chrome.windows.remove(w.id).catch(() => {}); }
}
async function loaded(tab) {
  await sleep(700);
  for (let i = 0; i < 90; i++) { if ((await chrome.tabs.get(tab)).status === 'complete') return; await sleep(500); }
}
async function call(tab, fn, ...args) {
  await chrome.scripting.executeScript({ target: { tabId: tab }, files: ['facebook.js'] });
  const [r] = await chrome.scripting.executeScript({ target: { tabId: tab }, func: async (name, a) => { try { return { ok: await globalThis.MHA[name](...a) }; } catch (e) { return { error: e.message, account: e.account }; } }, args: [fn, args] });
  if (!r?.result) throw new Error('Trang Facebook bị chuyển hướng giữa chừng. Hãy kiểm tra lại trong nhóm.');
  if (r.result.error) throw Object.assign(new Error(r.result.error), { accountStatus: r.result.account });
  return r.result.ok;
}

/** Lần trước không rõ bài đã lên chưa: tìm trong nhóm, ở trang bài của mình rồi trang bài chờ duyệt. Có rồi thì trả về trạng thái, chưa có thì null. */
async function posted(j, uid) {
  const path = '/groups/' + encodeURIComponent(j.groupId), look = p => inWindow(path + p, async tab => {
    await call(tab, 'check', uid);
    return new URL((await chrome.tabs.get(tab)).url).pathname.includes(p.split('/')[1]) ? call(tab, 'look', j.content) : 'khongro'; // bị chuyển sang trang khác
  });
  const mine = await look('/user/' + uid + '/');
  if (mine === 'co') return 'success';
  if (await look('/my_pending_content') === 'co') return 'pending';
  if (mine !== 'khong') throw new Error('Không kiểm tra được bài đã lên nhóm hay chưa nên không đăng lại, để tránh trùng. Hãy xem trong nhóm.');
  return null;
}
async function post(j) {
  const l = await link_(), images = [];
  if (j.check) { const s = await posted(j, l.uid); if (s) return s; }
  for (const id of j.images) images.push((await api('image', { id })).data);
  const path = '/groups/' + encodeURIComponent(j.groupId);
  return inWindow(path, async tab => {
    await call(tab, 'check', l.uid);
    if (!await call(tab, 'ready')) { // nhóm mua bán để ô viết bài ở tab Thảo luận
      await chrome.tabs.update(tab, { url: FB + path + '/buy_sell_discussion' });
      await loaded(tab);
      await call(tab, 'check', l.uid);
    }
    // Cửa sổ bị che thì Chrome ngừng vẽ và khung soạn bài đứng yên: đưa lên trước, tối đa 3 lần mỗi bài.
    let raised = 0;
    const watch = setInterval(async () => {
      if (raised < 3 && await call(tab, 'hidden').catch(() => false)) { raised++; await chrome.windows.update((await chrome.tabs.get(tab)).windowId, { focused: true }).catch(() => {}); }
    }, 8000);
    try { return await call(tab, 'post', j.content, images); } finally { clearInterval(watch); }
  });
}
async function command(c) {
  const l = await link_(), out = { id: c.id, command: c.command };
  try {
    if (c.command === 'scan') out.groups = await inWindow('/groups/joins/', async tab => { await call(tab, 'check', l.uid); return call(tab, 'scan'); });
    else if (c.command === 'login') { await inWindow('/', tab => call(tab, 'check', l.uid), true); out.status = 'active'; }
    else return;
  } catch (e) { out.error = e.message; out.status = e.accountStatus || ''; }
  await sure('commandDone', out);
}

async function tick() {
  if (!await link_()) return;
  const p = await api('poll'); // báo đang kết nối, kể cả lúc đang đăng bài
  if (busy) return;
  busy = true;
  try {
    for (const c of p.commands) await command(c);
    if (p.status !== 'running') return;
    const r = await api('claim', { check: true });
    if (!r?.job) return;
    const out = { id: r.job.id, check: true }; // check: bản này biết tìm lại bài trong nhóm
    try { out.status = await post(r.job); } catch (e) { Object.assign(out, { status: 'failed', error: e.message, accountStatus: e.accountStatus }); }
    await sure('result', out);
  } finally { busy = false; }
}
const safeTick = () => tick().catch(e => console.warn('Mai Home Auto:', e.message));

chrome.alarms.onAlarm.addListener(safeTick);
const arm = () => chrome.alarms.create('mha', { periodInMinutes: 0.5 });
chrome.runtime.onInstalled.addListener(arm);
chrome.runtime.onStartup.addListener(arm);
chrome.action.onClicked.addListener(() => chrome.tabs.create({ url: 'https://dangtin.maihome.net' }));

const ASK = {
  info: async () => ({ id: (await link_())?.id || null }),
  probe: async () => ({ uid: await inWindow('/', tab => call(tab, 'check', '')) }),
  link: async d => {
    await chrome.storage.local.set({ link: { id: String(d.id), key: String(d.key), uid: String(d.uid), apiUrl: String(d.apiUrl) } });
    await arm(); safeTick();
  },
};
chrome.runtime.onMessage.addListener((m, sender, reply) => {
  if (m.to !== 'nen' || !Object.hasOwn(ASK, m.type)) return;
  ASK[m.type](m.data || {}).then(data => reply({ data }), e => reply({ error: e.message }));
  return true;
});
