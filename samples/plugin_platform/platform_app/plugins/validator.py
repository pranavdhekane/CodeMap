"""Schema validation plugin."""

import os
from .base import TransformingPlugin


def ensure_required_keys(payload: dict, keys: list[str]) -> list[str]:
    """Return any missing required keys."""
    return [key for key in keys if key not in payload]


class SchemaValidatorPlugin(TransformingPlugin):
    """Checks that required fields exist on the payload."""

    name = "schema_validator"

    def __init__(self, required_keys: list[str], strict: bool = True) -> None:
        self.required_keys = required_keys
        self.strict = strict

    def transform(self, payload: dict) -> dict:
        missing = ensure_required_keys(payload, self.required_keys)
        if missing and self.strict:
            raise ValueError(f"Missing required keys: {missing}")
        updated = dict(payload)
        updated["missing"] = missing
        return updated
