"""Base plugin hierarchy."""


class BasePlugin:
    """Root plugin abstraction."""

    name = "base"

    def run(self, payload: dict) -> dict:
        """Process a payload and return the updated dict."""
        return dict(payload)


class TransformingPlugin(BasePlugin):
    """Intermediate base class adding a pre/post hook."""

    name = "transform"

    def prepare(self, payload: dict) -> dict:
        """Normalize incoming payload before transformation."""
        return dict(payload)

    def transform(self, payload: dict) -> dict:
        """Apply plugin-specific changes."""
        return payload

    def run(self, payload: dict) -> dict:
        prepared = self.prepare(payload)
        return self.transform(prepared)
