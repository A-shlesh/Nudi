"""
Clarifying questions (C3). When a question fits several links that differ only by
section or region (Ahara has five "Bangalore Region" links), Nudi asks which one
instead of guessing. When the question names the section and the region, Nudi
points at the one link itself. Works offline, from the page's headings and labels.
"""

import re
from collections.abc import Sequence
from dataclasses import dataclass

from ..schemas import AskResponse, Clarify, ClarifyChoice, PageElement, PageSnapshot, SpeechLanguage

MAX_CHOICES = 4
EARLIER_USED = 2  # only her last two questions: this conversation, not last week's
_STOP_WORDS = {"a", "an", "the", "of", "for", "to", "in", "on", "and", "or", "my", "i", "do", "where", "is", "it"}
# Words people say -> the words the page uses. A key matches any word starting with it
# ("correct" covers "corrections", "chang" covers "changed").
_SAME_AS = {
    "check": ["status"],
    "track": ["status"],
    "ration": ["rc"],
    "correct": ["amendment"],
    "chang": ["amendment"],
    "amend": ["amendment"],
    "subsid": ["dbt"],
    "bengaluru": ["bangalore"],
    "mysuru": ["mysore"],
    "gulbarga": ["kalaburagi"],
}
# Kannada and Hindi words -> the English words the page uses (found anywhere in the question).
_NATIVE = {
    "ಹೊಸ": "new", "ಪಡಿತರ": "rc", "ರೇಷನ್": "rc", "ತಿದ್ದುಪಡಿ": "amendment", "ಸ್ಥಿತಿ": "status",
    "ಅರ್ಜಿ": "request", "ಬೆಂಗಳೂರು": "bangalore", "ಮೈಸೂರು": "mysore", "ಕಲಬುರಗಿ": "kalaburagi",
    "नया": "new", "नए": "new", "नई": "new", "राशन": "rc", "सुधार": "amendment", "स्थिति": "status",
    "आवेदन": "request", "बेंगलुरु": "bangalore", "बैंगलोर": "bangalore", "मैसूर": "mysore",
    "कलबुर्गी": "kalaburagi", "गुलबर्गा": "kalaburagi",
}
_TEXT = {
    "en": {
        "pick": 'Click "{label}" under "{heading}".',
        "which_section": "Which of these do you mean?",
        "which_item": 'Under "{heading}", which one is yours?',
        "or": "or",
    },
    "kn": {
        "pick": '"{heading}" ಅಡಿಯಲ್ಲಿ "{label}" ಮೇಲೆ ಕ್ಲಿಕ್ ಮಾಡಿ.',
        "which_section": "ಇವುಗಳಲ್ಲಿ ನಿಮಗೆ ಯಾವುದು ಬೇಕು?",
        "which_item": '"{heading}" ಅಡಿಯಲ್ಲಿ ನಿಮ್ಮದು ಯಾವುದು?',
        "or": "ಅಥವಾ",
    },
    "hi": {
        "pick": '"{heading}" के नीचे "{label}" पर क्लिक करें।',
        "which_section": "आपको इनमें से कौन-सा चाहिए?",
        "which_item": '"{heading}" में आपका कौन-सा है?',
        "or": "या",
    },
}


@dataclass
class _Group:
    """Links in one section whose labels also appear in other sections."""

    section: str  # the whole section, e.g. "e-Status › Amendment Requests Status"
    heading: str  # its last part, e.g. "Amendment Requests Status"
    elements: list[PageElement]


def navigation_text(label: str, heading: str, language: SpeechLanguage) -> str:
    """"Click <label> under <heading>." in the chosen language."""
    return _TEXT[language]["pick"].format(label=label, heading=heading)


def _stem(word: str) -> str:
    """A very small stemmer: "corrections" -> "correction", "changed" -> "chang"."""
    for ending in ("ing", "ed", "s"):
        if word.endswith(ending) and len(word) > 4 and len(word) - len(ending) >= 3:  # "news" stays
            return word[: -len(ending)]
    return word


def _words(text: str) -> set[str]:
    """The words of a text, plus the page words they stand for (synonyms, Kannada and Hindi)."""
    raw = [w for w in re.findall(r"[a-z0-9]+", text.lower()) if w not in _STOP_WORDS]
    raw += [same for w in raw for key, sames in _SAME_AS.items() if w.startswith(key) for same in sames]
    raw += [english for native, english in _NATIVE.items() if native in text]
    return {_stem(w) for w in raw}


