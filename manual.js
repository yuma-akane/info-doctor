{
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const P = new URLSearchParams(location.search);
const C = P.get('c') || '', M = P.get('m') || '', Q0 = P.get('q') || '';
const API = window.MANUAL_API;
const STORE = 'manual:' + C + ':' + M;
const safeUrl = u => /^https?:/i.test(u || '') ? u : '';
const realUrl = u => { try { const x = new URL(u); if (x.hostname.endsWith('google.com') && x.pathname === '/url') return x.searchParams.get('q') || u; } catch (e) {} return u; };
const CN = /^([一二三四五六七八九十百]+|\d+)[、．.]\s*(.*)$/;
const store = {
  get(k){ try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
  set(k, v){ try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
};
$('back').href = 'index.html?' + new URLSearchParams({ c: C });

/* ---------- 把文件區塊轉成 HTML ---------- */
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
  if (/^data:image\//.test(b.src || '')) // 舊格式：圖直接包在資料裡
    return '<figure><button class="zoom" type="button" aria-label="放大圖片"><img src="' + esc(b.src) + '" alt="系統畫面截圖"></button></figure>';
  if (!(b.n >= 0)) return '';
  return '<figure><button class="zoom wait" type="button" aria-label="放大圖片" data-n="' + Number(b.n) + '"' + ratio + '><img alt="系統畫面截圖" hidden></button></figure>';
}

function render(json){
  const blocks = json.tabs.length > 1
    ? json.tabs.flatMap(t => (t.blocks[0] && t.blocks[0].type === 'h1') ? t.blocks : [{ type: 'h1', text: t.title }].concat(t.blocks))
    : json.tabs[0].blocks;
  const toc = [], out = [];
  let open = false, faq = false, sub = 0, qaOpen = false;
  const closeQa = () => { if (qaOpen) { out.push('</div>'); qaOpen = false; } };
  const newSec = (num, title) => {
    closeQa(); if (open) out.push('</section>');
    const id = 's' + (toc.length + 1); sub = 0;
    faq = /常見問題|Q\s*&\s*A|FAQ/i.test(title);
    toc.push({ id, num, title, subs: [] });
    out.push('<section class="sec" id="' + id + '">' + (title ? '<h2 class="h1">' + (num ? '<span class="no">' + esc(num) + '</span>' : '') + esc(title) + '</h2>' : ''));
    open = true;
  };
  for (let i = 0; i < blocks.length; i++){
    const b = blocks[i];
    if (b.type === 'title' || b.type === 'subtitle') continue;
    if (b.type === 'h1') { const t = (b.text || '').trim(), m = t.match(CN); newSec(m ? m[1] : '', m ? m[2] : t); continue; }
    if (!open) newSec('', '');
    if (b.type === 'h2') {
      closeQa(); sub++; const id = toc.at(-1).id + '-' + sub;
      toc.at(-1).subs.push({ id, title: b.text });
      out.push('<h3 class="h2" id="' + id + '">' + runs(b) + '</h3>');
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

  const named = toc.filter(t => t.title);
  $('main').innerHTML = out.join('\n');
  $('nav').innerHTML = named.map(t => '<li><a href="#' + t.id + '"><span class="no">' + esc(t.num) + '</span>' + esc(t.title) + '</a>' +
    (t.subs.length ? '<ul>' + t.subs.map(s => '<li><a href="#' + s.id + '">' + esc(s.title) + '</a></li>').join('') + '</ul>' : '') + '</li>').join('');
  $('chips').innerHTML = named.map(t => '<a href="#' + t.id + '">' + esc(t.num ? t.num + '、' : '') + esc(t.title) + '</a>').join('');

  $('client').textContent = json.client.name;
  $('docTitle').textContent = json.manual.name;
  document.title = json.manual.name + '｜' + json.client.name;
  const sys = safeUrl(json.manual.systemUrl);
  $('sysBtn').hidden = !sys; if (sys) $('sysBtn').href = sys;
  $('sync').textContent = json.updatedAt ? '文件更新於 ' + new Date(json.updatedAt).toLocaleString('zh-TW') : '';
  $('state').hidden = true; $('wrap').hidden = false; $('sbar').hidden = false; $('chips').hidden = !named.length;

  secs = [...document.querySelectorAll('section.sec')];
  navLinks = [...document.querySelectorAll('#nav>li>a')];
  chipLinks = [...document.querySelectorAll('#chips a')];
  cur = -1; onScroll();
  watchImages();
  if ($('find').value.trim()) find($('find').value);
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
  }), { rootMargin: '1600px 0px' }); // 提前約兩個畫面開始載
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
function loadImage(box, retry = 1){
  return fetch(API + '?' + new URLSearchParams({ cid: C, m: M, img: box.dataset.n }), { cache: 'no-store' })
    .then(r => r.json())
    .then(j => {
      if (!j.src || !/^data:image\//.test(j.src)) throw new Error(j.error || 'no image');
      const img = box.querySelector('img');
      img.onload = () => { box.classList.remove('wait', 'err'); img.hidden = false; };
      img.src = j.src;
    })
    .catch(() => {
      if (retry > 0) return loadImage(box, retry - 1);
      box.classList.add('err'); box.dataset.msg = '圖片載入失敗，點一下重試';
    });
}

/* ---------- 手冊內搜尋：標出所有符合的字，可上下跳 ---------- */
let marks = [], at = -1;
function clearMarks(){
  document.querySelectorAll('#main mark').forEach(m => m.replaceWith(document.createTextNode(m.textContent)));
  $('main').normalize(); marks = []; at = -1;
}
function find(q){
  clearMarks();
  q = q.trim();
  if (!q) { $('cnt').textContent = ''; $('prev').disabled = $('next').disabled = true; return; }
  const lq = q.toLowerCase();
  const walker = document.createTreeWalker($('main'), NodeFilter.SHOW_TEXT, { acceptNode: n => n.nodeValue.toLowerCase().includes(lq) ? 1 : 2 });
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
  if (marks.length) go(0); else $('cnt').textContent = '0 筆';
}
function go(k){
  if (!marks.length) return;
  if (at >= 0 && marks[at]) marks[at].classList.remove('cur');
  at = (k + marks.length) % marks.length;
  marks[at].classList.add('cur');
  marks[at].scrollIntoView({ block: 'center' });
  $('cnt').textContent = (at + 1) + ' / ' + marks.length;
}

/* ---------- 只綁一次的事件 ---------- */
let secs = [], navLinks = [], chipLinks = [], cur = -1;
function onScroll(){
  $('totop').classList.toggle('show', scrollY > 600);
  let i = 0; for (let k = 0; k < secs.length; k++) if (secs[k].getBoundingClientRect().top < 140) i = k;
  if (i !== cur) {
    cur = i;
    navLinks.forEach((a, k) => { a.classList.toggle('on', k === i); a.parentElement.classList.toggle('open', k === i); });
    chipLinks.forEach((a, k) => { a.classList.toggle('on', k === i); if (k === i) { const c = a.parentElement; c.scrollLeft = a.offsetLeft - (c.clientWidth - a.offsetWidth) / 2; } });
  }
}
addEventListener('scroll', onScroll, { passive: true });
$('totop').addEventListener('click', () => window.scrollTo({ top: 0 }));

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
  $('wrap').hidden = true; $('sbar').hidden = true; $('chips').hidden = true;
  $('state').hidden = false;
  $('state').innerHTML = '<div><h2></h2><p></p></div>';
  $('state').querySelector('h2').textContent = title;
  $('state').querySelector('p').textContent = msg;
}

if (!C || !M) fail('連結不完整', '請從我們提供給貴公司的專屬連結進入。');
else if (!API || /PASTE_/.test(API)) fail('網站尚未設定', 'config.js 還沒有填入 API 網址。');
else {
  if (Q0) $('find').value = Q0;
  const cached = store.get(STORE);
  if (cached && cached.tabs) {
    render(cached);
    $('sync').textContent += '（檢查更新中…）';
  }
  fetch(API + '?' + new URLSearchParams({ cid: C, m: M }), { cache: 'no-store' })
    .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .then(json => {
      if (json.error) { store.set(STORE, null); return fail('無法開啟', json.error); }
      if (!json.tabs || !json.tabs.length) return fail('沒有內容', '這份手冊目前沒有內容。');
      store.set(STORE, json);
      if (!cached || cached.updatedAt !== json.updatedAt) {
        const y = scrollY;
        render(json);
        if (cached) window.scrollTo({ top: y });
      } else {
        $('sync').textContent = '文件更新於 ' + new Date(json.updatedAt).toLocaleString('zh-TW');
      }
      if (!cached && !Q0 && location.hash) { const t = document.getElementById(location.hash.slice(1)); if (t) t.scrollIntoView(); }
    })
    .catch(err => {
      if (cached) $('sync').textContent = $('sync').textContent.replace('（檢查更新中…）', '（目前離線，顯示上次的內容）');
      else fail('連線失敗', '無法讀取手冊（' + err.message + '），請稍後重新整理。');
    });
}
}
