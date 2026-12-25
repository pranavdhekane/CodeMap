# CodeMap evaluation

Date: 25 December 2026. Engine: `basic_algo_3` 3.0. Compared with **vulture 2.16** (dead code) and **pydeps 3.0.9** (dependency graph).

## Summary

| Question | Result |
|---|---|
| Is the dependency graph right? | Yes. 676 of the 682 import links pydeps finds, and no wrong ones: **100% precision, 99.1% recall**. |
| Does it find dead code? | On a test project with known answers: **93% precision, 82% recall**, against 92% and 65% for vulture. |
| Can dead-code findings in a library be trusted? | **No, only as hints.** In 5 public libraries, 6 of 106 stronger findings were code nobody mentions anywhere. Most of the rest is public API. vulture did better here (12 of 43). |
| Is it fast enough? | Yes. 1.2 s for 5,600 lines and 5.8 s for 26,600 lines, about 4,000 lines per second. |

## Projects

| Project | Version | Commit | Python files | Lines |
|---|---|---|---:|---:|
| requests | 2.32.3 | 0e322af | 18 | 5,642 |
| click | 8.1.8 | 934813e | 16 | 10,205 |
| flask | 3.1.0 | ab81496 | 24 | 9,187 |
| httpx | 0.28.1 | 26d48e0 | 23 | 8,828 |
| rich | 13.9.4 | 43d3b04 | 78 | 26,607 |

Files and lines are those of the installed package, without its tests and docs.

## 1. Dependency graph against pydeps

Only links between modules of the same project count. pydeps also adds a link to every parent package of an imported module, because Python loads it too. Those are left out on both sides, since the code does not name them.

| Project | CodeMap | pydeps | In both | Precision | Recall |
|---|---:|---:|---:|---:|---:|
| requests | 54 | 55 | 54 | 100% | 98.2% |
| click | 58 | 58 | 58 | 100% | 100% |
| flask | 93 | 93 | 93 | 100% | 100% |
| httpx | 85 | 90 | 85 | 100% | 94.4% |
| rich | 386 | 386 | 386 | 100% | 100% |
| **Total** | **676** | **682** | **676** | **100%** | **99.1%** |

The six differences are one link in requests (`requests.help` to `requests.__version__`) and five in httpx (`httpx` to the modules in `httpx._transports`).

## 2. Dead code against vulture

vulture is another tool, not the truth, so agreeing with it proves little. We used two tests instead.

### 2a. A project with known answers

A small project with 17 unused functions, classes and methods, next to code that is used in ways that are hard to see (callbacks, decorators, dictionaries, inheritance, `getattr`-style access).

| Tool | Found | Wrong | Missed | Precision | Recall |
|---|---:|---:|---:|---:|---:|
| CodeMap, certain and likely | 14 | 1 | 3 | 93% | 82% |
| CodeMap, with uncertain | 16 | 8 | 1 | 67% | 94% |
| vulture (60% confidence) | 11 | 1 | 6 | 92% | 65% |

- CodeMap follows calls from the entry points. It finds functions that only call each other or themselves, which vulture misses.
- Both tools wrongly report a function that is only reached through `globals()["name"]`.
- "Uncertain" findings are often wrong, as their label says.

This project is small and we wrote it ourselves, so the numbers show what kinds of code each tool handles, not how it does on average.

### 2b. The five libraries

Both tools read the whole repository with its tests and docs, and we counted findings in the package itself. A finding is **confirmed** if the name appears nowhere else in the repository and a manual check found no other reason for it, such as a method that Python or a framework calls.

| Project | CodeMap, certain and likely | Confirmed | vulture | Confirmed |
|---|---:|---:|---:|---:|
| requests | 19 | 2 | 26 | 7 |
| click | 48 | 0 | 4 | 1 |
| flask | 25 | 2 | 7 | 2 |
| httpx | 4 | 0 | 0 | 0 |
| rich | 10 | 2 | 6 | 2 |
| **Total** | **106** | **6 (6%)** | **43** | **12 (28%)** |

CodeMap found 6 of the 12 confirmed items. It confirmed nothing that vulture missed.

Confirmed by both: `Response`/`Request` hook method `deregister_hook` and `dict_to_sequence` (requests), `_path_is_ancestor` and `UnexpectedUnicodeError` (flask), `_svg_hash` and `StyleStackError` (rich).

Why CodeMap reports so much here:

1. **Public API.** A library's functions are called by its users. Nothing in the repository calls `click.clear` in a way CodeMap can follow, so it and its helpers look unused. The findings say "public name: code outside the project may use it".
2. **Imports inside `if` blocks.** `click` imports `_get_windows_console_stream` only on Windows and has a second version for other systems. CodeMap marked the first one unused and "certain", which is wrong.
3. **Methods called by other tools.** Jupyter calls `_repr_mimebundle_` in `rich`. CodeMap does not know that and also said "certain".

Only 2 of the 6 findings marked "certain" were confirmed, so that label is too strong for libraries. Applications with clear entry points, the main use of CodeMap, are closer to test 2a.

## 3. Time against project size

Median of three runs, one after the other, on a laptop (Intel i5-12450H, 16 GB, Windows 11, Python 3.14). pydeps ran once.

| Project | Lines | CodeMap | vulture | pydeps |
|---|---:|---:|---:|---:|
| requests | 5,642 | 1.20 s | 0.71 s | 15.5 s |
| httpx | 8,828 | 2.16 s | 0.97 s | 9.9 s |
| flask | 9,187 | 1.83 s | 0.90 s | 10.9 s |
| click | 10,205 | 2.51 s | 1.00 s | 9.9 s |
| rich | 26,607 | 5.82 s | 2.09 s | 11.1 s |

Time grows in line with the number of lines. The times are not a race: CodeMap also builds the call graph, complexity, cycles and documentation. vulture and pydeps times include starting Python, CodeMap's do not.

## Limits of this evaluation

- Five well-kept public libraries. Private applications, the target of CodeMap, may have more dead code and clearer entry points.
- A name that appears elsewhere in a repository was counted as not confirmed, even if that mention is only a comment. Some of those may be dead code too, so the precision in 2b is a lower bound for both tools.
- The confirmed list only contains what at least one of the two tools reported. Dead code that both missed is not counted.
- Call graph accuracy was not measured, because neither tool produces one to compare with.

## What to improve

1. Treat names that a library exports or documents as entry points.
2. Follow imports inside `if` and `try` blocks when the same name is defined twice.
3. Know the special methods that Jupyter and similar tools call.
4. Use "certain" only when no other text in the project mentions the name.
