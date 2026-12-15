/* MIAU → Тильда: живая подгрузка страницы с GitHub Pages.
   В блок T123 страницы Тильды вставляется только заглушка (tools/tilda.py → tilda/stub/<страница>.html):
     <div id="miau-root"></div><script>…подключает этот файл с data-page="index.html"…</script>
   Скрипт берёт свежий index.html (или другую страницу) с GitHub Pages, переписывает адреса
   картинок на GitHub и ссылки между страницами на адреса Тильды и вставляет сайт в страницу.
   Поэтому правки через ?edit появляются в Тильде сами, примерно через 1–2 минуты после публикации. */
(function () {
  var D = document, me = D.currentScript;
  /* адрес сайта = откуда загружен сам загрузчик (…/assets/tilda-loader.js) — так сайт можно перенести на другой хостинг, поменяв только заглушку */
  var B = (me && me.getAttribute('data-base')) || (me && me.src ? me.src.split('?')[0].replace(/assets\/tilda-loader\.js$/, '') : '') || 'https://nikitazhuravlev229-star.github.io/miau-site/';
  var PAGES = {
    'index.html': '/miau', 'napravleniya.html': '/napravleniya', 'body.html': '/body', 'energy.html': '/energy',
    'beauty.html': '/beauty', 'connection.html': '/connection', 'soul.html': '/soul', 'manifest.html': '/manifest',
    'galereya.html': '/galereya', 'komanda.html': '/komanda', 'sertifikaty.html': '/sertifikaty',
    'kontakty.html': '/kontakty', 'dokumenty.html': '/dokumenty'
  };
  var page = (me && me.getAttribute('data-page')) || 'index.html';
  var root = D.getElementById('miau-root');
  if (!root || root.getAttribute('data-done')) return;
  root.setAttribute('data-done', '1');
  window.MIAU_BASE = B; window.MIAU_DOCS = PAGES['dokumenty.html'];

  function fix(html) {
    html = html.replace(/([\s"'(=,])assets\//g, '$1' + B + 'assets/');
    var names = Object.keys(PAGES).map(function (n) { return n.replace('.', '\\.'); }).join('|');
    return html.replace(new RegExp('(href=["\'])(' + names + ')([#?][^"\']*)?(?=["\'])', 'g'), function (m, q, n, rest) { return q + PAGES[n] + (rest || ''); });
  }
  function fail() {
    root.innerHTML = '<div style="min-height:70vh;display:flex;align-items:center;justify-content:center;padding:40px;font:16px/1.5 Manrope,system-ui,sans-serif;color:#2A030C;text-align:center">'
      + 'Страница не загрузилась. <a style="color:inherit;margin-left:6px" href="' + B + page + '">Открыть сайт MIAU</a></div>';
  }
  function load(el) {   /* ждём загрузку стиля или внешнего скрипта, но не дольше 4 с */
    return new Promise(function (ok) { var t = setTimeout(ok, 4000); el.onload = el.onerror = function () { clearTimeout(t); ok(); }; });
  }
  function clone(s) {
    var n = D.createElement('script');
    for (var i = 0; i < s.attributes.length; i++) if (s.attributes[i].name !== 'defer' && s.attributes[i].name !== 'async') n.setAttribute(s.attributes[i].name, s.attributes[i].value);
    if (!s.src) n.text = s.text; else n.async = false;
    return n;
  }

  var minute = Math.floor(Date.now() / 60000);
  fetch(B + page + '?m=' + minute, { cache: 'no-store' })
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.text(); })
    .then(function (src) {
      var doc = new DOMParser().parseFromString(fix(src), 'text/html');
      var head = doc.head, body = doc.body;
      if (body.className) D.body.className += ' ' + body.className;
      var tst = D.createElement('style');   /* убираем отступы и шрифт блока Тильды */
      tst.textContent = "#allrecords .t-rec{padding:0!important}#allrecords .t123{font-family:inherit}.t-body,#allrecords{background:#EFE4D6;color:#2A030C;font-family:'Manrope',system-ui,sans-serif}.t-tildalabel{display:none!important}";
      D.head.appendChild(tst);
      /* 1. стили и встроенные скрипты из <head> — по порядку */
      var waits = [], late = [];
      [].slice.call(head.children).forEach(function (el) {
        var tag = el.tagName;
        if (tag === 'LINK' && /stylesheet/.test(el.rel)) { var l = D.importNode(el, true); waits.push(load(l)); D.head.appendChild(l); }
        else if (tag === 'STYLE') D.head.appendChild(D.importNode(el, true));
        else if (tag === 'SCRIPT') { if (el.src) late.push(el); else D.head.appendChild(clone(el)); }
      });
      return Promise.all(waits).then(function () {
        /* 2. содержимое страницы без скриптов */
        var scripts = [].slice.call(body.querySelectorAll('script'));
        scripts.forEach(function (s) { s.parentNode.removeChild(s); });
        root.innerHTML = '';
        while (body.firstChild) root.appendChild(D.importNode(body.firstChild, true)), body.removeChild(body.firstChild);
        if (location.hash) { var t = D.getElementById(decodeURIComponent(location.hash.slice(1))); if (t) t.scrollIntoView(); }
        /* 3. внешние скрипты по порядку, как defer */
        return late.concat(scripts).reduce(function (p, s) {
          return p.then(function () { var n = clone(s); D.body.appendChild(n); return n.src ? load(n) : null; });
        }, Promise.resolve());
      });
    })
    .then(function () {
      if (location.hash) { var t = D.getElementById(decodeURIComponent(location.hash.slice(1))); if (t) t.scrollIntoView(); }
      try { window.dispatchEvent(new Event('resize')); } catch (e) {}
    })
    .catch(fail);
})();
