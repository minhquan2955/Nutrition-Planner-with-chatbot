"""Summarize results produced by RagHybridEvalTest."""

import json
import math
import sys
from pathlib import Path
from statistics import mean

target = Path(__file__).resolve().parents[1] / "backend/target"
prefix = "rag-hybrid-legacy" if "--legacy" in sys.argv else "rag-hybrid"
rows = json.loads((target / f"{prefix}-retrieval-results.json").read_text(encoding="utf-8"))
live_file = target / f"{prefix}-answer-results.json"
live = json.loads(live_file.read_text(encoding="utf-8")) if live_file.exists() else []


def p95(samples):
    ordered = sorted(samples)
    return ordered[math.ceil(len(ordered) * .95) - 1]


summary = {}
for mode in ("VECTOR", "LEXICAL", "HYBRID"):
    subset = [row for row in rows if row["mode"] == mode]
    measured = [row for row in subset if row["expectedEvidence"] is not None]
    missing = [row for row in subset if row["expectedEvidence"] is None]
    answer = [row for row in live if row["mode"] == mode]
    groups = {}
    for group in sorted({row["group"] for row in measured}):
        group_rows = [row for row in measured if row["group"] == group]
        groups[group] = dict(count=len(group_rows), hit1=sum(row["rank"] == 1 for row in group_rows),
                             hit5=sum(row["rank"] > 0 for row in group_rows))
    summary[mode] = dict(retrieval={
        "n_answerable": len(measured),
        "hit_1": sum(row["rank"] == 1 for row in measured),
        "hit_5": sum(row["rank"] > 0 for row in measured),
        "mrr_5": round(mean(1 / row["rank"] if row["rank"] else 0 for row in measured), 4),
        "missing_with_candidates": sum(bool(row["ranking"]) for row in missing),
        "p95_ms": round(p95([ms for row in subset for ms in row["samplesMs"]]), 2),
        "groups": groups,
    })
    if answer:
        summary[mode]["answers"] = dict(
            count=len(answer), passed=sum(row["passedCheck"] for row in answer),
            errors=sum(row["error"] is not None for row in answer),
            missing_answered=sum(row["answer"] is not None and row["expectedEvidence"] is None for row in answer),
            input_tokens=sum(row["inputTokens"] for row in answer),
            output_tokens=sum(row["outputTokens"] for row in answer),
            p95_ms=round(p95([row["elapsedMs"] for row in answer]), 2))

print(json.dumps(summary, indent=2))
