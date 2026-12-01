#!/usr/bin/env python3
"""Deterministic source fetcher & local cache builder for BIBLEVDAWIT."""

import argparse
from concurrent.futures import ThreadPoolExecutor, as_completed
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import time
import urllib.error
import urllib.request

ROOT = Path(__file__).resolve().parents[2]
CACHE_DIR = ROOT / ".cache"
REPOS_CACHE = CACHE_DIR / "repos"
HTTP_CACHE = CACHE_DIR / "http"
PUBLIC_AUDIO_DIR = ROOT / "apps" / "web" / "public" / "audio"

# Optional pre-seeded workspace mirror from Phase 1 research
SCRATCH_REPOS = Path(
    "/Users/guest2/.gemini/antigravity/brain/3141ac52-b423-4c95-bebb-415d93aa5bbc/scratch/repos"
)

GIT_REPOS = {
    "henaorth16_80-weahadu": "https://github.com/henaorth16/80-weahadu.git",
    "cpradmin_ethiopian-bible": "https://github.com/cpradmin/ethiopian-bible.git",
    "Keflemariam_mezmure-dawit": "https://github.com/Keflemariam/mezmure-dawit.git",
    "natinael96_sinq": "https://github.com/natinael96/sinq.git",
    "tecleet_wudase-mariam": "https://github.com/tecleet/wudase-mariam.git",
    "tecleet_wudasemariam": "https://github.com/tecleet/wudasemariam.git",
    "dawitbaslyos_EOTC-Bible-Study": "https://github.com/dawitbaslyos/EOTC-Bible-Study.git",
    "yonatannnn_psalms": "https://github.com/yonatannnn/psalms.git",
    "magna25_amharic-bible-json": "https://github.com/magna25/amharic-bible-json.git",
}

HTTP_ASSETS = [
    ("helloao/bsb_books.json", "https://bible.helloao.org/api/BSB/books.json"),
    ("helloao/bsb_complete.json", "https://bible.helloao.org/api/BSB/complete.json"),
    ("helloao/amh_books.json", "https://bible.helloao.org/api/amh_amh/books.json"),
    ("helloao/amh_complete.json", "https://bible.helloao.org/api/amh_amh/complete.json"),
    ("ebible/eng-webbe_html.zip", "https://ebible.org/Scriptures/eng-webbe_html.zip"),
    ("ebible/eng-webbe_mp3_index.html", "https://ebible.org/eng-webbe/mp3/"),
    (
        "ia/Three_Books_of_Meqabyan.epub",
        "https://archive.org/download/three-books-of-meqabyan-cc0-translation/Three_Books_of_Meqabyan.epub",
    ),
    (
        "ia/Meqabyan_Geez_Amharic_parallel.epub",
        "https://archive.org/download/three-books-of-meqabyan-cc0-translation/Meqabyan_Geez_Amharic_parallel.epub",
    ),
    (
        "ia/book_jubilees_librivox_files.json",
        "https://archive.org/metadata/book_jubilees_2108_librivox/files",
    ),
    ("ia/bookofenoch_201912_files.json", "https://archive.org/metadata/bookofenoch_201912/files"),
    ("ia/bookofenoch_1812_librivox_files.json", "https://archive.org/metadata/bookofenoch_1812_librivox/files"),
    ("ia/baruch_drv_0806_librivox_files.json", "https://archive.org/metadata/baruch_drv_0806_librivox/files"),
    ("ia/prayer_manasseh_ss_librivox_files.json", "https://archive.org/metadata/prayer_manasseh_ss_librivox/files"),
    ("ia/ethiopic_clement.pdf", "https://archive.org/download/ethiopic-clement/Ethiopic%20Clement.pdf"),
    ("ia/harden_ethiopic_didascalia_1920.txt", "https://archive.org/download/cu31924096083336/cu31924096083336_djvu.txt"),
    ("ia/1clement_2610_files.json", "https://archive.org/metadata/thefirstepistleofclementtothecorinthian_2610_librivox/files"),
    ("wikisource/1_meqabyan.json", "https://en.wikisource.org/w/api.php?action=parse&page=Translation:1_Meqabyan&prop=text&format=json"),
    ("pseudepigrapha/enoch.htm", "https://www.pseudepigrapha.com/pseudepigrapha/enoch.htm"),
    ("fathers/1clement.htm", "https://www.newadvent.org/fathers/1010.htm"),
    ("ecw/didascalia.html", "https://www.earlychristianwritings.com/text/didascalia.html"),
    ("wordproject/am_index.html", "https://www.wordproject.org/bibles/audio/17_amharic/index.htm"),
    ("wordproject/en_index.html", "https://www.wordproject.org/bibles/audio/01_english/index.htm"),
    ("eotc/annualmisbak.html", "https://www.ethiopianorthodox.org/amharic/yeqolotbet/annualmisbak.html"),
    ("eotc/liturgy.html", "https://www.ethiopianorthodox.org/churchmusic/liturgy.html"),
    ("eotc/passionfriday.html", "https://www.ethiopianorthodox.org/churchmusic/passionfriday.html"),
    ("eotc/horologium.html", "https://www.ethiopianorthodox.org/churchmusic/horologium.html"),
    ("eotc/wudasemarzema.html", "https://www.ethiopianorthodox.org/amharic/yeqolotbet/wudasemarzema.html"),
    ("tau/biblia.html", "https://www.tau.ac.il/~hacohen/Biblia.html"),
    ("tau/ntbiblia.html", "https://www.tau.ac.il/~hacohen/NTBiblia.html"),
    ("tau/epj.html", "https://www.tau.ac.il/~hacohen/Apocryphi/EpJ.html"),
    ("tau/ps151.html", "https://www.tau.ac.il/~hacohen/Psalm/PsalmNrR%20151.html"),
]

