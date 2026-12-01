"""Commit descriptions written from the real diff: new functions, edited sections, styles and tests."""

from describe import describe, words


def diff(path, *lines):
    return f"diff --git a/{path} b/{path}\n--- a/{path}\n+++ b/{path}\n" + "\n".join(lines) + "\n"


def test_words_split_snake_and_camel_case():
    assert words("googleLogin") == "google login"
    assert words("test_pay_is_blocked") == "pay is blocked"
    assert words("API_timeout") == "api timeout"


def test_new_functions_become_add():
    text = diff("app/auth.ts", "@@ -0,0 +1,3 @@", "+export function googleLogin() {", "+}")
    assert describe("whack", ["app/auth.ts"], text) == "add google login"


def test_change_inside_a_function_uses_the_prefix_verb():
    text = diff("app/api.py", "@@ -10,2 +10,2 @@ def fetch_bill(url):", "-    timeout = 2", "+    timeout = 8")
    assert describe("unbreak", ["app/api.py"], text) == "fix fetch bill"
    assert describe("tune", ["app/api.py"], text) == "speed up fetch bill"


def test_docs_name_the_section():
    added = diff("README.md", "@@ -1 +1,3 @@", "+## Installation guide", "+Run it.")
    assert describe("scribble", ["README.md"], added) == "add installation guide to README.md"
    edited = diff("docs/USAGE.md", "@@ -4,3 +4,3 @@", " ## Usage", "-old", "+new")
    assert describe("scribble", ["docs/USAGE.md"], edited) == "update usage in USAGE.md"


def test_styles_name_the_selectors():
    text = diff("dashboard.css", "@@ -1 +1,3 @@", "+.dashboard-header {", "+  gap: 8px;", "+}")
    assert describe("polish", ["dashboard.css"], text) == "improve dashboard header styles"


def test_tests_name_the_cases():
    text = diff("tests/test_pay.py", "@@ -1 +1,2 @@", "+def test_scam_payment_is_blocked():", "+    assert True")
    assert describe("checkpoint", ["tests/test_pay.py"], text) == "test scam payment is blocked"


def test_many_names_are_shortened():
    lines = [f"+def step_{n}():" for n in "abcd"]
    assert describe("whack", ["a.py"], diff("a.py", "@@ -0,0 +1,4 @@", *lines)) == "add step a, step b and 2 more"


def test_nothing_recognisable_returns_none():
    assert describe("whack", ["a.py"], diff("a.py", "@@ -1 +1 @@", "-x = 1", "+x = 2")) is None
    assert describe("whack", ["other.py"], diff("a.py", "+def new():")) is None


def test_a_name_starting_with_the_verb_is_not_repeated():
    text = diff("src/auth.py", "@@ -0,0 +1,2 @@", "+def add_login():", "+    return True")
    assert describe("whack", ["src/auth.py"], text) == "add login"


def test_a_name_that_is_only_the_verb_falls_back():
    text = diff("src/auth.py", "@@ -1,2 +1,4 @@", "+def fix():", "+    return 1")
    assert describe("unbreak", ["src/auth.py"], text) is None


def test_a_heading_that_repeats_the_file_name_names_the_file():
    text = diff("docs/guide.md", "@@ -0,0 +1,2 @@", "+# Guide", "+Install steps.")
    assert describe("scribble", ["docs/guide.md"], text) == "add guide.md"
