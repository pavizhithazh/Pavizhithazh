#!/usr/bin/env python3
"""Generate missing Pavizhithazh MP3 files using local Mithi Tiny inference.

The model runs on the GitHub Actions runner. Work text is fetched from Supabase
and is never sent to a remote text-to-speech inference API.
"""
from __future__ import annotations

import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import quote, urlencode
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
MODEL_ID = "Oomni/mithi-tiny"
MODEL_DIR = ROOT / ".cache" / "mithi-tiny"
VOICE = "charvi"
SAMPLE_RATE = 24000
BITRATE = "48k"
SUPABASE_URL = os.environ.get("SUPABASE_URL", "https://guuowevezqqscpppehcr.supabase.co").rstrip("/")
SUPABASE_KEY = (
    os.environ.get("SUPABASE_SECRET_KEY")
    or os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "")
).strip()


def supabase_auth_headers() -> dict[str, str]:
    # Current sb_secret_* keys are API keys, not JWTs: send them only as apikey.
    # Legacy service_role keys are JWTs and still need the Bearer header.
    headers = {"apikey": SUPABASE_KEY}
    if not SUPABASE_KEY.startswith("sb_secret_"):
        headers["Authorization"] = f"Bearer {SUPABASE_KEY}"
    return headers
BUCKET = "work-audio"
MAX_ATTEMPTS = 2
HTTP_TIMEOUT = 90


def http_json(url: str, *, method: str = "GET", payload=None, extra_headers=None):
    headers = {
        **supabase_auth_headers(),
        "Accept": "application/json",
    }
    if payload is not None:
        headers["Content-Type"] = "application/json"
    if extra_headers:
        headers.update(extra_headers)
    data = None if payload is None else json.dumps(payload, ensure_ascii=False).encode("utf-8")
    req = Request(url, data=data, headers=headers, method=method)
    try:
        with urlopen(req, timeout=HTTP_TIMEOUT) as response:
            raw = response.read()
            if not raw:
                return None
            return json.loads(raw.decode("utf-8"))
    except HTTPError as exc:
        detail = exc.read().decode("utf-8", errors="replace")[:1200]
        raise RuntimeError(f"Supabase HTTP {exc.code}: {detail}") from exc
    except URLError as exc:
        raise RuntimeError(f"Supabase network error: {exc.reason}") from exc


def category_speed(category: str | None) -> float:
    if category == "kavithai":
        return 0.88
    if category == "kathai":
        return 0.94
    if category == "kulandhai":
        return 1.0
    return 0.96


def speech_text(post: dict) -> str:
    title = str(post.get("title") or "").strip()
    author = str(post.get("author") or "").strip()
    content = str(post.get("content") or "").strip().replace("\u00a0", " ")
    if not content:
        raise ValueError("இந்தப் படைப்பில் ஒலியாக்க உரை இல்லை.")
    return ". ".join(part for part in (title, author, content) if part)


def object_path(post: dict, text: str) -> str:
    speed = category_speed(post.get("category"))
    # Match JavaScript String(number) used by the existing admin generator.
    speed_text = format(speed, "g")
    seed = "|".join(
        (
            str(post.get("id")),
            str(post.get("category") or ""),
            VOICE,
            speed_text,
            text,
        )
    )
    digest = hashlib.sha256(seed.encode("utf-8")).hexdigest()
    safe_id = re.sub(r"[^a-zA-Z0-9_-]", "-", str(post.get("id") or "work"))[:80]
    return f"works/{safe_id}-{digest[:20]}-{VOICE}.mp3"


def published_posts() -> list[dict]:
    query = urlencode(
        {
            "select": "id,title,author,category,content,audio_url,published,created_at",
            "published": "eq.true",
            "order": "created_at.asc",
            "limit": "1000",
        }
    )
    rows = http_json(f"{SUPABASE_URL}/rest/v1/posts?{query}")
    if not isinstance(rows, list):
        raise RuntimeError("Supabase படைப்புப் பட்டியல் எதிர்பார்த்த வடிவில் இல்லை.")
    return rows


def download_model() -> Path:
    from huggingface_hub import snapshot_download

    MODEL_DIR.parent.mkdir(parents=True, exist_ok=True)
    allow = [
        "run.py",
        "config.json",
        "chars.json",
        "decoder.safetensors",
        "voices.safetensors",
        "word_encoder.safetensors",
    ]
    path = snapshot_download(
        repo_id=MODEL_ID,
        local_dir=str(MODEL_DIR),
        allow_patterns=allow,
    )
    return Path(path)


def load_tts(model_dir: Path):
    import torch

    torch.set_num_threads(2)
    try:
        torch.set_num_interop_threads(1)
    except RuntimeError:
        pass

    sys.path.insert(0, str(model_dir))
    from run import Mithi

    print("Mithi Tiny மாதிரி ஏற்றப்படுகிறது (CPU, 2 threads)…", flush=True)
    tts = Mithi(model_dir=str(model_dir), device="cpu")
    print("Mithi Tiny தயாராகிவிட்டது.", flush=True)
    return tts


