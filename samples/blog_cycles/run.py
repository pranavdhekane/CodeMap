"""Entry point for the cyclic blog sample."""

from blog.cache import PageCache
from blog.comments import latest_post_count
from blog.posts import render_post
from blog.users import author_profile


def main() -> None:
    """Render a sample post with nested replies and cache the output."""
    sample_posts = [
        {
            "title": "Hello Graphs",
            "author": "ada_lovelace",
            "comments": [
                {
                    "text": "Nice write-up!",
                    "replies": [{"text": "Thanks!"}],
                }
            ],
        }
    ]
    cache = PageCache()
    rendered = render_post(sample_posts[0])
    cache.put("hello", rendered)
    print(cache.get("hello"))
    print(author_profile("ada_lovelace", sample_posts))
    print("count:", latest_post_count(sample_posts, "ada_lovelace"))


if __name__ == "__main__":
    main()
