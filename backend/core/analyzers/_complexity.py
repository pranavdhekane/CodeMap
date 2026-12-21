"""Cyclomatic complexity (McCabe) per function: 1 + the number of decision points."""

from __future__ import annotations

import ast
import os

from ._draft import code_mapper

_DEFS = (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)
_BRANCHES = (ast.If, ast.For, ast.AsyncFor, ast.While, ast.IfExp, ast.ExceptHandler)


def _score(func: ast.AST) -> int:
    """Nested functions and classes are not counted: they get their own score."""
    score = 1
    stack = list(func.body)
    while stack:
        node = stack.pop()
        if isinstance(node, _DEFS):
            continue
        if isinstance(node, _BRANCHES):
            score += 1
        elif isinstance(node, ast.BoolOp):
            score += len(node.values) - 1
        elif isinstance(node, ast.comprehension):
            score += 1 + len(node.ifs)
        elif isinstance(node, ast.Match):
            # `case _:` is the else branch, not a decision
            score += sum(
                1
                for c in node.cases
                if c.guard or not (isinstance(c.pattern, ast.MatchAs) and c.pattern.pattern is None)
            )
        stack.extend(ast.iter_child_nodes(node))
    return score


def function_complexity(root: str, module, max_bytes: int) -> dict[tuple[str, int], int]:
    """(qualified name, line) -> complexity for every function in one parsed module."""
    # A throwaway ModuleInfo: _read_tree records errors and warnings on the object it gets.
    scratch = code_mapper.ModuleInfo(path=module.path)
    full_path = os.path.join(root, module.path)
    tree, _ = code_mapper._read_tree(full_path, module.path, scratch, max_bytes)
    if tree is None:
        return {}

    scores: dict[tuple[str, int], int] = {}
    stack: list[tuple[ast.AST, str]] = [(tree, "")]
    while stack:
        node, prefix = stack.pop()
        for child in ast.iter_child_nodes(node):
            if isinstance(child, _DEFS):
                name = f"{prefix}{child.name}"
                if not isinstance(child, ast.ClassDef):
                    scores[(name, child.lineno)] = _score(child)
                stack.append((child, f"{name}."))
            else:
                stack.append((child, prefix))
    return scores
