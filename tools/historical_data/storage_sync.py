#!/usr/bin/env python3
"""Private Supabase Storage sync for personal HistData research archives."""
from __future__ import annotations

import json
import os
from pathlib import Path
from urllib.parse import quote

import requests

BUCKET = os.environ.get("HISTDATA_BUCKET", "edge-historical-private")
LICENSE_STATUS = "PERSONAL_PRIVATE_ONLY_NOT_FOR_EDGE_DISTRIBUTION"


def _config():
    base_url = os.environ.get("SUPABASE_URL", "").rstrip("/")
    key = os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "")
    if not base_url or not key:
        raise RuntimeError("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY for private archive storage")
    return base_url, {
        "apikey": key,
        "Authorization": f"Bearer {key}",
    }


def _object_url(base_url: str, path: str) -> str:
    safe_path = "/".join(quote(part, safe="") for part in path.split("/"))
    return f"{base_url}/storage/v1/object/{BUCKET}/{safe_path}"


def _is_missing_object_response(response: requests.Response) -> bool:
    """Supabase Storage may report a missing object as HTTP 400 with a 404 body."""
    if response.status_code == 404:
        return True
    if response.status_code != 400:
        return False
    try:
        payload = response.json()
    except ValueError:
        payload = {}
    if not isinstance(payload, dict):
        return False
    message = " ".join(
        str(payload.get(key, "")) for key in ("message", "error", "statusCode")
    ).lower()
    return (
        "not found" in message
        or "no such key" in message
        or "object does not exist" in message
    )


def remote_month_complete(symbol: str, label: str) -> bool:
    """Skip a month only when its private manifest and candle object are both present."""
    if not os.environ.get("SUPABASE_URL") or not os.environ.get("SUPABASE_SERVICE_ROLE_KEY"):
        return False
    base_url, headers = _config()
    year, month = label.split("-", 1)
    prefix = f"{symbol}/{year}/{month}"
    manifest_path = f"{prefix}/{symbol}_manifest.json"
    response = requests.get(
        _object_url(base_url, manifest_path),
        headers=headers,
        timeout=30,
    )
    if _is_missing_object_response(response):
        return False
    response.raise_for_status()
    manifest = response.json()
    if (
        manifest.get("symbol") != symbol
        or manifest.get("providerPeriod") != label
        or manifest.get("sourceLicenseStatus") != LICENSE_STATUS
        or manifest.get("coverage", {}).get("status") != "complete"
    ):
        return False
    data_file = manifest.get("dataFile")
    if not data_file or Path(data_file).name != data_file:
        return False
    data_path = f"{prefix}/{data_file}"
    check = requests.head(_object_url(base_url, data_path), headers=headers, timeout=30)
    if _is_missing_object_response(check):
        return False
    check.raise_for_status()
    return True


def upload_month(symbol: str, label: str, month_folder: Path) -> list[str]:
    """Upload only coverage-complete candles and their manifest to the private bucket."""
    base_url, headers = _config()
    year, month = label.split("-", 1)
    manifest_path = month_folder / f"{symbol}_manifest.json"
    if not manifest_path.is_file():
        raise RuntimeError(f"Missing manifest for {symbol} {label}")
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    if (
        manifest.get("coverage", {}).get("status") != "complete"
        or manifest.get("sourceLicenseStatus") != LICENSE_STATUS
    ):
        return []
    data_file = manifest.get("dataFile")
    if not data_file or Path(data_file).name != data_file:
        raise RuntimeError(f"Unsafe or missing candle filename in {symbol} {label} manifest")
    data_path = month_folder / data_file
    if not data_path.is_file() or data_path.stat().st_size == 0:
        raise RuntimeError(f"Missing candle data for {symbol} {label}")

    uploaded = []
    for local_path, remote_path, content_type in (
        (data_path, f"{symbol}/{year}/{month}/{data_file}", "application/gzip"),
        (manifest_path, f"{symbol}/{year}/{month}/{manifest_path.name}", "application/json"),
    ):
        request_headers = {
            **headers,
            "Content-Type": content_type,
            "x-upsert": "true",
        }
        with local_path.open("rb") as handle:
            response = requests.post(
                _object_url(base_url, remote_path),
                headers=request_headers,
                data=handle,
                timeout=(30, 300),
            )
        response.raise_for_status()
        uploaded.append(remote_path)
        print(f"Stored private archive object: {remote_path}", flush=True)
    return uploaded
