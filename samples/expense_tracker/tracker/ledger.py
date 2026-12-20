"""Ledger operations combining models and alert rules."""

from .models import CategoryNode, Expense
from .rules import Rule


class Ledger:
    """Tracks expenses and applies alert rules."""

    def __init__(self, rules: list[Rule] | None = None) -> None:
        self.items: list[Expense] = []
        self.rules: list[Rule] = list(rules or [])

    def record(self, expense: Expense) -> None:
        """Append an expense to the ledger."""
        self.items.append(expense)

    def flagged(self) -> list[Expense]:
        """Return expenses matching at least one configured rule."""
        return [
            item
            for item in self.items
            if any(rule.matches(item) for rule in self.rules)
        ]

    def total(self) -> float:
        """Return sum of all recorded expenses."""
        return round(sum(item.normalized_amount() for item in self.items), 2)


def tree_total(root: CategoryNode) -> float:
    """Compute total spend from a category tree."""
    return root.total_amount()


def legacy_summary(items: list[Expense]) -> float:
    """Unused legacy helper left for dead-code checks."""
    return sum(item.amount for item in items)
