"""Metadata enrichment plugin with recursive tag flattening."""

from .base import TransformingPlugin
from .validator import ensure_required_keys


def flatten_tags(raw_tags: list) -> list[str]:
    """Recursively flatten nested tag lists into lowercase strings."""
    result: list[str] = []
    for entry in raw_tags:
        if isinstance(entry, list):
            result.extend(flatten_tags(entry))
        else:
            result.append(str(entry).strip().lower())
    return result


class MetadataEnricherPlugin(TransformingPlugin):
    """Normalizes nested tags and attaches a readiness flag."""

    name = "metadata_enricher"

    def transform(self, payload: dict) -> dict:
        updated = dict(payload)
        updated["tags"] = flatten_tags(list(updated.get("tags", [])))
        updated["ready"] = not ensure_required_keys(updated, ["name", "tags"])
        return updated
