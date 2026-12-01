"""Small AWS Bedrock helper for the repository tools. Returns None whenever no model is set up or the call fails."""

from __future__ import annotations

import json
import os
import re
import sys

PROMPT_LIMIT = 16000


def is_configured() -> bool:
    if os.environ.get("TOOLS_AI", "").lower() == "off":
        return False
    if not os.environ.get("BEDROCK_MODEL_ID"):
        return False
    keys = ("AWS_BEARER_TOKEN_BEDROCK", "AWS_ACCESS_KEY_ID", "AWS_PROFILE")
    return any(os.environ.get(key) for key in keys)


def ask(system: str, prompt: str, max_tokens: int = 400, timeout: int = 20) -> str | None:
    if not is_configured():
        return None
    try:
        import boto3
        from botocore.config import Config
    except ImportError:
        print("AI skipped: boto3 is not installed.", file=sys.stderr)
        return None
    try:
        client = boto3.client(
            "bedrock-runtime",
            region_name=os.environ.get("AWS_REGION", "us-east-1"),
            config=Config(connect_timeout=5, read_timeout=timeout, retries={"max_attempts": 1}),
        )
        response = client.converse(
            modelId=os.environ["BEDROCK_MODEL_ID"],
            system=[{"text": system}],
            messages=[{"role": "user", "content": [{"text": prompt[:PROMPT_LIMIT]}]}],
            inferenceConfig={"maxTokens": max_tokens, "temperature": 0.2},
        )
    # Any failure (network, credentials, quota) falls back to the offline rules.
    except Exception as error:
        print(f"AI skipped: {type(error).__name__}.", file=sys.stderr)
        return None
    blocks = response["output"]["message"]["content"]
    return next((block["text"] for block in blocks if "text" in block), None)


def ask_json(system: str, prompt: str, max_tokens: int = 400, timeout: int = 20) -> dict | None:
    text = ask(system, prompt, max_tokens, timeout)
    match = re.search(r"\{.*\}", text or "", re.DOTALL)
    if not match:
        return None
    try:
        value = json.loads(match.group(0))
    except json.JSONDecodeError:
        return None
    return value if isinstance(value, dict) else None