def _groups(page: PageSnapshot) -> list[_Group]:
    """Groups of links whose label repeats in several sections (like five "Bangalore Region" links)."""
    sections_of: dict[str, set[str]] = {}
    for e in page.elements:
        if e.section:
            sections_of.setdefault(e.label, set()).add(e.section)
    repeated = {label for label, sections in sections_of.items() if len(sections) > 1}
    groups: dict[str, _Group] = {}
    for e in page.elements:
        if e.label in repeated:
            heading = e.section.split("›")[-1].strip()
            groups.setdefault(e.section, _Group(e.section, heading, [])).elements.append(e)
    return list(groups.values())


def _best(groups: list[_Group], words: set[str]) -> list[_Group]:
    """The groups whose heading shares the most words with the question. A single shared word
    only counts if no other heading has it ("DBT" does, "status" alone does not)."""
    scores = [len(words & _words(g.heading)) for g in groups]
    top = max(scores, default=0)
    best = [g for g, score in zip(groups, scores) if top and score == top]
    return best if top > 1 or len(best) == 1 else []


def _names_a_link(groups: list[_Group], question: str) -> bool:
    """True if the question names one of the links ("Mysore Region"), as after tapping a choice."""
    return any(len(g.elements) > 1 and _named(g.elements, [question]) for g in groups)


def _pick_group(groups: list[_Group], texts: Sequence[str]) -> list[_Group]:
    """The question decides; earlier questions (latest first) fill in or break a tie."""
    found = _best(groups, _words(texts[0]))
    if not found and not _names_a_link(groups, texts[0]):
        return []
    for text in texts[1:]:
        if len(found) == 1:
            break
        found = _best(found or groups, _words(text)) or found
    return found


def _named(elements: list[PageElement], texts: Sequence[str]) -> PageElement | None:
    """The one element whose own words (e.g. "Mysore") she said, if any."""
    shared = set.intersection(*(_words(e.label) for e in elements))
    for text in texts:
        words = _words(text)
        named = [e for e in elements if (_words(e.label) - shared) & words]
        if len(named) == 1:
            return named[0]
    return None


def _heading_id(group: _Group, page: PageSnapshot) -> str:
    """The heading's own link in the section above (not a menu link with the same words),
    else any link with its words, else the group's first link."""
    parent = group.section.rpartition("›")[0].strip()
    same = [e for e in page.elements if e.label == group.heading]
    in_parent = [e for e in same if e.section == parent]
    return (in_parent or same or group.elements)[0].id


def _section_choice(group: _Group, found: list[_Group], page: PageSnapshot) -> ClarifyChoice:
    """The heading as a button, or the whole section if another choice has the same heading."""
    twin = any(g is not group and g.heading == group.heading for g in found)
    return ClarifyChoice(label=group.section if twin else group.heading, element_id=_heading_id(group, page))


def _ask_back(question: str, choices: list[ClarifyChoice], language: SpeechLanguage) -> AskResponse:
    """A clarifying question with one button per choice."""
    labels = [c.label for c in choices]
    spoken = f"{question} {', '.join(labels[:-1])} {_TEXT[language]['or']} {labels[-1]}?"
    asked = Clarify(question=question, choices=choices)
    return AskResponse(answer=spoken, mode="mock", decided_by="rules", clarify=asked)


def answer(question: str, page: PageSnapshot, earlier: Sequence[str], language: SpeechLanguage) -> AskResponse | None:
    """A pointed answer or a clarifying question, or None when the question is not about such links.
    `earlier` is her earlier questions on this website, latest first."""
    texts = [question, *earlier[:EARLIER_USED]]
    text = _TEXT[language]
    found = _pick_group(_groups(page), texts)
    if not found or len(found) > MAX_CHOICES:
        return None
    if len(found) > 1:
        choices = [_section_choice(g, found, page) for g in found]
        return _ask_back(text["which_section"], choices, language)
    group = found[0]
    element = group.elements[0] if len(group.elements) == 1 else _named(group.elements, texts)
    if element:
        reply = navigation_text(element.label, group.heading, language)
        return AskResponse(answer=reply, mode="mock", decided_by="rules", element_id=element.id, source=group.heading)
    if len(group.elements) > MAX_CHOICES:
        return None
    choices = [ClarifyChoice(label=e.label, element_id=e.id) for e in group.elements]
    return _ask_back(text["which_item"].format(heading=group.heading), choices, language)
