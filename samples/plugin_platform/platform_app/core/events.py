"""Lightweight in-process event bus."""

from collections import defaultdict
from dataclasses import dataclass, field
from typing import Callable


@dataclass
class Event:
    """Named event with arbitrary payload metadata."""

    topic: str
    payload: dict = field(default_factory=dict)


class EventBus:
    """Pub/sub bus dispatching events to registered handlers."""

    def __init__(self) -> None:
        self._handlers: dict[str, list[Callable[[Event], None]]] = defaultdict(list)

    def subscribe(self, topic: str, handler: Callable[[Event], None]) -> None:
        """Attach a handler to a topic."""
        self._handlers[topic].append(handler)

    def publish(self, event: Event) -> int:
        """Deliver an event to all subscribers and return delivery count."""
        handlers = self._handlers.get(event.topic, [])
        for handler in handlers:
            handler(event)
        return len(handlers)
