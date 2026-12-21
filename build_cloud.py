from __future__ import annotations

import hashlib
import io
import zipfile
from pathlib import Path, PurePosixPath

ROOT = Path(__file__).resolve().parent
ARCHIVE = ROOT / "grill-smart-cloud-source.zip"
EXPECTED_SHA256 = "0fe0f85ff5f6f0687245670186c015f26cdbc18e89b887d0a5ae8b7762b34b83"
EXPECTED_FILES = {
    "server.py", "requirements.txt", "VERSION", "README_AR.md",
    "templates/index.html", "static/app.js", "static/style.css",
    "build_update_package.py", "updates/README_UPDATES_AR.md",
    "updates/manifest.example.json",
}


def main() -> None:
    if not ARCHIVE.is_file():
        raise SystemExit("Missing grill-smart-cloud-source.zip in repository root.")

    raw = ARCHIVE.read_bytes()
    actual = hashlib.sha256(raw).hexdigest()
    if actual != EXPECTED_SHA256:
        raise SystemExit(f"Source archive checksum mismatch: {actual}")

    with zipfile.ZipFile(io.BytesIO(raw)) as archive:
        corrupt = archive.testzip()
        if corrupt:
            raise SystemExit(f"Corrupt ZIP member: {corrupt}")
        names = set(archive.namelist())
        if names != EXPECTED_FILES:
            raise SystemExit(
                f"Unexpected ZIP contents. Missing={sorted(EXPECTED_FILES-names)}; "
                f"extra={sorted(names-EXPECTED_FILES)}"
            )
        for member in archive.infolist():
            relative = PurePosixPath(member.filename)
            if relative.is_absolute() or ".." in relative.parts:
                raise SystemExit(f"Unsafe archive path: {member.filename}")
            target = (ROOT / Path(*relative.parts)).resolve()
            if ROOT not in target.parents and target != ROOT:
                raise SystemExit(f"Archive path escapes project: {member.filename}")
            if member.is_dir():
                target.mkdir(parents=True, exist_ok=True)
            else:
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_bytes(archive.read(member))

    for required in ("server.py", "templates/index.html", "static/app.js"):
        if not (ROOT / required).is_file():
            raise SystemExit(f"Required file missing after extraction: {required}")

    version = (ROOT / "VERSION").read_text(encoding="utf-8").strip()
    print(f"Verified and unpacked Grill Smart {version}")


if __name__ == "__main__":
    main()
