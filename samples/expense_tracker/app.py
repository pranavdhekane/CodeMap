"""Entry point for the expense tracker sample."""

from tracker.ledger import Ledger
from tracker.models import CategoryNode, Expense, RecurringExpense
from tracker.reports import build_report
from tracker.rules import BudgetRule, CategoryRule


def main() -> None:
    """Build a sample ledger and print its summary report."""
    ledger = Ledger(rules=[BudgetRule(100.0), CategoryRule("travel")])
    coffee = Expense("Coffee", 4.5, "food")
    cloud = RecurringExpense("Cloud hosting", 40.0, "infra", periods=3)
    train = Expense("Train ticket", 75.0, "travel")

    for entry in (coffee, cloud, train):
        ledger.record(entry)

    root = CategoryNode(
        name="all",
        children=[
            CategoryNode(name="food", expenses=[coffee]),
            CategoryNode(name="ops", expenses=[cloud, train]),
        ],
    )
    print(build_report(ledger, root))


if __name__ == "__main__":
    main()