def create_mp3(tts, post: dict, text: str, output_path: Path) -> None:
    if not shutil.which("ffmpeg"):
        raise RuntimeError("ffmpeg நிறுவப்படவில்லை.")
    speed = category_speed(post.get("category"))

    with tempfile.TemporaryDirectory(prefix="pavizhithazh-audio-") as tmp:
        wav_path = Path(tmp) / "source.wav"
        audio = tts.synthesize(text, lang="ta", voice=VOICE)
        tts.save(audio, str(wav_path))
        result = subprocess.run(
            [
                "ffmpeg",
                "-hide_banner",
                "-loglevel",
                "error",
                "-y",
                "-i",
                str(wav_path),
                "-filter:a",
                f"atempo={speed}",
                "-codec:a",
                "libmp3lame",
                "-b:a",
                BITRATE,
                "-ar",
                str(SAMPLE_RATE),
                "-ac",
                "1",
                str(output_path),
            ],
            capture_output=True,
            text=True,
            timeout=900,
        )
        if result.returncode != 0:
            raise RuntimeError(f"MP3 மாற்றத்தில் பிழை: {result.stderr[-1000:]}")
        if not output_path.exists() or output_path.stat().st_size < 512:
            raise RuntimeError("உருவான MP3 கோப்பில் போதுமான ஒலித் தரவு இல்லை.")


def upload_and_attach(post: dict, mp3_path: Path, path: str) -> str:
    encoded_path = quote(path, safe="/")
    upload_url = f"{SUPABASE_URL}/storage/v1/object/{BUCKET}/{encoded_path}"
    headers = {
        **supabase_auth_headers(),
        "Content-Type": "audio/mpeg",
        "Cache-Control": "public, max-age=31536000, immutable",
        "x-upsert": "true",
    }
    req = Request(
        upload_url,
        data=mp3_path.read_bytes(),
        headers=headers,
        method="POST",
    )
    try:
        with urlopen(req, timeout=180) as response:
            response.read()
    except HTTPError as exc:
        detail = exc.read().decode("utf-8", errors="replace")[:1200]
        raise RuntimeError(f"Storage upload HTTP {exc.code}: {detail}") from exc

    public_url = f"{SUPABASE_URL}/storage/v1/object/public/{BUCKET}/{encoded_path}"
    update_query = urlencode(
        {
            "id": f"eq.{post['id']}",
            "published": "eq.true",
        }
    )
    updated = http_json(
        f"{SUPABASE_URL}/rest/v1/posts?{update_query}",
        method="PATCH",
        payload={"audio_url": public_url},
        extra_headers={"Prefer": "return=representation"},
    )
    if not isinstance(updated, list) or len(updated) != 1:
        raise RuntimeError("MP3 சேமிக்கப்பட்டது; ஆனால் posts அட்டவணையில் இணைப்பை உறுதிப்படுத்த முடியவில்லை.")
    if str(updated[0].get("id")) != str(post["id"]) or updated[0].get("audio_url") != public_url:
        raise RuntimeError("ஒலிக்கோப்பு இணைப்பைத் தரவுத்தளத்தில் சரிபார்க்க முடியவில்லை.")
    return public_url


def main() -> int:
    if not SUPABASE_KEY:
        print(
            "பாதுகாப்பு அமைப்பு தேவை: GitHub Actions secret "
            "SUPABASE_SECRET_KEY அமைக்கப்படவில்லை.",
            file=sys.stderr,
        )
        return 2

    posts = published_posts()
    missing = [p for p in posts if not str(p.get("audio_url") or "").strip()]
    total = len(missing)
    ready = len(posts) - total
    print(
        f"மொத்த வெளியான படைப்புகள்: {len(posts)} · ஏற்கெனவே ஒலி உள்ளது: {ready} · நிலுவை: {total}",
        flush=True,
    )
    if not missing:
        print("எல்லா வெளியான படைப்புகளுக்கும் MP3 உள்ளது.", flush=True)
        return 0

    model_dir = download_model()
    tts = load_tts(model_dir)
    succeeded = 0
    failed: list[tuple[str, str]] = []

    for index, post in enumerate(missing, start=1):
        title = str(post.get("title") or f"படைப்பு {post.get('id')}")
        text = speech_text(post)
        path = object_path(post, text)
        print(f"[{index}/{total}] உருவாக்கம்: {title}", flush=True)

        last_error = None
        for attempt in range(1, MAX_ATTEMPTS + 1):
            try:
                with tempfile.TemporaryDirectory(prefix="pavizhithazh-mp3-") as tmp:
                    mp3_path = Path(tmp) / "work.mp3"
                    started = time.monotonic()
                    create_mp3(tts, post, text, mp3_path)
                    public_url = upload_and_attach(post, mp3_path, path)
                    elapsed = time.monotonic() - started
                    size_kb = mp3_path.stat().st_size / 1024
                    print(
                        f"  ✓ சேமிக்கப்பட்டது ({size_kb:.1f} KB, {elapsed/60:.1f} நிமிடம்) · {public_url}",
                        flush=True,
                    )
                    succeeded += 1
                    last_error = None
                    break
            except Exception as exc:  # Keep going; remaining rows are safely resumable.
                last_error = str(exc)
                print(f"  முயற்சி {attempt}/{MAX_ATTEMPTS} தோல்வி: {last_error}", flush=True)
                if attempt < MAX_ATTEMPTS:
                    time.sleep(5)

        if last_error:
            failed.append((str(post.get("id")), last_error))
            print(f"  ✗ நிலுவையில் வைக்கப்பட்டது: {title}", flush=True)

    remaining = len([p for p in published_posts() if not str(p.get("audio_url") or "").strip()])
    print(
        f"இந்த இயக்கத்தில் வெற்றி: {succeeded} · தோல்வி: {len(failed)} · தற்போது நிலுவை: {remaining}",
        flush=True,
    )
    if failed:
        for post_id, error in failed[:20]:
            print(f"தோல்வி post_id={post_id}: {error}", flush=True)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
