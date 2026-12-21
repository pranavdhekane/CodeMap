-- CodeMap: storage for the extra facts that basic_algo_2 and later versions produce.
-- Run once in the Supabase SQL Editor, after 001_ci_and_branches.sql (idempotent, non-destructive).
--
-- Run it BEFORE deploying the backend that uses basic_algo_2: that version reads these columns.
-- Only nullable columns and indexes are added, so older backends keep working and older runs
-- simply have NULL here. No new tables: metrics (fan-in, depth, loop depth, ...) and
-- new finding types already fit in `metric` and `finding`.

-- Which algorithm produced the run, plus run-level totals:
-- summary = { counts, resolution, graphs, loops, warnings, notes, options, timings_s, dossier }
ALTER TABLE analysis_run
  ADD COLUMN IF NOT EXISTS algorithm TEXT,
  ADD COLUMN IF NOT EXISTS algorithm_version TEXT,
  ADD COLUMN IF NOT EXISTS summary JSONB;

-- Set when the file could not be parsed (syntax error, too large, ...).
ALTER TABLE file
  ADD COLUMN IF NOT EXISTS parse_error TEXT;

-- fingerprint = hash of the symbol's source lines, used to find changed code between two runs.
-- docstring = one-line summary only (the cloud backend never stores the full text).
-- details = { signature, decorators, is_async, bases, exported, entry_points: [{ type, confidence, detail, line }] }
ALTER TABLE symbol
  ADD COLUMN IF NOT EXISTS start_line INTEGER,
  ADD COLUMN IF NOT EXISTS end_line INTEGER,
  ADD COLUMN IF NOT EXISTS docstring TEXT,
  ADD COLUMN IF NOT EXISTS fingerprint TEXT,
  ADD COLUMN IF NOT EXISTS details JSONB;

-- line = first place the call / import appears.
-- details = { count, sites: [{ line, name, loop_depth, statement, scope }], in_loop, inferred, deferred, reason }
ALTER TABLE edge
  ADD COLUMN IF NOT EXISTS line INTEGER,
  ADD COLUMN IF NOT EXISTS details JSONB;

-- details = evidence behind the finding: { path, line, reasons, hops, statement, ... } depending on type.
ALTER TABLE finding
  ADD COLUMN IF NOT EXISTS details JSONB;

-- Postgres does not index foreign keys by itself, and runs are loaded and deleted through these.
CREATE INDEX IF NOT EXISTS idx_file_run ON file (run_id);
CREATE INDEX IF NOT EXISTS idx_symbol_file ON symbol (file_id);
CREATE INDEX IF NOT EXISTS idx_symbol_parent ON symbol (parent_symbol_id);
CREATE INDEX IF NOT EXISTS idx_signature_item_symbol ON signature_item (symbol_id);
CREATE INDEX IF NOT EXISTS idx_metric_symbol ON metric (symbol_id);
CREATE INDEX IF NOT EXISTS idx_edge_source ON edge (source_symbol_id);
CREATE INDEX IF NOT EXISTS idx_edge_target ON edge (target_symbol_id);
CREATE INDEX IF NOT EXISTS idx_finding_run ON finding (run_id);
CREATE INDEX IF NOT EXISTS idx_finding_symbol_finding ON finding_symbol (finding_id);
CREATE INDEX IF NOT EXISTS idx_finding_symbol_symbol ON finding_symbol (symbol_id);
