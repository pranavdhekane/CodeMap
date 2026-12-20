"""Orphan module never imported anywhere in the blog sample."""


def old_rss_feed(posts: list[dict]) -> str:
    """Generate a legacy RSS-style string."""
    titles = [post.get("title", "untitled") for post in posts]
    return "|".join(titles)
