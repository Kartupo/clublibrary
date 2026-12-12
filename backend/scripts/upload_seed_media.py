"""Upload generated seed visuals from media/out/seed/ to Cloudinary (idempotent).

Uploads logos, user profile photos, and post visuals using deterministic
public_ids under ``clublibrary/seed/`` with ``overwrite=True`` so re-runs never
duplicate assets. Writes ``media/out/seed/cloudinary_manifest.json`` containing
the public ``url`` and ``public_id`` for each uploaded image.

Usage (from repository root or backend/):
    python backend/scripts/upload_seed_media.py
    python backend/scripts/upload_seed_media.py --dry-run
"""
import argparse
import json
import os
from pathlib import Path
import sys
from urllib.parse import urlparse

from dotenv import load_dotenv

REPO_ROOT = Path(__file__).resolve().parent.parent.parent
BACKEND_DIR = REPO_ROOT / "backend"
SEED_MEDIA_DIR = REPO_ROOT / "media" / "out" / "seed"
MANIFEST_PATH = SEED_MEDIA_DIR / "cloudinary_manifest.json"

IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".webp"}
GROUPS = ("logos", "profiles", "posts")


def _configure_cloudinary() -> None:
    import cloudinary

    load_dotenv(BACKEND_DIR / ".env")
    raw_url = os.getenv("CLOUDINARY_URL")
    if not raw_url:
        raise RuntimeError("CLOUDINARY_URL is not configured in backend/.env or environment.")

    parsed = urlparse(raw_url)
    if parsed.scheme != "cloudinary" or not parsed.hostname or not parsed.username or not parsed.password:
        raise RuntimeError("CLOUDINARY_URL is malformed.")

    cloudinary.config(
        cloud_name=parsed.hostname,
        api_key=parsed.username,
        api_secret=parsed.password,
        secure=True,
    )


def upload_all(*, dry_run: bool = False, only_missing: bool = False) -> dict[str, dict[str, dict[str, str]]]:
    import cloudinary.uploader

    if not dry_run:
        _configure_cloudinary()

    existing_manifest: dict[str, dict[str, dict[str, str]]] = {group: {} for group in GROUPS}
    if only_missing and MANIFEST_PATH.exists():
        loaded = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
        for group in GROUPS:
            existing_manifest[group] = dict(loaded.get(group, {}))

    manifest: dict[str, dict[str, dict[str, str]]] = {group: {} for group in GROUPS}

    for group in GROUPS:
        group_dir = SEED_MEDIA_DIR / group
        if not group_dir.exists():
            continue

        files = sorted(
            p for p in group_dir.iterdir()
            if p.is_file() and p.suffix.lower() in IMAGE_EXTENSIONS
        )
        for file_path in files:
            key = file_path.stem
            public_id = f"clublibrary/seed/{group}/{key}"
            if only_missing and key in existing_manifest[group]:
                manifest[group][key] = existing_manifest[group][key]
                continue
            if dry_run:
                print(f"[dry-run] {file_path.relative_to(REPO_ROOT)} -> {public_id}")
                manifest[group][key] = {"url": f"<dry-run>/{public_id}", "public_id": public_id}
                continue

            result = cloudinary.uploader.upload(
                str(file_path),
                public_id=public_id,
                overwrite=True,
                unique_filename=False,
                invalidate=True,
                resource_type="image",
            )
            manifest[group][key] = {
                "url": result["secure_url"],
                "public_id": result["public_id"],
            }
            print(f"Uploaded {group}/{key} -> {result['secure_url']}")

    if not dry_run:
        MANIFEST_PATH.parent.mkdir(parents=True, exist_ok=True)
        MANIFEST_PATH.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
        print(f"\nManifest written to {MANIFEST_PATH}")

    return manifest


def main() -> None:
    parser = argparse.ArgumentParser(description="Upload generated seed visuals to Cloudinary.")
    parser.add_argument("--dry-run", action="store_true", help="List files and target public_ids without uploading.")
    parser.add_argument("--only-missing", action="store_true", help="Skip keys already recorded in cloudinary_manifest.json.")
    args = parser.parse_args()

    try:
        manifest = upload_all(dry_run=args.dry_run, only_missing=args.only_missing)
    except Exception as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        sys.exit(1)

    total = sum(len(items) for items in manifest.values())
    print(f"Done ({total} image(s) processed).")


if __name__ == "__main__":
    main()
