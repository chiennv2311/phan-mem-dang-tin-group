// Gọi máy chủ ở trang ẩn, vì tiến trình nền của Chrome bị ngắt nếu phải chờ AI quá 30 giây.
chrome.runtime.onMessage.addListener((m, _, reply) => {
  if (m.to !== 'mang') return;
  fetch(m.url, { method: 'POST', body: m.body, signal: AbortSignal.timeout(120000) })
    .then(async r => reply({ status: r.status, text: await r.text() }))
    .catch(e => reply({ error: e.message }));
  return true;
});
