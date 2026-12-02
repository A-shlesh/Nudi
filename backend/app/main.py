"""
The Nudi web server (FastAPI).

Endpoints:
  GET  /health    -> is the server up, and which services are real or mock
  POST /simplify  -> page summary in, Action View (summary, big buttons, warnings, decision) out
  POST /ask       -> a question about the page in, a short plain answer out
  POST /explain   -> selected text in, a simple explanation out
  POST /trust     -> a website address in, a trust score with simple reasons out
  POST /speak     -> text in, MP3 audio out (or 204 = "use the browser voice")
  GET  /demo/     -> fake demo websites for testing the extension
  /family/..., /events, /approvals/...  -> Family Connect (see family.py)
  GET  /dashboard/ -> the family dashboard (phone-friendly web page)
  GET  /ops/      -> live observability dashboard (traffic, errors, latency, active devices)

Run it with:  uvicorn app.main:app --reload --port 8787
"""

import os
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.responses import FileResponse, RedirectResponse
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from starlette.concurrency import run_in_threadpool

from . import config, family, metrics, push, safety_net
from .privacy import redact, safe_url
from .risk_rules import check_page, is_payment_label, rules_decision, stricter
from .domain_trust import check_trust
from .schemas import (
    AskHistoryItem,
    AskRequest,
    AskResponse,
    ExplainRequest,
    ExplainResponse,
    PageSnapshot,
    ReadmeImproveRequest,
    ReadmeImproveResponse,
    SearchQuestion,
    SimplifyResponse,
    SpeakRequest,
    SpeechLanguage,
    TrustRequest,
    TrustResponse,
)
from .services import ai_features, llm, readme_writer, voice

app = FastAPI(title="Nudi backend")

# The extension calls us from web pages, so allow cross-origin requests.
# Fine for a local prototype; lock this down before any real deployment.
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])
# Measures every request (route, status, latency, device) for the /ops/ dashboard.
app.add_middleware(metrics.RequestMetrics)

# Family Connect: invites, helpers, events, approvals, dashboard feed (see family.py).
app.include_router(family.router)
app.include_router(push.router)
app.include_router(safety_net.router)
app.include_router(metrics.router)

if family.demo_on() and not os.getenv("AWS_LAMBDA_FUNCTION_NAME"):
    # NUDI_DEMO_FAMILY=1: Sushant is already connected, so the stage demo never waits on Wi-Fi.
    # Local only: on Lambda every cold start would give Sushant a new token and break his link.
    _public = os.getenv("NUDI_PUBLIC_URL") or f"http://localhost:{os.getenv('NUDI_PORT', '8787')}"
    print(f"Demo family: Sushant's dashboard is {family.setup_demo(_public)}", flush=True)

# Serve the demo web pages (the fake, cluttered sites we test Nudi on) at /demo,
# and the family dashboard (plain HTML/CSS/JS) at /dashboard.
# Locally they are in the repo folders; on AWS they are copied into backend/static/.
_BACKEND = Path(__file__).resolve().parents[1]


def _static_folder(name: str) -> Path:
    """A web folder (demo, family-dashboard, ops-dashboard): the repo copy locally, the staged copy on AWS."""
    in_repo = _BACKEND.parent / name
    return in_repo if in_repo.exists() else _BACKEND / "static" / name


app.mount("/demo", StaticFiles(directory=_static_folder("demo"), html=True), name="demo")
app.mount("/dashboard", StaticFiles(directory=_static_folder("family-dashboard"), html=True), name="dashboard")
app.mount("/ops", StaticFiles(directory=_static_folder("ops-dashboard"), html=True), name="ops")


@app.api_route("/", methods=["GET", "HEAD"], include_in_schema=False)
def home():
    # The bare backend address opens the live monitoring page instead of a 404.
    """The bare backend address opens the live monitoring page instead of a 404."""
    return RedirectResponse("/ops/")


@app.get("/favicon.ico", include_in_schema=False)
def favicon():
    # Browsers ask for this on every visit; answer it instead of logging a 404.
    """Browsers ask for this on every visit; answer it instead of logging a 404."""
    return FileResponse(_static_folder("ops-dashboard") / "icon.png", media_type="image/png")


@app.get("/health")
def health():
    """Is the server up, which AI answers first (and its backups), and which voice is used."""
    providers = config.ai_providers()
    return {
        "status": "ok",
        "ai": providers[0] if providers else "mock",
        "ai_backups": providers[1:],
        "voice": "elevenlabs" if config.USE_REAL_ELEVENLABS else "browser",
    }


