#!/usr/bin/env python3
from __future__ import annotations

import json
import os
import re
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor

from bench_versions import save_all_language_versions
from snapshot_io import load_json_gz, write_json_gz
from splice_rows import (
    carry_spliced_groups as _carry_spliced_groups,
    refuse_splice_loss as _refuse_splice_loss,
)

# Timestamped benchmark logs: YYYY-MM-DD-HHMMSS.csv
# Columnar, Dagr, graph, array, and tensor publication CSVs use non-timestamped
# stems so they are NOT selected here; splice-*-stats.py appends those groups
# and splice_rows.py guards them against accidental removal.
_RUN_CSV = re.compile(r"^(\d{4}-\d{2}-\d{2}-\d{6})\.csv$")


def list_all_runs(lang_logs_dir: str) -> list[str]:
    """List all timestamped runs for a language (newest first)."""
    if not os.path.isdir(lang_logs_dir):
        return []
    runs = set()
    for f in os.listdir(lang_logs_dir):
        match = _RUN_CSV.match(f)
        if match:
            runs.add(match.group(1))
    return sorted(runs, reverse=True)


def find_latest_run(lang_logs_dir: str) -> str | None:
    """Find the most recent run based on timestamped CSV files."""
    runs = list_all_runs(lang_logs_dir)
    return runs[0] if runs else None


def _sync_one_language(
    lang: str,
    source_logs_dir: str,
    source_reports_dir: str,
    target_data_dir: str,
    include_csv: bool,
) -> tuple[str, list[str], bool, dict | None]:
    from benchmark_analysis.dimensions import label_stats_document
    from benchmark_analysis.stats import round_published_tree

    lang_logs_dir = os.path.join(source_logs_dir, lang)
    runs = list_all_runs(lang_logs_dir)
    latest_run = runs[0] if runs else None
    if not latest_run:
        print(f"No runs found for language: {lang}")
        return lang, runs, False, None

    print(f"Processing latest run for {lang}: {latest_run}")

    csv_file = os.path.join(lang_logs_dir, f"{latest_run}.csv")
    config_file = os.path.join(lang_logs_dir, f"{latest_run}.configs.json")
    if not os.path.exists(config_file):
        config_file = os.path.join(lang_logs_dir, f"{latest_run}.environment.json")

    error_file = os.path.join(lang_logs_dir, f"{latest_run}.errors.csv")
    stats_file = os.path.join(source_reports_dir, f"stats_{lang}_latest.json")

    csv_data = ""
    csv_bytes = 0
    if os.path.exists(csv_file):
        if include_csv:
            with open(csv_file, "r", encoding="utf-8") as f:
                csv_data = f.read()
        else:
            csv_bytes = os.path.getsize(csv_file)

    configs_data = {}
    if os.path.exists(config_file):
        try:
            with open(config_file, "r", encoding="utf-8") as f:
                configs_data = json.load(f)
        except Exception as e:
            print(f"Error loading configs JSON ({lang}): {e}")

    errors_data = ""
    if os.path.exists(error_file):
        with open(error_file, "r", encoding="utf-8") as f:
            errors_data = f.read()

    stats_data = {}
    if os.path.exists(stats_file):
        try:
            with open(stats_file, "r", encoding="utf-8") as f:
                stats_data = json.load(f)
        except Exception as e:
            print(f"Error loading stats JSON ({lang}): {e}")

    if stats_data.get("groups"):
        labeled = label_stats_document(stats_data)
        print(f"Labeled {labeled} {lang} groups with standard and data_set")

    dest_stats_path = os.path.join(target_data_dir, f"stats_{lang}_latest.json")
    dest_stats_gz_path = os.path.join(target_data_dir, f"stats_{lang}_latest.json.gz")
    existing_stats = {}
    if os.path.exists(dest_stats_gz_path):
        existing_stats = load_json_gz(dest_stats_gz_path)
    _carry_spliced_groups(lang, existing_stats, stats_data)
    _refuse_splice_loss(lang, existing_stats, stats_data)
    if stats_data.get("groups") and stats_data.get("schema_version") != "2.2":
        stats_data = round_published_tree(stats_data)

    roster_changed = False
    roster_stats: dict | None = None
    if stats_data:
        print(f"Writing gzipped stats to: {dest_stats_gz_path}")
        write_json_gz(dest_stats_gz_path, stats_data, update_roster=False)
        roster_changed = True
        roster_stats = stats_data
        if os.path.exists(dest_stats_path):
            print(f"Removing plain stats file: {dest_stats_path}")
            os.remove(dest_stats_path)
    else:
        removed = False
        for p in (dest_stats_path, dest_stats_gz_path):
            if os.path.exists(p):
                print(f"Removing stale stats file: {p}")
                os.remove(p)
                removed = True
        if removed:
            roster_changed = True
            roster_stats = None

    payload = {
        "language": lang,
        "run_id": latest_run,
        "configs": configs_data,
        "errors": errors_data,
    }
    if include_csv:
        payload["csv_data"] = csv_data
    elif csv_bytes > 0:
        payload["csv_omitted"] = True
        payload["csv_bytes"] = csv_bytes

    dest_gzip_path = os.path.join(target_data_dir, f"{lang}_latest.json.gz")
    print(f"Saving compressed payload to: {dest_gzip_path}")
    write_json_gz(dest_gzip_path, payload, update_roster=False)
    return lang, runs, roster_changed, roster_stats


