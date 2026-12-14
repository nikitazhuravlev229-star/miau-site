/* Вариант «Перетекание». Включается ?fade, выключается ?flat (класс v-fade ставится скриптом в <head>).
   vf-in / vf-out — винные блоки перетекают в крем (фон-градиент в fade.css).
   Фото растворяются в фон без CSS-масок: поверх кладётся неподвижная плёнка .vf-ov цвета фона.
   Маски заставляли браузер перерисовывать видео и движущиеся фото на каждом кадре — отсюда были лаги и мерцание. */
(function () {
  var D = document, H = D.documentElement;
  if (!H.classList.contains('v-fade')) return;
  var WINE = 'rgb(42, 3, 12)', RGB = { w: '42,3,12', c: '239,228,214' };
  function bg(el) { return getComputedStyle(el).backgroundColor === WINE ? 'w' : 'c'; }
  function vb() { var p = D.createElement('div'); p.style.height = 'var(--vb)'; D.body.appendChild(p); var h = p.offsetHeight; p.remove(); return h || 160; }
  function ease(t) { return 0.5 - 0.5 * Math.cos(Math.PI * t); }
  /* плавный градиент «цвет фона → прозрачно» на отрезке [a%, b%] */
  function fadeTo(rgb, dir, a, b) {
    var s = [];
    for (var i = 0; i <= 8; i++) { var t = i / 8; s.push('rgba(' + rgb + ',' + (1 - ease(t)).toFixed(3) + ') ' + (a + (b - a) * t).toFixed(2) + '%'); }
    return 'linear-gradient(' + dir + ',' + s.join(',') + ')';
  }
  function cut(media) {
    var images = media.matches('img, video') ? [media] : media.querySelectorAll('img, video');
    [].forEach.call(images, function (image) { image.classList.add('vf-cut'); });
  }
  function film(host, before, bgImg, media) {
    var d = D.createElement('div'); d.className = 'vf-ov'; d.setAttribute('aria-hidden', 'true'); d.style.backgroundImage = bgImg;
    if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
    host.insertBefore(d, before || null); cut(media || host);
    return d;
  }

  var blocks = [].filter.call(D.querySelectorAll('section, footer.ft'), function (s) { return !s.parentElement.closest('section, footer') && s.getBoundingClientRect().height > 40; });
  /* Строгое чередование по всему сайту: бордовый, бежевый, бордовый, бежевый… начиная с первого экрана.
     Блок, чей родной цвет не совпал с очередью, перекрашивается: vf-dark (беж → вино) или vf-lite (вино → беж).
     Подвал тоже идёт по очереди: может быть и бежевым. */
  if (!blocks.length) return;
  var nat = blocks.map(bg), band = vb(), col = [];
  blocks.forEach(function (s, i) {
    col[i] = s.matches('.gp-section') ? 'c' : i === 0 ? nat[0] : (col[i - 1] === 'w' ? 'c' : 'w');
  });
  /* подвал не обязан быть бордовым: получает цвет по очереди, как все */
  blocks.forEach(function (s, i) {
    if (i === 0) return;
    if (col[i] === 'w' && nat[i] === 'c') s.classList.add('vf-dark');
    if (col[i] === 'c' && (nat[i] === 'w' || s.classList.contains('zr-sec'))) s.classList.add('vf-lite');   /* у «Можно задержаться» надпись светлая по задумке — на беже делаем тёмной */
    s.dataset.vfc = col[i];
  });
  blocks[0].dataset.vfc = col[0];
  function colorOf(el) { var s = el.closest('[data-vfc]'); return RGB[s ? s.dataset.vfc : 'c']; }

  blocks.forEach(function (s, i) {
    var fullPhoto = [].some.call(s.querySelectorAll(':scope > img, :scope > video, :scope > picture > img'), function (m) { return m.getBoundingClientRect().width > innerWidth * .95; });
    if (col[i] === 'w' && i === 0 && fullPhoto) {
      /* первый экран: фото уходит в вино плёнкой, затем вино → крем */
      s.classList.add('vf-hero');
      var media = [].filter.call(s.children, function (c) {
        var cs = getComputedStyle(c);
        return c.tagName === 'IMG' || c.tagName === 'VIDEO' || c.tagName === 'PICTURE' || (cs.position === 'absolute' && !c.textContent.trim());
      });
      var last = media[media.length - 1];
      if (last) {
        /* одна плёнка: фото уходит в вино, затем вино → крем (полоса --vb); видео под ней не перерисовывает маску */
        var hh = s.offsetHeight, toCream = col[i] === 'w' && col[i + 1] === 'c', room = toCream ? hh - band : hh, stay = Math.min(hh * .72, room * .9), st = [], k, t, e;
        for (k = 0; k <= 8; k++) { t = k / 8; st.push('rgba(' + RGB.w + ',' + ease(t).toFixed(3) + ') ' + ((stay + (room - stay) * t) / hh * 100).toFixed(2) + '%'); }
        if (toCream) for (k = 1; k <= 12; k++) {
          t = k / 12; e = ease(t);
          var c = [42 + (239 - 42) * e, 3 + (228 - 3) * e, 12 + (214 - 12) * e].map(Math.round).join(',');
          st.push('rgb(' + c + ') ' + ((room + band * t) / hh * 100).toFixed(2) + '%');
        }
        film(s, last.nextSibling, 'linear-gradient(180deg,' + st.join(',') + ')');
        media.forEach(cut);
      }
      if (toCream) {
        s.classList.add('vf-out');
        [].forEach.call(s.children, function (t) {
          if (!t.textContent.trim() || media.indexOf(t) > -1) return;
          var pb = parseFloat(getComputedStyle(t).paddingBottom) || 0; t.style.setProperty('padding-bottom', (pb + band * 1.05) + 'px', 'important');
        });
      }
      return;
    }
    if (col[i] !== 'w') return;
    var cs = getComputedStyle(s);
    var kIn = s.querySelector('.mapx') ? 1.05 : .8;   /* карта растворяется в чистое вино — начинаем её после полосы перехода */
    if (i > 0 && col[i - 1] === 'c') { s.classList.add('vf-in'); s.style.setProperty('padding-top', ((parseFloat(cs.paddingTop) || 0) + band * kIn) + 'px', 'important'); }
    if (i < blocks.length - 1 && col[i] === 'w' && col[i + 1] === 'c') { s.classList.add('vf-out'); s.style.setProperty('padding-bottom', ((parseFloat(cs.paddingBottom) || 0) + band * kIn) + 'px', 'important'); }
  });

  /* карта: растворяется сверху и снизу */
  [].forEach.call(D.querySelectorAll('.mapx'), function (m) {
    var c = colorOf(m); film(m, null, fadeTo(c, '180deg', 0, 14) + ',' + fadeTo(c, '0deg', 0, 14)).style.zIndex = '500';
  });

  /* страховка читаемости: в перекрашенных блоках текст, чей цвет почти сливается с фоном блока, получает контрастный цвет.
     Элементы со своей подложкой (кнопки, плашки, фото) не трогаем. */
  function rgbOf(v) { var m = String(v).match(/[\d.]+/g); return m ? m.slice(0, 3).map(Number) : [0, 0, 0]; }
  function L(c) { return c.map(function (v) { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }).reduce(function (a, v, i) { return a + v * [.2126, .7152, .0722][i]; }, 0); }
  function contrast(a, b) { var x = L(a), y = L(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); }
  function hasBg(el, stop) {
    for (var x = el; x && x !== stop; x = x.parentElement) {
      var c = getComputedStyle(x);
      if (c.backgroundImage !== 'none' || (c.backgroundColor !== 'rgba(0, 0, 0, 0)' && c.backgroundColor !== 'transparent')) return true;
      if (x.matches('.btn, .chip, .dp, button, input, textarea, select')) return true;
    }
    return false;
  }
  [].forEach.call(D.querySelectorAll('.vf-dark, .vf-lite'), function (sec) {
    var dark = sec.classList.contains('vf-dark');
    var bgc = dark ? [42, 3, 12] : [239, 228, 214], fg = dark ? '#EFE4D6' : '#2A030C';
    [].forEach.call(sec.querySelectorAll('*'), function (el) {
      if (!el.childNodes.length || ![].some.call(el.childNodes, function (n) { return n.nodeType === 3 && n.nodeValue.trim(); })) return;
      if (contrast(rgbOf(getComputedStyle(el).color), bgc) >= 3) return;
      if (hasBg(el, sec)) return;
      el.style.setProperty('color', fg, 'important');
    });
  });

  /* линейные рисунки направлений (sign-*.svg): на тёмном — светлая версия, на беже — тёмная */
  [].forEach.call(D.querySelectorAll('img[src*="sign-"]'), function (im) {
    var src = im.getAttribute('src'), dark = colorOf(im) === RGB.w;
    var n = dark ? src.replace(/sign-([a-z]+)\.svg/, 'sign-$1-cream.svg') : src.replace(/sign-([a-z]+)-cream\.svg/, 'sign-$1.svg');
    if (n !== src) im.setAttribute('src', n);
  });
})();
