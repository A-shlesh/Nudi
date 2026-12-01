"""
Text-to-speech with ElevenLabs.

If the ElevenLabs key or voice id is missing (MOCK mode), this returns None
and the extension speaks with the browser's built-in speechSynthesis instead.
"""

import logging

import httpx

from .. import config

_URL = "https://api.elevenlabs.io/v1/text-to-speech/{voice_id}"
_TIMEOUT = httpx.Timeout(5.0, connect=1.5)
_LOGGER = logging.getLogger(__name__)

# eleven_v4_turbo is fast and supports Indian languages such as Kannada and Hindi.
_DEFAULT_MODEL = "eleven_v4_turbo"


def speak(text: str) -> bytes | None:
    """Return MP3 audio bytes, or None if we should use the browser voice."""
    if not config.USE_REAL_ELEVENLABS:
        return None

    try:
        response = httpx.post(
            _URL.format(voice_id=config.ELEVENLABS_VOICE_ID),
            params={"output_format": "mp3_44100_128"},
            headers={"xi-api-key": config.ELEVENLABS_API_KEY, "Accept": "audio/mpeg"},
            json={"text": text, "model_id": config.ELEVENLABS_MODEL_ID or _DEFAULT_MODEL},
            timeout=_TIMEOUT,
        )
        response.raise_for_status()
        content_type = response.headers.get("content-type", "").split(";", 1)[0].strip().lower()
        if content_type == "audio/mpeg" and response.content:
            return response.content
        _LOGGER.warning("ElevenLabs returned no MP3 audio. Using browser voice.")
    except httpx.HTTPError as error:
        _LOGGER.warning("ElevenLabs request failed (%s). Using browser voice.", type(error).__name__)
    return None
