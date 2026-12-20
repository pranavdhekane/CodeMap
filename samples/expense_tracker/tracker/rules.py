"""Alert rules evaluated against expenses."""

from .models import Expense


class Rule:
    """Base rule interface."""

    def matches(self, expense: Expense) -> bool:
        """Return True when the expense triggers this rule."""
        return False


class BudgetRule(Rule):
    """Flag expenses above a threshold."""

    def __init__(self, limit: float) -> None:
        self.limit = limit

    def matches(self, expense: Expense) -> bool:
        return expense.normalized_amount() > self.limit


class CategoryRule(Rule):
    """Flag expenses belonging to a specific category."""

    def __init__(self, category: str) -> None:
        self.category = category.lower()

    def matches(self, expense: Expense) -> bool:
        return expense.category.lower() == self.category
