"""The generated section only ever changes the text between the readme-gen markers."""

import pytest

from merge import END, START, MarkerError, merge

README = "# App\n\nHand-written intro.\n\n## Team\n\nUs.\n"


def test_first_run_adds_markers_before_the_team_heading():
    merged = merge(README, "## Overview\n\nNew text")
    assert merged == f"# App\n\nHand-written intro.\n\n{START}\n## Overview\n\nNew text\n{END}\n\n## Team\n\nUs.\n"


def test_first_run_without_closing_heading_appends_at_the_end():
    merged = merge("# App\n\nIntro.\n", "Block")
    assert merged == f"# App\n\nIntro.\n\n{START}\nBlock\n{END}\n"


def test_second_run_keeps_everything_outside_the_markers():
    before = "# App\n\nIntro with an edit.\n\n"
    after = "\n\n## Team\n\nUs, renamed.\n"
    readme = f"{before}{START}\nold block\n{END}{after}"
    merged = merge(readme, "new block")
    assert merged == f"{before}{START}\nnew block\n{END}{after}"


def test_same_block_gives_same_readme():
    once = merge(README, "Block")
    assert merge(once, "Block") == once


@pytest.mark.parametrize(
    "readme",
    [f"{START}\nno end\n", f"{END}\n{START}\n", f"{START}\n{END}\n{START}\n{END}\n"],
)
def test_broken_markers_give_a_clear_error(readme):
    with pytest.raises(MarkerError, match="exactly one"):
        merge(readme, "Block")
