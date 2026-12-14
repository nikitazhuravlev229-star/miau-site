/* MIAU — режим правки текстов и фото прямо на сайте.
   Включается адресом с ?edit (например …/miau-site/?edit или …/manifest.html?edit).
   Посетители этот файл не загружают: его подключает site.js только при ?edit.
   Как работает:
   1) берёт исходный HTML страницы из GitHub (ветка main) и находит в нём те же текстовые элементы, что на экране;
   2) делает их редактируемыми (клик — и пиши);
   3) «Опубликовать» — меняет в исходнике только исправленные куски и одним коммитом отправляет в main
      (GitHub Pages обновляет сайт примерно за минуту).
   Тексты шапки, меню и подвала есть во всех страницах — их правка применяется ко всем HTML-файлам сразу.
   Для публикации нужен токен GitHub (fine-grained, только репозиторий miau-site, Contents: Read and write).
   Токен хранится только в этом браузере (localStorage), на сайт и в код не попадает. */
(function () {
  var OWNER = 'nikitazhuravlev229-star', REPO = 'miau-site', BRANCH = 'main', API = 'https://api.github.com/repos/' + OWNER + '/' + REPO;
  var PAGES = ['index.html', 'napravleniya.html', 'body.html', 'energy.html', 'beauty.html', 'connection.html', 'soul.html', 'manifest.html', 'galereya.html', 'komanda.html', 'sertifikaty.html', 'kontakty.html', 'dokumenty.html', '404.html'];
  var NAMES = { 'index.html': 'Главная', 'napravleniya.html': 'Направления', 'body.html': 'BODY', 'energy.html': 'ENERGY', 'beauty.html': 'BEAUTY', 'connection.html': 'CONNECTION', 'soul.html': 'SOUL', 'manifest.html': 'Манифест', 'galereya.html': 'Галерея', 'komanda.html': 'Команда', 'sertifikaty.html': 'Сертификаты', 'kontakty.html': 'Контакты', 'dokumenty.html': 'Документы', '404.html': '404' };
  var D = document, KEY = 'miauGhToken';
  var file = decodeURIComponent(location.pathname.split('/').pop() || 'index.html');
  if (PAGES.indexOf(file) < 0) file = 'index.html';
  var SKIP = { SCRIPT: 1, STYLE: 1, NOSCRIPT: 1, TEMPLATE: 1, SVG: 1, svg: 1, IFRAME: 1, VIDEO: 1, SELECT: 1, OPTION: 1, TEXTAREA: 1 };
  var MULTI = { P: 1, LI: 1, DD: 1, BLOCKQUOTE: 1, TD: 1, FIGCAPTION: 1 };
  var items = [], imgs = [], raw = '', bar, msg, cnt, DKEY = 'miauEditDraft:' + file;
  /* черновик: неопубликованные правки текста живут в localStorage этого браузера */
  function dkey(it) { return it.reg + '|' + it.tag + '|' + it.k + '|' + it.inner; }
  function drafts() { try { return JSON.parse(localStorage.getItem(DKEY) || '{}'); } catch (e) { return {}; } }
  function saveDrafts() { var d = {}; changed().forEach(function (it) { d[dkey(it)] = it.live.innerHTML; }); try { if (Object.keys(d).length) localStorage.setItem(DKEY, JSON.stringify(d)); else localStorage.removeItem(DKEY); } catch (e) {} }

  function token() { try { return localStorage.getItem(KEY) || ''; } catch (e) { return ''; } }
  function gh(path, opt) {
    opt = opt || {}; opt.headers = Object.assign({ Accept: 'application/vnd.github+json' }, opt.headers || {});
    var t = token(); if (t) opt.headers.Authorization = 'Bearer ' + t;
    return fetch(path.indexOf('http') === 0 ? path : API + path, opt).then(function (r) {
      if (!r.ok) return r.text().then(function (x) { var e = new Error(r.status + ' ' + x.slice(0, 160)); e.status = r.status; throw e; });
      return r.json();
    });
  }
  function b64dec(s) { var b = atob(s.replace(/\n/g, '')), u = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new TextDecoder().decode(u); }
  function getFile(path) { return gh('/contents/' + encodeURIComponent(path) + '?ref=' + BRANCH + '&t=' + Date.now(), { cache: 'no-store' }).then(function (j) { return b64dec(j.content); }); }
  function esc(s) { return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/ /g, '&nbsp;'); }
  function norm(s) { return (s || '').replace(/\s+/g, ' ').trim(); }
  function hasOwnText(el) { for (var n = el.firstChild; n; n = n.nextSibling) if (n.nodeType === 3 && n.nodeValue.trim()) return true; return false; }
  function path(el) { var p = []; while (el && el.parentElement && el.tagName !== 'BODY') { p.unshift([].indexOf.call(el.parentElement.children, el)); el = el.parentElement; } return p; }
  function resolve(p) { var el = D.body; for (var i = 0; i < p.length && el; i++) el = el.children[p[i]]; return el; }
  function region(el) { var r = el.closest && (el.closest('footer') ? 'footer' : el.closest('header') ? 'header' : ''); return r || ''; }

  /* ---------- оформление ---------- */
  var css = D.createElement('style');
  css.textContent =
    '[data-ed]{cursor:text;outline:1px dashed rgba(42,3,12,.0);outline-offset:3px;transition:outline-color .2s}' +
    'html.miau-edit [data-ed]:hover{outline-color:rgba(160,120,110,.8)}' +
    '[data-ed]:focus{outline:2px solid #2A030C !important;outline-offset:3px;background:rgba(239,228,214,.12)}' +
    '[data-ed].ed-ch{outline:2px solid rgba(239,228,214,.9) !important;box-shadow:0 0 0 4px rgba(42,3,12,.55)}' +
    '[data-ed].ed-bad{outline:2px dashed #2A030C !important}' +
    '.ed-bar{position:fixed;z-index:2147483000;left:50%;bottom:16px;transform:translateX(-50%);display:flex;flex-wrap:wrap;gap:8px;align-items:center;max-width:calc(100vw - 24px);padding:10px 12px;border-radius:14px;background:#2A030C;color:#EFE4D6;font:500 13px/1.3 Manrope,system-ui,sans-serif;box-shadow:0 10px 40px rgba(0,0,0,.35)}' +
    '.ed-bar button,.ed-bar select,.ed-bar input{font:inherit;color:#2A030C;background:#EFE4D6;border:0;border-radius:999px;padding:8px 14px;cursor:pointer}' +
    '.ed-bar button.ed-ghost{background:transparent;color:#EFE4D6;border:1px solid rgba(239,228,214,.5)}' +
    '.ed-bar button:disabled{opacity:.45;cursor:default}' +
    '.ed-bar input{cursor:text;width:220px;border-radius:8px}' +
    '.ed-msg{flex-basis:100%;font-size:12px;opacity:.85}' +
    '.ed-msg:empty{display:none}' +
    'html.ed-hl [data-ed]{outline:1px dashed rgba(160,120,110,.9)!important;outline-offset:3px}' +
    'html.ed-hl img[data-edimg]{outline:2px dashed rgba(160,120,110,.9);outline-offset:-2px}' +
    'img.ed-ch{outline:3px solid rgba(239,228,214,.95)!important;outline-offset:-3px}' +
    '.ed-imgbtn{position:fixed;z-index:2147483000;display:none;font:600 13px/1 Manrope,system-ui,sans-serif;color:#2A030C;background:#EFE4D6;border:0;border-radius:999px;padding:10px 16px;cursor:pointer;box-shadow:0 6px 24px rgba(0,0,0,.3)}' +
    '.ed-help{flex-basis:100%;font-size:12px;line-height:1.5;opacity:.9}' +
    '.ed-bar a{color:inherit}' +
    '.ed-posmode img[data-edimg]{cursor:crosshair!important}' +
    '.ed-imgbox{position:fixed;z-index:2147483000;display:none;gap:6px}' +
    '.ed-imgbox button{font:600 13px/1 Manrope,system-ui,sans-serif;color:#2A030C;background:#EFE4D6;border:0;border-radius:999px;padding:10px 16px;cursor:pointer;box-shadow:0 6px 24px rgba(0,0,0,.3)}' +
    '.ed-pick{position:fixed;inset:0;z-index:2147483001;background:rgba(20,2,6,.97);color:#EFE4D6;font:500 14px/1.4 Manrope,system-ui,sans-serif;display:flex;flex-direction:column}' +
    '.ed-pick header{display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:14px 18px;border-bottom:1px solid rgba(239,228,214,.2)}' +
    '.ed-pick header button{font:inherit;border:1px solid rgba(239,228,214,.5);background:transparent;color:#EFE4D6;border-radius:999px;padding:8px 14px;cursor:pointer}' +
    '.ed-pick header button[aria-pressed=true]{background:#EFE4D6;color:#2A030C}' +
    '.ed-pick .g{flex:1;overflow:auto;display:grid;grid-template-columns:repeat(auto-fill,minmax(110px,1fr));gap:6px;padding:12px 18px 24px;align-content:start}' +
    '.ed-pick .g button{position:relative;display:block;width:100%;height:0!important;min-height:0!important;padding:0 0 150% 0!important;margin:0;border:0;background:#000;cursor:pointer;overflow:hidden}' +
    '.ed-pick .g button.h{grid-column:span 2;padding-bottom:66.6%!important}' +
    '.ed-pick .g img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block}' +
    '.ed-pick .g span{position:absolute;left:4px;top:4px;background:rgba(0,0,0,.65);font-size:11px;padding:1px 5px;border-radius:4px}' +
    '.ed-pick .g button:hover{outline:3px solid #EFE4D6;outline-offset:-3px}';
  D.head.appendChild(css);

  /* ---------- панель ---------- */
  function ui() {
    bar = D.createElement('div'); bar.className = 'ed-bar';
    var sel = '<select aria-label="Страница">' + PAGES.map(function (p) { return '<option value="' + p + '"' + (p === file ? ' selected' : '') + '>' + NAMES[p] + '</option>'; }).join('') + '</select>';
    bar.innerHTML = '<strong>Правка сайта</strong>' + sel + '<span class="ed-cnt">0 изменений</span>' +
      '<button type="button" class="ed-save" disabled>Опубликовать</button><button type="button" class="ed-ghost ed-undo" disabled>Отменить всё</button>' +
      '<button type="button" class="ed-ghost ed-hlb" aria-pressed="false">Что можно править</button><button type="button" class="ed-ghost ed-hb">?</button>' +
      '<button type="button" class="ed-ghost ed-exit">Выйти</button><span class="ed-msg">Загружаю исходник страницы…</span>' +
      '<span class="ed-help" hidden><b>Текст:</b> кликни и пиши. Enter — готово, Shift+Enter — новая строка в абзаце, Esc — вернуть как было. ' +
      '<b>Фото:</b> наведи на фото → «Из фотосессии» (галереи Ольги Халитовой, номер как в галерее) или «С компьютера»; сожмётся само. «Кадр» → клик по лицу — оно встанет в центр рамки. ' +
      'Правки хранятся в этом браузере, пока не нажмёшь «Опубликовать» — можно обновить страницу или перейти на другую, ничего не пропадёт. ' +
      'Шапка и подвал меняются сразу на всех страницах. Сайт обновляется примерно через минуту после публикации. ' +
      'Тексты окна записи и чата здесь не правятся — их меняет разработчик. ' +
      'Токен для публикации: <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">создать на GitHub</a> → Only select repositories: miau-site → Repository permissions → Contents: Read and write.</span>';
    D.body.appendChild(bar);
    msg = bar.querySelector('.ed-msg'); cnt = bar.querySelector('.ed-cnt');
    bar.querySelector('select').onchange = function () { go(this.value + '?edit'); };
    bar.querySelector('.ed-exit').onclick = function () { go(location.pathname); };
    bar.querySelector('.ed-undo').onclick = undoAll;
    bar.querySelector('.ed-save').onclick = save;
    bar.querySelector('.ed-hb').onclick = function () { var h = bar.querySelector('.ed-help'); h.hidden = !h.hidden; };
    bar.querySelector('.ed-hlb').onclick = function () { var on = D.documentElement.classList.toggle('ed-hl'); this.setAttribute('aria-pressed', on); this.textContent = on ? 'Скрыть подсветку' : 'Что можно править'; };
  }
  function say(t) { msg.textContent = t || ''; }
  function changed() { return items.filter(function (it) { return it.live.classList.contains('ed-ch'); }); }
  function imgChanged() { return imgs.filter(function (im) { return im.next || im.pos; }); }
  function refresh() {
    var n = changed().length + imgChanged().length;
    cnt.textContent = n + ' ' + (n % 10 === 1 && n % 100 !== 11 ? 'изменение' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 'изменения' : 'изменений');
    bar.querySelector('.ed-save').disabled = !n; bar.querySelector('.ed-undo').disabled = !n;
  }
  function go(url) { if (imgChanged().length && !confirm('Новые фото ещё не опубликованы и при переходе пропадут (тексты сохранятся). Уйти?')) { bar.querySelector('select').value = file; return; } window.removeEventListener('beforeunload', guard); location.href = url; }
  function guard(e) { if (imgChanged().length) { e.preventDefault(); e.returnValue = ''; } }
  window.addEventListener('beforeunload', guard);

  /* ---------- сопоставление исходника и страницы ---------- */
  function build(src) {
    raw = src;
    var doc = new DOMParser().parseFromString(src, 'text/html');
    var seen = {}, seenT = {}, skipped = 0, liveBy = {};
    D.body.querySelectorAll('*').forEach(function (e) { if (SKIP[e.tagName] || e.closest('.ed-bar')) return; var t = e.tagName.toLowerCase() + '|' + norm(e.textContent); (liveBy[t] = liveBy[t] || []).push(e); });
    (function walk(el, inside) {
      for (var c = el.firstElementChild; c; c = c.nextElementSibling) {
        if (SKIP[c.tagName]) continue;
        var take = !inside && hasOwnText(c);
        if (take) {
          var inner = c.innerHTML, reg = region(c), tag = c.tagName.toLowerCase(), key = reg + '|' + tag + '|' + inner, k = (seen[key] = (seen[key] || 0) + 1) - 1;
          var tk = tag + '|' + norm(c.textContent), j = (seenT[tk] = (seenT[tk] || 0) + 1) - 1;
          var live = resolve(path(c));
          if (!(live && live.tagName.toLowerCase() === tag && norm(live.textContent) === norm(c.textContent))) live = (liveBy[tk] || [])[j];
          if (live && norm(live.textContent) === norm(c.textContent) && !live.closest('.ed-bar') && !live.hasAttribute('data-ed')) {
            items.push({ live: live, inner: inner, tag: tag, plain: !c.firstElementChild, k: k, reg: reg, text: c.textContent });
          } else { skipped++; (window.MIAU_EDIT_SKIPPED = window.MIAU_EDIT_SKIPPED || []).push(c.tagName + ' ' + norm(c.textContent).slice(0, 50) + ' | live: ' + (live ? live.tagName + ' ' + norm(live.textContent).slice(0, 50) : '-')); }
        }
        walk(c, inside || take);
      }
    })(doc.body, false);
    items.forEach(arm);
    /* раскрываем свёрнутые блоки (вопросы, документы), чтобы их текст тоже можно было править */
    [].forEach.call(D.querySelectorAll('main details'), function (d) { d.open = true; });
    /* фото: те же картинки в исходнике и на странице */
    var seenI = {};
    [].forEach.call(doc.body.querySelectorAll('img[src^="assets/"]'), function (c) {
      var src = c.getAttribute('src'); if (/\.svg$/i.test(src)) return;
      var k = (seenI[src] = (seenI[src] || 0) + 1) - 1;
      var live = [].filter.call(D.querySelectorAll('img'), function (x) { return x.getAttribute('src') === src; })[k];
      if (live && !live.closest('.ed-bar')) { live.setAttribute('data-edimg', ''); imgs.push({ live: live, src: src, k: k, orig: live.currentSrc || live.src }); }
    });
    var rest = drafts(), back = 0;
    items.forEach(function (it) { var v = rest[dkey(it)]; if (v != null) { it.live.innerHTML = v; mark(it, true); back++; } });
    if (back) refresh();
    say(back ? 'Восстановлены неопубликованные правки: ' + back + '. Проверь и нажми «Опубликовать».' : items.length ? 'Нажми на любой текст и исправь. Фото — наведи и выбери «Из фотосессии» или «С компьютера». Подсказки — кнопка «?»' + (skipped ? '. Не подключилось фрагментов: ' + skipped + ' (страница на сайте ещё не обновилась или текст собирается скриптом)' : '') : 'Не нашлось текстов для правки — обнови страницу через минуту.');
  }
  function arm(it) {
    var el = it.live;
    el.setAttribute('data-ed', '');
    el.setAttribute('contenteditable', it.plain ? 'plaintext-only' : 'true');
    if (el.contentEditable !== 'plaintext-only' && el.contentEditable !== 'true') el.setAttribute('contenteditable', 'true');
    el.spellcheck = true;
    el.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); if (e.shiftKey && MULTI[el.tagName]) D.execCommand('insertLineBreak'); else el.blur(); }
      if (e.key === 'Escape') { el.innerHTML = it.inner; mark(it); el.blur(); }
    });
    el.addEventListener('paste', function (e) { e.preventDefault(); var t = (e.clipboardData || window.clipboardData).getData('text/plain'); D.execCommand('insertText', false, t.replace(/\s*\n+\s*/g, ' ')); });
    if (!it.plain) el.addEventListener('focus', function () { if (!el.classList.contains('ed-ch')) el.innerHTML = it.inner; });
    el.addEventListener('input', function () { mark(it); });
    el.addEventListener('drop', function (e) { e.preventDefault(); });
  }
  function value(it) {
    if (it.plain) return esc(it.live.textContent);
    var c = it.live.cloneNode(true);
    c.querySelectorAll('[contenteditable],[data-ed]').forEach(function (x) { x.removeAttribute('contenteditable'); x.removeAttribute('data-ed'); });
    c.querySelectorAll('span[style],font').forEach(function (x) { while (x.firstChild) x.parentNode.insertBefore(x.firstChild, x); x.remove(); });
    c.querySelectorAll('[style]').forEach(function (x) { if (!/style=/.test(it.inner)) x.removeAttribute('style'); });
    return c.innerHTML.replace(/(<br\s*\/?>\s*)+$/i, '');
  }
  function mark(it, quiet) { it.live.classList.toggle('ed-ch', value(it) !== it.inner); it.live.classList.remove('ed-bad'); if (!quiet) { saveDrafts(); refresh(); } }
  function undoAll() {
    if (!confirm('Отменить все неопубликованные правки на этой странице?')) return;
    changed().forEach(function (it) { it.live.innerHTML = it.inner; it.live.classList.remove('ed-ch'); });
    imgChanged().forEach(function (im) { if (im.next) showImg(im, im.orig); if (im.pos) im.live.style.objectPosition = im.origPos; im.next = im.pos = null; im.live.classList.remove('ed-ch'); });
    saveDrafts(); refresh(); say('Правки отменены.');
  }

  /* ---------- замена фото ---------- */
  var ibtn = D.createElement('div'); ibtn.className = 'ed-imgbox';
  ibtn.innerHTML = '<button type="button" data-a="shoot">Из фотосессии</button><button type="button" data-a="file">С компьютера</button><button type="button" data-a="pos" title="Выбрать, какая часть фото видна в рамке">Кадр</button>';
  var ifile = D.createElement('input'); ifile.type = 'file'; ifile.accept = 'image/*'; ifile.hidden = true;
  var hovered = null;
  function placeBtn(e) {
    if (posIm || (e.target.closest && e.target.closest('.ed-bar, .ed-imgbox, .ed-pick'))) return;
    var hit = null;
    for (var i = 0; i < imgs.length; i++) {
      var r = imgs[i].live.getBoundingClientRect();
      if (r.width > 80 && r.height > 60 && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) { hit = imgs[i]; if (!e.target.closest('[data-ed]')) break; }
    }
    hovered = hit;
    if (!hit) { ibtn.style.display = 'none'; return; }
    var b = hit.live.getBoundingClientRect();
    var hd = D.querySelector('header'), ht = hd ? Math.max(0, hd.getBoundingClientRect().bottom) : 0;   /* не залезать на шапку */
    ibtn.style.display = 'flex'; ibtn.style.left = Math.max(12, b.left + 12) + 'px';
    ibtn.style.top = Math.min(Math.max(ht + 12, b.top + 12), Math.max(ht + 12, b.bottom - 52)) + 'px';
  }
  function showImg(im, url) {
    im.live.src = url; im.live.removeAttribute('srcset');
    var pic = im.live.parentElement; if (pic && pic.tagName === 'PICTURE') [].forEach.call(pic.querySelectorAll('source'), function (x) { x.srcset = url; });
  }
  function webp(file) {
    return new Promise(function (ok, bad) {
      var u = URL.createObjectURL(file), im = new Image();
      im.onload = function () {
        var max = 2000, sc = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight));
        var w = Math.round(im.naturalWidth * sc), h = Math.round(im.naturalHeight * sc), c = D.createElement('canvas'); c.width = w; c.height = h;
        c.getContext('2d').drawImage(im, 0, 0, w, h); URL.revokeObjectURL(u);
        var url = c.toDataURL('image/webp', 0.82);
        if (!/^data:image\/webp/.test(url)) url = c.toDataURL('image/jpeg', 0.85);
        ok({ url: url, w: w, h: h, ext: /webp/.test(url.slice(0, 20)) ? 'webp' : 'jpg' });
      };
      im.onerror = function () { bad(new Error('не удалось открыть файл')); };
      im.src = u;
    });
  }
  ibtn.onclick = function (e) {
    var b = e.target.closest('button'); e.preventDefault(); e.stopPropagation(); if (!b || !hovered) return;
    if (b.dataset.a === 'file') { ifile._for = hovered; ifile.value = ''; ifile.click(); }
    else if (b.dataset.a === 'pos') posStart(hovered); else pick(hovered);
  };
  /* кадр: клик по фото — эта точка становится центром кадра (object-position), можно кликать несколько раз */
  var posIm = null;
  function posStart(im) {
    if (getComputedStyle(im.live).objectFit !== 'cover') return say('У этого фото рамка не обрезает картинку — кадр менять не нужно.');
    posIm = im; D.documentElement.classList.add('ed-posmode'); ibtn.style.display = 'none';
    say('Кликни по фото в то место, которое должно быть в центре кадра (обычно лицо). Можно кликать несколько раз. Готово — Esc или клик мимо фото.');
  }
  function posEnd(t) { posIm = null; D.documentElement.classList.remove('ed-posmode'); if (t) say(t); }
  D.addEventListener('click', function (e) {
    if (!posIm) return;
    var el = posIm.live, r = el.getBoundingClientRect();
    if (e.target.closest('.ed-bar')) return posEnd('');
    e.preventDefault(); e.stopImmediatePropagation();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return posEnd(posIm.pos ? 'Кадр выбран. Нажми «Опубликовать», чтобы сохранить.' : '');
    var nw = el.naturalWidth, nh = el.naturalHeight; if (!nw || !nh) return;
    var sc = Math.max(r.width / nw, r.height / nh), ox = nw * sc - r.width, oy = nh * sc - r.height;
    var cur = getComputedStyle(el).objectPosition.split(' ');
    function frac(v, o) { var n = parseFloat(v); return /%$/.test(v) ? n / 100 : o > 0 ? n / o : .5; }
    function axis(o, cv, click, box) { if (o < 1) return 50; var off = frac(cv, o) * o + click - box / 2; return Math.round(Math.min(o, Math.max(0, off)) / o * 100); }
    var px = axis(ox, cur[0] || '50%', e.clientX - r.left, r.width), py = axis(oy, cur[1] || '50%', e.clientY - r.top, r.height);
    if (posIm.origPos == null) posIm.origPos = el.style.objectPosition;
    posIm.pos = px + '% ' + py + '%'; el.style.objectPosition = posIm.pos; el.classList.add('ed-ch'); refresh();
    say('Кадр: ' + posIm.pos + '. Кликни ещё, если нужно сдвинуть; готово — Esc или клик мимо фото.');
  }, true);
  D.addEventListener('keydown', function (e) { if (e.key === 'Escape' && posIm) posEnd(posIm.pos ? 'Кадр выбран. Нажми «Опубликовать», чтобы сохранить.' : ''); });
  ifile.onchange = function () { var f = ifile.files && ifile.files[0]; if (ifile._for && f) useImg(ifile._for, f); };
  /* выбор из фотосессий Ольги Халитовой: список — assets/shoot.json, превью и фото — с сервера галереи */
  var shoot = null;
  function pick(im) {
    ibtn.style.display = 'none';
    (shoot ? Promise.resolve(shoot) : fetch((window.MIAU_BASE || '') + 'assets/shoot.json?v=' + Date.now()).then(function (r) { return r.json(); }).then(function (j) { return (shoot = j); }))
      .then(function (j) {
        var box = D.createElement('div'); box.className = 'ed-pick';
        box.innerHTML = '<header><strong>Выбери фото</strong>' + j.galleries.map(function (g, i) { return '<button type="button" data-g="' + i + '" aria-pressed="' + (i === 0) + '">' + g.title + '</button>'; }).join('') +
          '<span style="flex:1"></span><span style="opacity:.7;font-size:12px">Номер на превью — как в галерее</span><button type="button" data-x>Закрыть</button></header><div class="g"></div>';
        D.body.appendChild(box);
        var grid = box.querySelector('.g');
        function show(i) {
          var g = j.galleries[i];
          [].forEach.call(box.querySelectorAll('[data-g]'), function (b) { b.setAttribute('aria-pressed', b.dataset.g == i); });
          grid.innerHTML = g.items.map(function (x) { return '<button type="button" data-k="' + x[1] + '" data-n="' + x[0] + '" data-gi="' + i + '"' + (x[2] === 'h' ? ' class="h"' : '') + '><img loading="lazy" src="' + j.thumb + g.base + x[1] + '.jpg" alt=""><span>И-' + x[0] + '</span></button>'; }).join('');
          grid.scrollTop = 0;
        }
        show(0);
        function close() { box.remove(); D.removeEventListener('keydown', esc1); }
        function esc1(e) { if (e.key === 'Escape') close(); }
        D.addEventListener('keydown', esc1);
        box.onclick = function (e) {
          var b = e.target.closest('button'); if (!b) return;
          if (b.hasAttribute('data-x')) return close();
          if (b.dataset.g != null) return show(+b.dataset.g);
          if (b.dataset.k) {
            var g = j.galleries[+b.dataset.gi], n = b.dataset.n; close(); say('Загружаю И-' + n + ' из фотосессии…');
            fetch(j.full + g.base + b.dataset.k + '.jpg', { mode: 'cors' }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.blob(); })
              .then(function (bl) { useImg(im, bl, 'И-' + n); }, function () { say('Не получилось загрузить фото из галереи (возможно, она уже закрыта — открыта до 11.01.2027). Скачай файл и выбери «С компьютера».'); });
          }
        };
      }, function () { say('Не получилось открыть список фотосессий.'); });
  }
  function useImg(im, f, label) {
    say('Сжимаю фото…');
    webp(f).then(function (r) {
      im.next = r; showImg(im, r.url); im.live.classList.add('ed-ch'); refresh();
      say((label ? label + ': ' : '') + 'фото заменено в черновике (' + r.w + '×' + r.h + ', ' + Math.round(r.url.length * 0.75 / 1024) + ' КБ). Нажми «Опубликовать», чтобы сохранить.');
    }, function (e) { say('Не получилось: ' + e.message); });
  };
  function applyImgs(src, list) {   /* меняет src картинки, srcset её <picture> и ссылку на полный размер */
    var miss = [];
    list.forEach(function (c) {
      var needle = 'src="' + c.src + '"', all = [], i = -1;
      while ((i = src.indexOf(needle, i + 1)) >= 0) { var t = src.lastIndexOf('<', i); if (src.slice(t, t + 4) === '<img') all.push(i); }
      var at = all[c.k]; if (at == null) { miss.push(c); return; }
      var ts = src.lastIndexOf('<img', at), te = src.indexOf('>', at) + 1, tag = src.slice(ts, te);
      var pre = src.slice(0, ts), post = src.slice(te), swap = c.path !== c.src;
      if (c.pos) {
        var op = 'object-position: ' + c.pos, st = tag.match(/\sstyle="([^"]*)"/);
        tag = !st ? tag.replace(/^<img/, '<img style="' + op + '"')
          : /object-position\s*:/.test(st[1]) ? tag.replace(st[0], st[0].replace(/object-position\s*:[^;"]*/, op))
          : tag.replace(st[0], ' style="' + op + '; ' + st[1] + '"');
      }
      if (!swap) { src = pre + tag + post; return; }
      tag = tag.replace(needle, 'src="' + c.path + '"').replace(/\swidth="\d+"/, ' width="' + c.w + '"').replace(/\sheight="\d+"/, ' height="' + c.h + '"').replace(/\ssrcset="[^"]*"/, '');
      var ps = pre.lastIndexOf('<picture'), pe = pre.lastIndexOf('</picture>');
      if (ps > pe && ts - ps < 2000) pre = pre.slice(0, ps) + pre.slice(ps).replace(/srcset="[^"]*"/g, 'srcset="' + c.path + '"');
      var as = pre.search(/<(a|button)\b[^<]*$/);
      if (as >= 0) pre = pre.slice(0, as) + pre.slice(as).replace(/(href|data-full)="assets\/[^"]+\.(webp|jpe?g|png)"/, '$1="' + c.path + '"');
      src = pre + tag + post;
    });
    return { src: src, miss: miss };
  }

  /* клики по ссылкам и кнопкам, которые правятся, не уводят со страницы; переходы по сайту сохраняют ?edit */
  D.addEventListener('click', function (e) {
    if (e.target.closest('.ed-bar')) return;
    if (e.target.closest('[data-ed]')) { e.preventDefault(); e.stopPropagation(); return; }
    var a = e.target.closest('a[href]');
    if (a && /^[\w-]+\.html(#.*)?$|^\.?\/?$/.test(a.getAttribute('href'))) { e.preventDefault(); var h = a.getAttribute('href').split('#'); go((h[0] || 'index.html') + '?edit' + (h[1] ? '#' + h[1] : '')); }
  }, true);

  /* ---------- публикация ---------- */
  function spans(src) { var r = {}; ['header', 'footer'].forEach(function (t) { var a = src.indexOf('<' + t + ' '), b = a < 0 ? -1 : src.indexOf('</' + t + '>', a); if (a < 0) a = src.indexOf('<' + t + '>'), b = a < 0 ? -1 : src.indexOf('</' + t + '>', a); r[t] = [a, b]; }); return r; }
  function where(i, sp) { return sp.header[0] >= 0 && i > sp.header[0] && i < sp.header[1] ? 'header' : sp.footer[0] >= 0 && i > sp.footer[0] && i < sp.footer[1] ? 'footer' : ''; }
  function apply(src, list) {   /* list: [{inner, tag, k, reg, val}] → новый текст + не найденные */
    var sp = spans(src), hits = [], miss = [];
    list.forEach(function (c) {
      var needle = '>' + c.inner + '</' + c.tag, all = [], i = -1;
      while ((i = src.indexOf(needle, i + 1)) >= 0) if (where(i, sp) === c.reg) all.push(i + 1);
      var at = all[c.k]; if (at == null && c.reg && all.length === 1) at = all[0];
      if (at == null) miss.push(c); else hits.push([at, c.inner.length, c.val]);
    });
    hits.sort(function (a, b) { return b[0] - a[0]; }).forEach(function (h) { src = src.slice(0, h[0]) + h[2] + src.slice(h[0] + h[1]); });
    return { src: src, miss: miss };
  }
  function askToken() {
    return new Promise(function (ok) {
      say('Для публикации вставь токен GitHub (fine-grained, репозиторий miau-site, Contents: Read and write). Он сохранится только в этом браузере.');
      var box = D.createElement('span'); box.innerHTML = '<input type="password" placeholder="github_pat_…" autocomplete="off"> <button type="button">Сохранить токен</button>';
      bar.insertBefore(box, msg);
      box.querySelector('button').onclick = function () { var v = box.querySelector('input').value.trim(); if (!v) return; try { localStorage.setItem(KEY, v); } catch (e) {} box.remove(); ok(); };
    });
  }
  function save() {
    var list = changed(), ilist = imgChanged(); if (!list.length && !ilist.length) return;
    if (!token()) return askToken().then(save);
    var btn = bar.querySelector('.ed-save'); btn.disabled = true; say('Публикую…');
    var mine = list.map(function (it) { return { it: it, inner: it.inner, tag: it.tag, k: it.k, reg: it.reg, val: value(it) }; });
    var shared = mine.filter(function (c) { return c.reg; });
    var files = [file].concat(shared.length ? PAGES.filter(function (p) { return p !== file; }) : []);
    var stamp = Date.now().toString(36);
    var imine = ilist.map(function (im, n) { var x = im.next; return { im: im, src: im.src, k: im.k, pos: im.pos, w: x && x.w, h: x && x.h, path: x ? 'assets/ed-' + file.replace('.html', '') + '-' + stamp + '-' + n + '.' + x.ext : im.src, b64: x && x.url.split(',')[1] }; });
    var out = [], missed = [], imissed = [];
    Promise.all(files.map(function (p) { return getFile(p).then(function (s) { return [p, s]; }, function () { return [p, null]; }); }))
      .then(function (got) {
        got.forEach(function (g) {
          if (g[1] == null) return;
          var r = apply(g[1], g[0] === file ? mine : shared);
          if (g[0] === file) { missed = r.miss; var ri = applyImgs(r.src, imine); imissed = ri.miss; r.src = ri.src; }
          if (r.src !== g[1]) out.push({ path: g[0], content: r.src });
        });
        imine.forEach(function (c) { if (imissed.indexOf(c) < 0 && c.b64) out.push({ path: c.path, b64: c.b64 }); });
        if (!out.length) throw new Error('nothing');
        return gh('/git/ref/heads/' + BRANCH);
      })
      .then(function (ref) {
        var parent = ref.object.sha;
        return gh('/git/commits/' + parent).then(function (cm) {
          return Promise.all(out.map(function (f) { return gh('/git/blobs', { method: 'POST', body: JSON.stringify(f.b64 ? { content: f.b64, encoding: 'base64' } : { content: f.content, encoding: 'utf-8' }) }).then(function (b) { return { path: f.path, mode: '100644', type: 'blob', sha: b.sha }; }); }))
            .then(function (tree) { return gh('/git/trees', { method: 'POST', body: JSON.stringify({ base_tree: cm.tree.sha, tree: tree }) }); })
            .then(function (t) { return gh('/git/commits', { method: 'POST', body: JSON.stringify({ message: 'Правка на сайте: ' + NAMES[file] + ' (текст: ' + mine.length + ', фото: ' + (imine.length - imissed.length) + ')', tree: t.sha, parents: [parent] }) }); })
            .then(function (c) { return gh('/git/refs/heads/' + BRANCH, { method: 'PATCH', body: JSON.stringify({ sha: c.sha }) }); });
        });
      })
      .then(function () {
        mine.forEach(function (c) {
          if (missed.indexOf(c) >= 0) { c.it.live.classList.add('ed-bad'); return; }
          c.it.inner = c.val; c.it.text = c.it.live.textContent; c.it.live.classList.remove('ed-ch');
        });
        imine.forEach(function (c) { if (imissed.indexOf(c) >= 0) { c.im.live.classList.add('ed-bad'); return; } c.im.src = c.path; c.im.next = c.im.pos = null; c.im.origPos = null; c.im.live.classList.remove('ed-ch'); });
        missed = missed.concat(imissed);
        saveDrafts(); refresh();
        say(missed.length ? 'Опубликовано, кроме ' + missed.length + ' фрагм. (обведены пунктиром) — их не удалось найти в исходнике, передай разработчику.' : 'Опубликовано. Сайт обновится примерно через минуту' + (shared.length ? '; шапка и подвал — на всех страницах.' : '.'));
      })
      .catch(function (e) {
        btn.disabled = false;
        if (e.message === 'nothing') { say('Не удалось найти эти фрагменты в исходнике. Обнови страницу и попробуй ещё раз.'); list.forEach(function (it) { it.live.classList.add('ed-bad'); }); return; }
        if (e.status === 401 || e.status === 403 || e.status === 404) { try { localStorage.removeItem(KEY); } catch (x) {} say('GitHub не принял токен (нет доступа к miau-site или истёк). Нажми «Опубликовать» и вставь новый.'); return; }
        if (e.status === 409 || e.status === 422) { say('Пока ты правил, сайт изменился. Нажми «Опубликовать» ещё раз.'); return; }
        say('Не получилось опубликовать: ' + e.message);
      });
  }

  function start() {
    ui();
    D.body.appendChild(ibtn); D.body.appendChild(ifile);
    D.addEventListener('mousemove', placeBtn, { passive: true });
    addEventListener('scroll', function () { ibtn.style.display = 'none'; }, { passive: true });
    /* исходник для сопоставления — та же страница с этого же сайта (без лимитов GitHub); при публикации берётся свежая версия из репозитория */
    fetch(file + '?src=' + Date.now(), { cache: 'no-store' }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.text(); })
      .then(build, function (e) { say('Не получилось загрузить исходник страницы: ' + e.message); });
  }
  if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', start); else start();
})();