def _clean(page: PageSnapshot) -> None:
    """Safety net: hide anything private that slipped through the extension's filter."""
    page.url = safe_url(page.url)
    page.title = redact(page.title)
    page.text = redact(page.text)
    for element in page.elements:
        element.label = redact(element.label)
        element.section = redact(element.section)
        element.nearby = redact(element.nearby)


@app.post("/simplify", response_model=SimplifyResponse)
def simplify(page: PageSnapshot, language: SpeechLanguage = "en"):
    """`language` is a query parameter (?language=kn), so the body stays the page itself."""
    _clean(page)
    summary, actions, ai_warnings, ai_decision, mode = ai_features.simplify(page, language)

    # Never trust the AI alone about money. The AI may rename "Pay ₹5000" to "Finish",
    # so we check the ORIGINAL label of the page element too, not just the new label.
    original_labels = {element.id: element.label for element in page.elements}
    for action in actions:
        original = original_labels.get(action.element_id, "")
        if is_payment_label(action.label) or is_payment_label(original):
            action.is_payment = True

    # Nudi's own rules always run. The AI can only ADD warnings on top of them.
    rule_warnings = check_page(page, language)
    known = {w.message for w in rule_warnings}
    warnings = rule_warnings + [w for w in ai_warnings if w.message not in known]
    # Same for the payment decision: the rules decide, the AI can only make it stricter.
    decision = stricter(rules_decision(rule_warnings), ai_decision)
    return SimplifyResponse(summary=summary, actions=actions, warnings=warnings, decision=decision, mode=mode)


@app.post("/ask", response_model=AskResponse)
def ask(request: AskRequest):
    """"Ask Nudi": a question about the page in, a short answer out (maybe pointing at one button,
    or a question back). Private data is hidden again here before any AI sees it.
    """
    _clean(request.page)
    history = [AskHistoryItem(question=redact(h.question), answer=redact(h.answer)) for h in request.history]
    return ai_features.answer(redact(request.question), request.page, request.language, history,
                              redact(request.english_question))


@app.post("/ask/search-question")
def search_question(request: SearchQuestion):
    """A Kannada or Hindi question translated to English, so the page can be searched for it."""
    return {"text": redact(ai_features.english_question(redact(request.question)))}


@app.post("/transcribe")
async def transcribe(request: Request, language: SpeechLanguage = "en"):
    """A short voice recording in, its text out (ElevenLabs). 204 = use the browser's own listening."""
    if not config.USE_REAL_ELEVENLABS:
        return Response(status_code=204)
    media_type = request.headers.get("content-type", "").split(";", 1)[0].strip().lower()
    if media_type not in {"audio/webm", "audio/ogg", "audio/mp4"}:
        raise HTTPException(415, "Unsupported recording format")
    audio = bytearray()
    async for chunk in request.stream():
        if len(audio) + len(chunk) > 512 * 1024:
            raise HTTPException(413, "Recording is too large")
        audio.extend(chunk)
    if not audio:
        return Response(status_code=204)
    text = await run_in_threadpool(voice.transcribe, bytes(audio), media_type, language)
    return {"text": redact(text)[:500]} if text else Response(status_code=204)


@app.post("/explain", response_model=ExplainResponse)
def explain(request: ExplainRequest):
    """"Explain this": selected text in, a simple explanation out."""
    explanation, mode = ai_features.explain(redact(request.text), redact(request.page_title), request.language)
    return ExplainResponse(explanation=explanation, mode=mode)


@app.post("/trust", response_model=TrustResponse)
def trust(request: TrustRequest, http: Request):
    # Demo pages are served by this backend, so its own host may use demo tags.
    """How much to trust this WEBSITE: domain age, lookalike brand names and https (see domain_trust.py)."""
    return check_trust(request, own_host=http.url.hostname or "")


@app.post("/readme/improve", response_model=ReadmeImproveResponse)
def readme_improve(request: ReadmeImproveRequest):
    """For the README generator dashboard: the AI rewords the rules' draft, the key stays on this server."""
    request.problem = redact(request.problem)
    request.sections = {title: redact(text) for title, text in request.sections.items()}
    try:
        sections, mode = readme_writer.improve(request)
    except llm.NoAI:
        raise HTTPException(status_code=503, detail="No AI model is set up on the Nudi backend.")
    return ReadmeImproveResponse(sections=sections, mode=mode)


@app.post("/speak")
def speak(request: SpeakRequest):
    """Text in, MP3 out. 204 = no cloud voice, so the extension uses the browser voice."""
    audio = voice.speak(redact(request.text), request.language)
    if audio is None:
        # 204 No Content tells the extension to use the browser's own voice.
        return Response(status_code=204)
    return Response(content=audio, media_type="audio/mpeg")
