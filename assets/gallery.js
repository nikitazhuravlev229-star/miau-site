/* MIAU — галерея: просмотр на весь экран, стрелки, клавиши ← → Esc, свайп на телефоне */
(function () {
  var items = [].slice.call(document.querySelectorAll('.gl-it'));
  var box = document.querySelector('.gl-box');
  if (!items.length || !box) return;
  var img = box.querySelector('.gl-img'), num = box.querySelector('.gl-n');
  var cur = 0, last = null;

  function show(i) {
    cur = (i + items.length) % items.length;
    var it = items[cur], th = it.querySelector('img');
    img.src = it.getAttribute('data-full');
    img.alt = th ? th.alt : '';
    num.textContent = (cur + 1) + ' / ' + items.length;
    var nx = new Image(); nx.src = items[(cur + 1) % items.length].getAttribute('data-full');
  }
  function open(i) {
    last = document.activeElement;
    show(i); box.hidden = false;
    document.documentElement.classList.add('gl-open');
    if (window.MIAU && MIAU.lenis) MIAU.lenis.stop();
    box.querySelector('.gl-x').focus();
  }
  function close() {
    box.hidden = true;
    document.documentElement.classList.remove('gl-open');
    if (window.MIAU && MIAU.lenis) MIAU.lenis.start();
    if (last) last.focus();
  }

  // Выравниваем высоту снимков в каждом ряду, сохраняя исходные пропорции.
  var mobile = matchMedia('(max-width: 860px)');
  var grids = Array.from(document.querySelectorAll('.gl-grid'), function (grid) {
    var photos = Array.from(grid.children);
    photos.forEach(function (photo) {
      var thumb = photo.querySelector('img');
      var width = Number(thumb.getAttribute('width'));
      var height = Number(thumb.getAttribute('height'));
      photo.style.setProperty('--photo-ratio', width && height ? width / height : 1);
    });
    grid.classList.add('gl-rows');
    return { grid: grid, photos: photos };
  });
  function layoutRows() {
    var perRow = mobile.matches ? 2 : 3;
    grids.forEach(function (entry) {
      var rows = document.createDocumentFragment();
      for (var i = 0; i < entry.photos.length; i += perRow) {
        var row = document.createElement('div');
        row.className = 'gl-row';
        row.append.apply(row, entry.photos.slice(i, i + perRow));
        rows.append(row);
      }
      entry.grid.replaceChildren(rows);
    });
  }
  layoutRows();
  mobile.addEventListener('change', layoutRows);

  items.forEach(function (it, i) { it.addEventListener('click', function () { open(i); }); });
  box.querySelector('.gl-x').addEventListener('click', close);
  box.querySelector('.gl-prev').addEventListener('click', function () { show(cur - 1); });
  box.querySelector('.gl-next').addEventListener('click', function () { show(cur + 1); });
  box.addEventListener('click', function (e) { if (e.target === box) close(); });
  document.addEventListener('keydown', function (e) {
    if (box.hidden) return;
    if (e.key === 'Escape') close();
    else if (e.key === 'ArrowLeft') show(cur - 1);
    else if (e.key === 'ArrowRight') show(cur + 1);
  });
  var x0 = null;
  box.addEventListener('touchstart', function (e) { x0 = e.touches[0].clientX; }, { passive: true });
  box.addEventListener('touchend', function (e) {
    if (x0 === null) return;
    var dx = e.changedTouches[0].clientX - x0; x0 = null;
    if (Math.abs(dx) > 40) show(cur + (dx < 0 ? 1 : -1));
  });
})();
