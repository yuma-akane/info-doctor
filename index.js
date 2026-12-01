{
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const C = new URLSearchParams(location.search).get('c') || '';
const api = params => fetch(window.MANUAL_API + '?' + new URLSearchParams(Object.assign({ cid: C }, params)), { cache: 'no-store' })
  .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
const link = (m, q) => 'manual.html?' + new URLSearchParams(Object.assign({ c: C, m }, q ? { q } : {}));

function fail(title, msg){
  $('state').hidden = false; $('portal').hidden = true;
  $('state').innerHTML = '<div><h2></h2><p></p></div>';
  $('state').querySelector('h2').textContent = title;
  $('state').querySelector('p').textContent = msg;
}

function showList(json){
  $('client').textContent = json.client.name;
  document.title = json.client.name + ' 操作手冊';
  $('cards').innerHTML = json.manuals.map(m =>
    '<a class="card" href="' + esc(link(m.key)) + '"><b>' + esc(m.name) + '</b>' +
    (m.updatedAt ? '<span>更新於 ' + esc(new Date(m.updatedAt).toLocaleDateString('zh-TW')) + '</span>' : '') + '</a>').join('');
  $('state').hidden = true; $('portal').hidden = false;
}

function highlight(text, q){
  const t = esc(text), k = esc(q);
  const i = t.toLowerCase().indexOf(k.toLowerCase());
  return i < 0 ? t : t.slice(0, i) + '<mark>' + t.slice(i, i + k.length) + '</mark>' + t.slice(i + k.length);
}

$('sform').addEventListener('submit', e => {
  e.preventDefault();
  const q = $('q').value.trim();
  if (!q) { $('results').hidden = true; return; }
  $('results').hidden = false;
  $('rtitle').textContent = '搜尋中…';
  $('hits').innerHTML = '';
  api({ q }).then(json => {
    if (json.error) { $('rtitle').textContent = json.error; return; }
    $('rtitle').textContent = json.hits.length ? '找到 ' + json.hits.length + ' 筆「' + q + '」' : '找不到「' + q + '」，換個關鍵字試試';
    $('hits').innerHTML = json.hits.map(h =>
      '<a class="hit" href="' + esc(link(h.manual, q)) + '"><small>' + esc(h.manualName) + (h.section ? '　›　' + esc(h.section) : '') + '</small><p>' + highlight(h.snippet, q) + '</p></a>').join('');
  }).catch(err => { $('rtitle').textContent = '搜尋失敗（' + err.message + '），請稍後再試。'; });
});

if (!C) fail('連結不完整', '請使用我們提供給貴公司的專屬連結開啟。');
else if (!window.MANUAL_API || /PASTE_/.test(window.MANUAL_API)) fail('網站尚未設定', 'config.js 還沒有填入 API 網址。');
else api({}).then(json => json.error ? fail('無法開啟', json.error) : showList(json))
  .catch(err => fail('連線失敗', '無法讀取手冊清單（' + err.message + '），請稍後重新整理。'));
}
