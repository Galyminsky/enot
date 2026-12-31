#!/usr/bin/env python3
"""Render the shared navigation into each public HTML page for use without JavaScript."""
import argparse
from html import escape
from html.parser import HTMLParser
from pathlib import Path
import re
import sys

from cache_versions import digest

ROOT = Path(__file__).resolve().parents[1]
PRODUCTS = ("schetenot", "zadachenot", "speakenot", "zachetenot")
LOCALES = {"ru": ("RU", "Русский"), "kk": ("ҚАЗ", "Қазақша"), "en": ("EN", "English")}
LABELS = {
    "ru": {
        "skip": "К содержанию", "nav": "Основная навигация", "menu": "Меню",
        "language": "Язык сайта",
        "home": "Главная", "apps": "Приложения", "products": ("СчётЕнот", "ЗадачЕнот", "СпикЕнот", "ЗачётЕнот"),
        "generator": "Генератор", "teachers": "Педагоги", "download": "Скачать",
        "resources": "Ресурсы", "information": "Информация", "about": "О проекте",
        "contact": "Обратная связь", "privacy": "Политика конфиденциальности",
        "terms": "Условия использования", "vk": "Сообщество во ВКонтакте",
        "description": "Бесплатные приложения для учёбы и самостоятельной практики.", "brand": "Енот",
    },
    "kk": {
        "skip": "Мазмұнға өту", "nav": "Негізгі навигация", "menu": "Мәзір",
        "language": "Сайт тілі",
        "home": "Басты бет", "apps": "Қолданбалар", "products": ("СчётЕнот", "ЗадачЕнот", "СпикЕнот", "ЗачётЕнот"),
        "generator": "Генератор (RU)", "teachers": "Педагогтер", "download": "Жүктеу",
        "resources": "Ресурстар", "information": "Ақпарат", "about": "Жоба туралы",
        "contact": "Кері байланыс", "privacy": "Құпиялылық саясаты",
        "terms": "Пайдалану шарттары", "vk": "ВКонтакте қауымдастығы",
        "description": "Оқуға және өздігінен жаттығуға арналған тегін қосымшалар.", "brand": "Енот",
    },
    "en": {
        "skip": "Skip to content", "nav": "Main navigation", "menu": "Menu",
        "language": "Site language",
        "home": "Home", "apps": "Apps", "products": ("SchetEnot", "ZadachEnot", "SpeakEnot", "ЗачётЕнот"),
        "generator": "Generator", "teachers": "Teachers", "download": "Downloads",
        "resources": "Resources", "information": "Information", "about": "About the project",
        "contact": "Feedback", "privacy": "Privacy Policy", "terms": "Terms of Use",
        "vk": "VK community (Russian)", "description": "Free apps for learning and independent practice.",
        "brand": "Enot",
    },
}
LOGO = '<img src="/assets/images/illustrations/enot-kids-logo.webp" width="768" height="262" alt="enot.kids" decoding="async">'
SKIP = re.compile(r'<a class="skip-link" href="#main"(?: tabindex="0")?>[^<]*</a>')
HEADER = re.compile(r"<header\b[^>]*>.*?</header>", re.S)
FOOTER = re.compile(r"<footer\b[^>]*>.*?</footer>", re.S)
STORE = re.compile(r'<a\b[^>]*class="footer-store__badge"[^>]*>.*?</a>', re.S)
SCRIPT = re.compile(r'<script defer src="/assets/js/navigation\.js\?v=[\w.-]+"></script>\n?')
ANALYTICS_PAGE = re.compile(r'<script\b[^>]*\bdata-enot-page="([^"]+)"')


# Only visible text is decorated. Keep metadata, form options and application code intact.
APP_NAME = re.compile(
    r"(?<![\w/.-])(сч[её]т|задач|спик|зач[её]т|schet|zadach|speak|zachet)([\s\u00a0‑-]*)"
    r"(енот[а-яё]*|enot(?:['’]s)?)(?!\w)", re.I,
)
OLD_BRAND = re.compile(
    r'(<span class="brand-name"[^>]*>\s*)<span class="brand-blue">([^<]*)</span>'
    r'(\s*)<span class="brand-orange">([^<]*)</span>(\s*</span>)'
)
VOID = set("area base br col embed hr img input link meta param source track wbr".split())
TEXT_CONTAINERS = {"head", "script", "style", "select", "textarea", "code", "pre", "svg", "template"}


