"""Display formatting helpers."""


def format_currency(amount: float, symbol: str = "$") -> str:
    """Format a numeric monetary amount as a currency string."""
    return f"{symbol}{amount:,.2f}"
