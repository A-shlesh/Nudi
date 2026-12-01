"""
Text-to-speech with ElevenLabs.

If the ElevenLabs key or voice id is missing (MOCK mode), this returns None
and the extension speaks with the browser's built-in speechSynthesis instead.
"""

import logging

import httpx

from .. import config
from ..schemas import SpeechLanguage, VoiceChoice

_URL = "https://api.elevenlabs.io/v1/text-to-speech/{voice_id}"
_TIMEOUT = httpx.Timeout(5.0, connect=1.5)
_NATIVE_TIMEOUT = httpx.Timeout(15.0, connect=1.5)
_LOGGER = logging.getLogger(__name__)

# eleven_v4_turbo is fast and supports Indian languages such as Kannada and Hindi.
_DEFAULT_MODEL = "eleven_v4_turbo"
_NATIVE_VOICES = {
    "kn": {"female": "rtcmOPBIMycbYDKGYA35", "male": "ZP395Tqu6ul3fSRx4wAj"},
    "hi": {"female": "1qEiC6qsybMkmnNdVMbK", "male": "zT03pEAEi0VHKciJODfn"},
}


def speak(text: str, language: SpeechLanguage = "en", voice: VoiceChoice = "female") -> bytes | None:
    """Return MP3 audio bytes, or None if we should use the browser voice."""
    if not config.USE_REAL_ELEVENLABS:
        return None

    voice_id = config.ELEVENLABS_VOICE_ID
    body = {"text": text, "model_id": config.ELEVENLABS_MODEL_ID or _DEFAULT_MODEL}
    timeout = _TIMEOUT
    if language != "en":
        voice_id = _NATIVE_VOICES[language][voice]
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
