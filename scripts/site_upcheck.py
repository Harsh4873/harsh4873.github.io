#!/usr/bin/env python3
"""Validate the built harsh.bet landing without opening rendered output."""

from __future__ import annotations

import re
import sys
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / "dist"
PROJECT_PATHS = (
    "/daymark/",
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
    "/video/",
    "/ledger/",
    "/stage/",
    "/convert/",
)

# Apps that Daymark replaced. The site answers at their old addresses.
REPLACED_PATHS = ("/slate/", "/planner/")

PUBLIC_INDEX_PATHS = (
    "https://harsh.bet/",
    "https://harsh.bet/apps/",
    "https://harsh.bet/portfolio/",
    "https://harsh.bet/pickledger/",
    "https://harsh.bet/simulator/",
    "https://harsh.bet/genes/",
    "https://harsh.bet/shotlab/",
    "https://harsh.bet/convert/",
)


def main() -> int:
    failures: list[str] = []

    source_path = ROOT / "apps" / "index.html"
    built_path = DIST / "apps" / "index.html"
    source = source_path.read_text(encoding="utf-8") if source_path.is_file() else ""
    built = built_path.read_text(encoding="utf-8") if built_path.is_file() else ""

    if not source:
        failures.append("apps/index.html is missing")
    if not built:
        failures.append("dist/apps/index.html is missing")

    source_contract = (
        ('<link rel="canonical" href="https://harsh.bet/apps/"', "canonical URL"),
        ('<link rel="apple-touch-icon" sizes="180x180" href="/apps/apple-touch-icon.png"', "Home Screen icon"),
        ('<link rel="manifest" href="/apps/manifest.webmanifest"', "web app manifest"),
        ('href="../src/styles/landing.css"', "landing stylesheet entry"),
        ('src="../src/main.ts"', "TypeScript module entry"),
        ('href="/today/"', "Today dashboard route"),
        ('href="/"', "Portfolio home route"),
    )
    for marker, label in source_contract:
        if marker not in source:
            failures.append(f"source is missing {label}")

    for path in PROJECT_PATHS:
        if f'href="{path}"' not in source:
            failures.append(f"source is missing project path {path}")
        if (DIST / path.strip("/")).exists():
            failures.append(f"landing artifact unexpectedly bundles {path}")

    today_source = ROOT / "today" / "index.html"
    today_built = DIST / "today" / "index.html"
    if not today_source.is_file():
        failures.append("today/index.html is missing")
    if not today_built.is_file():
        failures.append("dist/today/index.html is missing")
    if today_source.is_file():
        today_html = today_source.read_text(encoding="utf-8")
        today_contract = (
            ('href="https://harsh.bet/today/"', "Today canonical URL"),
            ('src="../src/today/main.ts"', "Today TypeScript entry"),
            ('id="today-date"', "Today date heading"),
            ('id="summary"', "Today summary line"),
            ('id="column-one"', "Today first column"),
            ('id="column-two"', "Today second column"),
            ('id="not-set-up"', "Today first-use section"),
            ('id="theme"', "Today theme control"),
            ('href="/today/apple-touch-icon.png"', "Today Home Screen icon"),
        )
        for marker, label in today_contract:
            if marker not in today_html:
                failures.append(f"source is missing {label}")

    for path in REPLACED_PATHS:
        if f'href="{path}"' in source:
            failures.append(f"the apps page still links to {path}")
        for page in (path, f"{path}documentation/"):
            file = DIST / page.strip("/") / "index.html"
            html = file.read_text(encoding="utf-8") if file.is_file() else ""
            if "location.replace('/daymark/" not in html:
                failures.append(f"{page} must send people to Daymark")
    if not (DIST / "slate" / "sw.js").is_file():
        failures.append("dist/slate/sw.js is missing, so old copies of Slate would stay installed")

    redirect = DIST / "index.html"
    redirect_html = redirect.read_text(encoding="utf-8") if redirect.is_file() else ""
    if "/portfolio/" not in redirect_html or "location.replace" not in redirect_html:
        failures.append("dist/index.html must redirect to /portfolio/")

    if "src/main.ts" in built or "src/styles/landing.css" in built:
        failures.append("dist/apps/index.html still references source files")

    asset_refs = re.findall(r'(?:href|src)="((?:\./)?/?assets/[^"]+)"', built)
    if not any(ref.endswith(".css") for ref in asset_refs):
        failures.append("compiled CSS asset is missing")
    if not any(ref.endswith(".js") for ref in asset_refs):
        failures.append("compiled JavaScript asset is missing")
    for reference in asset_refs:
        relative = reference.lstrip("./").lstrip("/")
        if not (DIST / relative).is_file() and not (DIST / "apps" / relative).is_file():
            failures.append(f"compiled asset is missing: {reference}")

    # Every app icon the landing references must actually ship. A missing one
    # renders as a broken image, and nothing else here would catch it - the page
    # still builds and every link still works.
    for icon in sorted(set(re.findall(r'src="(/app-icons/[^"]+)"', source))):
        if not (DIST / icon.lstrip("/")).is_file():
            failures.append(f"app icon is missing from the build: {icon}")

    for name in ("apple-touch-icon.png", "favicon.png", "icon-192.png", "icon-512.png", "icon-maskable-512.png", "manifest.webmanifest"):
        for page in ("apps", "today"):
            if not (DIST / page / name).is_file():
                failures.append(f"dist/{page}/{name} is missing")

    cname = DIST / "CNAME"
    if not cname.is_file() or cname.read_text(encoding="utf-8").strip() != "harsh.bet":
        failures.append("dist/CNAME must contain harsh.bet")
    if not (DIST / ".nojekyll").is_file():
        failures.append("dist/.nojekyll is missing")

    robots_path = DIST / "robots.txt"
    robots = robots_path.read_text(encoding="utf-8") if robots_path.is_file() else ""
    if not robots:
        failures.append("dist/robots.txt is missing")
    elif "Sitemap: https://harsh.bet/sitemap.xml" not in robots:
        failures.append("dist/robots.txt does not advertise the sitemap")

    sitemap_path = DIST / "sitemap.xml"
    sitemap = sitemap_path.read_text(encoding="utf-8") if sitemap_path.is_file() else ""
    if not sitemap:
        failures.append("dist/sitemap.xml is missing")
    else:
        for url in PUBLIC_INDEX_PATHS:
            if f"<loc>{url}</loc>" not in sitemap:
                failures.append(f"dist/sitemap.xml is missing public URL {url}")
        for private_path in ("today", "daymark", "fare", "recipes", "gym", "notes", "degree", "research", "quizlet", "radar", "timer", "ledger", "stage"):
            if f"https://harsh.bet/{private_path}/" in sitemap:
                failures.append(f"dist/sitemap.xml exposes robots-disallowed path /{private_path}/")
        for path in REPLACED_PATHS:
            if f"https://harsh.bet{path}" in sitemap:
                failures.append(f"dist/sitemap.xml still lists {path}")

    resume = DIST / "resume.pdf"
    if not resume.is_file() or resume.stat().st_size < 100_000:
        failures.append("dist/resume.pdf is missing or unexpectedly small")

    if failures:
        for failure in failures:
            print(f"[upcheck] {failure}")
        return 1

    print(f"[upcheck] healthy apps launcher, Today dashboard, {len(PROJECT_PATHS)} systems, Portfolio redirect, and Resume")
    return 0


if __name__ == "__main__":
    sys.exit(main())
