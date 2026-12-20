"""Comment renderer with mutual call recursion and cyclic import."""

from . import posts as posts_mod


def render_thread(comments: list[dict], depth: int = 0) -> str:
    """Render a list of comments and recursively include replies."""
    lines = []
    for comment in comments:
        indent = "  " * depth
        lines.append(f"{indent}- {comment['text']}")
        replies = comment.get("replies", [])
        if replies:
            lines.append(render_replies(replies, depth + 1))
    return "\n".join(lines)


def render_replies(replies: list[dict], depth: int) -> str:
    """Render nested replies by delegating back to render_thread."""
    return render_thread(replies, depth=depth)


def latest_post_count(all_posts: list[dict], author: str) -> int:
    """Call back into blog.posts to complete the import cycle."""
    return posts_mod.count_posts_by_author(all_posts, author)
