"""Order processing service."""

from models import Order
from utils.pricing import apply_tax, calculate_discount


def submit_order(order: Order, customer_tier: str = "standard") -> float:
    """Calculate the final payable total for an order after discounts and tax."""
    raw_subtotal = order.subtotal()
    discounted = calculate_discount(raw_subtotal, customer_tier)
    return apply_tax(discounted, rate=0.08)
