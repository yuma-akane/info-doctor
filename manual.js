{
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const P = new URLSearchParams(location.search);
const C = P.get('c') || '', M = P.get('m') || '';
const API = window.MANUAL_API;
const STORE = 'manual:' + C + ':' + M;
const safeUrl = u => /^https?:/i.test(u || '') ? u : '';
const realUrl = u => { try { const x = new URL(u); if (x.hostname.endsWith('google.com') && x.pathname === '/url') return x.searchParams.get('q') || u; } catch (e) {} return u; };
const CN = /^([一二三四五六七八九十百]+|\d+)[、．.]\s*(.*)$/;
const norm = s => String(s || '').replace(/\s+/g, '').toLowerCase();
const store = {
  get(k){ try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
  set(k, v){ try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
};
$('back').href = 'index.html?' + new URLSearchParams({ c: C });

let doc = null;        // 目前的手冊資料
let order = [];        // 分頁依文件順序（含子分頁）
let curTab = null;     // 目前顯示的分頁
const tabUrl = (id, q) => 'manual.html?' + new URLSearchParams(Object.assign({ c: C, m: M, t: id }, q ? { q } : {}));

/* ---------- 文字樣式 ---------- */
function runs(b){
  const rs = b.runs && b.runs.length ? b.runs : [{ text: b.text || '' }];
  return rs.map(r => {
    let h = esc(r.text);
    if (r.bold) h = '<strong>' + h + '</strong>';
    if (r.italic) h = '<em>' + h + '</em>';
    const u = safeUrl(realUrl(r.link));
    if (u) h = '<a href="' + esc(u) + '" target="_blank" rel="noopener">' + h + '</a>';
    return h;
  }).join('');
}
const allItalic = b => b.runs && b.runs.length && b.runs.every(r => r.italic || !r.text.trim());

function figure(b){
  const ratio = b.width > 0 && b.height > 0 ? ' style="aspect-ratio:' + Number(b.width) + '/' + Number(b.height) + '"' : '';
  if (/^data:image\//.test(b.src || ''))
    return '<figure><button class="zoom" type="button" aria-label="放大圖片"><img src="' + esc(b.src) + '" alt="系統畫面截圖"></button></figure>';
  if (!(b.n >= 0)) return '';
  const h = /^[0-9a-f]{32}$/.test(b.h || '') ? ' data-h="' + b.h + '"' : '';
  return '<figure><button class="zoom wait" type="button" aria-label="放大圖片" data-n="' + Number(b.n) + '"' + h + ratio + '><img alt="系統畫面截圖" hidden></button></figure>';
}

/* ---------- 一個分頁 = 一頁 ---------- */
// 分頁的大標題（只取標題1；跟分頁同名的略過）
function headsOf(tab){
  const out = [];
  tab.blocks.forEach((b, i) => {
    if (b.type === 'h1' && norm(b.text) !== norm(tab.title)) out.push({ i, text: b.text.trim() });
  });
  return out;
}

function renderTab(tab){
  const blocks = tab.blocks;
  const out = [];
  let open = false, qaOpen = false;
  let faq = /常見問題|Q\s*&\s*A|FAQ/i.test(tab.title);
  const closeQa = () => { if (qaOpen) { out.push('</div>'); qaOpen = false; } };
  const openSec = (html) => { closeQa(); if (open) out.push('</section>'); out.push('<section class="sec">' + (html || '')); open = true; };

  // 分頁標題與所在位置（子分頁顯示上層分頁）
  const path = []; let p = tab;
  while (p && p.parentId) { p = order.find(t => t.id === p.parentId); if (p) path.unshift(p); }
  out.push((path.length ? '<p class="crumb">' + path.map(x => esc(x.title)).join(' › ') + '</p>' : '') +
           '<h2 class="pagehead">' + esc(tab.title) + '</h2>');
  const hs = headsOf(tab);
  if (hs.length > 1) out.push('<nav class="jump" aria-label="本頁大標題"><span>本頁：</span>' +
    hs.map(h => '<a href="#h' + h.i + '">' + esc(h.text) + '</a>').join('') + '</nav>');

  for (let i = 0; i < blocks.length; i++){
    const b = blocks[i];
    if (b.type === 'title' || b.type === 'subtitle') continue;
    if (b.type === 'h1') {
      const t = (b.text || '').trim();
      if (/常見問題|Q\s*&\s*A|FAQ/i.test(t)) faq = true;
      if (norm(t) === norm(tab.title)) continue; // 跟分頁同名的標題1不重複顯示（分頁名稱已經是頁面標題）
      const m = t.match(CN);
      openSec('<h2 class="h1" id="h' + i + '" data-title="' + esc(t) + '">' + (m ? '<span class="no">' + esc(m[1]) + '</span>' + esc(m[2]) : esc(t)) + '</h2>');
      continue;
    }
    if (!open) openSec('');
    if (b.type === 'h2') {
      closeQa(); out.push('<h3 class="h2">' + runs(b) + '</h3>');
    } else if (b.type === 'h3' || b.type === 'h4') {
      closeQa();
      if (faq) { out.push('<div class="qa"><h4 class="q">' + runs(b) + '</h4>'); qaOpen = true; }
      else out.push('<h4 class="h3">' + runs(b) + '</h4>');
    } else if (b.type === 'li') {
      const ordered = !!b.ordered, lid = b.listId, items = [];
      while (i < blocks.length && blocks[i].type === 'li' && blocks[i].listId === lid && !!blocks[i].ordered === ordered) items.push(blocks[i++]);
      i--;
      const tag = ordered ? 'ol' : 'ul';
      out.push('<' + tag + ' class="' + (ordered ? 'steps' : 'dots') + '">' + items.map(x => '<li>' + runs(x) + '</li>').join('') + '</' + tag + '>');
    } else if (b.type === 'table' && b.rows && b.rows.length) {
      const [head, ...body] = b.rows;
      const cls = head.length >= 3 && head.length <= 4 ? 'stack' : '';
      const cell = c => esc(c).replace(/\n+/g, '<br>');
      out.push('<div class="tbl"><table class="' + cls + '"><thead><tr>' + head.map(c => '<th>' + cell(c) + '</th>').join('') +
        '</tr></thead><tbody>' + body.map(r => '<tr>' + r.map((c, k) => '<td data-l="' + esc(head[k] || '') + '">' + cell(c) + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>');
    } else if (b.type === 'image') {
      out.push(figure(b));
    } else {
      if (!(b.text || '').trim()) continue;
      if (allItalic(b)) out.push('<aside class="note"><b>注意</b><p>' + esc(b.text) + '</p></aside>');
      else out.push('<p>' + runs(b) + '</p>');
      if (faq && qaOpen) closeQa();
    }
  }
  closeQa(); if (open) out.push('</section>');
  if (blocks.length === 0) out.push('<section class="sec"><p class="lead">這個分頁目前沒有內容，請從目錄選擇其他分頁。</p></section>');

  // 上一頁／下一頁
  const k = order.indexOf(tab), prev = order[k - 1], next = order[k + 1];
  if (prev || next) out.push('<nav class="pager" aria-label="換頁">' +
    (prev ? '<a href="' + esc(tabUrl(prev.id)) + '" data-t="' + esc(prev.id) + '"><small>‹ 上一頁</small>' + esc(prev.title) + '</a>' : '<span></span>') +
    (next ? '<a class="nx" href="' + esc(tabUrl(next.id)) + '" data-t="' + esc(next.id) + '"><small>下一頁 ›</small>' + esc(next.title) + '</a>' : '') + '</nav>');
  return out.join('\n');
}

/* ---------- 左側：分頁樹（子分頁縮排），目前分頁底下列標題1 ---------- */
function navHtml(parentId){
  const kids = order.filter(t => (t.parentId || null) === parentId);
  if (!kids.length) return '';
  return kids.map(t => {
    const isCur = t === curTab;
    const hs = isCur ? headsOf(t) : [];
    const sub = navHtml(t.id);
    return '<li><a class="tab' + (isCur ? ' cur' : '') + '" href="' + esc(tabUrl(t.id)) + '" data-t="' + esc(t.id) + '"' + (isCur ? ' aria-current="page"' : '') + '>' + esc(t.title) + '</a>' +
      (hs.length ? '<ul class="heads">' + hs.map(h => '<li><a href="#h' + h.i + '">' + esc(h.text) + '</a></li>').join('') + '</ul>' : '') +
      (sub ? '<ul class="kids">' + sub + '</ul>' : '') + '</li>';
  }).join('');
}

/* 捲到某個元素：自己算位置（扣掉固定在上方的搜尋列），不依賴 scrollIntoView */
function jumpTo(el){
  if (!el) return;
  const bar = $('sbar'), barH = bar && getComputedStyle(bar).position === 'sticky' ? bar.getBoundingClientRect().height : 0;
  window.scrollTo({ top: Math.max(0, el.getBoundingClientRect().top + scrollY - barH - 12), behavior: 'instant' });
}

/* ---------- 右下角導覽：顯示目前標題、外圈是閱讀進度，點開列出本分頁的標題1 ---------- */
let fabOpen = false;
function fabList(){
  const hs = headsOf(curTab);
  if (!hs.length) return '<p class="nv-empty">這個分頁沒有大標題。</p>';
  return hs.map((h, k) => '<button type="button" data-h="h' + h.i + '" class="' + (k === cur ? 'on' : k < cur ? 'done' : '') + '">' + esc(h.text) + '</button>').join('');
}
function openFab(v){
  fabOpen = v;
  $('panel').hidden = !v;
  $('scrim').classList.toggle('on', v);
  $('fab').classList.toggle('open', v);
  $('navBtn').setAttribute('aria-expanded', v ? 'true' : 'false');
  if (v) {
    $('panelTab').textContent = curTab ? curTab.title : '';
    $('list').innerHTML = fabList();
    const on = $('list').querySelector('.on');
    if (on) $('list').scrollTop = on.offsetTop - 60;
  }
}
$('navBtn').addEventListener('click', () => openFab(!fabOpen));
$('closeBtn').addEventListener('click', () => openFab(false));
$('scrim').addEventListener('click', () => openFab(false));
document.addEventListener('keydown', e => { if (e.key === 'Escape' && fabOpen) { openFab(false); $('navBtn').focus(); } });
$('list').addEventListener('click', e => {
  const b = e.target.closest('[data-h]'); if (!b) return;
  openFab(false); jumpTo(document.getElementById(b.dataset.h));
});
$('upBtn').addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));

// 進度圈：配合按鈕大小畫圓角外框（電腦是膠囊形、手機是圓形）
function sizeRing(){
  const btn = $('navBtn'), w = btn.offsetWidth + 10, h = btn.offsetHeight + 10;
  if (!btn.offsetWidth) return;
  $('ring').setAttribute('viewBox', '0 0 ' + w + ' ' + h);
  $('ring').querySelectorAll('rect').forEach(r => {
    r.setAttribute('x', 1.5); r.setAttribute('y', 1.5);
    r.setAttribute('width', w - 3); r.setAttribute('height', h - 3);
    r.setAttribute('rx', (h - 3) / 2);
  });
}
if ('ResizeObserver' in window) new ResizeObserver(sizeRing).observe($('navBtn')); else addEventListener('resize', sizeRing);

function showTab(id, opts = {}){
  curTab = order.find(t => t.id === id) || order[0];
  if (!curTab) return;
  $('main').innerHTML = renderTab(curTab);
  $('nav').innerHTML = navHtml(null);
  $('chips').innerHTML = order.map(t => '<a href="' + esc(tabUrl(t.id)) + '" data-t="' + esc(t.id) + '"' + (t === curTab ? ' class="on"' : '') + '>' +
    (t.level ? '› ' : '') + esc(t.title) + '</a>').join('');
  const on = $('chips').querySelector('.on');
  if (on) $('chips').scrollLeft = on.offsetLeft - ($('chips').clientWidth - on.offsetWidth) / 2;
  document.title = curTab.title + '｜' + doc.manual.name + '｜' + doc.client.name;
  if (fabOpen) openFab(false);
  if (opts.push) history.pushState({ t: curTab.id }, '', tabUrl(curTab.id, $('find').value.trim()));
  heads = [...document.querySelectorAll('#main h2.h1[id]')];
  headLinks = [...document.querySelectorAll('#nav .heads a')];
  cur = -1;
  watchImages();
  const q = $('find').value.trim();
  if (q) find(q, opts.keepScroll); else { clearMarks(); showOthers(''); $('cnt').textContent = ''; }
  if (!opts.keepScroll && !(q && marks.length)) {
    const h = opts.hash && document.getElementById(opts.hash);
    if (h) jumpTo(h); else window.scrollTo({ top: 0, behavior: 'instant' });
  }
  onScroll();
}

function render(json, opts = {}){
  doc = json;
  order = json.tabs.map(t => Object.assign({}, t, { parentId: t.parentId || null }));
  $('client').textContent = json.client.name;
  $('docTitle').textContent = json.manual.name;
  const sys = safeUrl(json.manual.systemUrl);
  $('sysBtn').hidden = !sys; if (sys) $('sysBtn').href = sys;
  $('sync').textContent = json.updatedAt ? '文件更新於 ' + new Date(json.updatedAt).toLocaleString('zh-TW') : '';
  $('state').hidden = true; $('wrap').hidden = false; $('sbar').hidden = false; $('chips').hidden = order.length < 2; $('fab').hidden = false;
  const want = opts.tab || new URLSearchParams(location.search).get('t');
  showTab(order.some(t => t.id === want) ? want : (order[0] && order[0].id), { keepScroll: opts.keepScroll, hash: location.hash.slice(1) });
}

/* ---------- 截圖：捲到附近才用 AJAX 載入，同時最多 3 張 ---------- */
let io = null, queue = [], active = 0, gen = 0;
function watchImages(){
  if (io) io.disconnect();
  queue = []; gen++;
  const boxes = document.querySelectorAll('.zoom.wait');
  if (!('IntersectionObserver' in window)) { boxes.forEach(enqueue); return; }
  io = new IntersectionObserver(entries => entries.forEach(e => {
    if (e.isIntersecting) { io.unobserve(e.target); enqueue(e.target); }
  }), { rootMargin: '1600px 0px' });
  boxes.forEach(b => io.observe(b));
}
function enqueue(box){ queue.push({ box, g: gen }); pump(); }
function pump(){
  while (active < 3 && queue.length) {
    const { box, g } = queue.shift();
    if (g !== gen || !box.isConnected) continue;
    active++;
    loadImage(box).finally(() => { active--; pump(); });
  }
}
/* 截圖存在瀏覽器（IndexedDB）：用截圖的內容指紋當鑰匙，下次打開不用再跟伺服器要；
   文件改了但截圖沒變，也照樣沿用。瀏覽器不支援或被禁用時，就直接向伺服器要。 */
const imgDB = (() => {
  let dbp = null;
  const open = () => dbp || (dbp = new Promise((res, rej) => {
    if (!('indexedDB' in window)) return rej(new Error('no idb'));
    const r = indexedDB.open('manual-images', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('img');
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  }));
  const req = (mode, fn) => open().then(db => new Promise((res) => {
    const tx = db.transaction('img', mode), q = fn(tx.objectStore('img'));
    tx.oncomplete = () => res(q && q.result); tx.onerror = tx.onabort = () => res(null);
  })).catch(() => null);
  return {
    get: k => req('readonly', st => st.get(k)),
    set: (k, v) => req('readwrite', st => st.put(v, k)),
    // 刪掉這份手冊已經用不到的截圖
    prune: (prefix, keep) => req('readwrite', st => {
      const q = st.openKeyCursor();
      q.onsuccess = () => { const c = q.result; if (!c) return; const k = String(c.key);
        if (k.startsWith(prefix) && !keep.has(k)) st.delete(c.key); c.continue(); };
      return null;
    })
  };
})();
const IMG_KEY = h => C + '|' + M + '|' + h;
const imgMemo = {};   // 這次開頁面已經載過的（換分頁再回來不用再讀）

function loadImage(box, retry = 1){
  const n = box.dataset.n, h = box.dataset.h, img = box.querySelector('img');
  const memoKey = h || ('n' + n);
  const done = src => { img.onload = () => { box.classList.remove('wait', 'err'); img.hidden = false; }; img.src = src; };
  if (imgMemo[memoKey]) { done(imgMemo[memoKey]); return Promise.resolve(); }
  const fromDB = h ? imgDB.get(IMG_KEY(h)) : Promise.resolve(null);
  return fromDB.then(src => {
    if (src) { imgMemo[memoKey] = src; done(src); return; }
    return fetch(API + '?' + new URLSearchParams({ cid: C, m: M, img: n }), { cache: 'no-store' })
      .then(r => r.json())
      .then(j => {
        if (!j.src || !/^data:image\//.test(j.src)) throw new Error(j.error || 'no image');
        const key = j.h || h;
        imgMemo[key || memoKey] = j.src; done(j.src);
        if (key) imgDB.set(IMG_KEY(key), j.src);
      });
  }).catch(() => {
    if (retry > 0) return loadImage(box, retry - 1);
    box.classList.add('err'); box.dataset.msg = '圖片載入失敗，點一下重試';
  });
}
function pruneImages(json){
  if (!json.imgs || !json.imgs.length) return;
  imgDB.prune(C + '|' + M + '|', new Set(json.imgs.map(IMG_KEY)));
}

/* ---------- 搜尋：這一頁標出所有符合處；其他分頁有的也列出來 ---------- */
let marks = [], at = -1;
function clearMarks(){
  document.querySelectorAll('#main mark').forEach(m => m.replaceWith(document.createTextNode(m.textContent)));
  $('main').normalize(); marks = []; at = -1;
}
function blockText(b){ return b.type === 'table' ? (b.rows || []).map(r => r.join(' ')).join(' ') : (b.text || ''); }
function countIn(tab, lq){
  let n = 0;
  tab.blocks.forEach(b => { const t = blockText(b).toLowerCase(); let i = 0; while ((i = t.indexOf(lq, i)) >= 0) { n++; i += lq.length; } });
  return n;
}
function showOthers(q){
  if (!q || !doc) { $('others').hidden = true; $('others').innerHTML = ''; return; }
  const lq = q.toLowerCase();
  const list = order.filter(t => t !== curTab).map(t => ({ t, n: countIn(t, lq) })).filter(x => x.n);
  $('others').hidden = !list.length;
  $('others').innerHTML = list.length ? '其他分頁也有：' + list.map(x =>
    '<a href="' + esc(tabUrl(x.t.id, q)) + '" data-t="' + esc(x.t.id) + '">' + esc(x.t.title) + ' <b>' + x.n + '</b></a>').join('') : '';
}
function find(q, keepScroll){
  clearMarks();
  q = q.trim();
  showOthers(q);
  if (!q) { $('cnt').textContent = ''; $('prev').disabled = $('next').disabled = true; return; }
  const lq = q.toLowerCase();
  const walker = document.createTreeWalker($('main'), NodeFilter.SHOW_TEXT, {
    acceptNode: n => n.parentElement.closest('.pager') ? 2 : n.nodeValue.toLowerCase().includes(lq) ? 1 : 2
  });
  const nodes = []; while (walker.nextNode()) nodes.push(walker.currentNode);
  nodes.forEach(n => {
    const s = n.nodeValue, low = s.toLowerCase(), frag = document.createDocumentFragment();
    let i, last = 0;
    while ((i = low.indexOf(lq, last)) >= 0) {
      frag.append(s.slice(last, i));
      const m = document.createElement('mark'); m.textContent = s.slice(i, i + q.length); frag.append(m); marks.push(m);
      last = i + q.length;
    }
    frag.append(s.slice(last)); n.replaceWith(frag);
  });
  $('prev').disabled = $('next').disabled = marks.length < 2;
  if (marks.length) {
    if (keepScroll) { at = 0; marks[0].classList.add('cur'); $('cnt').textContent = '1 / ' + marks.length; }
    else go(0);
  } else $('cnt').textContent = '這頁 0 筆';
}
function go(k){
  if (!marks.length) return;
  if (at >= 0 && marks[at]) marks[at].classList.remove('cur');
  at = (k + marks.length) % marks.length;
  marks[at].classList.add('cur');
  const r = marks[at].getBoundingClientRect(); window.scrollTo({ top: Math.max(0, r.top + scrollY - innerHeight / 2), behavior: 'instant' });
  $('cnt').textContent = (at + 1) + ' / ' + marks.length;
}

/* ---------- 捲動：目前讀到的大標題、閱讀進度、回到頂端 ---------- */
let heads = [], headLinks = [], cur = -1;
function onScroll(){
  $('upBtn').classList.toggle('off', scrollY < 400);
  let i = -1; for (let k = 0; k < heads.length; k++) if (heads[k].getBoundingClientRect().top < 160) i = k;
  if (i !== cur) { cur = i; headLinks.forEach((a, k) => a.classList.toggle('on', k === i)); }
  const now = i >= 0 ? (heads[i].dataset.title || heads[i].textContent.trim()) : (curTab ? curTab.title : '');
  if ($('nowText').textContent !== now) {
    $('nowText').textContent = now;
    $('navBtn').setAttribute('aria-label', '本分頁的標題選單，目前：' + now);
  }
  const max = document.documentElement.scrollHeight - innerHeight;
  const pct = max > 0 ? Math.min(100, Math.max(0, Math.round(scrollY / max * 100))) : 100;
  $('ringBar').setAttribute('stroke-dashoffset', 100 - pct);
  $('pct').textContent = '已讀 ' + pct + '%';
}
addEventListener('scroll', onScroll, { passive: true });
addEventListener('resize', onScroll);

/* ---------- 換分頁（不重新整理頁面，網址會跟著變，可直接分享） ---------- */
document.addEventListener('click', e => {
  const local = e.target.closest('a[href^="#h"]');          // 本頁大標題、左側目錄的標題1
  if (local && e.button === 0 && !e.ctrlKey && !e.metaKey) {
    e.preventDefault(); jumpTo(document.getElementById(local.getAttribute('href').slice(1))); return;
  }
  const a = e.target.closest('a[data-t]');
  if (!a || e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0 || !doc) return;
  e.preventDefault();
  const h = a.dataset.h;
  if (h && curTab && a.dataset.t === curTab.id) {        // 同一頁：直接捲過去
    jumpTo(document.getElementById(h));
    return;
  }
  showTab(a.dataset.t, { push: true, hash: h });
  if (h) { jumpTo(document.getElementById(h)); }
});
addEventListener('popstate', () => { if (doc) showTab(new URLSearchParams(location.search).get('t') || order[0].id); });

let timer;
$('find').addEventListener('input', e => { clearTimeout(timer); timer = setTimeout(() => find(e.target.value), 250); });
$('find').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); go(at + (e.shiftKey ? -1 : 1)); } });
$('prev').addEventListener('click', () => go(at - 1));
$('next').addEventListener('click', () => go(at + 1));

const lb = $('lb'), lbi = lb.querySelector('img');
$('main').addEventListener('click', e => {
  const box = e.target.closest('.zoom');
  if (!box) return;
  if (box.classList.contains('err')) { box.classList.remove('err'); box.classList.add('wait'); loadImage(box); return; }
  const img = box.querySelector('img');
  if (img.hidden || !img.src) return;
  lbi.src = img.src; lb.classList.add('show');
});
lb.addEventListener('click', () => lb.classList.remove('show'));
document.addEventListener('keydown', e => { if (e.key === 'Escape') lb.classList.remove('show'); });

/* ---------- 讀取：先顯示上次存下的內容，背景確認有沒有更新 ---------- */
function fail(title, msg){
  $('wrap').hidden = true; $('sbar').hidden = true; $('chips').hidden = true; $('fab').hidden = true; openFab(false);
  $('state').hidden = false;
  $('state').innerHTML = '<div><h2></h2><p></p></div>';
  $('state').querySelector('h2').textContent = title;
  $('state').querySelector('p').textContent = msg;
}

if (!C || !M) fail('連結不完整', '請從我們提供給貴公司的專屬連結進入。');
else if (!API || /PASTE_/.test(API)) fail('網站尚未設定', 'config.js 還沒有填入 API 網址。');
else {
  const q0 = P.get('q'); if (q0) $('find').value = q0;
  const cached = store.get(STORE);
  if (cached && cached.tabs && cached.manual) {
    render(cached);
    $('sync').textContent += '（檢查更新中…）';
  }
  fetch(API + '?' + new URLSearchParams({ cid: C, m: M }), { cache: 'no-store' })
    .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .then(json => {
      if (json.error) { store.set(STORE, null); return fail('無法開啟', json.error); }
      if (!json.tabs || !json.tabs.length) return fail('沒有內容', '這份手冊目前沒有內容。');
      store.set(STORE, json);
      pruneImages(json);
      if (!cached || cached.updatedAt !== json.updatedAt) {
        Object.keys(imgMemo).filter(k => k[0] === 'n').forEach(k => delete imgMemo[k]);   // 舊格式用編號當鑰匙，文件改過就作廢
        render(json, { tab: curTab && curTab.id, keepScroll: !!cached });
      } else {
        $('sync').textContent = '文件更新於 ' + new Date(json.updatedAt).toLocaleString('zh-TW');
      }
    })
    .catch(err => {
      if (cached) $('sync').textContent = $('sync').textContent.replace('（檢查更新中…）', '（目前離線，顯示上次的內容）');
      else fail('連線失敗', '無法讀取手冊（' + err.message + '），請稍後重新整理。');
    });
}
}
