#!/usr/bin/env python3
"""MIAU → Тильда: собирает для каждой страницы один фрагмент для блока T123 («HTML-код»).

    python3 tools/tilda.py            → файлы tilda/<страница>.html

Что делает с каждой страницей:
  • из <head> берёт стили, подключения CSS/шрифтов, встроенные скрипты и JSON-LD
    (заголовок, описание, иконку и картинку превью задают в настройках страницы Тильды);
  • весь <body> переносит как есть;
  • относительные адреса assets/… превращает в полные адреса GitHub Pages (BASE);
  • ссылки между страницами (body.html, index.html#…) — в адреса страниц Тильды (PAGES);
  • задаёт window.MIAU_BASE и window.MIAU_DOCS, чтобы скрипты сайта брали картинки
    и ссылку на документы по правильным адресам;
  • убирает отступы блока Тильды вокруг сайта.

Адреса страниц в Тильде меняются в одном месте — словаре PAGES.
После правок сайта: запустить скрипт, закоммитить, затем заново вставить фрагмент
в блок T123 нужной страницы (или в каждую, если менялись шапка/подвал).
"""
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# Откуда Тильда берёт картинки, стили и скрипты. Переезд на российский хостинг:
#   MIAU_STATIC=https://storage.yandexcloud.net/<бакет>/ python3 tools/tilda.py
BASE = os.environ.get('MIAU_STATIC', 'https://storage.yandexcloud.net/miau-site-b1go8917/')

# файл сайта → адрес страницы в Тильде
PAGES = {
    'index.html': '/miau',
    'napravleniya.html': '/napravleniya',
    'body.html': '/body',
    'energy.html': '/energy',
    'beauty.html': '/beauty',
    'connection.html': '/connection',
    'soul.html': '/soul',
    'manifest.html': '/manifest',
    'galereya.html': '/galereya',
    'komanda.html': '/komanda',
    'sertifikaty.html': '/sertifikaty',
    'kontakty.html': '/kontakty',
    'dokumenty.html': '/dokumenty',
}

KEEP_HEAD = re.compile(
    r'<link\b[^>]*rel="(?:stylesheet|preconnect)"[^>]*>'
    r'|<style\b[^>]*>.*?</style>'
    r'|<script\b[^>]*>.*?</script>',
    re.S | re.I)


def absolutize(html):
    # assets/… в атрибутах, srcset, url(…) и строках
    html = re.sub(r'(?<=[\s"\'(=,])assets/', BASE + 'assets/', html)
    return html


def relink(html):
    def page(m):
        quote, name, rest = m.group(1), m.group(2), m.group(3) or ''
        return quote + PAGES[name] + rest
    names = '|'.join(re.escape(n) for n in PAGES)
    return re.sub(r'(href=["\'])(' + names + r')([#?][^"\']*)?(?=["\'])', page, html)


def build(name):
    src = open(os.path.join(ROOT, name), encoding='utf-8').read()
    head = re.search(r'<head>(.*?)</head>', src, re.S | re.I).group(1)
    body_m = re.search(r'<body([^>]*)>(.*)</body>', src, re.S | re.I)
    body_attrs, body = body_m.group(1), body_m.group(2)
    head_keep = '\n'.join(m.group(0) for m in KEEP_HEAD.finditer(head))
    cls = re.search(r'class="([^"]*)"', body_attrs)

    pre = [
        '<!-- MIAU: ' + name + ' → ' + PAGES[name] + ' (собрано tools/tilda.py, не править вручную) -->',
        '<script>window.MIAU_BASE=' + repr(BASE) + ';window.MIAU_DOCS=' + repr(PAGES['dokumenty.html']) + ';'
        + ('document.body.className+=' + repr(' ' + cls.group(1)) + ';' if cls else '') + '</script>',
        # Тильда оборачивает блок своими отступами и шрифтом — убираем, чтобы сайт выглядел как на GitHub
        '<style>#allrecords .t-rec{padding:0!important}#allrecords .t123{font-family:inherit}'
        '.t-body,#allrecords{background:#EFE4D6;color:#2A030C;font-family:\'Manrope\',system-ui,sans-serif}'
        '.t-tildalabel{display:none!important}</style>',
    ]
    out = '\n'.join(pre) + '\n' + head_keep + '\n' + body.strip() + '\n'
    out = relink(absolutize(out))
    return out


def stub(name):
    """Заглушка для T123: подгружает живую страницу с GitHub Pages через assets/tilda-loader.js."""
    return ('<!-- MIAU: ' + name + ' → ' + PAGES[name] + ' — живая подгрузка из Yandex Object Storage (tools/tilda.py). '
            'Правки сайта появляются здесь сами, вставлять заново не нужно. -->\n'
            '<div id="miau-root" style="min-height:100vh;background:#EFE4D6"></div>\n'
            '<noscript><a href="' + BASE + name + '">MIAU — открыть сайт</a></noscript>\n'
            '<script>(function(){var c=document.currentScript,s=document.createElement("script");'
            's.src="' + BASE + 'assets/tilda-loader.js?m="+Math.floor(Date.now()/600000);'
            's.setAttribute("data-page","' + name + '");c.parentNode.insertBefore(s,c.nextSibling);})();</script>\n')


def main():
    os.makedirs(os.path.join(ROOT, 'tilda', 'stub'), exist_ok=True)
    for name in PAGES:
        open(os.path.join(ROOT, 'tilda', 'stub', name), 'w', encoding='utf-8').write(stub(name))
    for name in PAGES:
        html = build(name)
        left = re.findall(r'(?:href|src)=["\'](?!https?:|/|#|mailto:|tel:|data:|javascript:)[^"\']+', html)
        path = os.path.join(ROOT, 'tilda', name)
        open(path, 'w', encoding='utf-8').write(html)
        print(f'{name:20} {len(html):7} симв.' + (f'  ОСТАЛИСЬ ОТНОСИТЕЛЬНЫЕ: {left[:3]}' if left else ''))


if __name__ == '__main__':
    main()
