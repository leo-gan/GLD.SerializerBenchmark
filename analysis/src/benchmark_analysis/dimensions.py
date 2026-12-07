"""Standard and Data Set labels.

These are labels on rows the suite already produces. They do not add a timed
loop. Data Set membership is ``data_sets`` in config/benchmark_config.yaml.
Optional I/O membership is the opt-in list in config/dimensions.yaml.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from benchmark_analysis.config_loader import data_sets as configured_data_sets, load_yaml, repo_root
from benchmark_analysis.run_config_v2 import DEFAULT_CATALOG

_REPO_ROOT = repo_root()
DEFAULT_DIMENSIONS = _REPO_ROOT / "config" / "dimensions.yaml"
DEFAULT_STANDARDS = _REPO_ROOT / "compliance" / "serializer-standards.json"

_LABEL_CACHE: dict[str, Any] = {}


def clear_dimension_caches() -> None:
    """Test helper: drop cached catalog, dimensions, standards, and indices."""
    _LABEL_CACHE.clear()


class DimensionError(ValueError):
    """Invalid dimension contract or an unknown serializer/type."""


def _load_yaml(path: Path) -> dict[str, Any]:
    data = load_yaml(path)
    if not isinstance(data, dict):
        raise DimensionError(f"expected a mapping: {path}")
    return data


def load_dimensions(path: Path | None = None) -> dict[str, Any]:
    if path is None:
        if "dimensions" not in _LABEL_CACHE:
            _LABEL_CACHE["dimensions"] = _load_yaml(DEFAULT_DIMENSIONS)
        return _LABEL_CACHE["dimensions"]
    return _load_yaml(path)


def load_standards(path: Path | None = None) -> dict[str, Any]:
    if path is None:
        if "standards" not in _LABEL_CACHE:
            raw = json.loads(DEFAULT_STANDARDS.read_text(encoding="utf-8"))
            if not isinstance(raw, dict) or "languages" not in raw:
                raise DimensionError("serializer-standards.json is missing languages")
            _LABEL_CACHE["standards"] = raw
        return _LABEL_CACHE["standards"]
    raw = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(raw, dict) or "languages" not in raw:
        raise DimensionError("serializer-standards.json is missing languages")
    return raw


def data_set_membership() -> dict[str, str]:
    """type id → data set id from ``benchmark_config.yaml`` ``data_sets``."""
    cached = _LABEL_CACHE.get("data_set_membership")
    if cached is not None:
        return cached
    out: dict[str, str] = {}
    rows = configured_data_sets()
    if not rows:
        raise DimensionError("benchmark_config.yaml has no data_sets")
    for row in rows:
        set_id = row.get("id")
        type_ids = row.get("types")
        if not isinstance(set_id, str) or not set_id:
            raise DimensionError(f"data set row has no id: {row!r}")
        if not isinstance(type_ids, list) or not type_ids:
            raise DimensionError(f"data set {set_id!r} has no types")
        for type_id in type_ids:
            if not isinstance(type_id, str) or not type_id:
                raise DimensionError(f"data set {set_id!r} has an empty type id")
            if type_id in out:
                raise DimensionError(f"{type_id!r} is listed in more than one data set")
            out[type_id] = set_id
    _LABEL_CACHE["data_set_membership"] = out
    return out


def _default_catalog_types() -> dict[str, Any]:
    cached = _LABEL_CACHE.get("catalog_types")
    if cached is None:
        from benchmark_analysis.run_config_v2 import load_catalog

        cached = load_catalog(DEFAULT_CATALOG).get("types") or {}
        _LABEL_CACHE["catalog_types"] = cached
    return cached


def data_set_for_type(type_id: str, catalog: dict[str, Any] | None = None) -> str:
    """Parent data set of a type id.

    The configuration is ``benchmark_config.yaml`` ``data_sets``. The catalog
    stamp must name the same set.
    """
    if catalog is None:
        resolved = _LABEL_CACHE.get("data_set_by_type")
        if resolved is not None and type_id in resolved:
            return resolved[type_id]
        types = _default_catalog_types()
    else:
        types = catalog.get("types") or {}
    entry = types.get(type_id)
    if not isinstance(entry, dict):
        raise DimensionError(f"unknown type id: {type_id!r}")
    stamped = entry.get("data_set")
    if not isinstance(stamped, str) or not stamped:
        raise DimensionError(f"type {type_id!r} has no data_set")
    configured = data_set_membership().get(type_id)
    if configured is None:
        raise DimensionError(f"type {type_id!r} is not in benchmark_config.yaml data_sets")
    if configured != stamped:
        raise DimensionError(
            f"type {type_id!r} data_set is {stamped!r} in the catalog "
            f"and {configured!r} in benchmark_config.yaml"
        )
    if catalog is None:
        _LABEL_CACHE.setdefault("data_set_by_type", {})[type_id] = stamped
    return stamped


def standard_for(
    language: str,
    serializer: str,
    standards: dict[str, Any] | None = None,
    dimensions: dict[str, Any] | None = None,
) -> str:
    """Compliance standard id for one timed row.

    An empty compliance list becomes ``empty_value`` (``custom``).
    A serializer with several ids uses the primary id in the dimension contract.
    A missing serializer is an error.
    """
    if standards is None:
        standards = load_standards()
    if dimensions is None:
        dimensions = load_dimensions()
    rules = dimensions.get("standards") or {}
    empty_value = rules.get("empty_value") or "custom"
    langs = standards.get("languages") or {}
    lang_map = langs.get(language)
    if not isinstance(lang_map, dict) or serializer not in lang_map:
        raise DimensionError(f"no standard entry for {language}/{serializer}")
    ids = lang_map[serializer]
    if not isinstance(ids, list):
        raise DimensionError(f"standards for {language}/{serializer} must be a list")
    if len(ids) == 0:
        return str(empty_value)
    if len(ids) == 1:
        return str(ids[0])
    primary_lang = (rules.get("primary") or {}).get(language) or {}
    primary = primary_lang.get(serializer)
    if primary is None:
        raise DimensionError(
            f"{language}/{serializer} has standards {ids} and no primary id"
        )
    if primary not in ids:
        raise DimensionError(
            f"primary {primary!r} for {language}/{serializer} is not in {ids}"
        )
    return str(primary)


def optional_io_index(dimensions: dict[str, Any] | None = None) -> dict[tuple[str, str], dict[str, Any]]:
    """(language, serializer) → opt-in row. One row per serializer."""
    use_cache = dimensions is None or dimensions is _LABEL_CACHE.get("dimensions")
    if use_cache and "optional_io_index" in _LABEL_CACHE:
        return _LABEL_CACHE["optional_io_index"]
    if dimensions is None:
        dimensions = load_dimensions()
    out: dict[tuple[str, str], dict[str, Any]] = {}
    for row in (dimensions.get("optional_io") or {}).get("opt_in") or []:
        key = (row["language"], row["serializer"])
        if key in out:
            raise DimensionError(f"duplicate optional I/O opt-in: {key}")
        out[key] = row
    if use_cache:
        _LABEL_CACHE["optional_io_index"] = out
    return out


def _standards_and_dimensions() -> tuple[dict[str, Any], dict[str, Any]]:
    return load_standards(), load_dimensions()


def label_result_group(group: dict[str, Any], *, strict: bool = False) -> dict[str, Any]:
    """Set data_set and standard on one result group.

    Unknown serializers become standard None unless strict is set.
    Unknown type ids always raise.
    """
    standards, dimensions = _standards_and_dimensions()
    raw = str(group.get("test_data") or "")
    base = raw.split("@", 1)[0]
    group["data_set"] = data_set_for_type(base)
    try:
        group["standard"] = standard_for(
            str(group.get("language") or ""),
            str(group.get("serializer") or ""),
            standards,
            dimensions,
        )
    except DimensionError:
        if strict:
            raise
        group["standard"] = None
    return group


def label_stats_document(doc: dict[str, Any]) -> int:
    """Label every group in a published stats document. Strict."""
    n = 0
    for group in doc.get("groups") or []:
        if not isinstance(group, dict):
            continue
        label_result_group(group, strict=True)
        n += 1
    return n


def optional_stream_names(language: str, dimensions: dict[str, Any] | None = None) -> set[str]:
    """Serializers in this language that may emit a stream row."""
    return {name for (lang, name) in optional_io_index(dimensions) if lang == language}


def io_modes_for_language(
    configured: list[str] | None,
    language: str,
    present_names: set[str] | None = None,
    dimensions: dict[str, Any] | None = None,
) -> list[str]:
    """Publication modes. Stream is appended only when an opt-in serializer is present."""
    modes = [str(m) for m in (configured or []) if m]
    if not modes:
        modes = ["bytes"]
    opt = optional_stream_names(language, dimensions)
    names = present_names if present_names is not None else opt
    if (opt & set(names)) and "stream" not in modes:
        modes.append("stream")
    return modes


def include_in_mode(language: str, serializer: str, mode: str, dimensions: dict[str, Any] | None = None) -> bool:
    """Stream rows are emitted only for the opt-in list. Other modes stay."""
    if str(mode).strip().lower() != "stream":
        return True
    return serializer in optional_stream_names(language, dimensions)
