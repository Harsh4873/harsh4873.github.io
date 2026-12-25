from __future__ import annotations

import json
import re
import struct
from html.parser import HTMLParser
from pathlib import Path
from xml.etree import ElementTree


ROOT = Path(__file__).resolve().parents[2]


def _png_header(path: Path) -> tuple[int, int, int, int]:
    data = path.read_bytes()
    assert data[:8] == b"\x89PNG\r\n\x1a\n", f"{path} is not a PNG"
    return struct.unpack(">IIBB", data[16:26])


def _png_size(path: Path) -> tuple[int, int]:
    return _png_header(path)[:2]


def _png_color_type(path: Path) -> int:
    return _png_header(path)[3]


class LandingParser(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self.links: list[dict[str, str]] = []
        self.stylesheets: list[str] = []
        self.scripts: list[dict[str, str]] = []
        self.main_ids: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        values = {key: value or "" for key, value in attrs}
        if tag == "a":
            self.links.append(values)
        elif tag == "link" and values.get("rel") == "stylesheet":
            self.stylesheets.append(values.get("href", ""))
        elif tag == "script":
            self.scripts.append(values)
        elif tag == "main":
            self.main_ids.append(values.get("id", ""))


def _landing() -> tuple[str, LandingParser]:
    html = (ROOT / "apps" / "index.html").read_text(encoding="utf-8")
    parser = LandingParser()
    parser.feed(html)
    return html, parser


def test_landing_has_app_metadata_and_accessible_structure():
    html, parser = _landing()

    assert "<title>Harsh Dave - Apps</title>" in html
    assert 'content="https://harsh.bet/apps/"' in html
    assert '<link rel="canonical" href="https://harsh.bet/apps/"' in html
    assert 'class="skip-link" href="#main-content"' in html
    assert parser.main_ids == ["main-content"]
    assert parser.stylesheets == ["../src/styles/landing.css"]
    assert any(
        script.get("type") == "module" and script.get("src") == "../src/main.ts"
        for script in parser.scripts
    )
    assert "fonts.googleapis.com" not in html


def test_root_redirects_to_portfolio():
    html = (ROOT / "index.html").read_text(encoding="utf-8")

    assert 'url=/portfolio/' in html
    assert "location.replace('/portfolio/')" in html
    assert 'canonical" href="https://harsh.bet/portfolio/"' in html


def test_landing_routes_every_app_without_new_tabs():
    _, parser = _landing()
    expected_paths = {
        "/today/",
        "/daymark/",
        "/slate/",
        "/pickledger/",
        "/simulator/",
        "/genes/",
        "/research/",
        "/quizlet/",
        "/notes/",
        "/fare/",
        "/recipes/",
        "/gym/",
        "/shotlab/",
        "/degree/",
        "/radar/",
        "/timer/",
        "/planner/",
        "/video/",
        "/ledger/",
        "/stage/",
        "/convert/",
    }
    app_cards = [link for link in parser.links if "app-card" in link.get("class", "")]

    assert {link.get("href") for link in app_cards} == expected_paths
    assert len(app_cards) == len(expected_paths)
    assert all(link.get("target") in (None, "") for link in app_cards)


def test_every_app_has_its_own_icon_and_says_what_it_is():
    html, _ = _landing()
    cards = re.findall(
        r'<a class="app-card" href="([^"]+)"><img class="app-icon" src="/app-icons/([a-z-]+)\.webp"[^>]*alt=""[^>]*/><strong>([^<]+)</strong><span>([^<]+)</span></a>',
        html,
    )
    app_cards = html.count('class="app-card"')

    assert len(cards) == app_cards, "every card needs an icon, a name and a few words on what it does"
    icons = [icon for _, icon, _, _ in cards]
    assert len(set(icons)) == len(icons), "two apps share an icon"
    for icon in icons:
        assert (ROOT / "public" / "app-icons" / f"{icon}.webp").is_file()


def test_landing_and_today_can_be_added_to_a_home_screen():
    for page in ("apps", "today"):
        html = (ROOT / page / "index.html").read_text(encoding="utf-8")
        folder = ROOT / "public" / page

        assert f'<link rel="apple-touch-icon" sizes="180x180" href="/{page}/apple-touch-icon.png" />' in html
        assert f'<link rel="manifest" href="/{page}/manifest.webmanifest" />' in html
        assert "viewport-fit=cover" in html
        manifest = json.loads((folder / "manifest.webmanifest").read_text(encoding="utf-8"))
        assert manifest["display"] == "standalone"
        assert manifest["start_url"] == f"/{page}/"
        # The other apps live at sibling paths; a narrower scope would open them in a browser sheet.
        assert manifest["scope"] == "/"
        for icon in manifest["icons"]:
            path = ROOT / "public" / icon["src"].lstrip("/")
            assert _png_size(path) == tuple(int(side) for side in icon["sizes"].split("x"))
        assert _png_size(folder / "apple-touch-icon.png") == (180, 180)
        # iPhones paint transparent pixels black, so the touch icon has to be solid.
        assert _png_color_type(folder / "apple-touch-icon.png") in (2, 3)


def test_landing_follows_the_saved_theme_and_works_without_javascript():
    html, _ = _landing()
    css = (ROOT / "src" / "styles" / "landing.css").read_text(encoding="utf-8")

    assert "harsh-theme" in html
    assert ":root[data-theme='dark']" in css
    assert "gradient(" not in css
    assert "text-transform: uppercase" not in css
    assert 'id="ios-tip" hidden' in html


def test_landing_is_responsive_and_accessible():
    css = (ROOT / "src" / "styles" / "landing.css").read_text(encoding="utf-8")

    assert ":focus-visible" in css
    assert "@media (min-width: 640px)" in css
    assert "@media (min-width: 1080px)" in css
    assert "min-width: 320px" in css
    assert not (ROOT / "data").exists()
    assert not (ROOT / "models").exists()
    assert not (ROOT / "player_props").exists()


def test_pages_workflow_builds_and_tests_this_repo_only():
    workflow = (ROOT / ".github" / "workflows" / "deploy-pages.yml").read_text(encoding="utf-8")

    assert "actions/checkout@v4" in workflow
    assert "actions/setup-node@v4" in workflow
    assert "npm test" in workflow
    assert "npm run build" in workflow
    assert "actions/upload-pages-artifact@v3" in workflow
    assert "actions/deploy-pages@v4" in workflow
    assert "path: dist" in workflow
    assert "test -f dist/today/index.html" in workflow
    assert "test -f dist/robots.txt" in workflow
    assert "test -f dist/sitemap.xml" in workflow

    # Every other app is its own repository with its own Pages deployment.
    # Rebuilding them here republished frozen copies over their live paths.
    for app in ("pickledger", "gym", "portfolio", "daymark", "slate", "fare", "recipes", "genome", "research"):
        assert f"ref: {app}" not in workflow

    # A code deploy must never be deferred because sports data landed late.
    assert "--data-only" not in workflow
    assert "Deployment was deferred" not in workflow


def test_repo_runs_no_pickledger_workflows():
    """PickLedger's schedulers belong to the pickledger repository.

    Concurrency groups do not span repositories, so a second copy here meant two
    schedulers writing the same pick data, and after the repository split they
    only ever operated on a frozen `pickledger` branch snapshot.
    """
    workflows = sorted((ROOT / ".github" / "workflows").glob("*.yml"))
    duplicated_in_pickledger = {
        "auto-grade.yml",
        "model-cache-refresh.yml",
        "player-props-refresh.yml",
        "external-feed-refresh.yml",
        "calibration-refresh.yml",
        "profit-desk-notify.yml",
        "model-cache-freshness-guard.yml",
    }

    assert {path.name for path in workflows} & duplicated_in_pickledger == set()
    for path in workflows:
        assert "ref: pickledger" not in path.read_text(encoding="utf-8")


def test_robots_and_sitemap_index_only_public_routes():
    robots = (ROOT / "public" / "robots.txt").read_text(encoding="utf-8")
    sitemap = ElementTree.parse(ROOT / "public" / "sitemap.xml")
    namespace = {"sm": "http://www.sitemaps.org/schemas/sitemap/0.9"}
    locations = {node.text for node in sitemap.findall("sm:url/sm:loc", namespace)}

    assert "User-agent: *" in robots
    assert "Sitemap: https://harsh.bet/sitemap.xml" in robots
    for private in ("/today/", "/daymark/", "/slate/", "/fare/", "/recipes/", "/gym/", "/notes/", "/degree/", "/research/", "/quizlet/", "/radar/", "/timer/", "/planner/", "/ledger/", "/stage/"):
        assert f"Disallow: {private}" in robots
    assert "Disallow: /\n" not in robots
    assert "Disallow: /portfolio/" not in robots
    assert locations == {
        "https://harsh.bet/",
        "https://harsh.bet/apps/",
        "https://harsh.bet/portfolio/",
        "https://harsh.bet/pickledger/",
        "https://harsh.bet/simulator/",
        "https://harsh.bet/genes/",
        "https://harsh.bet/shotlab/",
        "https://harsh.bet/convert/",
    }
