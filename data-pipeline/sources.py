"""Immutable, checksummed Cricsheet snapshots. Publish the manifest last."""
import hashlib
import json
from datetime import datetime, timezone
from urllib.request import urlopen

from local import ROOT

RAW = ROOT / "data" / "raw"
SOURCES = {
    "ipl": "https://cricsheet.org/downloads/ipl_json.zip",
    "people": "https://cricsheet.org/register/people.csv",
    "names": "https://cricsheet.org/register/names.csv",
}


def digest(data):
    return hashlib.sha256(data).hexdigest()


INTERNATIONAL = {
    "Test": "https://cricsheet.org/downloads/tests_male_json.zip",
    "ODI": "https://cricsheet.org/downloads/odis_male_json.zip",
    "T20I": "https://cricsheet.org/downloads/t20s_male_json.zip",
    "people": SOURCES["people"],
}


def fetch(urls=SOURCES):
    RAW.mkdir(parents=True, exist_ok=True)
    manifest = {}
    for key, url in urls.items():
        with urlopen(url, timeout=60) as response:
            content = response.read()
        sha = digest(content)
        (RAW / sha).write_bytes(content)
        manifest[key] = dict(url=url, sha256=sha, fetched=datetime.now(timezone.utc).isoformat())
    snapshot = digest(json.dumps(manifest, sort_keys=True).encode())
    (RAW / f"{snapshot}.json").write_text(json.dumps(manifest, indent=2))
    return snapshot


def load(snapshot, urls=SOURCES):
    manifest = json.loads((RAW / f"{snapshot}.json").read_text())
    if digest(json.dumps(manifest, sort_keys=True).encode()) != snapshot:
        raise ValueError("Invalid snapshot manifest")
    files = {}
    for key, url in urls.items():
        if manifest[key]["url"] != url:
            raise ValueError(f"Source mismatch: {key}")
        sha = manifest[key]["sha256"]
        files[key] = (RAW / sha).read_bytes()
        if digest(files[key]) != sha:
            raise ValueError(f"Checksum mismatch: {key}")
    return manifest, files
