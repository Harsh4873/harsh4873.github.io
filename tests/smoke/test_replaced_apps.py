"""Daymark replaced Slate and Planner. Their old addresses still have to lead somewhere useful."""
from pathlib import Path

import pytest


ROOT = Path(__file__).resolve().parents[2]


def read(*parts: str) -> str:
    return ROOT.joinpath(*parts).read_text(encoding="utf-8")


@pytest.mark.parametrize(("app", "target"), [("slate", "/daymark/#lists"), ("planner", "/daymark/")])
def test_old_address_leads_to_daymark(app: str, target: str):
    html = read(app, "index.html")

    assert f"location.replace('{target}')" in html
    assert f'<a class="button" href="{target}">Open Daymark</a>' in html
    assert '<meta name="robots" content="noindex" />' in html
    # Hidden until the script finds something that Daymark couldn't bring over.
    assert '<section id="saved" hidden>' in html
    assert f'src="../src/moved/{app}.ts"' in html


@pytest.mark.parametrize("app", ["slate", "planner"])
def test_a_home_screen_icon_stops_before_leaving_its_own_copy_behind(app: str):
    html = read(app, "index.html")

    assert "navigator.standalone" in html
    assert "(display-mode: standalone)" in html


@pytest.mark.parametrize("app", ["slate", "planner"])
def test_old_help_page_leads_to_the_part_about_moving(app: str):
    target = "/daymark/documentation/#slate-and-planner"
    html = read("public", app, "documentation", "index.html")

    assert f"url={target}" in html
    assert f"location.replace('{target}')" in html
    assert f'href="{target}"' in html


def test_nothing_else_points_at_the_old_addresses():
    for page in ("apps/index.html", "today/index.html", "public/documentation/index.html", "public/today/documentation/index.html"):
        html = read(*page.split("/"))
        assert "/slate" not in html, page
        assert "/planner" not in html, page
    # A blocked page can't be crawled, so its request to stay out of search would never be seen.
    robots = read("public", "robots.txt")
    assert "Disallow: /slate/" not in robots
    assert "Disallow: /planner/" not in robots


def test_slates_old_worker_is_replaced_by_one_that_removes_itself():
    worker = read("public", "slate", "sw.js")

    assert "skipWaiting()" in worker
    assert "startsWith('slate-app-')" in worker
    assert "registration.unregister()" in worker
    # It must never answer a request, or the old app would come back.
    assert "'fetch'" not in worker
