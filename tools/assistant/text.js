/* MIAU — подготовка текста гостьи перед нейросетью.
   1) «vfccf;» → «массаж»: сообщение набрано в английской раскладке вместо русской.
   2) латинские буквы-двойники внутри русских слов («мaссаж» с латинской a) → русские.
   3) разговорные названия, опечатки и транслит услуг → названия из базы («маник» → «маникюр»).
   Настоящий английский текст не трогаем: на нём ассистент отвечает по-английски. */

const EN = "qwertyuiop[]asdfghjkl;'zxcvbnm,.`QWERTYUIOP{}ASDFGHJKL:\"ZXCVBNM<>~";
const RU = 'йцукенгшщзхъфывапролджэячсмитьбюёЙЦУКЕНГШЩЗХЪФЫВАПРОЛДЖЭЯЧСМИТЬБЮЁ';
const LAYOUT = {};
for (let i = 0; i < EN.length; i++) LAYOUT[EN[i]] = RU[i];
Object.assign(LAYOUT, { '&': '?', '?': ',', '/': '.', '^': ':', '$': ';', '#': '№', '|': '/' });

/* слова, которые гостья может набрать латиницей нарочно, — не переводим */
const KEEP = new Set(['miau', 'body', 'energy', 'beauty', 'connection', 'soul', 'spa', 'ok', 'okay', 'telegram', 'whatsapp', 'tg', 'wa',
  'yoga', 'sms', 'vip', 'id', 'hi', 'hello', 'thanks', 'thank', 'you', 'please', 'yes', 'no', 'max']);

const RU_VOWELS = /[аеёиоуыэюя]/gi;
const EN_VOWELS = /[aeiouy]/gi;
/* типичные для русского сочетания — помогают отличить перевод раскладки от английского слова */
const RU_BIGRAMS = new Set(('ст но то на ен ов ни ра во ко пр по ре ро ли ал ес ер ат ка ть ся ой ый ий аж юр сс за ис ит ак ан ол мо ма пи до се ле не ки ру ге чу хо ше же ча ая ое ые ие ет ют ем им ом ам ах ях ых их ег ог ую ею ла ло лу ри ру ну ну ми му де ди ду те ти ту ве ви ву бе би бу ги ру зд зн кл кр ск сл см сп тр тв хо чт ще шь ье ья ьн ль нь мь сь ть ск ст тс').split(' '));
const EN_BIGRAMS = new Set(('th he in er an re on at en nd ti es or te of ed is it al ar st to nt ng se ha as ou io le ve co me de hi ri ro ic ne ea ra ce li ch ll be ma si om ur ca el ta la ns di fo ho pe ec pr no ct us ac ot il tr ly nc et ut ss so rs un lo wa ge ie wh ee wi em ad ol rt po we na ul ni ts mo ow pa im mi ai sh ir su id os iv ia am fi ci vi pl ig tu ev ld ry mp fe bl ab gh ty op wo sa ay ex ke fr oo av ag if ap gr od bo sp rd do uc bu ei ov by rm ep tt oc fa ef cu rn sc gi da yo cr cl du ga qu ue ff ba ey ls va um pp ua up lu go ht ru ug ds lt pi rc rr eg au ck ew mu br bi pt ak pu ui rg ib tl ny ki rk ys ob mm fu ph og ms ye ud mb ip ub oi rl gu dr hr cc tw ft wn nu af hu nn eo vo rv nf xp ad ok ya oy').split(' '));
function layoutWord(w) { let o = ''; for (const c of w) o += LAYOUT[c] || c; return o; }

