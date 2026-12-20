"""Configuration settings for the plugin platform."""

from dataclasses import dataclass


@dataclass
class Settings:
    """Runtime flags controlling pipeline execution."""

    env: str = "local"
    max_retries: int = 2
    strict_schema: bool = True


def load_settings(env: str = "local") -> Settings:
    """Build default settings for the requested environment."""
    return Settings(env=env, max_retries=2 if env == "local" else 4)
