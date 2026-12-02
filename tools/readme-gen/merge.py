"""Puts the generated section between the readme-gen markers, leaving every other line of the README untouched."""

from __future__ import annotations

import re

START = "<!-- readme-gen:start -->"
END = "<!-- readme-gen:end -->"
# Headings that usually close a README; the first run puts the markers just before one of them.
CLOSING_HEADINGS = re.compile(r"^##\s+(team|licen[cs]e|contributing|credits|acknowledg)", re.IGNORECASE | re.MULTILINE)


class MarkerError(ValueError):
    """The README has a start marker without an end marker (or the other way round)."""


def check_markers(readme: str) -> bool:
    """True if the README has one start and one end marker in the right order. Raises on broken markers."""
    starts, ends = readme.count(START), readme.count(END)
    if starts == ends == 0:
        return False
    if starts != 1 or ends != 1 or readme.index(START) > readme.index(END):
        raise MarkerError(f"README needs exactly one {START} followed by one {END}.")
    return True


def merge(readme: str, block: str) -> str:
    """Puts the generated block between the markers. The first time, it goes before closing
    sections such as License, or at the end.
    """
    filled = f"{START}\n{block.strip()}\n{END}"
    if check_markers(readme):
        before, rest = readme.split(START, 1)
        after = rest.split(END, 1)[1]
        return before + filled + after
    match = CLOSING_HEADINGS.search(readme)
    if match:
        return readme[: match.start()] + filled + "\n\n" + readme[match.start():]
    return readme.rstrip("\n") + "\n\n" + filled + "\n"
