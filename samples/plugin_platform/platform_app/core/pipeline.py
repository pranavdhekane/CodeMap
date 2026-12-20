"""Pipeline runner (forms an import cycle with services.workflow)."""

from .config import Settings
from .events import Event, EventBus
from ..plugins.base import BasePlugin
from ..services import workflow


class Pipeline:
    """Executes an ordered sequence of plugins."""

    def __init__(
        self,
        settings: Settings,
        bus: EventBus,
        plugins: list[BasePlugin],
    ) -> None:
        self.settings = settings
        self.bus = bus
        self.plugins = plugins

    def execute(self, payload: dict) -> dict:
        """Run every plugin and emit completion events."""
        current = dict(payload)
        for plugin in self.plugins:
            current = plugin.run(current)
            self.bus.publish(Event(topic="plugin.done", payload={"name": plugin.name}))
        return current

    def retry_via_workflow(self, payload: dict, attempt: int = 0) -> dict:
        """Delegate retry coordination to workflow service."""
        return workflow.dispatch_step(self, payload, attempt)
