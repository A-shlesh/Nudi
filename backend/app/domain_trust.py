"""
Domain Trust Check: how much can we trust the WEBSITE itself?

Start at 100 points and take points off for each problem:
  - brand new website (under 30 days)          -50
  - young website (under 6 months)             -15
  - couldn't check the age                     -10
  - pretends to be a known brand               -65  (danger on its own)
  - no https on a page with a payment/login    -40   (no https elsewhere: -10)
Then: under 40 = "danger", 40 to 69 = "caution", 70 and up = "safe".

Demo pages run on localhost, which has no real domain to check. They can
pretend to be a website (domain + age) with two <meta> tags, read by the
extension. That is ONLY accepted when the page really is on localhost, or is
served by this same Nudi backend (the AWS demo), so a real scam site cannot use it.
"""

from urllib.parse import urlparse

from .rule_text import say
from .schemas import SpeechLanguage, TrustReason, TrustRequest, TrustResponse
from .trust import age, https_check, lookalike
from .trust.domains import host_of, is_local, registrable_domain

NEW_DAYS = 30
YOUNG_DAYS = 180
DANGER_BELOW = 40
CAUTION_BELOW = 70
BRAND_PENALTY = 65  # pretending to be a bank or shop is serious enough on its own


def level_for(score: int) -> str:
    """Trust score to level: under 40 danger, under 70 caution, else safe."""
    if score < DANGER_BELOW:
        return "danger"
    if score < CAUTION_BELOW:
        return "caution"
    return "safe"


def _reason(code: str, language: SpeechLanguage, **values: object) -> TrustReason:
    """One reason with its plain sentence in the chosen language."""
    return TrustReason(code=code, message_simple=say(language, code, **values))


def age_reasons(age_days: int | None, language: SpeechLanguage = "en") -> tuple[int, list[TrustReason]]:
    """(points to take off, reasons) for the website's age. Unknown age costs a little."""
    if age_days is None:
        return 10, [_reason("AGE_UNKNOWN", language)]
    if age_days < NEW_DAYS:
        return 50, [_reason("AGE_NEW", language, days=age_days)]
    if age_days < YOUNG_DAYS:
        return 15, [_reason("AGE_YOUNG", language)]
    return 0, []


def lookalike_reasons(
    domain: str, host: str, language: SpeechLanguage = "en"
) -> tuple[int, list[TrustReason], str | None]:
    """(points to take off, reasons, real brand domain) when the name copies a known brand."""
    result = lookalike.check(domain, host)
    if result.kind == "official":
        return 0, [_reason("OFFICIAL_BRAND", language, brand=result.brand["display"])], None
    if result.kind == "brand_in_name":
        brand, real = result.brand["display"], result.brand["official"][0]
        return BRAND_PENALTY, [_reason("BRAND_IN_NAME", language, brand=brand, real=real)], real
    if result.kind == "near_miss":
        real = result.brand["official"][0]
        return BRAND_PENALTY, [_reason("NEAR_MISS", language, real=real)], real
    return 0, [], None


def check_trust(request: TrustRequest, own_host: str = "") -> TrustResponse:
    """own_host = the host name this backend is reached on (demo pages live there too)."""
    parts = urlparse(request.url)
    host = host_of(request.url)
    demo_allowed = (is_local(host) or (own_host != "" and host == own_host)) and bool(request.demo_domain)

    # A local test page that is not pretending to be anything: nothing to check.
    if is_local(host) and not demo_allowed:
        return TrustResponse(
            domain=host, trust_score=100, level="safe", https=False, domain_age_days=None, lookalike_of=None,
            reasons=[_reason("LOCAL", request.language)],
        )

    if demo_allowed:
        host = request.demo_domain.lower().removeprefix("www.")
        domain = registrable_domain(host)
        age_days = request.demo_age_days  # the demo says how old the pretend website is
        https = https_check.check("https", False, False)  # pretend websites are treated as https
    else:
        domain = registrable_domain(host)
        age_days = age.lookup_age_days(domain)
        https = https_check.check(parts.scheme, request.has_payment, request.has_login)

    age_penalty, reasons = age_reasons(age_days, request.language)
    brand_penalty, brand_reasons, lookalike_of = lookalike_reasons(domain, host, request.language)
    reasons += brand_reasons
    if https.code:
        reasons.append(_reason(https.code, request.language))

    score = max(0, 100 - age_penalty - brand_penalty - https.penalty)
    return TrustResponse(
        domain=domain,
        trust_score=score,
        level=level_for(score),
        reasons=reasons,
        domain_age_days=age_days,
        lookalike_of=lookalike_of,
        https=https.https,
    )
