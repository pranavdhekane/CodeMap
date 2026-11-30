"""Domain models for products and orders."""

from dataclasses import dataclass, field


@dataclass
class Product:
    """Represents a sellable item in the catalog."""

    sku: str
    name: str
    price: float


@dataclass
class OrderItem:
    """Represents a line item inside an order."""

    product: Product
    quantity: int

    def line_total(self) -> float:
        """Compute the un-discounted subtotal for this line item."""
        return self.product.price * self.quantity


@dataclass
class Order:
    """Represents a customer order containing one or more line items."""

    order_id: str
    items: list[OrderItem] = field(default_factory=list)

    def subtotal(self) -> float:
        """Sum the line totals across all items in the order."""
        return sum(item.line_total() for item in self.items)
