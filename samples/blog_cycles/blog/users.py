"""User helpers (cycles with blog.posts)."""

from .posts import count_posts_by_author


def display_name(user_id: str) -> str:
    """Return formatted display name for a user ID."""
    return user_id.replace("_", " ").title()


def author_profile(user_id: str, posts: list[dict]) -> dict:
    """Build an author profile dictionary including post count."""
    return {
        "name": display_name(user_id),
        "posts": count_posts_by_author(posts, user_id),
    }
