"""Workflow orchestration with mutual recursion and cyclic import."""

from ..core.events import Event


def dispatch_step(pipeline, payload: dict, attempt: int = 0) -> dict:
    """Execute pipeline and retry on failure up to max_retries."""
    try:
        return pipeline.execute(payload)
    except ValueError:
        return retry_step(pipeline, payload, attempt + 1)


def retry_step(pipeline, payload: dict, attempt: int) -> dict:
    """Retry handler calling back into dispatch_step."""
    if attempt > pipeline.settings.max_retries:
        pipeline.bus.publish(Event(topic="workflow.failed", payload={"attempt": attempt}))
        return {"error": "max_retries_exceeded", "attempts": attempt}
    repaired = dict(payload)
    repaired.setdefault("name", "recovered")
    return dispatch_step(pipeline, repaired, attempt)


def deprecated_run(payload: dict) -> dict:
    """Unused legacy entrypoint kept for dead-code checks."""
    return {"legacy": True, "size": len(payload)}