def brand_text(match):
    lead, space, end = match.groups()
    return (f'<span class="brand-name"><span class="brand-name__lead">{lead}</span>'
            f'{space}<span class="brand-name__end">{end}</span></span>')


class BrandText(HTMLParser):
    def __init__(self, source):
        super().__init__(convert_charrefs=False)
        self.line_offsets = [0] + [match.end() for match in re.finditer("\n", source)]
        self.skipped = []
        self.changes = []
        self.feed(source)
        self.close()

    def handle_starttag(self, tag, attrs):
        if tag not in VOID and (self.skipped or tag in TEXT_CONTAINERS
                               or "brand-name" in (dict(attrs).get("class") or "").split()):
            self.skipped.append(tag)

    def handle_endtag(self, tag):
        if self.skipped and self.skipped[-1] == tag:
            self.skipped.pop()

    def handle_data(self, data):
        if self.skipped:
            return
        updated = APP_NAME.sub(brand_text, data)
        if updated != data:
            line, column = self.getpos()
            start = self.line_offsets[line - 1] + column
            self.changes.append((start, start + len(data), updated))


def style_app_names(source):
    source = OLD_BRAND.sub(
        r'\1<span class="brand-name__lead">\2</span>\3<span class="brand-name__end">\4</span>\5', source
    )
    for start, end, updated in reversed(BrandText(source).changes):
        source = source[:start] + updated + source[end:]
    return source


def route(language, slug=""):
    parts = [part for part in ("" if language == "ru" else language, slug) if part]
    return "/" + "/".join(parts) + ("/" if parts else "")


def link(label, href, *, cls="", current=False, section=False, attrs=""):
    classes = f' class="{cls}"' if cls else ""
    state = ' aria-current="page"' if current else (' data-current-section' if section else "")
    # An explicit tab stop includes links in WebKit's default keyboard traversal.
    return f'<a{classes} href="{escape(href)}" tabindex="0"{state}{attrs}>{escape(label)}</a>'


def languages(language, slug, event_page):
    label = LABELS[language]["language"]
    links = []
    for code, (short, full) in LOCALES.items():
        if code == language and slug != "404":
            links.append(f'<span lang="{code}" aria-current="true" aria-label="{short} — {full}">{short}</span>')
            continue
        available = (ROOT / route(code, slug).strip("/") / "index.html").is_file()
        destination = slug if slug != "404" and available else ""
        attrs = f' lang="{code}" hreflang="{code}" aria-label="{short} — {full}"'
        if slug == "generator" and code == "kk":
            notice = ("Генератор пока недоступен на казахском. Перейти на главную (ҚАЗ)."
                      if language == "ru" else "The worksheet generator is not available in Kazakh yet. Go to the Kazakh homepage.")
            attrs = (f' lang="{language}" hreflang="kk" aria-label="{short} — {escape(notice)}"'
                     f' title="{escape(notice)}" aria-describedby="generator-language-note" data-language-fallback')
        if code == language:
            attrs += ' aria-current="true"'
        if event_page:
            attrs += f' data-goatcounter-click="lang-switch/{event_page}/{language}-{code}/header" data-goatcounter-title="Language switch"'
        links.append(link(short, route(code, destination), attrs=attrs))
    options = "".join(links)
    short, full = LOCALES[language]
    return f'''<nav class="header-languages" aria-label="{label}">{options}</nav>
    <details class="shell-disclosure shell-language" name="mobile-header">
      <summary aria-label="{short} — {label}: {full}"><span lang="{language}">{short}</span></summary>
      <nav class="language-menu" aria-label="{label}">{options}</nav>
    </details>'''

