"""Generate a VAPID key pair for a private deployment environment file."""

from base64 import urlsafe_b64encode

from cryptography.hazmat.primitives.asymmetric.ec import SECP256R1, generate_private_key
from cryptography.hazmat.primitives.serialization import Encoding, PublicFormat


def encode(data: bytes) -> str:
    """URL-safe base64 without padding, as Web Push expects."""
    return urlsafe_b64encode(data).decode().rstrip("=")


def main() -> None:
    """Makes a new VAPID key pair for phone notifications and prints the three settings to copy."""
    key = generate_private_key(SECP256R1())
    public = key.public_key().public_bytes(Encoding.X962, PublicFormat.UncompressedPoint)
    private = key.private_numbers().private_value.to_bytes(32, "big")
    print(f"NUDI_PUSH_PUBLIC_KEY={encode(public)}")
    print(f"NUDI_PUSH_PRIVATE_KEY={encode(private)}")
    print("NUDI_PUSH_SUBJECT=mailto:your-team@example.com")


if __name__ == "__main__":
    main()
