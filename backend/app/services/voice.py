"""Request speech audio or let the extension use its browser voice."""

import logging

import httpx

from .. import config
from ..schemas import SpeechLanguage

_URL = "https://api.elevenlabs.io/v1/text-to-speech/{voice_id}"
_TIMEOUT = httpx.Timeout(5.0, connect=1.5)
# Kannada and Hindi take longer: a full page summary can need 8 to 12 seconds. Giving up early
# means the browser voice, and most computers have no Kannada voice at all.
# Must stay below the extension's wait (background.ts) and the Lambda timeout (template.yaml).
_NATIVE_TIMEOUT = httpx.Timeout(14.0, connect=1.5)
_LOGGER = logging.getLogger(__name__)

# eleven_v4_turbo is fast and supports Indian languages such as Kannada and Hindi.
_DEFAULT_MODEL = "eleven_v4_turbo"
_NATIVE_VOICES = {
    "kn": "rtcmOPBIMycbYDKGYA35",
    "hi": "1qEiC6qsybMkmnNdVMbK",
}


def speak(text: str, language: SpeechLanguage = "en") -> bytes | None:
    """Return MP3 audio bytes, or None if we should use the browser voice."""
    if not config.USE_REAL_ELEVENLABS:
        return None

    if language == "en" and not config.ELEVENLABS_VOICE_ID:
        return None

    voice_id = config.ELEVENLABS_VOICE_ID
    body = {"text": text, "model_id": config.ELEVENLABS_MODEL_ID or _DEFAULT_MODEL}
    timeout = _TIMEOUT
    if language != "en":
        voice_id = _NATIVE_VOICES[language]
        body.update(model_id=_DEFAULT_MODEL, language_code=language)
        timeout = _NATIVE_TIMEOUT

    try:
        response = httpx.post(
            _URL.format(voice_id=voice_id),
            params={"output_format": "mp3_44100_128"},
            headers={"xi-api-key": config.ELEVENLABS_API_KEY, "Accept": "audio/mpeg"},
            json=body,
            timeout=timeout,
        )
        response.raise_for_status()
        content_type = response.headers.get("content-type", "").split(";", 1)[0].strip().lower()
        if content_type == "audio/mpeg" and response.content:
            return response.content
        _LOGGER.warning("ElevenLabs returned no MP3 audio. Using browser voice.")
    except httpx.HTTPError as error:
        _LOGGER.warning("ElevenLabs request failed (%s). Using browser voice.", type(error).__name__)
    return None


def transcribe(audio: bytes, media_type: str, language: SpeechLanguage) -> str | None:
    """Transcribe a short recording without persisting it in Nudi."""
    if not config.USE_REAL_ELEVENLABS:
        return None
    extension = {"audio/webm": "webm", "audio/ogg": "ogg", "audio/mp4": "mp4"}[media_type]
    try:
        response = httpx.post(
            "https://api.elevenlabs.io/v1/speech-to-text",
            headers={"xi-api-key": config.ELEVENLABS_API_KEY},
            files={"file": (f"speech.{extension}", audio, media_type)},
            data={"model_id": "scribe_v2", "language_code": language, "tag_audio_events": "false"},
            timeout=httpx.Timeout(10.0, connect=2.0),
        )
        response.raise_for_status()
        text = response.json().get("text")
        return text.strip() if isinstance(text, str) else None
    except (httpx.HTTPError, ValueError, AttributeError) as error:
        _LOGGER.warning("ElevenLabs transcription failed (%s).", type(error).__name__)
        return None
