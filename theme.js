/* 深淺色模式：預設跟系統設定；按右上角按鈕切換後記在瀏覽器。
   這支放在 <head>，在畫面畫出來前就套用，避免閃一下白底。 */
(function () {
  var KEY = 'manual-theme', root = document.documentElement;
  var saved = null;
  try { saved = localStorage.getItem(KEY); } catch (e) {}
  var mq = window.matchMedia ? matchMedia('(prefers-color-scheme: dark)') : null;
  function apply(t) {
    root.setAttribute('data-theme', t);
    var b = document.getElementById('themeBtn');
    if (b) b.setAttribute('aria-label', t === 'dark' ? '切換成淺色模式' : '切換成深色模式');
  }
  apply(saved || (mq && mq.matches ? 'dark' : 'light'));
  if (mq && mq.addEventListener) mq.addEventListener('change', function (e) { if (!saved) apply(e.matches ? 'dark' : 'light'); });
  document.addEventListener('DOMContentLoaded', function () {
    var b = document.getElementById('themeBtn');
    if (!b) return;
    apply(root.getAttribute('data-theme'));
    b.addEventListener('click', function () {
      saved = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      try { localStorage.setItem(KEY, saved); } catch (e) {}
      apply(saved);
    });
  });
})();
