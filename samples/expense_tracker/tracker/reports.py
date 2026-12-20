"""Formatting helpers for expense reports."""

import math
from .ledger import Ledger, tree_total
from .models import CategoryNode


def build_report(ledger: Ledger, root: CategoryNode) -> str:
    """Render a plain-text expense summary."""
    flagged_labels = [item.label for item in ledger.flagged()]
    return (
        f"Ledger total: {ledger.total():.2f}\n"
        f"Category tree total: {tree_total(root):.2f}\n"
        f"Flagged: {', '.join(flagged_labels) or 'none'}"
    )
