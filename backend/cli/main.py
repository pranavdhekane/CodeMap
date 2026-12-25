"""`codemap-cli`: the same analysis as the app, without a server or a database.

`analyze` works fully offline. Only `update` uses the internet.
"""

from __future__ import annotations

import argparse
import os
import sys
from pathlib import Path

# Named explicitly so PyInstaller bundles it; importing it registers the algorithm.
from ..core.analyzers import basic_algo_3
from ..core.engine import ValidationError, analyze
from .report import render_markdown, render_text
from .update import UpdateError, remove_old_copy, update

VERSION_FILE = "codemap_cli_version.txt"  # added to the packaged exe by scripts/build_cli.py


HELP = r"""
how to use:
  codemap-cli analyze .                                  short summary of the current folder
  codemap-cli analyze C:\path\to\project                 short summary of another folder
  codemap-cli analyze . --format md --output report.md   onboarding report with docs for all code
  codemap-cli analyze . --format json --output run.json  full result, for scripts and other tools
  codemap-cli update                                     install the newest version

install (Windows):
  1. Unzip codemap-cli.exe into a folder you will keep, for example C:\CodeMap.
  2. Press Start, search "environment variables", and open
     "Edit environment variables for your account".
  3. Select Path, choose Edit, then New, enter C:\CodeMap, and choose OK.
  4. Open a new terminal and run: codemap-cli --version
  Without steps 2 and 3, run it from its folder as .\codemap-cli.exe

privacy:
  analyze works offline. Your code is read, never run and never uploaded.
  Only update uses the internet, to download a new version from GitHub.

exit codes: 0 success, 2 error
"""


def cli_version() -> str:
    """The release tag baked into the exe, or APP_VERSION / "dev" when run from source."""
    bundle = getattr(sys, "_MEIPASS", None)
    if bundle:
        return (Path(bundle) / VERSION_FILE).read_text(encoding="utf-8").strip()
    return os.getenv("APP_VERSION", "").strip() or "dev"


def _build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="codemap-cli",
        description="Understand an unfamiliar Python project: entry points, main modules, circular "
        "dependencies, risky functions, dead code and generated docs.",
        epilog=HELP,
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    parser.add_argument("--version", action="version", version=f"codemap-cli {cli_version()}")
    commands = parser.add_subparsers(dest="command", title="commands", metavar="<command>")
    command = commands.add_parser("analyze", help="analyze a local project folder (offline)")
    command.add_argument("path", help="project folder")
    command.add_argument(
        "-f",
        "--format",
        choices=("text", "md", "json"),
        default="text",
        help="text: short summary (default); md: onboarding report; json: the full result",
    )
    command.add_argument("-o", "--output", metavar="FILE", help="write to FILE instead of the screen")
    commands.add_parser("update", help="install the newest version (uses the internet)")
    return parser


def main(argv: list[str] | None = None) -> int:
    """Run the CLI. Returns 0 on success and 2 on an error."""
    if hasattr(sys.stdout, "reconfigure"):  # redirected output is not UTF-8 on Windows
        sys.stdout.reconfigure(encoding="utf-8")
    remove_old_copy()
    parser = _build_parser()
    args = parser.parse_args(argv)
    if args.command is None:
        parser.print_help()
        return 0
    os.environ["RUN_LOCAL"] = "true"  # nothing leaves the machine, so docs may quote the code

    try:
        if args.command == "update":
            print(update(cli_version()))
            return 0
        result = analyze(basic_algo_3.BasicAlgo3.name, {"project_path": args.path})
        name = Path(args.path).resolve().name
        if args.format == "json":
            text = result.model_dump_json(indent=2) + "\n"
        elif args.format == "md":
            text = render_markdown(result, name)
        else:
            text = render_text(result, name)

        if args.output:
            Path(args.output).write_text(text, encoding="utf-8")
            print(f"Saved {args.output}", file=sys.stderr)
        else:
            sys.stdout.write(text)
    except (ValidationError, UpdateError, OSError) as error:
        print(f"codemap-cli: {error}", file=sys.stderr)
        return 2
    return 0
