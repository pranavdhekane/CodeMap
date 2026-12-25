"""The engine: validate -> run algorithm -> check output -> save -> finish extras.

Algorithms never touch the database. They only turn input into output.
"""

import logging

from . import db
from .base import Algorithm
from .registry import get_algorithm
from .schemas import AlgorithmInput, AlgorithmOutput
from .validation import ValidationError, validate_project_path

log = logging.getLogger("codemap.engine")

# Extra tasks that run after every run (success or failure). Each gets the run_id.
AFTER_RUN_HOOKS: list = []


def _validate_input(algo: Algorithm, raw_input: dict) -> AlgorithmInput:
    try:
        data = algo.input_model.model_validate(raw_input)
    except Exception as error:
        raise ValidationError(f"Invalid input: {error}") from error
    data.project_path = validate_project_path(data.project_path)
    return data


def _run_checked(algo: Algorithm, data: AlgorithmInput) -> AlgorithmOutput:
    """Run the algorithm and check its output against the shared format."""
    result = algo.run(data)
    if isinstance(result, AlgorithmOutput):
        result = result.model_dump()
    output = AlgorithmOutput.model_validate(result)
    if output.algorithm != algo.name:
        raise ValueError("Output 'algorithm' does not match the algorithm name")
    return output


def analyze(algorithm_name: str, raw_input: dict) -> AlgorithmOutput:
    """Validate and run without storing anything (used by the CLI)."""
    algo = get_algorithm(algorithm_name)
    return _run_checked(algo, _validate_input(algo, raw_input))


def submit(
    algorithm_name: str,
    project_id: int,
    raw_input: dict,
    commit_hash: str | None = None,
    *,
    branch: str | None = None,
    trigger_source: str = "manual",
    git_ref: str | None = None,
    event_name: str | None = None,
) -> tuple[int, dict]:
    """Validate the request and create a queued run.

    Returns (run_id, validated_input_dict). Raises KeyError for an unknown
    algorithm and ValidationError for bad input; nothing is saved in that case.
    """
    algo = get_algorithm(algorithm_name)  # KeyError if unknown
    if db.get_project(project_id) is None:
        raise ValidationError(f"Project {project_id} does not exist")
    data = _validate_input(algo, raw_input)

    run_id = db.create_run(
        project_id,
        commit_hash,
        branch=branch,
        trigger_source=trigger_source,
        git_ref=git_ref,
        event_name=event_name,
    )
    return run_id, data.model_dump()


def execute(run_id: int, algorithm_name: str, validated_input: dict) -> None:
    """Run the algorithm and save the result. Meant to run as a background task."""
    try:
        db.set_status(run_id, "running")
        algo = get_algorithm(algorithm_name)
        output = _run_checked(algo, algo.input_model.model_validate(validated_input))
        db.save_results(run_id, output)
    except Exception:
        log.exception("Run %s failed", run_id)
        db.set_status(run_id, "failed")
    finally:
        for hook in AFTER_RUN_HOOKS:
            try:
                hook(run_id)
            except Exception:
                log.exception("After-run hook failed for run %s", run_id)


def run_now(
    algorithm_name: str,
    project_id: int,
    raw_input: dict,
    commit_hash: str | None = None,
    *,
    branch: str | None = None,
    trigger_source: str = "manual",
    git_ref: str | None = None,
    event_name: str | None = None,
) -> int:
    """Submit and execute in one go (used by tests and the API)."""
    run_id, data = submit(
        algorithm_name,
        project_id,
        raw_input,
        commit_hash,
        branch=branch,
        trigger_source=trigger_source,
        git_ref=git_ref,
        event_name=event_name,
    )
    execute(run_id, algorithm_name, data)
    return run_id
