#!/usr/bin/env python3
"""Generate Ethiopic Fidel homophone-folded search shards matching packages/core/src/ethiopic.ts."""

import json
from pathlib import Path
import re
import shutil
import unicodedata

ROOT = Path(__file__).resolve().parents[2]
DATA_DIR = ROOT / "apps" / "web" / "public" / "data" / "v1"
SEARCH_DIR = DATA_DIR / "search"

ETHIOPIC_PUNCT_RE = re.compile(r"[\u1360-\u1368.,;:!?'\"()\[\]{}<>«»‹›\-–—/\\|]+")

# Mirrors HOMOPHONE_CHAR_MAP in packages/core/src/ethiopic.ts identically
HOMOPHONE_CHAR_MAP = {
    "\u1200": "\u1200", "\u1201": "\u1201", "\u1202": "\u1202", "\u1203": "\u1200",
    "\u1204": "\u1204", "\u1205": "\u1205", "\u1206": "\u1206",
    "\u1210": "\u1200", "\u1211": "\u1201", "\u1212": "\u1202", "\u1213": "\u1200",
    "\u1214": "\u1204", "\u1215": "\u1205", "\u1216": "\u1206", "\u1217": "\u1288",
    "\u1280": "\u1200", "\u1281": "\u1201", "\u1282": "\u1202", "\u1283": "\u1200",
    "\u1284": "\u1204", "\u1285": "\u1205", "\u1286": "\u1206", "\u1288": "\u1288",
    "\u1220": "\u1230", "\u1221": "\u1231", "\u1222": "\u1232", "\u1223": "\u1233",
    "\u1224": "\u1234", "\u1225": "\u1235", "\u1226": "\u1236", "\u1227": "\u1237",
    "\u12A3": "\u12A0", "\u12D0": "\u12A0", "\u12D1": "\u12A1", "\u12D2": "\u12A2",
    "\u12D3": "\u12A0", "\u12D4": "\u12A4", "\u12D5": "\u12A5", "\u12D6": "\u12A6",
    "\u1338": "\u1340", "\u1339": "\u1341", "\u133A": "\u1342", "\u133B": "\u1343",
    "\u133C": "\u1344", "\u133D": "\u1345", "\u133E": "\u1346", "\u133F": "\u1347",
}
TRANS_TABLE = str.maketrans(HOMOPHONE_CHAR_MAP)

OT_HIST_SECTIONS = {"pentateuch", "historical"}
OT_REST_SECTIONS = {"wisdom", "major_prophets", "minor_prophets"}
DC_SECTIONS = {"deuterocanon_ot", "deuterocanon_nt"}
NT_SECTIONS = {"gospels", "acts", "pauline", "general_epistles", "revelation"}


def normalize_for_search(text: str, lang: str) -> str:
    s = unicodedata.normalize("NFC", text)
    if lang == "en":
        s = s.lower()
    s = ETHIOPIC_PUNCT_RE.sub(" ", s)
    if lang in ("am", "gez"):
        s = s.translate(TRANS_TABLE)
    return re.sub(r"\s+", " ", s).strip()


def shard_bucket_for_section(section: str) -> str:
    if section in OT_HIST_SECTIONS:
        return "ot1"
    if section in OT_REST_SECTIONS:
        return "ot2"
    if section in DC_SECTIONS:
        return "dc"
    return "nt"


def main() -> int:
    manifest_path = DATA_DIR / "manifest.json"
    if not manifest_path.exists():
        raise FileNotFoundError(f"Missing manifest at {manifest_path}")
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))

    if SEARCH_DIR.exists():
        shutil.rmtree(SEARCH_DIR)
    SEARCH_DIR.mkdir(parents=True, exist_ok=True)

    buckets: dict[tuple[str, str], list[dict]] = {}
    for book in manifest["books"]:
        cid = book["canonId"]
        bucket = shard_bucket_for_section(book["section"])
        book_dir = DATA_DIR / "books" / cid
        for ch_num in range(1, book["chapters"] + 1):
            ch_file = book_dir / f"{ch_num}.json"
            if not ch_file.exists():
                continue
            ch_data = json.loads(ch_file.read_text(encoding="utf-8"))
            for row in ch_data.get("verses", []):
                vkey = str(row["key"])
                for lang in ("en", "am", "gez"):
                    txt = row.get(lang)
                    if not txt:
                        continue
                    norm = normalize_for_search(txt, lang)
                    if not norm:
                        continue
                    buckets.setdefault((lang, bucket), []).append({
                        "canonId": cid,
                        "chapter": ch_num,
                        "verseKey": vkey,
                        "text": txt,
                        "normalized": norm,
                    })

    shards_meta: list[dict] = []
    langs_present: set[str] = set()
    bucket_order = ["ot1", "ot2", "dc", "nt"]

    for lang in ("en", "am", "gez"):
        for bkt in bucket_order:
            entries = buckets.get((lang, bkt))
            if not entries:
                continue
            langs_present.add(lang)
            shard_id = f"{lang}-{bkt}"
            rel_path = f"search/index-{lang}-{bkt}.json"
            shard_payload = {"id": shard_id, "lang": lang, "entries": entries}
            text = json.dumps(shard_payload, ensure_ascii=False, separators=(",", ":"))
            if "\ufffd" in text:
                raise ValueError(f"Detected U+FFFD in search shard {shard_id}")
            (DATA_DIR / rel_path).write_text(text, encoding="utf-8")
            shards_meta.append({
                "id": shard_id,
                "lang": lang,
                "path": rel_path,
                "docCount": len(entries),
            })

    search_manifest = {
        "version": manifest["version"],
        "langs": [l for l in ("en", "am", "gez") if l in langs_present],
        "shards": shards_meta,
    }
    (SEARCH_DIR / "manifest.json").write_text(
        json.dumps(search_manifest, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )
    total_docs = sum(s["docCount"] for s in shards_meta)
    print(f"Search index built: {len(shards_meta)} shards across {search_manifest['langs']} ({total_docs} entries).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
