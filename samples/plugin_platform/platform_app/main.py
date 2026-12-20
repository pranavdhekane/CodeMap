"""Entry point for the complex plugin platform sample."""

from platform_app.core.config import load_settings
from platform_app.core.events import Event, EventBus
from platform_app.core.pipeline import Pipeline
from platform_app.plugins.enricher import MetadataEnricherPlugin
from platform_app.plugins.validator import SchemaValidatorPlugin


def run_platform(payload: dict) -> dict:
    """Wire settings, event bus, plugins, and pipeline."""
    settings = load_settings("local")
    bus = EventBus()
    audit_log: list[str] = []

    def record_event(event: Event) -> None:
        audit_log.append(f"{event.topic}:{event.payload}")

    bus.subscribe("plugin.done", record_event)
    bus.subscribe("workflow.failed", record_event)

    plugins = [
        SchemaValidatorPlugin(required_keys=["name"], strict=settings.strict_schema),
        MetadataEnricherPlugin(),
    ]
    pipeline = Pipeline(settings=settings, bus=bus, plugins=plugins)
    result = pipeline.retry_via_workflow(payload)
    result["events"] = len(audit_log)
    return result


if __name__ == "__main__":
    output = run_platform({"tags": [["Python", "AST"], "Graphs"]})
    print(output)