def main():
    script_dir = os.path.dirname(os.path.abspath(__file__))
    project_root = os.path.dirname(script_dir)  # dashboard dir
    repo_root = os.path.dirname(project_root)   # repository root

    src = os.path.join(repo_root, "analysis", "src")
    if src not in sys.path:
        sys.path.insert(0, src)
    from benchmark_analysis.config_loader import lang_order
    from benchmark_analysis.dimensions import load_dimensions, load_standards

    source_reports_dir = os.path.join(repo_root, "reports")
    source_logs_dir = os.path.join(repo_root, "logs")
    target_data_dir = os.path.join(project_root, "public", "data")

    print(f"Project root: {project_root}")
    print(f"Repo root: {repo_root}")

    os.makedirs(target_data_dir, exist_ok=True)

    sources_src = os.path.join(repo_root, "config", "serializer-sources.json")
    sources_dst = os.path.join(target_data_dir, "serializer-sources.json")
    if os.path.isfile(sources_src):
        rel_src = os.path.relpath(sources_src, target_data_dir)
        if not (os.path.islink(sources_dst) and os.readlink(sources_dst) == rel_src):
            if os.path.exists(sources_dst) or os.path.islink(sources_dst):
                os.unlink(sources_dst)
            os.symlink(rel_src, sources_dst)
        print(f"Linked serializer-sources.json → {rel_src}")

    # Warm shared dimension caches once before fanning out to worker threads.
    load_standards()
    load_dimensions()

    languages = lang_order()
    include_csv = os.environ.get("DASHBOARD_INCLUDE_CSV", "").strip() in ("1", "true", "yes")
    available_runs: dict[str, list[str]] = {}
    roster_updates: dict[str, dict | None] = {}

    with ThreadPoolExecutor(max_workers=min(len(languages), os.cpu_count() or 4)) as pool:
        futs = [
            pool.submit(
                _sync_one_language,
                lang,
                source_logs_dir,
                source_reports_dir,
                target_data_dir,
                include_csv,
            )
            for lang in languages
        ]
        for fut in futs:
            lang, runs, roster_changed, roster_stats = fut.result()
            available_runs[lang] = runs
            if roster_changed:
                roster_updates[lang] = roster_stats

    if roster_updates:
        save_all_language_versions(target_data_dir, roster_updates)

    available_runs_path = os.path.join(target_data_dir, "available_runs.json")
    print(f"Saving available runs list to: {available_runs_path}")
    with open(available_runs_path, "w", encoding="utf-8") as f:
        json.dump(available_runs, f, indent=2)

    # Remove legacy dashboard/public/logs symlink if present so `vite build` does
    # not dereference and copy gigabytes of local CSV logs into docs/dashboard/logs/.
    # Vite dev server serves /logs directly via vite.config.js middleware.
    public_logs_symlink = os.path.join(project_root, "public", "logs")
    if os.path.islink(public_logs_symlink):
        os.unlink(public_logs_symlink)
        print(f"Removed legacy symlink: {public_logs_symlink}")

    print("Sync complete.")

    exp_script = os.path.join(script_dir, "sync-experiments.py")
    if os.path.isfile(exp_script):
        print("Syncing experiment catalog...")
        subprocess.check_call([sys.executable, exp_script])


if __name__ == "__main__":
    main()