const RU_COMMON = new Set(('а и в на где вы ты как что это не да нет я мне у вас нас с со по за до от для или но ли же бы уже еще ещё есть можно нужно хочу какие какая какой какое цены цена сколько когда кто куда здесь там тут привет здравствуйте спасибо пожалуйста запись записаться свободно завтра сегодня').split(' '));
const RU_STEMS = /^(маник|педик|масс|макия|йог|саунд|кундал|серти|запис|цен|стои|свобод|практик|ретрит|бан|лекци|мастер|подар|парков|метро|адрес|находит|работа|открыв)/;
function ruBonus(w) { const s = w.toLowerCase().replace(/[^а-яё]/g, ''); return RU_COMMON.has(s) ? 2 : RU_STEMS.test(s) ? 1.5 : 0; }
function enBonus(w) { const s = w.toLowerCase().replace(/[^a-z]/g, ''); return /[aeiouy]/.test(s) || s.length < 3 ? 0 : -1.5; }
function bigramShare(s, set) {
  let b = 0; for (let i = 0; i < s.length - 1; i++) if (set.has(s.slice(i, i + 2))) b++;
  return b / Math.max(1, s.length - 1);
}
function russianScore(w) {
  const s = w.toLowerCase().replace(/[^а-яё]/g, '');
  if (s.length < 2) return 0;
  const v = (s.match(RU_VOWELS) || []).length / s.length;
  return (v > 0.2 && v < 0.75 ? 0.5 : 0) + bigramShare(s, RU_BIGRAMS) * 2;
}
function englishScore(w) {
  const raw = w.toLowerCase();
  const s = raw.replace(/[^a-z]/g, '');
  if (!s) return 0;
  if (KEEP.has(s)) return 5;
  const inner = /[a-z][;'\[\],.`][a-z]/.test(raw) ? -1 : 0;          /* «vfybr.h»: знак внутри слова — признак русской раскладки */
  const v = (s.match(EN_VOWELS) || []).length / s.length;
  return (v > 0.25 && v < 0.7 ? 0.5 : 0) + bigramShare(s, EN_BIGRAMS) * 2 + inner;
}

/* Переводит раскладку, если сообщение целиком «латинская каша». Возвращает {text, changed}. */
function fixLayout(text) {
  const src = String(text || '');
  if (/[а-яё]/i.test(src)) {                                               /* смешанное сообщение: переводим только явные слова */
    const out = src.replace(/(^|[\s(«"])([A-Za-z`\[\];',.]{4,})(?=$|[\s)»".!?,])/g, (m, pre, w) => {
      if (KEEP.has(w.toLowerCase()) || /^[A-Z]+$/.test(w)) return m;
      const conv = layoutWord(w);
      return russianScore(conv) + ruBonus(conv) > englishScore(w) + enBonus(w) + 0.5 ? pre + conv : m;
    });
    return { text: out, changed: out !== src };
  }
  const words = src.match(/[A-Za-z`~\[\]{};:'",.<>&?\/^$#|]+/g) || [];
  const letters = words.filter(w => /[A-Za-z]/.test(w) && w.replace(/[^A-Za-z]/g, '').length >= 2);
  if (!letters.length) return { text: src, changed: false };
  let margin = 0;
  for (const w of letters) {
    if (/^(https?|www)/i.test(w)) continue;
    const conv = layoutWord(w);
    margin += (russianScore(conv) + ruBonus(conv)) - (englishScore(w) + enBonus(w));
  }
  if (margin <= 0.3) return { text: src, changed: false };
  /* переводим всё, кроме ссылок, почты, @ников и цифр */
  const out = src.replace(/(@[\w.]+|https?:\/\/\S+|\S+@\S+\.\S+)|([A-Za-z`~\[\]{};:'",.<>&?\/^$#|]+)/g, (m, keep, word) => {
    if (keep) return keep;
    if (KEEP.has(word.toLowerCase())) return word;
    return layoutWord(word);
  });
  return { text: out, changed: out !== src };
}

/* латинские двойники в русских словах: «мaccaж» → «массаж» */
const HOMO = { a: 'а', e: 'е', o: 'о', p: 'р', c: 'с', y: 'у', x: 'х', k: 'к', m: 'м', t: 'т', b: 'в', h: 'н', A: 'А', E: 'Е', O: 'О', P: 'Р', C: 'С', Y: 'У', X: 'Х', K: 'К', M: 'М', T: 'Т', B: 'В', H: 'Н' };
function fixHomoglyphs(text) {
  return String(text).replace(/[A-Za-zА-Яа-яЁё]+/g, w => {
    const cyr = (w.match(/[А-Яа-яЁё]/g) || []).length, lat = w.length - cyr;
    if (!cyr || !lat || cyr < lat) return w;
    return w.replace(/[A-Za-z]/g, c => HOMO[c] || c);
  });
}

/* разговорные формы, опечатки и транслит → название услуги из базы */
const SYN = [
  ['маникюр', /^(маник[а-яёa-z]*|маникюр[а-яёa-z]*|маникур[а-яёa-z]*|маникьюр[а-яёa-z]*|ноготоч[а-яёa-z]*|ноготк[а-яёa-z]*|гель-?лак[а-яёa-z]*|гельлак[а-яёa-z]*|шеллак[а-яёa-z]*|manicure|manikur|manikyur|mani)$/i],
  ['педикюр', /^(педик|педикюр[а-яёa-z]*|педикур[а-яёa-z]*|педикьюр[а-яёa-z]*|pedicure|pedikur|pedikyur|pedi)$/i],
  ['массаж', /^(масаж[а-яёa-z]*|масса?жик[а-яёa-z]*|массажу|массажа|массажем|massage|massazh|massaj|massag)$/i],
  ['макияж', /^(макияж[а-яёa-z]*|макеяж[а-яёa-z]*|мейк[а-яёa-z]*|мэйк[а-яёa-z]*|мейкап[а-яёa-z]*|визаж[а-яёa-z]*|makeup|make-up|makiyazh)$/i],
  ['йога', /^(йог[а-яёa-z]*|йожк[а-яёa-z]*|yoga|joga)$/i],
  ['силовая йога', /^(power-?yoga|пауэр-?йог[а-яёa-z]*|паверйог[а-яёa-z]*|vinyasa|виньяс[а-яёa-z]*)$/i],
  ['саундхилинг', /^(саунд[а-яёa-z]*|саундхил[а-яёa-z]*|звукотерап[а-яёa-z]*|чаш[а-яёa-z]*|гонг[а-яёa-z]*|sound-?healing|soundhealing)$/i],
  ['кундалини-практики', /^(кундалин[а-яёa-z]*|kundalini)$/i],
  ['сертификат', /^(серт|сертик[а-яёa-z]*|сертифик[а-яёa-z]*|сертефикат[а-яёa-z]*|подарочн[а-яёa-z]*|gift-?card|certificate)$/i],
  ['запись', /^(записат[а-яёa-z]*|запиш[а-яёa-z]*|забронир[а-яёa-z]*|бронь|броню|book|booking)$/i],
  ['цена', /^(прайс[а-яёa-z]*|стоимост[а-яёa-z]*|скок|скока|сколько|price|cost)$/i]
];
/* опорные формы для нечёткого сравнения опечаток */
const FUZZY = [['маникюр', 'маникюр'], ['педикюр', 'педикюр'], ['массаж', 'массаж'], ['макияж', 'макияж'], ['саундхилинг', 'саундхилинг'],
  ['кундалини', 'кундалини-практики'], ['сертификат', 'сертификат'], ['записаться', 'запись'], ['силовая', 'силовая йога']];
function lev(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 9;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}
function canon(word) {
  for (const [name, re] of SYN) if (re.test(word)) return name;
  if (word.length >= 5 && /[а-яё]/.test(word)) {
    for (const [form, name] of FUZZY) {
      const stem = word.slice(0, form.length + 1);
      if (lev(stem, form) <= (form.length >= 8 ? 2 : 1) || lev(word, form) <= (form.length >= 8 ? 2 : 1)) return name;
    }
  }
  return '';
}

/* Возвращает подсказку для нейросети: какие услуги/темы распознаны в сообщении. Текст гостьи не переписываем. */
function hints(text) {
  const found = new Set();
  for (const w of String(text).toLowerCase().match(/[a-zа-яё-]+/g) || []) { const c = canon(w); if (c) found.add(c); }
  return [...found];
}

/* Готовит историю сообщений: последнее сообщение гостьи — исправленное, с подсказкой распознанного. */
function prepare(messages) {
  const list = (Array.isArray(messages) ? messages : []).slice(-12).map(m => ({ ...m }));
  const last = list[list.length - 1];
  if (!last || last.role !== 'user' || typeof last.content !== 'string') return list;
  const original = last.content;
  const lay = fixLayout(original);
  let t = fixHomoglyphs(lay.text);
  const h = hints(t);
  const notes = [];
  if (lay.changed) notes.push('набрано в английской раскладке, исходно: «' + original.slice(0, 200) + '»');
  if (h.length) notes.push('распознано: ' + h.join(', '));
  if (notes.length) t += '\n\n[служебная пометка сайта, не от гостьи: ' + notes.join('; ') + ']';
  last.content = t;
  return list;
}

module.exports = { fixLayout, fixHomoglyphs, hints, prepare, layoutWord };
