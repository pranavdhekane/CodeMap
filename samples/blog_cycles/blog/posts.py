"""Post helpers (cycles with blog.users and blog.comments)."""

from .comments import render_thread
from .users import display_name


def count_posts_by_author(posts: list[dict], user_id: str) -> int:
    """Count posts authored by a given user."""
    return sum(1 for post in posts if post.get("author") == user_id)


def render_post(post: dict) -> str:
    """Render a post summary along with its comment thread."""
    author = display_name(post["author"])
    comments_text = render_thread(post.get("comments", []))
    return f"{post['title']} by {author}\n{comments_text}"
