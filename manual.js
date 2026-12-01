{
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const P = new URLSearchParams(location.search);
const C = P.get('c') || '', M = P.get('m') || '', Q0 = P.get('q') || '';
const safeUrl = u => /^https?:/i.test(u || '') ? u : '';
const realUrl = u => { try { const x = new URL(u); if (x.hostname.endsWith('google.com') && x.pathname === '/url') return x.searchParams.get('q') || u; } catch (e) {} return u; };
const CN = /^([一二三四五六七八九十百]+|\d+)[、．.]\s*(.*)$/;
$('back').href = 'index.html?' + new URLSearchParams({ c: C });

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

function render(json){
  // 多分頁文件：分頁開頭沒有標題 1 時，用分頁名稱當章節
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
      if (!/^data:image\//.test(b.src || '')) continue;
      out.push('<figure><button class="zoom" type="button" aria-label="放大圖片"><img src="' + esc(b.src) + '" alt="系統畫面截圖" loading="lazy"></button></figure>');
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
  if (sys) { $('sysBtn').href = sys; $('sysBtn').hidden = false; }
  $('sync').textContent = json.updatedAt ? '文件更新於 ' + new Date(json.updatedAt).toLocaleString('zh-TW') : '';
  $('state').hidden = true; $('wrap').hidden = false; $('sbar').hidden = false; $('chips').hidden = !named.length;
  wire();
  if (Q0) { $('find').value = Q0; find(Q0); }
  else if (location.hash) { const t = document.getElementById(location.hash.slice(1)); if (t) t.scrollIntoView(); }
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
    let s = n.nodeValue, low = s.toLowerCase(), i, frag = document.createDocumentFragment(), last = 0;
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
  if (at >= 0) marks[at].classList.remove('cur');
  at = (k + marks.length) % marks.length;
  marks[at].classList.add('cur');
  marks[at].scrollIntoView({ block: 'center' });
  $('cnt').textContent = (at + 1) + ' / ' + marks.length;
}

function wire(){
  let timer;
  $('find').addEventListener('input', e => { clearTimeout(timer); timer = setTimeout(() => find(e.target.value), 250); });
  $('find').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); go(at + (e.shiftKey ? -1 : 1)); } });
  $('prev').addEventListener('click', () => go(at - 1));
  $('next').addEventListener('click', () => go(at + 1));

  const lb = $('lb'), lbi = lb.querySelector('img');
  document.querySelectorAll('.zoom').forEach(b => b.addEventListener('click', () => { lbi.src = b.querySelector('img').src; lb.classList.add('show'); }));
  lb.addEventListener('click', () => lb.classList.remove('show'));
  document.addEventListener('keydown', e => { if (e.key === 'Escape') lb.classList.remove('show'); });

  const top = $('totop');
  top.addEventListener('click', () => window.scrollTo({ top: 0 }));
  const secs = [...document.querySelectorAll('section.sec')];
  const navLinks = [...document.querySelectorAll('#nav>li>a')], chipLinks = [...document.querySelectorAll('#chips a')];
  let cur = -1;
  const onScroll = () => {
    top.classList.toggle('show', scrollY > 600);
    let i = 0; for (let k = 0; k < secs.length; k++) if (secs[k].getBoundingClientRect().top < 140) i = k;
    if (i !== cur) {
      cur = i;
      navLinks.forEach((a, k) => { a.classList.toggle('on', k === i); a.parentElement.classList.toggle('open', k === i); });
      chipLinks.forEach((a, k) => { a.classList.toggle('on', k === i); if (k === i) { const c = a.parentElement; c.scrollLeft = a.offsetLeft - (c.clientWidth - a.offsetWidth) / 2; } });
    }
  };
  addEventListener('scroll', onScroll, { passive: true }); onScroll();
}

function fail(title, msg){
  $('state').innerHTML = '<div><h2></h2><p></p></div>';
  $('state').querySelector('h2').textContent = title;
  $('state').querySelector('p').textContent = msg;
}

if (!C || !M) fail('連結不完整', '請從我們提供給貴公司的專屬連結進入。');
else if (!window.MANUAL_API || /PASTE_/.test(window.MANUAL_API)) fail('網站尚未設定', 'config.js 還沒有填入 API 網址。');
else fetch(window.MANUAL_API + '?' + new URLSearchParams({ cid: C, m: M }), { cache: 'no-store' })
  .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
  .then(json => {
    if (json.error) return fail('無法開啟', json.error);
    if (!json.tabs || !json.tabs.length) return fail('沒有內容', '這份手冊目前沒有內容。');
    render(json);
  })
  .catch(err => fail('連線失敗', '無法讀取手冊（' + err.message + '），請稍後重新整理。'));
}
