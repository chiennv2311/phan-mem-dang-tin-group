// Cầu nối giữa trang dangtin.maihome.net và tiện ích.
document.documentElement.dataset.mhaExt = chrome.runtime.getManifest().version;
if (chrome.runtime.getManifest().update_url) document.documentElement.dataset.mhaStore = '1'; // cài từ Store: Chrome tự cập nhật
addEventListener('message', async e => {
  if (e.source !== window || e.origin !== location.origin || !e.data?.mha) return;
  const r = await chrome.runtime.sendMessage({ to: 'nen', type: e.data.type, data: e.data.data }).catch(x => ({ error: x.message }));
  postMessage({ mhaReply: e.data.mha, ...r }, location.origin);
});
