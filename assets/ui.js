/* MIAU — интерактив: панель записи и сертификата, направления, лента, сертификат, карта */
(function () {
  var D = document;
  var RM = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var MIAU = window.MIAU = window.MIAU || {};
  /* Куда отправлять заявки: облачная функция в Yandex Cloud (tools/assistant) — она сохраняет заявку в закрытую папку
     и шлёт администратору сигнал без данных клиента. */
  MIAU.endpoint = MIAU.endpoint || '';
  /* Дата редакции текста согласия (dokumenty.html#soglasie). Меняешь текст согласия — меняй и дату: она пишется в каждую заявку. */
  MIAU.consentVersion = '2026-12-15';
  /* Адрес облачной функции ассистента (tools/assistant). Обычно тот же, что endpoint. Пусто — чат работает без нейросети. */
  MIAU.chatEndpoint = MIAU.chatEndpoint || 'https://functions.yandexcloud.net/d4enmgrvq6f5mestu4h1';
  MIAU.endpoint = MIAU.endpoint || MIAU.chatEndpoint;   /* заявки форм и чата идут туда же */

  MIAU.sendLead = async function (payload) {
    if (!MIAU.endpoint) return false;
    var controller = new AbortController();
    var timer = setTimeout(function () { controller.abort(); }, 20000);
    try {
      var response = await fetch(MIAU.endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal,
        keepalive: true
      });
      var body = null; try { body = await response.json(); } catch (e) { body = null; }
      MIAU.lastLeadReply = body;
      MIAU.lastLeadError = response.ok && body && body.ok === true ? null : { status: response.status, error: body && body.error, alt: body && body.alt };
      return !MIAU.lastLeadError;
    } catch (error) {
      MIAU.lastLeadError = { status: 0 };
      return false;
    } finally {
      clearTimeout(timer);
    }
  };

  /* Реальные свободные окна из системы записи (YCLIENTS / Altegio / свой сервер — настраивается в функции).
     Возвращает null, если онлайн-запись не подключена или не ответила: тогда форма работает как раньше. */
  /* Включить, когда в функцию добавлена онлайн-запись (tools/assistant/miau.js): иначе старая функция ответит ошибкой 400. */
  MIAU.liveSlots = MIAU.liveSlots != null ? MIAU.liveSlots : false;
  MIAU.slots = async function (iso, svc) {
    if (!MIAU.liveSlots || MIAU.bookingOff || !MIAU.chatEndpoint || !/^\d{4}-\d{2}-\d{2}$/.test(iso || '')) return null;
    var controller = new AbortController();
    var timer = setTimeout(function () { controller.abort(); }, 9000);
    try {
      var r = await fetch(MIAU.chatEndpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ slots: { date: iso, svc: svc || [] } }), signal: controller.signal });
      var j = await r.json();
      if (!j || j.enabled === false || j.error === 'lead') { MIAU.bookingOff = true; return null; }   /* функция ещё без онлайн-записи */
      return j && Array.isArray(j.times) ? j : null;
    } catch (e) { return null; } finally { clearTimeout(timer); }
  };
  MIAU.isoDate = function (x) { return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };

  var DIRS = {
    body: { name: 'BODY Тело', items: ['Классический массаж', 'Авторский массаж', 'Уход за телом'] },
    energy: { name: 'ENERGY Энергия', items: ['Пилатес', 'Йога', 'Растяжка', 'Силовые тренировки', 'Танцы'] },
    beauty: { name: 'BEAUTY Красота', items: ['Маникюр', 'Педикюр', 'Макияж'] },
    connection: { name: 'CONNECTION Связь', items: ['Лекции'] },
    soul: { name: 'SOUL Душа', items: ['Кундалини-практики', 'Саундхилинг'] }
  };
  var SUMS = [5000, 10000, 15000, 20000];
  function money(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' ₽'; }
  function el(html) { var t = D.createElement('template'); t.innerHTML = html.trim(); return t.content.firstChild; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function certHTML(cls) {
    return '<div class="cert ' + (cls || '') + '"><div class="cert-l"><img class="cert-em" src="' + (window.MIAU_BASE || '') + 'assets/emblem-cream.webp" alt=""></div><span class="cert-div"></span><div class="cert-r"><span class="cert-k">ПОДАРОЧНЫЙ СЕРТИФИКАТ</span><span class="cert-sum" data-c-sum>10\u00a0000\u00a0₽</span><span class="cert-line"><em>для</em><i data-c-for></i></span><span class="cert-foot"><span>№ 0001</span><span>время для себя</span></span></div></div>';
  }
  MIAU.certHTML = certHTML;
  MIAU.DIRS = DIRS; MIAU.SUMS = SUMS; MIAU.money = money;

  /* ================= панель (drawer) ================= */
  var ov, bk, state, lenisWasRunning;
  function chips(name, list, multi) {
    return '<div class="chips" data-name="' + name + '"' + (multi ? ' data-multi' : '') + '>' + list.map(function (x) {
      var v = typeof x === 'object' ? x[0] : x, l = typeof x === 'object' ? x[1] : x;
      return '<button type="button" class="chip" aria-pressed="false" data-v="' + esc(v) + '">' + l + '</button>';
    }).join('') + '</div>';
  }
  function dates() {
    var out = [], wd = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'], mn = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
    var d = new Date();
    for (var i = 0; i < 14; i++) {
      var x = new Date(d.getFullYear(), d.getMonth(), d.getDate() + i);
      var label = wd[x.getDay()];
      out.push('<button type="button" class="chip bk-date" aria-pressed="false" data-iso="' + MIAU.isoDate(x) + '" data-v="' + x.getDate() + ' ' + mn[x.getMonth()] + ' (' + label + ')"><small>' + label + '</small><b>' + x.getDate() + '</b><small>' + mn[x.getMonth()] + '</small></button>');
    }
    return '<div class="chips bk-dates" data-name="date">' + out.join('') + '</div>';
  }
  /* ник в Telegram: по номеру человека в Telegram часто не найти */
  function tgNick(v) { v = String(v || '').trim().replace(/^https?:\/\/t\.me\//i, '').replace(/^@/, ''); return /^[A-Za-z][A-Za-z0-9_]{4,31}$/.test(v) ? '@' + v : ''; }
  function contactStep(health) {
    return '<div class="bk-step" data-step="contacts"><p class="bk-q">Как с тобой связаться</p>' +
    '<label class="fld"><span class="bk-l">Имя</span><input name="name" autocomplete="given-name" required><span class="msg"></span></label>' +
    '<label class="fld"><span class="bk-l">Телефон</span><input name="phone" type="tel" inputmode="tel" autocomplete="tel" placeholder="+7 ___ ___-__-__" required><span class="msg"></span></label>' +
    '<div><p class="bk-l">Удобнее</p>' + chips('channel', ['Позвонить', 'Telegram', 'WhatsApp']) + '</div>' +
    '<label class="fld" data-tg hidden><span class="bk-l">Ник в Telegram</span><input name="tg" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="@username" maxlength="40"><span class="msg"></span></label>' +
    (health ? '<label class="fld"><span class="bk-l">Здоровье — что важно знать мастеру</span><textarea name="health" rows="2" maxlength="300" placeholder="По желанию: беременность, травмы, давление, аллергия на масла"></textarea></label>' : '') +
    '<label class="fld"><span class="bk-l">Комментарий</span><textarea name="comment" rows="3" placeholder="Пожелания, вопросы"></textarea></label>' +
    '<label class="ok-box"><input type="checkbox" name="consent"><span>Даю <a href="' + (window.MIAU_DOCS || 'dokumenty.html') + '#soglasie" target="_blank">согласие на обработку персональных данных</a></span></label>' +
    (health ? '<label class="ok-box" data-hc hidden><input type="checkbox" name="hconsent"><span>Даю <a href="' + (window.MIAU_DOCS || 'dokumenty.html') + '#zdorovie" target="_blank">согласие на обработку сведений о здоровье</a></span></label>' : '') +
    '</div>';
  }

  var FLOWS = {
    book: {
      title: 'Запись в MIAU',
      steps: [
        '<div class="bk-step" data-step="what"><p class="bk-q">Что хочется?</p><div><p class="bk-l">Направления — можно несколько</p>' +
        chips('dir', Object.keys(DIRS).map(function (k) { return [k, DIRS[k].name]; }), true) + '</div><div data-svc hidden><p class="bk-l">Услуга</p><div data-svc-list></div></div>' +
        '<p class="body" style="opacity:.7">Не знаешь, что выбрать? Пропусти — администратор подскажет.</p></div>',
        '<div class="bk-step" data-step="when"><p class="bk-q">Когда удобно?</p><div><p class="bk-l">День</p>' + dates() + '</div>' +
        '<div><p class="bk-l">Время</p>' + chips('time', ['Утро, 10–13', 'День, 13–17', 'Вечер, 17–21', ['own', 'Другое']]) + '</div>' +
        '<label class="fld" data-own-time hidden><span class="bk-l">Своё время</span><input name="owntime" placeholder="Например, 19:30 или после 20" maxlength="40"></label>' +
        '<div><p class="bk-l">Специалист</p>' + chips('master', ['Любой свободный', 'Уже знаю, к кому — напишу в комментарии']) + '</div></div>',
        contactStep(false)
      ],
      done: 'Администратор свяжется с тобой, чтобы подтвердить время.'
    },
    cert: {
      title: 'Подарочный сертификат',
      steps: [
        '<div class="bk-step" data-step="sum"><div class="bk-preview">' + certHTML() + '</div><div><p class="bk-l">Номинал</p>' +
        chips('sum', SUMS.map(function (s) { return [String(s), money(s)]; }).concat([['own', 'Своя сумма']])) + '</div>' +
        '<label class="fld" data-own hidden><span class="bk-l">Своя сумма, ₽</span><input name="own" inputmode="numeric" placeholder="Например, 12 000"><span class="msg"></span></label>' +
        '<div><p class="bk-l">Или на направление</p>' + chips('dir', Object.keys(DIRS).map(function (k) { return [k, DIRS[k].name.split(' ')[1]]; })) + '</div></div>',
        '<div class="bk-step" data-step="who"><div class="bk-preview">' + certHTML() + '</div><p class="bk-q">Кому и от кого</p>' +
        '<label class="fld"><span class="bk-l">Имя на сертификате</span><input name="to" placeholder="Например, Анне" maxlength="28"></label>' +
        '<label class="fld"><span class="bk-l">От кого</span><input name="from" maxlength="40"></label>' +
        '<label class="fld"><span class="bk-l">Пожелание</span><textarea name="wish" rows="2" maxlength="140" placeholder="Пара тёплых слов — впишем от руки"></textarea></label>' +
        '<div><p class="bk-l">Как получить</p>' + chips('get', ['Заберу на Фрунзенской, 46', 'Электронный — в мессенджер']) + '</div></div>',
        contactStep(false)
      ],
      done: 'Администратор свяжется с тобой, чтобы подтвердить сертификат и оплату.'
    }
  };

  function build(kind, preset) {
    close(true);
    var F = FLOWS[kind];
    ov = el('<div class="bk-ov"></div>');
    bk = el('<aside class="bk" role="dialog" aria-modal="true" aria-label="' + F.title + '" data-lenis-prevent>' +
      '<div class="bk-hd"><p class="bk-ttl">' + F.title + '</p><button type="button" class="bk-x" aria-label="Закрыть">×</button></div>' +
      '<div class="bk-steps">' + F.steps.map(function () { return '<i></i>'; }).join('') + '</div>' +
      '<form class="bk-bd" novalidate>' + F.steps.join('') +
      '<div class="bk-done"><img src="' + (window.MIAU_BASE || '') + 'assets/emblem-wine.webp" alt=""><p class="bk-q">Заявка у нас</p><p class="body">' + F.done + '</p><dl class="bk-sum" data-sum></dl></div></form>' +
      '<div class="bk-ft"><button type="button" class="bk-back">← Назад</button><button type="button" class="btn btn-wine bk-next">Дальше</button></div></aside>');
    D.body.appendChild(ov); D.body.appendChild(bk);
    state = { kind: kind, i: 0, v: {} };
    var form = bk.querySelector('form');

    form.addEventListener('click', function (e) {
      var c = e.target.closest('.chip'); if (!c) return;
      var g = c.parentNode, name = g.dataset.name;
      var multi = g.hasAttribute('data-multi');
      if (!multi) [].forEach.call(g.children, function (x) { if (x !== c) x.setAttribute('aria-pressed', 'false'); });
      var on = c.getAttribute('aria-pressed') !== 'true';
      c.setAttribute('aria-pressed', on ? 'true' : 'false');
      state.v[name] = multi ? [].filter.call(g.children, function (x) { return x.getAttribute('aria-pressed') === 'true'; }).map(function (x) { return x.dataset.v; }).join(',') : (on ? c.dataset.v : '');
      if (name === 'dir' && kind === 'book') svc(state.v.dir);
      if (name === 'channel') { var tg = bk.querySelector('[data-tg]'); tg.hidden = state.v.channel !== 'Telegram'; if (!tg.hidden) tg.querySelector('input').focus(); }
      if (name === 'date' && kind === 'book') { state.v.dateIso = on ? c.dataset.iso : ''; liveTimes(); }
      if (name === 'time') state.v.slot = g.hasAttribute('data-live') && on ? state.v.dateIso + ' ' + c.dataset.v : '';
      if (name === 'time') { var ot = bk.querySelector('[data-own-time]'); ot.hidden = state.v.time !== 'own'; if (!ot.hidden) ot.querySelector('input').focus(); }
      if (kind === 'cert') {
        if (name === 'sum') { state.v.dir = ''; clearGroup('dir'); }
        if (name === 'dir' && on) { state.v.sum = ''; clearGroup('sum'); }
        bk.querySelector('[data-own]').hidden = state.v.sum !== 'own';
        preview();
      }
    });
    form.addEventListener('input', function (e) {
      var t = e.target;
      if (t.name === 'phone') t.value = phoneMask(t.value);
      if (t.name === 'own') t.value = t.value.replace(/\D/g, '').replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
      state.v[t.name] = t.value;
      t.closest('.fld') && t.closest('.fld').classList.remove('err');
      if (t.name === 'health') { var hc = bk.querySelector('[data-hc]'); if (hc) hc.hidden = !t.value.trim(); }
      if (kind === 'cert') preview();
    });
    form.addEventListener('change', function (e) { if (e.target.name === 'consent' || e.target.name === 'hconsent') { state.v[e.target.name] = e.target.checked; e.target.closest('.ok-box').classList.remove('err'); } });
    form.addEventListener('submit', function (e) { e.preventDefault(); next(); });
    bk.querySelector('.bk-x').addEventListener('click', function () { close(); });
    ov.addEventListener('click', function () { close(); });
    bk.querySelector('.bk-next').addEventListener('click', next);
    bk.querySelector('.bk-back').addEventListener('click', function () { go(state.i - 1); });

    /* предустановки из кнопки */
    if (preset) Object.keys(preset).forEach(function (k) {
      var b = form.querySelector('.chips[data-name="' + k + '"] .chip[data-v="' + preset[k] + '"]');
      if (b) b.click();
    });
    if (kind === 'cert' && !state.v.sum && !state.v.dir) { var d0 = form.querySelector('.chips[data-name="sum"] .chip[data-v="10000"]'); d0 && d0.click(); }

    go(0);
    requestAnimationFrame(function () { requestAnimationFrame(function () { D.documentElement.classList.add('bk-open'); }); });
    if (MIAU.lenis) MIAU.lenis.stop();
    D.body.style.overflow = 'hidden';
    setTimeout(function () { var f = bk.querySelector('.bk-step.cur .chip, .bk-step.cur input'); f && f.focus({ preventScroll: true }); }, 500);
  }
  function clearGroup(n) { [].forEach.call(bk.querySelectorAll('.chips[data-name="' + n + '"] .chip'), function (x) { x.setAttribute('aria-pressed', 'false'); }); }
  function svc(dir) {
    var box = bk.querySelector('[data-svc]'), list = bk.querySelector('[data-svc-list]');
    var keep = (state.v.svc || '').split(',').filter(Boolean), ds = (dir || '').split(',').filter(Boolean), items = [];
    ds.forEach(function (d) { DIRS[d].items.forEach(function (x) { var v = typeof x === 'object' ? x[0] : x; if (items.indexOf(v) < 0) items.push(v); }); });
    if (!items.length) { state.v.svc = ''; box.hidden = true; return; }
    list.innerHTML = chips('svc', items, true);
    keep = keep.filter(function (v) { return items.indexOf(v) >= 0; });
    keep.forEach(function (v) { var b = list.querySelector('.chip[data-v="' + v + '"]'); b && b.setAttribute('aria-pressed', 'true'); });
    state.v.svc = keep.join(',');
    box.hidden = false;
  }
  function phoneMask(v) {
    var d = v.replace(/\D/g, ''); if (d[0] === '8') d = '7' + d.slice(1); if (d[0] !== '7') d = '7' + d; d = d.slice(0, 11);
    var r = '+7'; if (d.length > 1) r += ' ' + d.slice(1, 4); if (d.length > 4) r += ' ' + d.slice(4, 7); if (d.length > 7) r += '-' + d.slice(7, 9); if (d.length > 9) r += '-' + d.slice(9, 11);
    return r;
  }
  function preview() {
    var sum = state.v.sum === 'own' ? (state.v.own ? state.v.own.replace(/\s/g, '') : '') : state.v.sum;
    var txt = state.v.dir ? DIRS[state.v.dir].name.split(' ')[1].toUpperCase() : (sum ? money(+sum) : '— ₽');
    [].forEach.call(bk.querySelectorAll('[data-c-sum]'), function (x) { x.textContent = txt; x.style.fontSize = state.v.dir ? '5cqw' : ''; });
    [].forEach.call(bk.querySelectorAll('[data-c-for]'), function (x) { x.textContent = state.v.to || ''; });
  }
  function go(i) {
    var steps = bk.querySelectorAll('.bk-step');
    var error = bk.querySelector('[role=alert]');
    if (error) error.hidden = true;
    state.i = Math.max(0, Math.min(i, steps.length - 1));
    [].forEach.call(steps, function (s, k) { s.classList.toggle('cur', k === state.i); });
    [].forEach.call(bk.querySelectorAll('.bk-steps i'), function (s, k) { s.classList.toggle('done', k <= state.i); });
    bk.querySelector('.bk-back').style.visibility = state.i ? 'visible' : 'hidden';
    bk.querySelector('.bk-next').textContent = state.i === steps.length - 1 ? 'Отправить заявку' : 'Дальше';
    bk.querySelector('.bk-bd').scrollTop = 0;
  }
  function valid() {
    var step = bk.querySelectorAll('.bk-step')[state.i], ok = true;
    if (step.dataset.step === 'sum' && state.v.sum === 'own') {
      var n = +(state.v.own || '').replace(/\s/g, ''), f = step.querySelector('[data-own]');
      if (!n || n < 1000) { f.classList.add('err'); f.querySelector('.msg').textContent = 'Укажи сумму от 1 000 ₽'; ok = false; }
    }
    if (step.dataset.step === 'contacts') {
      var nm = step.querySelector('[name=name]'), ph = step.querySelector('[name=phone]'), cs = step.querySelector('[name=consent]');
      if ((nm.value.match(/[a-zа-яё]/gi) || []).length < 2) { mark(nm, 'Как к тебе обращаться?'); ok = false; }
      var pd = ph.value.replace(/\D/g, '');
      if (pd.length !== 11) { mark(ph, 'Нужен номер целиком'); ok = false; } else if ('3489'.indexOf(pd[1]) < 0) { mark(ph, 'Нужен российский номер, например +7 912 345-67-89'); ok = false; }
      if (!cs.checked) { cs.closest('.ok-box').classList.add('err'); ok = false; }
      var tg = step.querySelector('[name=tg]');
      if (state.v.channel === 'Telegram' && !tgNick(tg.value)) { mark(tg, tg.value.trim() ? 'Ник — латиницей, от 5 символов, например @anna_m' : 'Напиши ник — по номеру в Telegram могут не найти'); ok = false; }
      var hl = step.querySelector('[name=health]'), hcb = step.querySelector('[name=hconsent]');
      if (hl && hl.value.trim() && !hcb.checked) { hcb.closest('.ok-box').classList.add('err'); ok = false; }
    }
    return ok;
  }
  function mark(inp, m) { var f = inp.closest('.fld'); f.classList.add('err'); f.querySelector('.msg').textContent = m; }
  function next() {
    if (!bk || state.pending) return;
    if (state.done) return close();
    if (!valid()) return;
    var n = bk.querySelectorAll('.bk-step').length;
    if (state.i < n - 1) return go(state.i + 1);
    submit();
  }
  /* окна на выбранный день: реальные — если подключена система записи, иначе прежние «утро/день/вечер» */
  var liveSeq = 0;
  async function liveTimes(note) {
    var g = bk && bk.querySelector('.chips[data-name="time"]'); if (!g) return;
    if (!g.dataset.base) g.dataset.base = g.innerHTML;
    var seq = ++liveSeq, panel = bk, iso = state.v.dateIso;
    state.v.time = ''; state.v.slot = '';
    var restore = function () { g.innerHTML = g.dataset.base; g.removeAttribute('data-live'); var m = panel.querySelector('[data-slot-msg]'); m && m.remove(); };
    if (!iso || MIAU.bookingOff) return restore();
    g.setAttribute('aria-busy', 'true');
    var res = await MIAU.slots(iso, (state.v.svc || '').split(',').filter(Boolean));
    if (seq !== liveSeq || bk !== panel) return;
    g.removeAttribute('aria-busy');
    if (!res) return restore();
    g.setAttribute('data-live', '');
    panel.querySelector('[data-own-time]').hidden = true;
    g.innerHTML = res.times.map(function (t) { return '<button type="button" class="chip" aria-pressed="false" data-v="' + esc(t.time) + '">' + esc(t.time) + '</button>'; }).join('');
    var msg = panel.querySelector('[data-slot-msg]');
    if (!msg) { msg = el('<p class="body" data-slot-msg></p>'); g.parentNode.appendChild(msg); }
    msg.textContent = note || (res.times.length ? '' : 'На этот день свободных окон нет — выбери другой.');
    msg.hidden = !msg.textContent;
  }
  async function submit() {
    var v = state.v, rows = [], sum = '';
    if (state.kind === 'book') {
      rows = [['Направления', v.dir ? v.dir.split(',').map(function (d) { return DIRS[d].name; }).join(', ') : 'Подскажет администратор'], ['Услуги', v.svc ? v.svc.split(',').join(', ') : '—'], ['День', v.date || 'Любой'], ['Время', v.time === 'own' ? (v.owntime || 'Своё — уточним') : (v.time || 'Любое')], ['Специалист', v.master || 'Любой']];
    } else {
      sum = v.sum === 'own' ? (v.own || '') + ' ₽' : v.sum ? money(+v.sum) : '';
      rows = [['Сертификат', v.dir ? 'На направление ' + DIRS[v.dir].name : sum], ['Кому', v.to || '—'], ['От кого', v.from || '—'], ['Получение', v.get || 'Уточним']];
    }
    rows = rows.concat([['Имя', v.name], ['Телефон', v.phone], ['Связь', v.channel === 'Telegram' ? 'Telegram ' + tgNick(v.tg) : (v.channel || 'Позвонить')]]);
    if (state.kind === 'book' && (v.health || '').trim()) rows.push(['Здоровье', v.health.trim()]);
    var data = {}; Object.keys(v).forEach(function (k) { if (k !== 'consent' && k !== 'hconsent') data[k] = v[k]; });
    if (data.svc) data.svc = String(data.svc).split(',').join(', ');
    if (v.channel === 'Telegram') data.tg = tgNick(v.tg); else delete data.tg;
    if (!(data.health || '').trim() || !v.hconsent) delete data.health; else data.health = data.health.trim();
    if (state.kind === 'cert') data.sum = sum || '';                       /* «Своя сумма» → число, а не «own» */
    if (data.time === 'own') { data.time = data.owntime || 'Своё — уточним'; delete data.owntime; }
    delete data.dateIso; if (!data.slot) delete data.slot;
    var payload = { type: state.kind, source: 'form', data: data, consent: true, cv: MIAU.consentVersion, page: location.pathname, at: new Date().toISOString() };
    var panel = bk;
    var button = panel.querySelector('.bk-next');
    var fields = panel.querySelector('form');
    var back = panel.querySelector('.bk-back');
    var error = panel.querySelector('[role=alert]');
    if (!error) {
      error = D.createElement('p');
      error.setAttribute('role', 'alert');
      fields.appendChild(error);
    }
    error.hidden = true;
    fields.inert = true;
    state.pending = button.disabled = back.disabled = true;
    button.textContent = 'Отправляем…';
    var accepted = await MIAU.sendLead(payload);
    if (bk !== panel) return;
    fields.inert = false;
    state.pending = button.disabled = back.disabled = false;
    if (!accepted && MIAU.lastLeadError && MIAU.lastLeadError.error === 'slot_taken') {
      var whenIdx = [].indexOf.call(bk.querySelectorAll('.bk-step'), bk.querySelector('.bk-step[data-step="when"]'));
      button.textContent = 'Дальше';
      go(whenIdx);
      liveTimes('Это время только что заняли. Выбери другое — список обновлён.');
      return;
    }
    if (!accepted) {
      error.textContent = 'Подтверждение не получено. Проверь соединение и попробуй ещё раз.';
      error.hidden = false;
      button.textContent = 'Повторить отправку';
      fields.scrollTop = fields.scrollHeight;
      return;
    }
    if (data.slot && MIAU.lastLeadReply && MIAU.lastLeadReply.booked) bk.querySelector('.bk-done .bk-q').textContent = 'Ты записана';
    bk.querySelector('[data-sum]').innerHTML = rows.map(function (r) { return '<div><dt>' + r[0] + '</dt><dd>' + esc(r[1] || '—') + '</dd></div>'; }).join('');
    [].forEach.call(bk.querySelectorAll('.bk-step'), function (s) { s.classList.remove('cur'); });
    bk.querySelector('.bk-done').classList.add('cur');
    bk.querySelector('.bk-steps').style.visibility = 'hidden';
    bk.querySelector('.bk-back').style.visibility = 'hidden';
    state.done = true;
    button.textContent = 'Готово';
  }
  function close(instant) {
    if (!bk) return;
    var a = ov, b = bk; ov = bk = null;
    D.documentElement.classList.remove('bk-open');
    D.body.style.overflow = '';
    if (MIAU.lenis) MIAU.lenis.start();
    setTimeout(function () { a.remove(); b.remove(); }, instant ? 0 : 700);
  }
  D.addEventListener('keydown', function (e) { if (e.key === 'Escape' && bk) close(); });
  D.addEventListener('click', function (e) {
    var a = e.target.closest('[data-book],[data-cert]'); if (!a) return;
    e.preventDefault();
    var p = {};
    if (a.dataset.dir) p.dir = a.dataset.dir;
    if (a.dataset.svc) p.svc = a.dataset.svc;
    if (a.dataset.sum) p.sum = a.dataset.sum;
    build(a.hasAttribute('data-cert') ? 'cert' : 'book', p);
  });

  /* ================= направления: панели ================= */
  var mx = -1, my = -1, scrolledAt = 0;
  addEventListener('scroll', function () { scrolledAt = Date.now(); }, { passive: true });
  D.addEventListener('mousemove', function (e) { if (!e.target.closest || !e.target.closest('.dp')) { mx = e.screenX; my = e.screenY; } }, { passive: true });
  [].forEach.call(D.querySelectorAll('.dpanels'), function (wrap) {
    var ps = wrap.querySelectorAll('.dp');
    function on(p) { [].forEach.call(ps, function (x) { x.classList.toggle('on', x === p); x.setAttribute('aria-expanded', x === p ? 'true' : 'false'); }); }
    [].forEach.call(ps, function (p) {
      /* раскрываем только при настоящем движении мыши: при прокрутке страница едет под неподвижным курсором,
         браузер шлёт «наведение», и панели переключались сами */
      p.addEventListener('mousemove', function (e) {
        var moved = e.screenX !== mx || e.screenY !== my; mx = e.screenX; my = e.screenY;
        if (moved && !p.classList.contains('on') && Date.now() - scrolledAt > 250 && matchMedia('(hover:hover) and (min-width:761px)').matches) on(p);
      });
      p.addEventListener('click', function (e) { if (!e.target.closest('a,button')) on(p); });
      p.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); on(p); } });
    });
  });

  /* ================= лента ================= */
  [].forEach.call(D.querySelectorAll('[data-rail]'), function (box) {
    var r = box.querySelector('.rail'), bar = box.querySelector('.rail-bar i'), prev = box.querySelector('[data-prev]'), nxt = box.querySelector('[data-next]');
    function step() { var c = r.querySelector('.rc'); return c ? c.offsetWidth + 16 : 300; }
    function upd() {
      var max = r.scrollWidth - r.clientWidth, k = max > 0 ? r.scrollLeft / max : 0;
      if (bar) { var w = Math.max(.12, r.clientWidth / r.scrollWidth); bar.style.width = (w * 100) + '%'; bar.style.transform = 'translateX(' + (k * (1 / w - 1) * 100) + '%)'; }
      if (prev) prev.disabled = r.scrollLeft < 4; if (nxt) nxt.disabled = r.scrollLeft > max - 4;
    }
    prev && prev.addEventListener('click', function () { r.scrollBy({ left: -step(), behavior: 'smooth' }); });
    nxt && nxt.addEventListener('click', function () { r.scrollBy({ left: step(), behavior: 'smooth' }); });
    r.addEventListener('scroll', upd, { passive: true }); addEventListener('resize', upd); upd();
    /* вертикальная прокрутка колесом/тачпадом над лентой листает страницу, а не ленту (лента — стрелками, перетаскиванием и жестом вбок) */
    r.addEventListener('wheel', function (e) { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { e.preventDefault(); scrollBy({ top: e.deltaY * (e.deltaMode === 1 ? 16 : 1), behavior: 'instant' }); }   /* instant: у html стоит плавная прокрутка, и без него страница над лентой «тормозила» */ }, { passive: false });
    /* перетаскивание мышью */
    var down = false, sx = 0, sl = 0, moved = 0;
    r.addEventListener('pointerdown', function (e) { if (e.pointerType !== 'mouse') return; down = true; moved = 0; sx = e.clientX; sl = r.scrollLeft; });
    addEventListener('pointermove', function (e) { if (!down) return; var d = e.clientX - sx; moved = Math.abs(d); if (moved > 5) r.classList.add('drag'); r.scrollLeft = sl - d; });
    addEventListener('pointerup', function () { if (!down) return; down = false; setTimeout(function () { r.classList.remove('drag'); }, 0); });
    r.addEventListener('click', function (e) { if (moved > 5) { e.preventDefault(); e.stopPropagation(); } }, true);
  });

  /* ================= сертификат на главной: суммы + наклон ================= */
  [].forEach.call(D.querySelectorAll('[data-cert-live]'), function (box) {
    var sumEl = box.querySelector('[data-c-sum]'), btn = box.querySelector('[data-cert]');
    box.addEventListener('click', function (e) {
      var c = e.target.closest('.chip'); if (!c) return;
      [].forEach.call(c.parentNode.children, function (x) { x.setAttribute('aria-pressed', x === c ? 'true' : 'false'); });
      var v = c.dataset.v;
      if (sumEl) { sumEl.textContent = v === 'own' ? 'Своя сумма' : money(+v); sumEl.style.fontSize = v === 'own' ? '5.2cqw' : ''; }
      if (btn) btn.dataset.sum = v;
    });
  });

  /* ================= карта (Leaflet + OpenStreetMap, без рекламы) ================= */
  var maps = D.querySelectorAll('.mapx');
  if (maps.length) {
    var LL = [55.718375, 37.581325];
    var init = function (box) {
      if (box._m || !window.L) return; box._m = 1;
      var m = L.map(box, { center: LL, zoom: 16, scrollWheelZoom: false, dragging: !L.Browser.mobile, tap: false, zoomControl: true, attributionControl: true });
      m.zoomControl.setPosition('bottomright');
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(m);
      m.attributionControl.setPrefix(false);
      L.marker(LL, { icon: L.divIcon({ className: '', html: '<div class="pin"><i></i><b>MIAU</b></div>', iconSize: [22, 22], iconAnchor: [11, 11] }), keyboard: false }).addTo(m);
      if (L.Browser.mobile) m.panBy([60, 0], { animate: false });
    };
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { init(e.target); io.unobserve(e.target); } }); }, { rootMargin: '300px' });
    [].forEach.call(maps, function (b) { io.observe(b); });
  }
})();
