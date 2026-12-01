{
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const C = new URLSearchParams(location.search).get('c') || '';
const API = window.MANUAL_API;
const store = {
  get(k){ try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
  set(k, v){ try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
};
const api = params => fetch(API + '?' + new URLSearchParams(Object.assign({ cid: C }, params)), { cache: 'no-store' })
  .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
const link = (m, q, t) => 'manual.html?' + new URLSearchParams(Object.assign({ c: C, m }, t ? { t } : {}, q ? { q } : {}));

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

/* ---------- 搜尋：有全文索引就在瀏覽器裡直接搜，沒有才問伺服器 ---------- */
let index = store.get('index:' + C);

function highlight(text, q){
  const t = esc(text), k = esc(q);
  const i = t.toLowerCase().indexOf(k.toLowerCase());
  return i < 0 ? t : t.slice(0, i) + '<mark>' + t.slice(i, i + k.length) + '</mark>' + t.slice(i + k.length);
}

function localSearch(q){
  const lq = q.toLowerCase(), hits = [];
  index.forEach(m => m.items.forEach(it => {
    // 新格式：[分頁ID, 分頁名稱, 標題1, 文字]；舊格式：[章節, 文字]
    const [tab, tabTitle, section, text] = it.length >= 4 ? it : [null, '', it[0], it[1]];
    const i = text.toLowerCase().indexOf(lq);
    if (i < 0 || hits.length >= 60) return;
    const s = Math.max(0, i - 30), e = i + q.length + 50;
    hits.push({ manual: m.key, manualName: m.name, tab, tabTitle, section, snippet: (s > 0 ? '…' : '') + text.substring(s, e) + (e < text.length ? '…' : '') });
  }));
  return hits;
}

function showHits(q, hits){
  $('rtitle').textContent = hits.length ? '找到 ' + hits.length + ' 筆「' + q + '」' : '找不到「' + q + '」，換個關鍵字試試';
  $('hits').innerHTML = hits.map(h =>
    '<a class="hit" href="' + esc(link(h.manual, q, h.tab)) + '"><small>' + [h.manualName, h.tabTitle, h.section && h.section !== h.tabTitle ? h.section : '']
      .filter(Boolean).map(esc).join('　›　') + '</small><p>' + highlight(h.snippet, q) + '</p></a>').join('');
}

function search(){
  const q = $('q').value.trim();
  if (!q) { $('results').hidden = true; return; }
  $('results').hidden = false;
  if (index) return showHits(q, localSearch(q));
  $('rtitle').textContent = '搜尋中…'; $('hits').innerHTML = '';
  api({ q }).then(json => json.error ? ($('rtitle').textContent = json.error) : showHits(q, json.hits))
    .catch(err => { $('rtitle').textContent = '搜尋失敗（' + err.message + '），請稍後再試。'; });
}

let timer;
$('sform').addEventListener('submit', e => { e.preventDefault(); search(); });
$('q').addEventListener('input', () => { if (!index) return; clearTimeout(timer); timer = setTimeout(search, 200); });

/* ---------- 讀取：先顯示上次存下的清單，背景更新 ---------- */
if (!C) fail('連結不完整', '請使用我們提供給貴公司的專屬連結開啟。');
else if (!API || /PASTE_/.test(API)) fail('網站尚未設定', 'config.js 還沒有填入 API 網址。');
else {
  const cached = store.get('list:' + C);
  if (cached) showList(cached);
  api({}).then(json => {
    if (json.error) { store.set('list:' + C, null); store.set('index:' + C, null); index = null; return fail('無法開啟', json.error); }
    store.set('list:' + C, json);
    showList(json);
    // 背景下載全文索引，之後搜尋就不用再等伺服器
    return api({ index: 1 }).then(ix => {
      if (ix.manuals) { index = ix.manuals; store.set('index:' + C, index); if ($('q').value.trim()) search(); }
    });
  }).catch(err => { if (!cached) fail('連線失敗', '無法讀取手冊清單（' + err.message + '），請稍後重新整理。'); });
}
}
