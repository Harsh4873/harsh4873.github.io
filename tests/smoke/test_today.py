import json
import re
from pathlib import Path


ROOT = Path(__file__).resolve().parents[2]


def read(*parts: str) -> str:
    return ROOT.joinpath(*parts).read_text(encoding="utf-8")


def test_today_page_is_read_only():
    html = read("today", "index.html")
    script = read("src", "today", "main.ts")
    data = read("src", "today", "data.ts")

    assert 'href="https://harsh.bet/today/"' in html
    for container in ("today-date", "summary", "column-one", "column-two", "not-set-up", "theme"):
        assert f'id="{container}"' in html
    for app in ("Daymark", "Fare", "Gym"):
        assert f"name: '{app}'" in script
    assert "put(" not in data
    assert "deleteDatabase" not in data
    assert "request.transaction?.abort()" in data
    # The one thing Today saves is its own theme choice.
    assert re.findall(r"setItem\('([^']+)'", script) == ["harsh-theme"]


def test_today_says_what_is_left_without_scores_or_advice():
    text = read("src", "today", "main.ts") + read("today", "index.html") + read("src", "today", "derive.ts")
    for word in ("pressure", "signals", "confidence", "Decision support", "operating view", "evidence", "Fuel"):
        assert word not in text


def test_today_checks_lists_only_for_what_daymark_saves():
    """Asking for a field that was never saved once hid every task on this page."""
    data = read("src", "today", "data.ts")

    assert "raw.version === 1 && Array.isArray(raw.tasks) && Array.isArray(raw.sections)" in data


def test_today_validator_is_covered_by_lists_daymark_saved():
    fixture = ROOT / "tests" / "fixtures" / "saved-lists.json"
    payload = json.loads(fixture.read_text(encoding="utf-8"))
    unit_test = read("src", "today", "data.test.ts")

    # Daymark's own tests hold this file to what the app writes, so the nesting is real.
    assert payload["storageFormat"] == "slate-v1"
    assert "tasks" not in payload
    assert payload["state"]["version"] == 1
    assert payload["state"]["tasks"]
    assert "validLists" in unit_test
    assert fixture.name in unit_test


def test_today_uses_each_apps_existing_storage_contract():
    data = read("src", "today", "data.ts")
    for contract in (
        "daymark-tracker-state-v2",
        "slate-todo-state-v1",
        "fare-state-v1",
        "harsh-gym-program-v1",
        "harsh-gym-logs-v1",
        "harsh-gym-mode-v1",
        "harsh-gym-home-log-v1",
    ):
        assert contract in data


def test_today_is_in_the_multipage_build():
    assert "today: 'today/index.html'" in read("vite.config.ts")
