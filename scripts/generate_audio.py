#!/usr/bin/env python3
"""Generate offline US English MP3 files (female & male) with 1000ms leading silence.
Reads directly from standardized JSON files in src/content/ (no fragile HTML regexes!).
"""

from __future__ import annotations

import argparse
import asyncio
import json
import re
import shutil
import subprocess
import sys
import tempfile
import unicodedata
from pathlib import Path

try:
    import edge_tts
except ImportError:
    print("Error: edge-tts is not installed. Run: pip install edge-tts", file=sys.stderr)
    sys.exit(1)

if not shutil.which("ffmpeg"):
    try:
        import static_ffmpeg  # type: ignore

        static_ffmpeg.add_paths()
    except ImportError:
        pass

ROOT = Path(__file__).resolve().parent.parent
CONTENT_DIR = ROOT / "src" / "content"
AUDIO_DIR = ROOT / "public" / "audio"

VOICES = {
    "female": "en-US-AriaNeural",
    "male": "en-US-AndrewNeural",
}


def to_audio_slug(text: str) -> str:
    """Normalize English text into an offline MP3 filename slug matching src/lib/audio.ts."""
    normalized = unicodedata.normalize("NFKD", str(text or ""))
    ascii_ish = "".join(ch for ch in normalized if not unicodedata.combining(ch))
    lowered = ascii_ish.lower()
    no_quotes = re.sub(r"['’`]", "", lowered)
    dashed = re.sub(r"[^a-z0-9]+", "-", no_quotes)
    return dashed.strip("-")


def clean_tts_text(text: str) -> str:
    t = re.sub(r"\s+", " ", str(text or "")).strip()
    return t.replace(" — ", ". ")


def extract_all_entries() -> dict[str, str]:
    """Scan all standardized English JSON content files and return {slug: text}."""
    entries: dict[str, str] = {}

    def register(text: str | None) -> None:
        cleaned = re.sub(r"\s+", " ", str(text or "")).strip()
        if not cleaned:
            return
        slug = to_audio_slug(cleaned)
        if slug and slug not in entries:
            entries[slug] = cleaned

    # 1. Lessons
    for path in sorted((CONTENT_DIR / "lessons").rglob("*.json")):
        doc = json.loads(path.read_text(encoding="utf-8"))
        for item in doc.get("items", []):
            en = item.get("en", "")
            register(en)
            register(item.get("sentEn"))
            if en:
                register(f"Find {en}")

    # 2. Vocab 4-in-1 reinforcements
    for path in sorted((CONTENT_DIR / "reinforcements").rglob("*.json")):
        doc = json.loads(path.read_text(encoding="utf-8"))
        for topic in doc.get("topics", []):
            for day in topic.get("days", []):
                for word in day:
                    register(word.get("w"))
                    register(word.get("sent"))
                    for rel in word.get("related", []):
                        register(rel.get("w"))

    # 3. Workbooks
    for path in sorted((CONTENT_DIR / "workbooks").rglob("*.json")):
        doc = json.loads(path.read_text(encoding="utf-8"))
        for unit in doc.get("units", []):
            for w in unit.get("words", []):
                register(w.get("w"))
            for p in unit.get("puzzles", []):
                register(p.get("full"))
            for s in unit.get("sentences", []):
                words = s.get("words", [])
                if words:
                    register(" ".join(words))

    return entries


async def synthesize_one(
    sem: asyncio.Semaphore,
    slug: str,
    text: str,
    gender: str,
    voice: str,
    force: bool,
) -> tuple[str, str, bool]:
    out_file = AUDIO_DIR / gender / f"{slug}.mp3"
    if out_file.exists() and not force:
        return (gender, slug, False)

    out_file.parent.mkdir(parents=True, exist_ok=True)
    async with sem:
        with tempfile.NamedTemporaryFile(suffix=".mp3", delete=False) as tmp:
            tmp_path = Path(tmp.name)
        try:
            communicate = edge_tts.Communicate(clean_tts_text(text), voice)
            await communicate.save(str(tmp_path))
            # Prepend 1000ms silence and encode compact mono 48k MP3 for fast PWA caching
            subprocess.run(
                [
                    "ffmpeg",
                    "-y",
                    "-loglevel",
                    "error",
                    "-i",
                    str(tmp_path),
                    "-af",
                    "adelay=1000|1000",
                    "-ac",
                    "1",
                    "-b:a",
                    "48k",
                    str(out_file),
                ],
                check=True,
            )
            return (gender, slug, True)
        finally:
            tmp_path.unlink(missing_ok=True)


async def run(force: bool, concurrency: int) -> None:
    entries = extract_all_entries()
    print(f"Found {len(entries)} unique English phrases across src/content/")
    sem = asyncio.Semaphore(concurrency)
    tasks = [
        synthesize_one(sem, slug, text, gender, voice, force)
        for slug, text in entries.items()
        for gender, voice in VOICES.items()
    ]
    results = await asyncio.gather(*tasks)
    generated = sum(1 for _, _, did in results if did)
    print(f"Done. Generated {generated} new MP3 files (skipped {len(results) - generated} existing).")


def main() -> None:
    parser = argparse.ArgumentParser(description="Generate offline MP3 audio from JSON content.")
    parser.add_argument("--force", action="store_true", help="Regenerate existing MP3 files.")
    parser.add_argument("--concurrency", type=int, default=6, help="Max concurrent TTS jobs.")
    args = parser.parse_args()
    asyncio.run(run(args.force, args.concurrency))


if __name__ == "__main__":
    main()
