"""Entry point for the Mini Shop sample application."""

from models import Order, OrderItem, Product
from services.order_service import submit_order
from utils.formatting import format_currency


def run_demo() -> str:
    """Create a sample order, submit it, and return a formatted summary."""
    notebook = Product(sku="NB-100", name="Grid Notebook", price=12.50)
    pen = Product(sku="PN-200", name="Gel Pen", price=3.25)

    order = Order(
        order_id="ORD-001",
        items=[
            OrderItem(product=notebook, quantity=2),
            OrderItem(product=pen, quantity=4),
        ],
    )
    total = submit_order(order, customer_tier="gold")
    return f"Order {order.order_id}: {format_currency(total)}"


if __name__ == "__main__":
    print(run_demo())
