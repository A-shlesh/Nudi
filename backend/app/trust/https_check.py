"""
HTTPS check. Without https, what you type can be read by others on the network.
That matters most on pages that take a payment or a password.
"""

from dataclasses import dataclass


@dataclass
class HttpsResult:
    """Is the page on https, how many points that costs, and the reason code."""
    https: bool
    penalty: int  # points taken off the trust score
    code: str | None  # its sentence is in rule_text.py


def check(scheme: str, has_payment: bool, has_login: bool) -> HttpsResult:
    """No https costs 40 points on a page with a payment or password, else 10."""
    if scheme == "https":
        return HttpsResult(True, 0, None)
    if has_payment or has_login:
        return HttpsResult(False, 40, "NO_HTTPS_SENSITIVE")
    return HttpsResult(False, 10, "NO_HTTPS")