for ch in range(1, 52):
    HTTP_ASSETS.append(("tau/sir_" + str(ch) + ".html", f"https://www.tau.ac.il/~hacohen/Apocryphi/Sir%20{ch}.html"))

for ch in range(1, 6):
    HTTP_ASSETS.append(("tau/bar_" + str(ch) + ".html", f"https://www.tau.ac.il/~hacohen/Apocryphi/Bar%20{ch}.html"))
for ch in range(1, 41):
    HTTP_ASSETS.append(("tau/exodus_" + str(ch) + ".html", f"https://www.tau.ac.il/~hacohen/Octateuch/Exodus%20{ch}.html"))
for ch in range(1, 23):
    if ch == 3:
        HTTP_ASSETS.append(("tau/reg3_3a.html", "https://www.tau.ac.il/~hacohen/Regum/RegIII%203a.html"))
        HTTP_ASSETS.append(("tau/reg3_3b.html", "https://www.tau.ac.il/~hacohen/Regum/RegIII%203b.html"))
    else:
        HTTP_ASSETS.append(("tau/reg3_" + str(ch) + ".html", f"https://www.tau.ac.il/~hacohen/Regum/RegIII%20{ch}.html"))

for ch in range(1, 51):
    HTTP_ASSETS.append(
        (
            f"pseudepigrapha/jubilees/{ch}.htm",
            f"https://www.pseudepigrapha.com/jubilees/{ch}.htm",
        )
    )


def sync_git_repo(name: str, url: str, refresh: bool = False) -> str:
    dest = REPOS_CACHE / name
    if dest.exists() and not refresh:
        return f"cached:{name}"
    if dest.exists() and refresh:
        shutil.rmtree(dest)
    seed = SCRATCH_REPOS / name
    if seed.exists() and not refresh:
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copytree(seed, dest, ignore=shutil.ignore_patterns(".git"))
        return f"seeded:{name}"
    dest.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(
        ["git", "clone", "--depth", "1", url, str(dest)],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.PIPE,
    )
    return f"cloned:{name}"


