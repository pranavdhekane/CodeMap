"""Expense models with inheritance and recursive category totals."""

from dataclasses import dataclass, field


@dataclass
class Expense:
    """Single recorded expense."""

    label: str
    amount: float
    category: str

    def normalized_amount(self) -> float:
        """Return rounded amount."""
        return round(self.amount, 2)


@dataclass
class RecurringExpense(Expense):
    """Expense repeated across billing periods."""

    periods: int = 1

    def normalized_amount(self) -> float:
        """Return total cost across all periods."""
        return round(self.amount * self.periods, 2)


@dataclass
class CategoryNode:
    """Hierarchical category tree."""

    name: str
    expenses: list[Expense] = field(default_factory=list)
    children: list["CategoryNode"] = field(default_factory=list)

    def total_amount(self) -> float:
        """Recursively compute total spend for this category subtree."""
        direct = sum(item.normalized_amount() for item in self.expenses)
        nested = sum(child.total_amount() for child in self.children)
        return round(direct + nested, 2)