def destinations(language, slug, event_page, place):
    copy = LABELS[language]
    generator_lang = "ru" if language == "kk" else language
    generator_attrs = ' hreflang="ru"' if language == "kk" else ""
    if event_page and (slug != "generator" or (language, place) == ("en", "footer")):
        generator_attrs += f' data-goatcounter-click="generator-open/{event_page}/{language}/{place}" data-goatcounter-title="Open worksheet generator"'
    download_label = copy["download"]
    if slug == "generator":
        download_label = {"ru": "Скачать приложения", "en": "App downloads"}[language]
    cls = "nav-link" if place == "header" else ""
    return {
        "home": link(copy["home"], route(language), cls=cls, current=slug == ""),
        "generator": link(copy["generator"], route(generator_lang, "generator"),
                          cls=f"{cls} nav-link--generator" if cls else "", current=slug == "generator",
                          attrs=generator_attrs),
        "teachers": link(copy["teachers"], route(language, "teachers"), cls=cls, current=slug == "teachers"),
        "download": link(download_label, route(language, "download"), cls=cls, current=slug == "download"),
    }


def list_items(links):
    return "\n".join(f"          <li>{item}</li>" for item in links)


def products(language, slug, cls=""):
    group = slug.split("/", 1)[0]
    return [
        link(name, route(language, product), cls=cls, current=slug == product,
             section=group == product and slug != product)
        for product, name in zip(PRODUCTS, LABELS[language]["products"])
    ]


def render_header(language, slug, event_page):
    copy = LABELS[language]
    primary = destinations(language, slug, event_page, "header")
    app_links = list_items(products(language, slug, "nav-link"))
    current_apps = " data-current-section" if slug.split("/", 1)[0] in PRODUCTS else ""
    after_apps = list_items(primary[key] for key in ("generator", "teachers", "download"))
    return f'''<header class="site-header">
  <div class="container header-inner">
    <a class="brand-lockup" href="{route(language)}" tabindex="0">{LOGO}</a>
    <nav class="site-nav site-nav--desktop" aria-label="{copy["nav"]}">
      <ul class="shell-nav-list">
          <li>{primary["home"]}</li>
          <li><details class="shell-disclosure shell-apps">
            <summary class="nav-link"{current_apps}>{copy["apps"]}</summary>
            <ul class="shell-app-list">
{app_links}
            </ul>
          </details></li>
{after_apps}
      </ul>
    </nav>
    {languages(language, slug, event_page)}
    <details class="shell-disclosure shell-menu" name="mobile-header">
      <summary class="shell-menu-toggle"><span class="sr-only">{copy["menu"]}</span><span class="shell-menu-icon" aria-hidden="true"></span></summary>
      <nav class="site-nav site-nav--mobile" aria-label="{copy["nav"]}">
        <ul class="shell-nav-list">
          <li>{primary["home"]}</li>
          <li><span class="shell-app-heading"{current_apps}>{copy["apps"]}</span>
            <ul class="shell-app-list">
{app_links}
            </ul>
          </li>
{after_apps}
        </ul>
      </nav>
    </details>
  </div>
</header>'''


