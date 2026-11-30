"""Pricing, discount, and tax calculation helpers."""


def calculate_discount(amount: float, tier: str) -> float:
    """Apply a tier-based and volume-based discount to an order amount."""
    if amount <= 0:
        return 0.0

    discount_rate = 0.0
    if tier == "gold":
        if amount >= 100:
            discount_rate = 0.20
        elif amount >= 50:
            discount_rate = 0.15
        else:
            discount_rate = 0.10
    elif tier == "silver":
        if amount >= 100:
            discount_rate = 0.12
        else:
            discount_rate = 0.05

    return round(amount * (1.0 - discount_rate), 2)


def apply_tax(amount: float, rate: float = 0.08) -> float:
    """Return the amount with sales tax applied."""
    return round(amount * (1.0 + rate), 2)


def legacy_tax_rate() -> float:
    """Unused helper kept around to exercise dead-code detection."""
    return 0.05