def download_file(rel_path: str, url: str, refresh: bool = False) -> tuple[str, bool, str]:
    dest = HTTP_CACHE / rel_path
    if dest.exists() and dest.stat().st_size > 0 and not refresh:
        return (rel_path, True, f"cached ({dest.stat().st_size} B)")
    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_suffix(dest.suffix + ".tmp")
    last_err = ""
    for attempt in range(3):
        try:
            req = urllib.request.Request(
                url,
                headers={
                    "User-Agent": "BIBLEVDAWIT-DataPipeline/1.0 (+https://github.com/tecleet/biblevdawit)"
                },
            )
            with urllib.request.urlopen(req, timeout=45) as resp:
                data = resp.read()
                if not data:
                    raise ValueError("Empty HTTP response body")
                tmp.write_bytes(data)
                tmp.replace(dest)
                return (rel_path, True, f"downloaded ({len(data)} B)")
        except Exception as exc:
            last_err = str(exc)
            time.sleep(0.8 * (attempt + 1))
    if tmp.exists():
        tmp.unlink()
    return (rel_path, False, last_err)


def copy_static_audio() -> list[str]:
    copied = []
    PUBLIC_AUDIO_DIR.mkdir(parents=True, exist_ok=True)
    begena_src = REPOS_CACHE / "tecleet_wudase-mariam" / "begena.mp3"
    if begena_src.exists():
        shutil.copy2(begena_src, PUBLIC_AUDIO_DIR / "begena.mp3")
        copied.append("begena.mp3")

    mezmur_src_dir = REPOS_CACHE / "tecleet_wudasemariam" / "mezmur"
    if mezmur_src_dir.exists():
        mezmur_out = PUBLIC_AUDIO_DIR / "mezmur"
        mezmur_out.mkdir(parents=True, exist_ok=True)
        for p in sorted(mezmur_src_dir.iterdir()):
            if p.is_file() and p.suffix.lower() == ".mp3":
                safe_name = p.name
                shutil.copy2(p, mezmur_out / safe_name)
                copied.append(f"mezmur/{safe_name}")
    return copied


def main() -> int:
    parser = argparse.ArgumentParser(description="Fetch & cache EOTC Bible/Liturgy/Audio sources")
    parser.add_argument("--refresh", action="store_true", help="Force re-download even if cached")
    args = parser.parse_args()

    REPOS_CACHE.mkdir(parents=True, exist_ok=True)
    HTTP_CACHE.mkdir(parents=True, exist_ok=True)

    print("1/3 Syncing Git repositories into .cache/repos/...")
    for name, url in GIT_REPOS.items():
        status = sync_git_repo(name, url, refresh=args.refresh)
        print(f"  {status}")

    print("2/3 Downloading HTTP sources into .cache/http/...")
    failures = []
    with ThreadPoolExecutor(max_workers=8) as pool:
        futures = {
            pool.submit(download_file, rel, url, args.refresh): rel for rel, url in HTTP_ASSETS
        }
        for fut in as_completed(futures):
            rel, ok, msg = fut.result()
            if not ok:
                failures.append((rel, msg))
                print(f"  FAIL {rel}: {msg}")
            elif not rel.startswith("pseudepigrapha/jubilees/") or rel.endswith("/1.htm") or rel.endswith("/50.htm"):
                print(f"  OK   {rel}: {msg}")

    print("3/3 Copying first-party tecleet audio into apps/web/public/audio/...")
    copied = copy_static_audio()
    print(f"  Copied {len(copied)} files: {copied}")

    meta = {
        "fetched_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "repos": sorted(GIT_REPOS.keys()),
        "http_assets_total": len(HTTP_ASSETS),
        "http_failures": failures,
        "public_audio_files": copied,
    }
    (CACHE_DIR / "fetch-manifest.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")
    if failures:
        print(f"Completed with {len(failures)} non-fatal/check failures.", file=sys.stderr)
        return 1
    print("All sources fetched and cached cleanly.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