def render_footer(language, slug, event_page, store):
    copy = LABELS[language]
    primary = destinations(language, slug, event_page, "footer")
    groups = {
        "apps": products(language, slug),
        "resources": [primary[key] for key in ("home", "generator", "teachers", "download")],
        "information": [
            link(copy["about"], route(language) + "#about"),
            link(copy["contact"], "mailto:galyaminsky@gmail.com", attrs=" data-enot-support-open"),
            *(link(copy[doc], route(language, doc), current=slug == doc) for doc in ("privacy", "terms")),
        ],
    }
    columns = "\n".join(
        f'''      <div class="footer-column footer-column--{name}">
        <p class="footer-column__title">{copy[name]}</p>
        <ul class="footer-links">
{list_items(items)}
        </ul>
      </div>'''
        for name, items in groups.items()
    )
    social_links = (
        ("vk", copy["vk"], "https://vk.ru/enot_apps"),
        ("facebook-mono", "Facebook", "https://www.facebook.com/profile.php?id=61572573848394"),
        ("telegram", "Telegram", "https://t.me/Yuriy_Galyaminsky"),
    )
    socials = "\n".join(
        f'''          <a class="footer-social" href="{escape(url)}" tabindex="0" aria-label="{escape(label)}">
            <img src="/assets/icons/icon-{name}.svg" width="24" height="24" alt="" loading="lazy">
          </a>'''
        for name, label, url in social_links
    )
    return f'''<footer class="site-footer on-primary">
  <div class="container footer-inner">
    <div class="footer-navigation">
      <div class="footer-series">
        <img class="footer-logo" src="/assets/images/illustrations/enot-kids-logo-footer.webp" width="768" height="262" alt="enot.kids" loading="lazy" decoding="async">
        <p class="footer-series__description">{copy["description"]}</p>
        <div class="footer-channels">
          {store}
          <div class="footer-socials">
{socials}
          </div>
        </div>
      </div>
{columns}
    </div>
    <div class="footer-bottom">
      <p>© 2026 {copy["brand"]}. Yuriy Galyaminsky.</p>
    </div>
  </div>
</footer>'''

def render(path, source, script):
    rel = path.relative_to(ROOT)
    first = rel.parts[0]
    language = first if first in ("kk", "en") else "ru"
    parts = rel.parts[:-1] if language == "ru" else rel.parts[1:-1]
    slug = "404" if rel.name == "404.html" else "/".join(parts)
    if any(len(pattern.findall(source)) != 1 for pattern in (SKIP, HEADER, FOOTER)):
        raise ValueError(f"Expected one skip link, header and footer in {rel}")
    store = STORE.search(FOOTER.search(source).group())
    if not store:
        raise ValueError(f"Missing footer app store link in {rel}")
    analytics = ANALYTICS_PAGE.search(source)
    event_page = analytics[1] if analytics else ""
    store_link = store.group()
    if slug in ("", "teachers", "download", "generator", "404"):
        target = "#applications" if slug == "download" else route(language, "download") + "#applications"
        label = {"ru": "Все приложения", "kk": "Барлық қосымша", "en": "All Android apps"}[language]
        store_link = f'<a class="footer-store__badge" href="{target}">{label}</a>'
    elif slug == "zachetenot":
        label = {"ru": "Версия и APK", "kk": "Нұсқа және APK", "en": "Version &amp; APK"}[language]
        store_link = f'<a class="footer-store__badge" href="{route(language, slug)}#install-title">{label}</a>'
    if not re.search(r'<a\b[^>]*\btabindex="0"', store_link):
        store_link = store_link.replace("<a ", '<a tabindex="0" ', 1)
    source = SKIP.sub(lambda _: f'<a class="skip-link" href="#main" tabindex="0">{LABELS[language]["skip"]}</a>', source, count=1)
    source = HEADER.sub(lambda _: render_header(language, slug, event_page), source, count=1)
    source = FOOTER.sub(lambda _: render_footer(language, slug, event_page, store_link), source, count=1)
    source = SCRIPT.sub("", source).replace("</head>", script + "\n</head>", 1)
    return style_app_names(source)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--write", action="store_true")
    args = parser.parse_args()
    version = digest(ROOT / "assets/js/navigation.js")
    script = f'<script defer src="/assets/js/navigation.js?v={version}"></script>'
    dirty = []
    for path in sorted(ROOT.rglob("index.html")) + [ROOT / "404.html"]:
        if ".git" in path.parts or "node_modules" in path.parts:
            continue
        original = path.read_text(encoding="utf-8")
        updated = render(path, original, script)
        if updated != original:
            dirty.append(path.relative_to(ROOT).as_posix())
            if args.write:
                path.write_text(updated, encoding="utf-8")
    print(("Updated shared navigation" if args.write else "Different navigation fragments") + ": " + str(dirty))
    return bool(dirty) and not args.write


if __name__ == "__main__":
    sys.exit(main())
