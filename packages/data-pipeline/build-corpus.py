#!/usr/bin/env python3
"""Deterministic EOTC trilingual Bible, Mezmure Dawit, Liturgy, Crosswalk & Audio compiler."""

from __future__ import annotations
import argparse
from datetime import datetime, timezone
import html as html_lib
import json
from pathlib import Path
import re
import shutil
import tarfile
import unicodedata
import urllib.parse
import zipfile

ROOT = Path(__file__).resolve().parents[2]
PIPELINE_DIR = Path(__file__).resolve().parent
CACHE_DIR = ROOT / ".cache"
REPOS_DIR = CACHE_DIR / "repos"
HTTP_DIR = CACHE_DIR / "http"
OUT_DIR = ROOT / "apps" / "web" / "public" / "data" / "v1"

GENERATED_AT = "2026-11-30T00:00:00Z"

ETHIOPIAN_MONTHS = [
    (1, "Meskerem", "መስከረም", "መስከረም_neat.json", "01-meskerem.json"),
    (2, "Tikimt", "ጥቅምት", "ጥቅምት_neat.json", "02-tikimt.json"),
    (3, "Hidar", "ኅዳር", "ኅዳር_neat.json", "03-hidar.json"),
    (4, "Tahsas", "ታኅሣሥ", "ታኅሣሥ_neat.json", "04-tahsas.json"),
    (5, "Tir", "ጥር", "ጥር_neat.json", "05-tir.json"),
    (6, "Yekatit", "የካቲት", "የካቲት_neat.json", "06-yekatit.json"),
    (7, "Megabit", "መጋቢት", "መጋቢት_neat.json", "07-megabit.json"),
    (8, "Miyazya", "ሚያዝያ", "ሚያዝያ_neat.json", "08-miyazya.json"),
    (9, "Ginbot", "ግንቦት", "ግንቦት_neat.json", "09-ginbot.json"),
    (10, "Sene", "ሰኔ", "ሰኔ_neat.json", "10-sene.json"),
    (11, "Hamle", "ሐምሌ", "ሐምሌ_neat.json", "11-hamle.json"),
    (12, "Nehase", "ነሐሴ", "ነሐሴ_neat.json", "12-nehase.json"),
    (13, "Pagumen", "ጳጉሜን", "ጳጒሜን_neat.json", "13-paguemen.json"),
]

MISBAK_URL_ABBREVS = [
    (12, ["neh", "nehase", "nehasemisbak"]),
    (13, ["pag", "pagumen", "pagumenmisbak"]),
    (2, ["tik", "tikemet", "zetik"]),
    (3, ["hid", "hidar", "zehid", "hidarmisbak"]),
    (4, ["tah", "tahesas", "zetahesas"]),
    (5, ["tir", "zetir"]),
    (6, ["yek", "yekatit", "zeyek"]),
    (7, ["meg", "megabit", "zemeg"]),
    (8, ["miy", "miazia", "miyazya", "zemiazia"]),
    (9, ["gin", "ginbot", "zeginbot", "zegnbot"]),
    (10, ["sen", "/sene/"]),
    (11, ["ham", "/hamle/"]),
    (1, ["mesk", "zemeskerem", "/gitsawe/"]),
]

GEEZ_NUM_VALS = {
    "፩": 1, "፪": 2, "፫": 3, "፬": 4, "፭": 5, "፮": 6, "፯": 7, "፰": 8, "፱": 9,
    "፲": 10, "፳": 20, "፴": 30, "፵": 40, "፶": 50, "፷": 60, "፸": 70, "፹": 80, "፺": 90,
    "፻": 100, "፼": 10000,
}

ROMAN_MAP = {"I": 1, "V": 5, "X": 10, "L": 50, "C": 100}


def parse_geez_num(s: str) -> int:
    total = 0
    cur = 0
    for ch in s:
        v = GEEZ_NUM_VALS.get(ch)
        if v is None:
            continue
        if v >= 100:
            total += (cur or 1) * v
            cur = 0
        else:
            cur += v
    return total + cur


def roman_to_int(s: str) -> int:
    total = 0
    prev = 0
    for ch in reversed(s.strip().upper()):
        val = ROMAN_MAP.get(ch, 0)
        total = total - val if val < prev else total + val
        prev = val
    return total


def clean_text(raw: str, keep_newlines: bool = False) -> str:
    if not raw:
        return ""
    s = html_lib.unescape(unicodedata.normalize("NFC", str(raw)))
    s = s.replace("\u00a0", " ").replace("ትWa", "ቷ")
    if keep_newlines:
        lines = [re.sub(r"[ \t]+", " ", ln).strip() for ln in s.splitlines()]
        out = "\n".join(ln for ln in lines if ln != "")
        return out.strip()
    return re.sub(r"\s+", " ", s).strip()


def clean_html_fragment(raw: str, keep_newlines: bool = False) -> str:
    s = re.sub(r"<span[^>]*class=[\"']popup[\"'][^>]*>.*?</span>", "", raw, flags=re.S | re.I)
    s = re.sub(r"<a[^>]*class=[\"']notemark[\"'][^>]*>.*?</a>", "", s, flags=re.S | re.I)
    s = re.sub(r"<br\s*/?>", "\n" if keep_newlines else " ", s, flags=re.I)
    s = re.sub(r"<[^>]+>", " ", s)
    out = clean_text(s, keep_newlines=keep_newlines)
    if not keep_newlines:
        out = re.sub(r"\s+([,.;:!?])", r"\1", out)
    return out


def clean_escaped_prayer_text(raw: str) -> str:
    if not raw:
        return ""
    s = str(raw).replace("\\r\\n", "\n").replace("\\n", "\n").replace("\\t", "  ")
    s = s.replace("\t", "  ")
    lines = [re.sub(r" {2,}", " ", ln).strip() for ln in s.splitlines()]
    # Collapse consecutive empty lines cleanly into paragraph breaks.
    paras: list[str] = []
    blank = False
    for ln in lines:
        if not ln:
            if not blank and paras:
                paras.append("")
            blank = True
        else:
            paras.append(ln)
            blank = False
    return clean_text("\n".join(paras), keep_newlines=True)


def encode_remote_url(base_url: str, href: str) -> str:
    joined = urllib.parse.urljoin(base_url, href.strip())
    parsed = urllib.parse.urlsplit(joined)
    encoded_path = urllib.parse.quote(urllib.parse.unquote(parsed.path), safe="/()_-.,!")
    return urllib.parse.urlunsplit((parsed.scheme, parsed.netloc, encoded_path, parsed.query, ""))


def write_json(path: Path, payload: object) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    text = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
    if "\ufffd" in text:
        raise ValueError(f"Detected U+FFFD replacement character in {path}")
    path.write_text(text, encoding="utf-8")


# ---------------------------------------------------------------------------
# Source Loaders
# ---------------------------------------------------------------------------


def extract_helloao_verse_text(content: list) -> str:
    parts: list[str] = []
    for item in content:
        if isinstance(item, str):
            parts.append(item)
        elif isinstance(item, dict):
            if "noteId" in item:
                continue
            if "text" in item and isinstance(item["text"], str):
                parts.append(item["text"])
            elif item.get("lineBreak"):
                parts.append(" ")
    return clean_text(" ".join(parts))


def load_helloao_books(filename: str) -> dict[str, dict[int, dict[int, str]]]:
    data = json.loads((HTTP_DIR / "helloao" / filename).read_text(encoding="utf-8"))
    out: dict[str, dict[int, dict[int, str]]] = {}
    for book in data["books"]:
        bid = book["id"]
        chapters: dict[int, dict[int, str]] = {}
        for ch_wrap in book["chapters"]:
            cnum = int(ch_wrap["chapter"]["number"])
            verses: dict[int, str] = {}
            for item in ch_wrap["chapter"]["content"]:
                if item.get("type") == "verse":
                    vnum = int(item["number"])
                    txt = extract_helloao_verse_text(item.get("content", []))
                    if txt and txt != "-":
                        verses[vnum] = txt
            if verses:
                chapters[cnum] = verses
        out[bid] = chapters
    return out


def parse_webbe_html_chapter(raw_html: str) -> dict[int, str]:
    cleaned = re.sub(r"<span[^>]*class=[\"']popup[\"'][^>]*>.*?</span>", "", raw_html, flags=re.S | re.I)
    cleaned = re.sub(r"<a[^>]*class=[\"']notemark[\"'][^>]*>.*?</a>", "", cleaned, flags=re.S | re.I)
    parts = re.split(r"<span[^>]*class=[\"']verse[\"'][^>]*id=[\"']V(\d+)[\"'][^>]*>.*?</span>", cleaned, flags=re.S | re.I)
    verses: dict[int, str] = {}
    for i in range(1, len(parts), 2):
        vnum = int(parts[i])
        if vnum == 0:
            continue
        body = parts[i + 1]
        # Cut trailing navigation/footer divs if last verse in chapter
        footer_cut = re.search(r"<ul[^>]*class=[\"']tnav|<div[^>]*class=[\"']footnote|<div[^>]*class=[\"']copyright", body, re.I)
        if footer_cut:
            body = body[: footer_cut.start()]
        txt = clean_html_fragment(body)
        if txt:
            verses[vnum] = f"{verses[vnum]} {txt}".strip() if vnum in verses else txt
    return verses


def load_webbe_dc_books() -> tuple[dict[str, dict[int, dict[int, str]]], dict[str, dict[int, str]]]:
    books: dict[str, dict[int, dict[int, str]]] = {}
    target_prefixes = [
        "TOB", "JDT", "ESG", "DAG", "WIS", "SIR", "BAR", "1ES", "2ES", "MAN", "PS2", "PSA",
        "EXO", "1SA", "1KI", "PRO", "MAT", "MRK", "LUK", "JHN", "ACT", "ROM", "REV",
    ]
    with zipfile.ZipFile(HTTP_DIR / "ebible/eng-webbe_html.zip") as zf:
        all_names = zf.namelist()
        for prefix in target_prefixes:
            chapters: dict[int, dict[int, str]] = {}
            pat = re.compile(rf"^{re.escape(prefix)}(\d{{2,3}})\.htm$")
            for name in sorted(all_names):
                m = pat.match(name)
                if not m:
                    continue
                cnum = int(m.group(1))
                if cnum == 0:
                    continue
                vs = parse_webbe_html_chapter(zf.read(name).decode("utf-8", errors="replace"))
                if vs:
                    chapters[cnum] = vs
            if prefix == "BAR":
                lje = chapters.pop(6, None)
                if lje:
                    books["LJE"] = {1: lje}
                books["BAR"] = chapters
            else:
                books[prefix] = chapters

    # Parse eng-webbe MP3 index -> { ebible_book_code: { chapter: filename } }
    mp3_html = (HTTP_DIR / "ebible/eng-webbe_mp3_index.html").read_text(encoding="utf-8", errors="replace")
    mp3s = sorted(set(re.findall(r'href="([^"]+\.mp3)"', mp3_html)))
    mp3_map: dict[str, dict[int, str]] = {}
    for fn in mp3s:
        if "Psalm151" in fn:
            mp3_map.setdefault("PS2", {})[1] = fn
            continue
        m = re.match(r"eng-webbe_\d+_([A-Z0-9]+)_(\d+)\.mp3$", fn)
        if m:
            code, ch = m.group(1), int(m.group(2))
            mp3_map.setdefault(code, {})[ch] = fn
    # Also map BAR ch 6 audio -> LJE ch 1
    if 6 in mp3_map.get("BAR", {}):
        mp3_map.setdefault("LJE", {})[1] = mp3_map["BAR"][6]
    return books, mp3_map


def parse_wikisource_1meq_ch1() -> dict[int, str]:
    ws_path = HTTP_DIR / "wikisource/1_meqabyan.json"
    if not ws_path.exists():
        return {}
    raw_html = json.loads(ws_path.read_text(encoding="utf-8")).get("parse", {}).get("text", {}).get("*", "")
    raw_html = re.sub(r"<style.*?</style>", "", raw_html, flags=re.S | re.I)
    start_m = re.search(r'id="Chapter_1"', raw_html)
    end_m = re.search(r'id="Chapter_2"', raw_html)
    if not start_m:
        return {}
    chunk = raw_html[start_m.end() : end_m.start() if end_m else len(raw_html)]
    vs: dict[int, str] = {}
    for p_inner in re.findall(r"<p[^>]*>(.*?)</p>", chunk, flags=re.S | re.I):
        txt = clean_html_fragment(p_inner)
        vm = re.match(r"^(\d{1,2})\s+(.+)$", txt)
        if vm:
            vs[int(vm.group(1))] = vm.group(2).strip()
    return vs


def parse_meqabyan_epub() -> dict[str, dict[int, dict[int, str]]]:
    file_to_canon = {
        "EPUB/text/ch002.xhtml": "1MEQ",
        "EPUB/text/ch004.xhtml": "2MEQ",
        "EPUB/text/ch006.xhtml": "3MEQ",
    }
    out: dict[str, dict[int, dict[int, str]]] = {}
    with zipfile.ZipFile(HTTP_DIR / "ia/Three_Books_of_Meqabyan.epub") as zf:
        for fn, canon_id in file_to_canon.items():
            raw = zf.read(fn).decode("utf-8", errors="replace")
            # Remove translator commentary blockquotes before scanning verses
            raw_clean = re.sub(r"<blockquote>.*?</blockquote>", "", raw, flags=re.S | re.I)
            sec_matches = list(re.finditer(r'<section\s+id="chapter-(\d+)(?:-\d+)?"[^>]*>', raw_clean, re.I))
            chapters: dict[int, dict[int, str]] = {}
            for idx, m in enumerate(sec_matches):
                cnum = int(m.group(1))
                start = m.end()
                end = sec_matches[idx + 1].start() if idx + 1 < len(sec_matches) else len(raw_clean)
                chunk = raw_clean[start:end]
                vs: dict[int, str] = {}
                for vm in re.finditer(r"<p>\s*<strong>(\d+)</strong>\s*(.*?)</p>", chunk, re.S | re.I):
                    vnum = int(vm.group(1))
                    txt = clean_html_fragment(vm.group(2))
                    if txt:
                        vs[vnum] = txt
                if vs:
                    chapters[cnum] = vs
            out[canon_id] = chapters
    ch1 = parse_wikisource_1meq_ch1()
    if ch1:
        out.setdefault("1MEQ", {})[1] = ch1
    return out


def parse_enoch_html() -> dict[int, dict[int, str]]:
    et = (HTTP_DIR / "pseudepigrapha/enoch.htm").read_text(encoding="utf-8", errors="replace")
    parts = re.split(r"<B>Chapter\s+(\d+)[^<]*</B>", et, flags=re.I)
    chapters: dict[int, dict[int, str]] = {}
    for i in range(1, len(parts), 2):
        cnum = int(parts[i])
        if cnum in chapters:
            continue
        body = parts[i + 1]
        end_hr = body.find("<HR>")
        if end_hr > 0:
            body = body[:end_hr]
        vs: dict[int, str] = {}
        vm = list(re.finditer(r"<FONT[^>]*>\s*(\d+)\.\s*</FONT>", body, re.I))
        for idx, m in enumerate(vm):
            vnum = int(m.group(1))
            s = m.end()
            e = vm[idx + 1].start() if idx + 1 < len(vm) else len(body)
            txt = clean_html_fragment(body[s:e])
            if txt:
                vs[vnum] = txt
        if not vs:
            # Fallback paragraph splitting if any single chapter lacks numbered FONT markers
            paras = [clean_html_fragment(p) for p in re.findall(r"<P[^>]*>(.*?)(?=<P[^>]*>|$)", body, re.S | re.I)]
            for idx, p in enumerate([p for p in paras if p], 1):
                vs[idx] = p
        if vs:
            chapters[cnum] = vs
    return chapters


def parse_jubilees_html() -> dict[int, dict[int, str]]:
    chapters: dict[int, dict[int, str]] = {}
    for ch in range(1, 51):
        txt = (HTTP_DIR / f"pseudepigrapha/jubilees/{ch}.htm").read_text(encoding="utf-8", errors="replace")
        ol_m = re.search(r"<ol>(.*?)(?:</ol>|<hr|</body>)", txt, re.S | re.I)
        body = ol_m.group(1) if ol_m else txt
        items = re.split(r"<li[^>]*>", body, flags=re.I)[1:]
        vs: dict[int, str] = {}
        for idx, item in enumerate(items, 1):
            clean = clean_html_fragment(re.split(r"<hr|</ol|</body>", item, flags=re.I)[0])
            if clean:
                vs[idx] = clean
        if vs:
            chapters[ch] = vs
    return chapters


def parse_1clement_html() -> dict[int, dict[int, str]]:
    ct = (HTTP_DIR / "fathers/1clement.htm").read_text(encoding="utf-8", errors="replace")
    parts = re.split(r"<h2[^>]*>Chapter\s+(\d+)\.[^<]*</h2>", ct, flags=re.I)
    chapters: dict[int, dict[int, str]] = {}
    for i in range(1, len(parts), 2):
        cnum = int(parts[i])
        body = parts[i + 1]
        cut = body.find("<div class='catholicencyclopedia'")
        if cut > 0:
            body = body[:cut]
        paras = [clean_html_fragment(p) for p in re.findall(r"<p[^>]*>(.*?)</p>", body, re.S | re.I)]
        vs = {idx: p for idx, p in enumerate([x for x in paras if x], 1)}
        if vs:
            chapters[cnum] = vs
    return chapters


def parse_harden_didascalia_txt() -> dict[int, dict[int, str]]:
    """Parse J.M. Harden (1920) Public Domain Ethiopic Didascalia (43 Ethiopic chapters I..XLIII)."""
    p = HTTP_DIR / "ia/harden_ethiopic_didascalia_1920.txt"
    if not p.exists():
        return {}
    raw = p.read_text(encoding="utf-8", errors="replace")
    m_start = re.search(r"CHAPTER\s+I\.", raw)
    if not m_start:
        return {}
    body = raw[m_start.start() :]
    pat = re.compile(r"(?m)^\s*(?:CHAPTER|CiiAPTER|CHAPT\.?)\s+([IVXLCxli10-9]+)\.?\s*$")
    matches = list(pat.finditer(body))
    if len(matches) < 40:
        return {}
    chapters: dict[int, dict[int, str]] = {}
    for idx, m in enumerate(matches):
        cnum = idx + 1
        start = m.end()
        end = matches[idx + 1].start() if idx + 1 < len(matches) else body.find("\nINDEX", start)
        if end < 0:
            end = len(body)
        chunk = body[start:end]
        # Remove running page headers & solitary footnote marker lines
        chunk = re.sub(r"\n\d+\s+(?:THE\s+)?ETHIOPIC DIDASCALIA\b[^\n]*", "\n", chunk)
        chunk = re.sub(r"\n\s*[a-z*†]\s*\n", "\n", chunk)
        paras = [
            re.sub(r"\s+", " ", para).strip()
            for para in re.split(r"\n\s*\n+", chunk)
            if re.sub(r"\s+", " ", para).strip()
        ]
        cleaned = [para for para in paras if len(para) > 15]
        if cleaned:
            chapters[cnum] = {i: txt for i, txt in enumerate(cleaned, 1)}
    return chapters


def split_text_into_n_parts(text: str, n_parts: int, is_geez: bool = False) -> list[str]:
    """Split a continuous multi-sentence chapter block across n_parts on natural sentence boundaries."""
    s = clean_text(text)
    if not s or n_parts <= 1:
        return [s] if s else []
    sep_pat = r"(?<=።)\s+" if is_geez else r"(?<=[.!?])\s+(?=[A-Z\"'])"
    units = [u.strip() for u in re.split(sep_pat, s) if u.strip()]
    if len(units) <= 1 and is_geez:
        units = [u.strip() for u in re.split(r"(?<=[።፤])\s+", s) if u.strip()]
    if len(units) <= 1:
        # Sentence-less blob: return intact in slot 0 rather than splitting mid-word
        return [s]
    if len(units) <= n_parts:
        return units
    out: list[str] = []
    for i in range(n_parts):
        a = round(i * len(units) / n_parts)
        b = round((i + 1) * len(units) / n_parts)
        if a < b:
            out.append(clean_text(" ".join(units[a:b])))
    return out


def align_list_to_target_count(items: list[str], target_count: int) -> dict[int, str]:
    """Map an ordered list of verse/paragraph items proportionally onto 1..target_count slots."""
    clean_items = [clean_text(x) for x in items if clean_text(x)]
    if not clean_items:
        return {}
    k = max(target_count, 1)
    if len(clean_items) <= k:
        return {i: t for i, t in enumerate(clean_items, 1)}
    out: dict[int, str] = {}
    for vi in range(1, k + 1):
        a = round((vi - 1) * len(clean_items) / k)
        b = round(vi * len(clean_items) / k)
        if b <= a:
            b = min(len(clean_items), a + 1)
        out[vi] = clean_text(" ".join(clean_items[a:b]))
    return out


def parse_didascalia_html() -> dict[int, dict[int, str]]:
    harden = parse_harden_didascalia_txt()
    if len(harden) >= 43:
        return harden
    dt = (HTTP_DIR / "ecw/didascalia.html").read_text(encoding="utf-8", errors="replace")
    matches = list(re.finditer(r"CHAPTER\s+([IVXLC]+)\b", dt, re.I))
    chapters: dict[int, dict[int, str]] = {}
    for idx, m in enumerate(matches):
        cnum = roman_to_int(m.group(1))
        if cnum <= 0:
            continue
        start = m.end()
        end = matches[idx + 1].start() if idx + 1 < len(matches) else len(dt)
        chunk = dt[start:end]
        paras = [clean_html_fragment(p) for p in re.findall(r"<p[^>]*>(.*?)</p>", chunk, re.S | re.I)]
        filtered = [p for p in paras if p and not p.startswith("Back to ") and not p.startswith("(p.")]
        if filtered:
            chapters[cnum] = {i: p for i, p in enumerate(filtered, 1)}
    return chapters


def load_henaorth16_book(filename: str) -> dict[int, dict[int, str]]:
    d = json.loads((REPOS_DIR / "henaorth16_80-weahadu/data/am" / filename).read_text(encoding="utf-8"))
    chapters: dict[int, dict[int, str]] = {}
    for ch in d["chapters"]:
        cnum = int(ch["chapter"])
        vs: dict[int, str] = {}
        for sec in ch.get("sections", []):
            for v in sec.get("verses", []):
                vnum = int(v["verse"])
                txt = clean_text(v.get("text", ""))
                if txt:
                    vs[vnum] = txt
        if vs:
            chapters[cnum] = vs
    return chapters


def load_sinq_gez_books() -> dict[str, dict[int, dict[int, str]]]:
    out: dict[str, dict[int, dict[int, str]]] = {}
    gz_dir = REPOS_DIR / "natinael96_sinq/app/src/main/assets/content/bible/gez/books"
    for p in sorted(gz_dir.glob("*.json")):
        d = json.loads(p.read_text(encoding="utf-8"))
        usfm = d["usfm_id"]
        chapters: dict[int, dict[int, str]] = {}
        for ch in d["chapters"]:
            cnum = int(ch["n"])
            vs: dict[int, str] = {}
            for v in ch.get("verses", []):
                vnum = int(v["n"])
                txt = clean_text(v.get("t", ""))
                if txt:
                    vs[vnum] = txt
            if vs:
                chapters[cnum] = vs
        out[usfm] = chapters
    return out


def has_ethiopic(s: str) -> bool:
    return any("\u1200" <= ch <= "\u137f" for ch in s)


def load_cpradmin_books() -> dict[str, tuple[dict[int, dict[int, str]], dict[int, dict[int, str]], dict[int, dict[int, str]]]]:
    """Returns { cpr_book: (gez_chapters, translit_chapters, en_chapters) }."""
    out: dict[str, tuple[dict[int, dict[int, str]], dict[int, dict[int, str]], dict[int, dict[int, str]]]] = {}
    tar_path = REPOS_DIR / "cpradmin_ethiopian-bible/data/ethiopian-bible-chapters.tar.gz"
    with tarfile.open(tar_path, "r:gz") as tf:
        for m in tf.getmembers():
            if not m.isfile() or not m.name.endswith(".json"):
                continue
            parts = m.name.split("/")
            if len(parts) < 3:
                continue
            bk, ch_str = parts[1], parts[2].replace(".json", "")
            if not ch_str.isdigit():
                continue
            cnum = int(ch_str)
            d = json.load(tf.extractfile(m))
            gz_c: dict[int, str] = {}
            tr_c: dict[int, str] = {}
            en_c: dict[int, str] = {}
            for v in d.get("verses", []):
                vnum = int(v["num"])
                gtxt = clean_text(v.get("geez", ""), keep_newlines=True)
                # Preserve real Ge'ez only (skip pure English stub headers like "Chapter 1")
                if gtxt and has_ethiopic(gtxt):
                    gz_c[vnum] = gtxt
                words = v.get("words", [])
                if words:
                    tr = clean_text(" ".join(w.get("t", "") for w in words if w.get("t")))
                    if tr:
                        tr_c[vnum] = tr
                etxt = clean_text(v.get("translation", ""))
                if etxt:
                    en_c[vnum] = etxt
            b_gz, b_tr, b_en = out.setdefault(bk, ({}, {}, {}))
            if gz_c:
                b_gz[cnum] = gz_c
            if tr_c:
                b_tr[cnum] = tr_c
            if en_c:
                b_en[cnum] = en_c
    return out


def load_keflemariam_psalms() -> tuple[dict[int, dict[int, str]], dict[int, dict[int, str]], dict[int, dict[int, str]]]:
    kd = REPOS_DIR / "Keflemariam_mezmure-dawit/data"

    def parse_file(fn: str, is_geez: bool = False) -> dict[int, dict[int, str]]:
        raw = json.loads((kd / fn).read_text(encoding="utf-8"))["Psalms"]
        out: dict[int, dict[int, str]] = {}
        for item in raw:
            pnum = int(item["Psalm"])
            vs: dict[int, str] = {}
            for idx, vraw in enumerate(item.get("Verses", []), 1):
                cleaned = clean_html_fragment(vraw, keep_newlines=is_geez) if is_geez else clean_text(vraw)
                # Strip leading "N " number from Keflemariam verses
                cleaned = re.sub(r"^\d+\s+", "", cleaned).strip()
                # Upstream Keflemariam Ge'ez Psalm 1 accidentally appends Ps 8:1 as v8
                if is_geez and pnum == 1 and idx == 8 and cleaned.startswith("እግዚኦ ፡ እግዚእነ"):
                    continue
                if cleaned:
                    vs[idx] = cleaned
            out[pnum] = vs
        return out

    return parse_file("psalms-en.json"), parse_file("psalms-am.json"), parse_file("psalms-ge.json", is_geez=True)


def load_dawitbaslyos_psalm151() -> dict[int, str]:
    bc = json.loads((REPOS_DIR / "dawitbaslyos_EOTC-Bible-Study/public/data/bible-content.json").read_text(encoding="utf-8"))
    for b in bc:
        if b.get("book_number") == 28 and len(b.get("chapters", [])) >= 151:
            ch151 = b["chapters"][150]
            vs: dict[int, str] = {}
            for sec in ch151.get("sections", []):
                for v in sec.get("verses", []):
                    vs[int(v["verse"])] = clean_text(v.get("text", ""))
            return vs
    return {}


def parse_tau_polyglot_verses(rel_path: str) -> dict[int, str]:
    p = HTTP_DIR / rel_path
    if not p.exists():
        return {}
    raw = html_lib.unescape(p.read_text(encoding="utf-8", errors="replace"))
    parts = re.split(r"<span[^>]*><a[^>]*>\s*(\d+)\s*</a></span>", raw, flags=re.S | re.I)
    vs: dict[int, str] = {}
    for i in range(1, len(parts), 2):
        vn = int(parts[i])
        body = parts[i + 1]
        cut = re.search(r"<hr|<script|</body", body, re.I)
        if cut:
            body = body[: cut.start()]
        txt = clean_html_fragment(body)
        if txt and has_ethiopic(txt):
            vs[vn] = txt
    return vs


def parse_tau_chrestomathy_verses(rel_path: str, strip_chapter_num: int | None = None) -> dict[int, str]:
    p = HTTP_DIR / rel_path
    if not p.exists():
        return {}
    raw = html_lib.unescape(p.read_text(encoding="utf-8", errors="replace"))
    idx = raw.lower().find("<body")
    body = raw[idx:] if idx >= 0 else raw
    body = re.sub(r"<style.*?</style>|<script.*?</script>", "", body, flags=re.S | re.I)
    txt = clean_html_fragment(body).replace("\u2007", " ").strip()
    txt = re.sub(r"^[^0-9\u1200-\u137f]*(?:ዘባሮክ\s*።|መጽሐፍ\s*፡\s*ዘኤርምያስ\s*፡)?\s*", "", txt)
    if strip_chapter_num is not None:
        txt = re.sub(rf"^{strip_chapter_num}\s+(?=\d)", "", txt)
    parts = re.split(r"(?:^|\s)(\d{1,3})\s+(?=[\u1200-\u137f\[])", txt)
    vs: dict[int, str] = {}
    for i in range(1, len(parts), 2):
        vn = int(parts[i])
        vtxt = clean_text(parts[i + 1])
        if vtxt and has_ethiopic(vtxt):
            vs[vn] = vtxt
    return vs


def load_tau_baruch_and_lje() -> tuple[dict[int, dict[int, str]], dict[int, dict[int, str]]]:
    bar_chs: dict[int, dict[int, str]] = {}
    for c in range(1, 6):
        vs = parse_tau_chrestomathy_verses(f"tau/bar_{c}.html", strip_chapter_num=c)
        if vs:
            bar_chs[c] = vs
    epj_vs = parse_tau_chrestomathy_verses("tau/epj.html")
    lje_chs = {1: epj_vs} if epj_vs else {}
    return bar_chs, lje_chs


def load_tau_exo_and_1ki() -> tuple[dict[int, dict[int, str]], dict[int, dict[int, str]]]:
    exo: dict[int, dict[int, str]] = {}
    for c in range(1, 41):
        vs = parse_tau_polyglot_verses(f"tau/exodus_{c}.html")
        if vs:
            exo[c] = vs
    ki1: dict[int, dict[int, str]] = {}
    for c in range(1, 23):
        if c == 3:
            merged = dict(parse_tau_polyglot_verses("tau/reg3_3a.html"))
            merged.update(parse_tau_polyglot_verses("tau/reg3_3b.html"))
            if merged:
                ki1[3] = merged
        else:
            vs = parse_tau_polyglot_verses(f"tau/reg3_{c}.html")
            if vs:
                ki1[c] = vs
    return exo, ki1


def load_tau_sirach() -> dict[int, dict[int, str]]:
    out: dict[int, dict[int, str]] = {}
    for c in range(1, 52):
        p = HTTP_DIR / f"tau/sir_{c}.html"
        if not p.exists():
            continue
        raw = html_lib.unescape(p.read_text(encoding="utf-8", errors="replace"))
        parts = re.split(r"<span[^>]*font-size:70%[^>]*>\s*(\d+)\s*</span>", raw, flags=re.S | re.I)
        vs: dict[int, str] = {}
        for i in range(1, len(parts), 2):
            vn = int(parts[i])
            body = re.split(r"<hr|<script|</body", parts[i + 1], flags=re.I)[0]
            txt = clean_html_fragment(body)
            if txt and has_ethiopic(txt):
                vs[vn] = txt
        if vs:
            out[c] = vs
    return out


def load_tau_ps151() -> dict[int, str]:
    p = HTTP_DIR / "tau/ps151.html"
    if not p.exists():
        return {}
    raw = html_lib.unescape(p.read_text(encoding="utf-8", errors="replace"))
    body = re.split(r"Ludolf|Nr\.\s*Vers\.:", raw, flags=re.I)[-1]
    body = re.split(r"<hr|<script|</body", body, flags=re.I)[0]
    txt = clean_html_fragment(body).replace("151 ", "", 1)
    parts = re.split(r"(?:^|\s)(\d{1,2})\s+(?=[\u1200-\u137f])", txt)
    vs: dict[int, str] = {}
    for i in range(1, len(parts), 2):
        vn = int(parts[i])
        vtxt = clean_text(parts[i + 1])
        if 1 <= vn <= 10 and vtxt and has_ethiopic(vtxt):
            vs[vn] = vtxt
    return vs


def load_sinq_manasseh() -> tuple[dict[int, str], dict[int, str]]:
    gz_path = REPOS_DIR / "natinael96_sinq/sources/books/ጸሎት ነቢያት በግእዝ.json"
    am_path = REPOS_DIR / "natinael96_sinq/sources/books/ጸሎት ነቢያት በአማርኛ.json"
    gz_vs: dict[int, str] = {}
    am_vs: dict[int, str] = {}
    if gz_path.exists():
        ch = json.loads(gz_path.read_text(encoding="utf-8"))["chapters"][5]
        paras = [clean_text(b.get("text", "")) for b in ch.get("blocks", []) if b.get("type") == "paragraph" and clean_text(b.get("text", ""))]
        for idx, p in enumerate(paras[:14], 1):
            gz_vs[idx] = p
        if len(paras) >= 15:
            gz_vs[15] = clean_text(" ".join(paras[14:]))
    if am_path.exists():
        ch = json.loads(am_path.read_text(encoding="utf-8"))["chapters"][5]
        paras = [clean_text(b.get("text", "")) for b in ch.get("blocks", []) if b.get("type") == "paragraph" and clean_text(b.get("text", ""))]
        joined = clean_text(" ".join(paras))
        # Split on Amharic clause breaks ('።' / '፤') so Prayer of Manasseh fills all 1..15 verse slots cleanly
        clauses = [clean_text(s) for s in re.split(r"(?<=[።፤])\s+", joined) if clean_text(s)]
        if len(clauses) >= 15:
            am_vs = align_list_to_target_count(clauses, 15)
        else:
            am_vs = {idx: s for idx, s in enumerate(clauses, 1)}
    return gz_vs, am_vs


def load_sinq_tehmherte_hebuat() -> dict[int, dict[int, str]]:
    """Extract full Ge'ez Tehmherte Hebuat (from Seatat office_24) split cleanly across Ch 1..5."""
    st_path = REPOS_DIR / "natinael96_sinq/sources/books/መጽሐፈ ሰዓታት.json"
    if not st_path.exists():
        return {}
    st = json.loads(st_path.read_text(encoding="utf-8"))
    off24 = next((o for o in st.get("offices", []) if o.get("id") == "office_24"), None)
    if not off24:
        return {}
    raw_parts = [
        clean_text(it["text"].get("gez", ""))
        for it in off24.get("items", [])
        if isinstance(it.get("text"), dict) and clean_text(it["text"].get("gez", ""))
    ]
    if len(raw_parts) < 2:
        return {}
    # Second item contains the complete doctrinal hymn (~10.1 KB); prepend heading naturally into Ch 1
    body = f"{raw_parts[0]}። {raw_parts[1]}" if not raw_parts[1].startswith(raw_parts[0]) else raw_parts[1]
    # Split on canonical doctrinal anchors matching cpradmin Teach 1..5 structure
    anchors = [
        ("ዝንቱ ውእቱ ኢየሱስ ክርስቶስ", 2),
        ("እሙታን ተንሢኦ", 3),
        ("አአኵተከ ንጉሥ", 4),
        ("ያእምር እንከ ኖላዊ", 5),
    ]
    cuts = [0]
    for marker, _ in anchors:
        pos = body.find(marker, cuts[-1] + 50)
        if pos > 0:
            cuts.append(pos)
    if len(cuts) < 5:
        sents = [s.strip() for s in re.split(r"(?<=።)\s+", body) if s.strip()]
        out: dict[int, dict[int, str]] = {}
        for ch_i in range(1, 6):
            a = round((ch_i - 1) * len(sents) / 5)
            b = round(ch_i * len(sents) / 5)
            out[ch_i] = {vi: sv for vi, sv in enumerate(sents[a:b], 1)}
        return out
    cuts.append(len(body))
    out = {}
    for ch_i in range(1, 6):
        seg = body[cuts[ch_i - 1] : cuts[ch_i]].strip()
        sents = [s.strip() for s in re.split(r"(?<=።)\s+", seg) if s.strip()]
        out[ch_i] = {vi: sv for vi, sv in enumerate(sents, 1)} if sents else {1: seg}
    return out


def parse_ethiopic_clement_sections() -> dict[int, list[str]]:
    """Parse English Qalementos (Ethiopic Clement) PDF text partitioned for MYSHE chapters 1..7."""
    pdf_path = HTTP_DIR / "ia/ethiopic_clement.pdf"
    if not pdf_path.exists():
        return {}
    try:
        from pypdf import PdfReader
    except Exception:
        return {}
    reader = PdfReader(str(pdf_path))
    full_txt = "\n".join(p.extract_text() or "" for p in reader.pages)
    # Locate main book divisions matching cpradmin MysHE 1..7
    p2 = full_txt.find("This is the preparation that Peter revealed")
    p4 = full_txt.find("O My son Clement, just as you ask Me")
    p3 = full_txt.find("We shall first write the power and the miracles")
    p5 = full_txt.find("O My son Clement, hear what I tell you")
    if min(p2, p3, p4, p5) <= 0:
        return {}
    # Order of divisions: Part 1 (creation..history), Part 2 (mysteries to Peter..), Part 3 (power & miracles), etc.
    slices = {
        1: full_txt[:p2],
        2: full_txt[p2:p3],
        3: full_txt[p3:p4],
        4: full_txt[p4:p5],
        5: full_txt[p5:],
    }
    # Further extract final revelation / Church ordinances for chapters 6 & 7
    tail = slices[5]
    mid6 = tail.find("And concerning marriage")
    mid7 = tail.find("Until the revelation was shown to Saint Peter")
    if mid6 > 0 and mid7 > mid6:
        slices[5] = tail[:mid6]
        slices[6] = tail[mid6:mid7]
        slices[7] = tail[mid7:]
    out: dict[int, list[str]] = {}
    for ch_i, raw_s in slices.items():
        paras = [
            re.sub(r"\s+", " ", p).strip()
            for p in re.split(r"\n(?=[A-Z\"'])", raw_s)
            if len(re.sub(r"\s+", " ", p).strip()) > 35
        ]
        # Clean page headers like "Ethiopic Clement"
        cleaned = [p for p in paras if not p.startswith("Ethiopic Clement") and not p.startswith("(Translated from Amharic)")]
        if cleaned:
            out[ch_i] = cleaned
    return out


def align_am_chapters_with_anchors(
    am_chs: dict[int, dict[int, str]],
    gz_chs: dict[int, dict[int, str]],
    target_counts: dict[int, int],
    landmarks: list[tuple[int, int]] | None = None,
) -> tuple[dict[int, dict[int, str]], dict[int, list[int]]]:
    """Align AM chapters (e.g. 34 Kufale or 42 Henok) cleanly across all 50 or 108 Ethiopic chapters."""
    def ge_tokens(s: str) -> set[str]:
        return set(w[:3] for w in re.findall(r"[\u1200-\u137f]{3,}", s))

    am_flat: list[tuple[int, int, str]] = []
    am_ch_start: dict[int, int] = {}
    for ac in sorted(am_chs):
        am_ch_start[ac] = len(am_flat)
        for vn in sorted(am_chs[ac]):
            am_flat.append((ac, vn, am_chs[ac][vn]))

    all_t_chs = sorted(target_counts)
    n_am = len(am_flat)
    # Segment by monotonic landmarks [(am_ch, target_ch), ...]
    lm = sorted(set([(1, all_t_chs[0])] + (landmarks or [])))
    segments: list[tuple[int, int, int, int]] = []
    for idx, (am_c, t_c) in enumerate(lm):
        a_start = am_ch_start.get(am_c, 0)
        t_start_idx = all_t_chs.index(t_c)
        if idx + 1 < len(lm):
            next_am, next_t = lm[idx + 1]
            a_end = am_ch_start.get(next_am, n_am)
            t_end_idx = all_t_chs.index(next_t)
        else:
            a_end = n_am
            t_end_idx = len(all_t_chs)
        if a_end > a_start and t_end_idx > t_start_idx:
            segments.append((a_start, a_end, t_start_idx, t_end_idx))

    gz_toks = {c: ge_tokens(" ".join(gz_chs.get(c, {}).values())) for c in all_t_chs}
    out_am: dict[int, dict[int, str]] = {}
    ch_map: dict[int, list[int]] = {}
    for a_start, a_end, t_s, t_e in segments:
        seg_am = am_flat[a_start:a_end]
        seg_chs = all_t_chs[t_s:t_e]
        weights = [max(len(gz_chs.get(c, {})), target_counts[c], 1) for c in seg_chs]
        tot_w = sum(weights)
        cur = 0
        cum_w = 0
        ns = len(seg_am)
        for idx_c, tc in enumerate(seg_chs):
            cum_w += weights[idx_c]
            if idx_c == len(seg_chs) - 1:
                end = ns
            else:
                expected = round(ns * cum_w / tot_w)
                best_pos = expected
                best_score = -999.0
                prev_t = gz_toks.get(tc, set())
                next_t = gz_toks.get(seg_chs[idx_c + 1], set())
                lo = max(cur + 1, expected - 6)
                hi = min(ns - (len(seg_chs) - idx_c - 1), expected + 7)
                for cand in range(lo, max(lo + 1, hi)):
                    sc = (
                        len(ge_tokens(seg_am[cand - 1][2]) & prev_t)
                        + len(ge_tokens(seg_am[cand][2]) & next_t)
                        - 0.15 * abs(cand - expected)
                    )
                    if sc > best_score:
                        best_score = sc
                        best_pos = cand
                end = best_pos
            piece = seg_am[cur:end]
            cur = end
            k = max(len(gz_chs.get(tc, {})), target_counts[tc], 1)
            out_am[tc] = align_list_to_target_count([x[2] for x in piece], k)
            ch_map[tc] = sorted(set(x[0] for x in piece))
    return out_am, ch_map


def map_1enoch_1812_audio_urls() -> dict[int, tuple[str, str]]:
    """Map all 108 chapters of 1 Enoch to LibriVox bookofenoch_1812_librivox chapter tracks."""
    p = HTTP_DIR / "ia/bookofenoch_1812_librivox_files.json"
    if not p.exists():
        return {}
    fs = json.loads(p.read_text(encoding="utf-8")).get("result", [])
    names = {f.get("name", "") for f in fs}
    tracks = [
        (1, 11, "bookofenoch_02_charles_64kb.mp3"),
        (12, 19, "bookofenoch_03_charles_64kb.mp3"),
        (20, 25, "bookofenoch_04_charles_64kb.mp3"),
        (26, 36, "bookofenoch_05_charles_64kb.mp3"),
        (37, 44, "bookofenoch_06_charles_64kb.mp3"),
        (45, 59, "bookofenoch_07_charles_64kb.mp3"),
        (60, 64, "bookofenoch_08_charles_64kb.mp3"),
        (65, 71, "bookofenoch_09_charles_64kb.mp3"),
        (72, 75, "bookofenoch_10_charles_64kb.mp3"),
        (76, 82, "bookofenoch_11_charles_64kb.mp3"),
        (83, 88, "bookofenoch_12_charles_64kb.mp3"),
        (89, 89, "bookofenoch_13_charles_64kb.mp3"),
        (90, 90, "bookofenoch_14_charles_64kb.mp3"),
        (91, 97, "bookofenoch_15_charles_64kb.mp3"),
        (98, 105, "bookofenoch_16_charles_64kb.mp3"),
        (106, 108, "bookofenoch_17_charles_64kb.mp3"),
    ]
    out: dict[int, tuple[str, str]] = {}
    for s_ch, e_ch, fn in tracks:
        if fn not in names:
            alt = fn.replace("_64kb.mp3", ".mp3")
            fn = alt if alt in names else fn
        url = f"https://archive.org/download/bookofenoch_1812_librivox/{urllib.parse.quote(fn)}"
        lbl = f"1 Enoch Ch {s_ch}–{e_ch} (LibriVox)" if s_ch != e_ch else f"1 Enoch Ch {s_ch} (LibriVox)"
        for c in range(s_ch, e_ch + 1):
            out[c] = (url, lbl)
    return out


def map_baruch_and_manasseh_ia_urls() -> tuple[dict[int, str], str | None]:
    """Return LibriVox public-domain alternate MP3s for BAR/LJE and Prayer of Manasseh."""
    bar_map: dict[int, str] = {}
    bp = HTTP_DIR / "ia/baruch_drv_0806_librivox_files.json"
    if bp.exists():
        names = {f.get("name", "") for f in json.loads(bp.read_text(encoding="utf-8")).get("result", [])}
        p1 = "baruch_01-03_drb_64kb.mp3" if "baruch_01-03_drb_64kb.mp3" in names else "baruch_01-03_drb.mp3"
        p2 = "baruch_04-06_drb_64kb.mp3" if "baruch_04-06_drb_64kb.mp3" in names else "baruch_04-06_drb.mp3"
        for c in (1, 2, 3):
            bar_map[c] = f"https://archive.org/download/baruch_drv_0806_librivox/{urllib.parse.quote(p1)}"
        for c in (4, 5, 6):
            bar_map[c] = f"https://archive.org/download/baruch_drv_0806_librivox/{urllib.parse.quote(p2)}"
    man_url: str | None = None
    mp = HTTP_DIR / "ia/prayer_manasseh_ss_librivox_files.json"
    if mp.exists():
        names = {f.get("name", "") for f in json.loads(mp.read_text(encoding="utf-8")).get("result", [])}
        mf = "prayerofmanasseh_01_kjv_64kb.mp3" if "prayerofmanasseh_01_kjv_64kb.mp3" in names else "prayerofmanasseh_01_kjv.mp3"
        if mf in names:
            man_url = f"https://archive.org/download/prayer_manasseh_ss_librivox/{urllib.parse.quote(mf)}"
    return bar_map, man_url


def map_1clement_audio_urls() -> list[tuple[int, int, str, str]]:
    p = HTTP_DIR / "ia/1clement_2610_files.json"
    if not p.exists():
        return []
    fs = json.loads(p.read_text(encoding="utf-8")).get("result", [])
    ranges = [
        ("02_clement.mp3", 1, 9),
        ("03_clement.mp3", 10, 19),
        ("04_clement.mp3", 20, 29),
        ("05_clement.mp3", 30, 39),
        ("06_clement.mp3", 40, 49),
        ("07_clement.mp3", 50, 59),
        ("08_clement.mp3", 60, 65),
    ]
    out: list[tuple[int, int, str, str]] = []
    names = {f.get("name", ""): f for f in fs}
    for suffix, s_ch, e_ch in ranges:
        match = next((n for n in names if n.endswith(suffix)), None)
        if match:
            url = f"https://archive.org/download/thefirstepistleofclementtothecorinthian_2610_librivox/{urllib.parse.quote(match)}"
            out.append((s_ch, e_ch, url, f"1 Clement Ch {s_ch}–{e_ch} (LibriVox)"))
    return out


def parse_yonatannnn_timestamps() -> dict[str, dict[str, int]]:
    dart_txt = (REPOS_DIR / "yonatannnn_psalms/lib/services/psalm_audio_timestamps.dart").read_text(encoding="utf-8")
    pairs = [(int(ch), ts) for ch, ts in re.findall(r"(\d+):\s*'([^']+)'", dart_txt)]
    starts: list[tuple[int, int]] = []
    for ch, ts in sorted(pairs):
        parts = [int(p) for p in ts.split(":")]
        sec = parts[0] * 60 + parts[1] if len(parts) == 2 else parts[0] * 3600 + parts[1] * 60 + parts[2]
        starts.append((ch, sec))
    out: dict[str, dict[str, int]] = {}
    for idx, (ch, start_sec) in enumerate(starts):
        span: dict[str, int] = {"start": start_sec}
        if idx + 1 < len(starts):
            span["end"] = starts[idx + 1][1]
        out[str(ch)] = span
    return out


# ---------------------------------------------------------------------------
# Verse Alignment (including merged?: number[] spans like Gen 7:2-3)
# ---------------------------------------------------------------------------


def align_chapter_verses(
    en_vs: dict[int, str],
    am_vs: dict[int, str],
    gz_vs: dict[int, str],
    tr_vs: dict[int, str],
) -> list[dict]:
    all_nums = sorted(set(en_vs) | set(am_vs) | set(gz_vs))
    if not all_nums:
        return []

    max_v = max(all_nums)
    am_max = max(am_vs) if am_vs else 0
    en_max = max(en_vs) if en_vs else 0

    rows: list[dict] = []
    i = 0
    while i < len(all_nums):
        v = all_nums[i]
        # Detect Amharic merged verse span where consecutive verse(s) v..k-1 are absent in am_vs,
        # am_vs[k] holds the combined verse text, and en_vs/gz_vs contain the individual verses.
        if (
            am_vs
            and v not in am_vs
            and v < am_max
            and (v in en_vs or v in gz_vs)
        ):
            span = [v]
            j = i + 1
            while j < len(all_nums) and all_nums[j] == span[-1] + 1 and all_nums[j] not in am_vs and len(span) < 4:
                span.append(all_nums[j])
                j += 1
            if j < len(all_nums) and all_nums[j] == span[-1] + 1 and all_nums[j] in am_vs:
                span.append(all_nums[j])
                en_combined = clean_text(" ".join(en_vs[n] for n in span if n in en_vs))
                gz_combined = clean_text(" ".join(gz_vs[n] for n in span if n in gz_vs))
                tr_combined = clean_text(" ".join(tr_vs[n] for n in span if n in tr_vs))
                row: dict = {
                    "key": f"{span[0]}-{span[-1]}",
                    "order": span[0],
                    "merged": span,
                }
                if en_combined:
                    row["en"] = en_combined
                row["am"] = am_vs[span[-1]]
                if gz_combined:
                    row["gez"] = gz_combined
                if tr_combined:
                    row["translit"] = tr_combined
                rows.append(row)
                i = j + 1
                continue

        # Also handle English poetic/BSB merged gaps (e.g. if BSB omits v after v-1 inside chapter)
        if en_vs and v not in en_vs and v < en_max and (v in am_vs or v in gz_vs):
            pass

        row = {"key": str(v), "order": v}
        if v in en_vs and en_vs[v]:
            row["en"] = en_vs[v]
        if v in am_vs and am_vs[v]:
            row["am"] = am_vs[v]
        if v in gz_vs and gz_vs[v]:
            row["gez"] = gz_vs[v]
        if v in tr_vs and tr_vs[v]:
            row["translit"] = tr_vs[v]
        if any(k in row for k in ("en", "am", "gez")):
            rows.append(row)
        i += 1
    return rows


# ---------------------------------------------------------------------------
# EOTC Audio Index Parsers
# ---------------------------------------------------------------------------


# Upstream EOTC links confirmed returning HTTP 404 on live audit (2026-11-30)
DEAD_EOTC_URLS = {
    "https://www.ethiopianorthodox.org/amharic/holybooks/haimanoteabew.html",
    "https://www.ethiopianorthodox.org/churchmusic/mezmuretewhedo/number1/08qalsegalebese.wma",
    "https://www.ethiopianorthodox.org/churchmusic/seatat/01aatebtogeneu.wma",
    "https://www.ethiopianorthodox.org/churchmusic/zema%20timehert%20bet/Misbak/keamet%20eske%20amet/08%20-%20zemiazia/5%20-%203%20zenegh.mp3",
    "https://www.ethiopianorthodox.org/churchmusic/zema%20timehert%20bet/Misbak/keamet%20eske%20amet/08%20-%20zemiazia/6%20-%203%20zekidase.mp3",
    "https://www.ethiopianorthodox.org/churchmusic/zema%20timehert%20bet/Misbak/keamet%20eske%20amet/08%20-%20zemiazia/7%20-%204%20zenegh.mp3",
    "https://www.ethiopianorthodox.org/churchmusic/zema%20timehert%20bet/Misbak/keamet%20eske%20amet/08%20-%20zemiazia/8%20-%204%20zekidase.mp3",
    "https://www.ethiopianorthodox.org/churchmusic/zema%20timehert%20bet/Misbak/keamet%20eske%20amet/08%20-%20zemiazia/9%20-%205%20zenegh.mp3",
    "https://www.ethiopianorthodox.org/churchmusic/zema%20timehert%20bet/Misbak/keamet%20eske%20amet/09%20-%20zeginbot/6%20-%203%20zekidase.mp3",
    "https://www.ethiopianorthodox.org/churchmusic/zema%20timehert%20bet/Misbak/keamet%20eske%20amet/09%20-%20zeginbot/7%20-%204%20zenegh.mp3",
    "https://www.ethiopianorthodox.org/churchmusic/zema%20timehert%20bet/Misbak/keamet%20eske%20amet/09%20-%20zeginbot/8%20%20-%204%20zekidase.mp3",
    "https://www.ethiopianorthodox.org/churchmusic/zema%20timehert%20bet/Misbak/keamet%20eske%20amet/09%20-%20zeginbot/9%20-%205%20zenegh.mp3",
    "https://www.ethiopianorthodox.org/churchmusic/zema%20timehert%20bet/Misbak/keamet%20eske%20amet/09%20-%20zeginbot/50%20-24%20zekidase.mp3",
}


def beautify_eotc_link_label(raw_label: str, url: str) -> str:
    """Turn raw EOTC archive filenames/slugs into clean readable titles without changing meaning."""
    s = html_lib.unescape(unicodedata.normalize("NFC", str(raw_label or ""))).strip()
    if not s:
        s = Path(urllib.parse.unquote(url)).stem
    # Keep text already containing spaces & mixed case (except noisy lowercase slugs)
    has_raw_prefix = bool(re.match(r"^\d{1,2}[a-z]", s))
    if " " in s and not has_raw_prefix and s.lower() != s:
        return s
    tokens = s.replace("_", " ").replace("-", " ")
    tokens = re.sub(r"^(\d{1,2})\s*([a-zA-Z])", r"\1 · \2", tokens)
    tokens = re.sub(r"(?<=[a-z])(?=[A-Z])", " ", tokens)
    # Split concatenated lowercase English/EOTC church words cleanly
    for word in (
        "theanaphora", "anaphora", "ofstmary", "oftheapostles", "ofourlord", "ourlord",
        "liturgy", "goodfriday", "holyweek", "kidasse", "kidase", "wetsebiho",
        "alphanaomega", "wengel", "readings", "service", "songs", "part",
    ):
        tokens = re.sub(word, f" {word} ", tokens, flags=re.I)
    tokens = re.sub(r"\s+", " ", tokens).strip()
    repls = [
        (r"\btheanaphora\b", "The Anaphora"),
        (r"\bofstmary\b", "of St. Mary"),
        (r"\boftheapostles\b", "of the Apostles"),
        (r"\bofourlord\b", "of Our Lord"),
        (r"\bourlord\b", "Our Lord"),
        (r"\bgoodfridayservice\b", "Good Friday Service"),
        (r"\bholyweekreadings\b", "Holy Week Readings"),
        (r"\bholyweeksongs\b", "Holy Week Songs"),
        (r"\bliturgy50s\b", "Liturgy Recording"),
        (r"\bgenakidasse\b", "Gena Qiddase"),
        (r"\bmisakayeliturgy\b|\bmiskayeliturgy\b", "Miskaye Liturgy"),
        (r"\b3oclock\b", "3 O'Clock"),
    ]
    for pat, rep in repls:
        tokens = re.sub(pat, rep, tokens, flags=re.I)
    tokens = re.sub(r"\s+", " ", tokens).strip()
    return " ".join(
        w if (w.isdigit() or w == "·" or "." in w or any("\u1200" <= c <= "\u137f" for c in w))
        else w[0].upper() + w[1:]
        for w in tokens.split(" ")
        if w
    )


def clean_wudase_english_ocr(text: str) -> str:
    """Fix well-known Budge PDF OCR typos in Weddase Maryam English translations."""
    if not text:
        return text
    s = text
    s = s.replace("FOR THE SIX DAY (SATURDAY)", "for the Sixth Day (Saturday)")
    s = s.replace("was orn", "was born")
    s = s.replace("or Redeemer", "our Redeemer")
    s = s.replace("(or, alvation)", "(or, salvation)")
    s = s.replace("rquireth", "requireth")
    s = s.replace("CHRIST, the Kind", "CHRIST, the King")
    s = re.sub(r"\b(the|with\s+Thine|of\s+the)\s+angles\b", r"\1 angels", s)
    s = re.sub(r"\b(John\s+i\.|Romans\s+v\.|Exodus\s+iii\.)(\d+)\b", r"\1 \2", s)
    s = s.replace(
        "because of Thy love for man Thou hast come into the world, because of Thy love for man Thou hast come into the world.",
        "because of Thy love for man Thou hast come into the world.",
    )
    s = re.sub(r"\[Rubric\]\.\s*", "[Rubric] ", s)
    return s


def parse_eotc_page_links(rel_path: str, page_url: str) -> list[dict]:
    html = (HTTP_DIR / rel_path).read_text(encoding="utf-8", errors="replace")
    out: list[dict] = []
    seen = set()
    for href, inner in re.findall(r'<a[^>]+href="([^"]+\.(?:mp3|wma|pdf))"[^>]*>(.*?)</a>', html, re.I | re.S):
        url = encode_remote_url(page_url, href)
        if url in seen or url in DEAD_EOTC_URLS:
            continue
        seen.add(url)
        ext = url.rsplit(".", 1)[-1].lower()
        raw_lbl = clean_html_fragment(inner) or Path(urllib.parse.unquote(href)).stem
        lbl = beautify_eotc_link_label(raw_lbl, url)
        item: dict = {"label": lbl, "url": url, "format": ext}
        if ext == "wma":
            item["needsTranscode"] = True
        out.append(item)
    return out


def parse_misbak_audio_map() -> dict[tuple[int, int], dict]:
    links = parse_eotc_page_links(
        "eotc/annualmisbak.html",
        "https://www.ethiopianorthodox.org/amharic/yeqolotbet/annualmisbak.html",
    )
    by_day: dict[tuple[int, int], dict] = {}
    monthly_fallback: dict[int, dict] = {}
    for item in links:
        ext = item["format"]
        if ext not in ("mp3", "wma"):
            continue
        unq = urllib.parse.unquote(item["url"]).lower()
        fname = unq.rsplit("/", 1)[-1]
        mnum = None
        for m_idx, tokens in MISBAK_URL_ABBREVS:
            if any(tok in unq for tok in tokens):
                mnum = m_idx
                break
        if mnum is None:
            continue
        if "complete.mp3" in fname or "misbak.mp3" in fname:
            monthly_fallback.setdefault(mnum, item)
            continue
        day = None
        if mnum == 13:
            pm = re.search(r"^0?([1-6])\D", fname)
            if pm:
                day = int(pm.group(1))
        else:
            dm = re.search(
                r"(?:mesk\w*|tik\w*|hid\w*|tah\w*|tir\w*|yek\w*|meg\w*|miy\w*|gin\w*|sen\w*|ham\w*|neh\w*)\s*0?(\d{1,2})\b",
                fname,
            )
            if not dm:
                dm = re.search(r"^(?:\d+\s*[-.\s]\s*)?0?(\d{1,2})\s*(?:zenegeh|zenegh|zekidase|[.\s]|$)", fname)
            if not dm and "/daily/" in unq:
                dm = re.search(r"^0?(\d{1,2})\b", fname)
            if not dm and ext == "wma":
                dm = re.search(r"^0?(\d{1,2})[a-z\s._-]", fname)
            if dm:
                day = int(dm.group(1))
        if day is not None and 1 <= day <= 30:
            prev = by_day.get((mnum, day))
            if prev is None or (prev.get("format") == "wma" and ext == "mp3"):
                by_day[(mnum, day)] = item
    for mnum, item in monthly_fallback.items():
        max_d = 6 if mnum == 13 else 30
        for d in range(1, max_d + 1):
            by_day.setdefault((mnum, d), item)
    return by_day


def load_ia_mp3_list(rel_json: str, base_url: str) -> list[str]:
    fs = json.loads((HTTP_DIR / rel_json).read_text(encoding="utf-8")).get("result", [])
    mp3s = sorted(
        f["name"]
        for f in fs
        if f.get("name", "").lower().endswith(".mp3")
        and not f["name"].endswith("_128kb.mp3")
        and not f["name"].endswith("_vbr.mp3")
    )
    return [f"{base_url}/{urllib.parse.quote(name)}" for name in mp3s]


# ---------------------------------------------------------------------------
# Liturgy Compilers
# ---------------------------------------------------------------------------


def build_psalm_am_to_canonical_map() -> dict[int, list[int]]:
    """Map Septuagint/EOTC Amharic Psalm numbering -> canonical Protestant Psalm numbers (1..150)."""
    am_to_can: dict[int, list[int]] = {}
    for c in range(1, 151):
        if c <= 8:
            am_l = c
        elif c <= 10:
            am_l = 9
        elif c <= 113:
            am_l = c - 1
        elif c <= 115:
            am_l = c - 1
        elif c == 116:
            am_l = 115
        elif c <= 146:
            am_l = c - 1
        elif c == 147:
            am_l = 146
        else:
            am_l = c
        am_to_can.setdefault(am_l, []).append(c)
    am_to_can.setdefault(114, []).extend([116])
    am_to_can.setdefault(147, []).extend([147])
    return am_to_can


def resolve_misbak_verses(
    lines: list[str],
    psalm_ref: str,
    am_to_can: dict[int, list[int]],
    kef_gz: dict[int, dict[int, str]],
    kef_am: dict[int, dict[int, str]],
    kef_en: dict[int, dict[int, str]],
    bsb_psa: dict[int, dict[int, str]],
) -> tuple[str, str, str]:
    """Resolve Misbak Ge'ez lines + ref into exact matching Amharic & English Psalm verse(s) + normalized ref."""
    if not lines or not kef_gz or not kef_am:
        return "", "", psalm_ref

    def gz_words(s: str) -> set[str]:
        return {w for w in re.findall(r"[\u1200-\u137f]{3,}", s)}

    query_all = " ".join(lines)
    q_words = gz_words(query_all)
    ap = v1 = v2 = None
    m_ascii = re.match(r"Ps\s+(\d+):(\d+)(?:-(\d+))?", psalm_ref)
    if m_ascii:
        ap, v1 = int(m_ascii.group(1)), int(m_ascii.group(2))
        v2 = int(m_ascii.group(3)) if m_ascii.group(3) else None
    else:
        gnums = [parse_geez_num(g) for g in re.findall(r"[፩-፼]+", psalm_ref) if parse_geez_num(g) > 0]
        if len(gnums) >= 2:
            ap, v1 = gnums[0], gnums[1]
            if len(gnums) >= 3 and gnums[2] >= v1:
                v2 = gnums[2]

    candidates: list[tuple[int, int]] = []
    if ap is not None and v1 is not None:
        for cp in am_to_can.get(ap, []):
            candidates.append((cp, v1))
        if ap == 9 and v1 > 21:
            candidates.append((10, v1 - 21))
        if ap == 113 and v1 > 8:
            candidates.append((115, v1 - 8))
        candidates.append((ap, v1))

    best_score = -1
    best_pair: tuple[int, int] | None = None
    for cp, cv in candidates:
        gt = kef_gz.get(cp, {}).get(cv, "")
        if not gt:
            continue
        sc = len(q_words & gz_words(gt))
        # Bonus for matching first word stem
        if sc > best_score:
            best_score = sc
            best_pair = (cp, cv)

    # Full-psalter rescue search if upstream psalmRef citation was off (e.g. Tir 19 & Hamle 24)
    if best_score < 2:
        for cp, pmap in kef_gz.items():
            for cv, gt in pmap.items():
                sc = len(q_words & gz_words(gt))
                if sc > best_score:
                    best_score = sc
                    best_pair = (cp, cv)

    if best_pair is None or best_score <= 0:
        fallback_pair = {
            (77, 68): (78, 68),
            (67, 35): (68, 35),
            (102, 29): (102, 27),
            (142, 9): (143, 9),
            (93, 6): (93, 4),
        }.get((ap or 0, v1 or 0))
        if not fallback_pair:
            return "", "", psalm_ref
        cp, cv = fallback_pair
        end_v = cv
    else:
        cp, cv = best_pair
        end_v = v2 if (v2 and v2 >= cv and v2 <= cv + 2) else cv
        # Check if Misbak lines spill into the very next verse (common for 3-line Misbaks)
        if end_v == cv and (cv + 1) in kef_gz.get(cp, {}):
            first_v_len = max(len(clean_text(kef_gz[cp][cv])), 20)
            if len(query_all) > first_v_len * 1.45:
                next_w = gz_words(kef_gz[cp][cv + 1])
                tail_w = gz_words(lines[-1])
                if len(next_w & tail_w) >= 2:
                    end_v = cv + 1

    # If exact Ge'ez verse had no AM/EN due to Ge'ez verse-splitting, check known PSA split fallback
    split_fallback = {
        (78, 74): (78, 68, 68),
        (102, 29): (102, 27, 28),
        (142, 9): (142, 6, 7),
        (93, 6): (93, 4, 4),
    }
    if not kef_am.get(cp, {}).get(cv):
        if (cp, cv) in split_fallback:
            cp, cv, end_v = split_fallback[(cp, cv)]
        elif (ap or 0, v1 or 0) in {(77, 68): (78, 68), (67, 35): (68, 35)}:
            cp, cv = {(77, 68): (78, 68), (67, 35): (68, 35)}[(ap or 0, v1 or 0)]
            end_v = cv

    am_parts = [kef_am.get(cp, {}).get(vi, "") for vi in range(cv, end_v + 1)]
    am_text = clean_text(" ".join(x for x in am_parts if x))
    en_src = bsb_psa.get(cp) or kef_en.get(cp) or {}
    en_parts = [re.sub(r"\s*\{[^}]+\}", "", en_src.get(vi, "")).strip() for vi in range(cv, end_v + 1)]
    en_text = clean_text(" ".join(x for x in en_parts if x))
    norm_ref = psalm_ref or f"Ps {cp}:{cv}"
    if best_score >= 2 and not m_ascii:
        norm_ref = f"Ps {cp}:{cv}" if end_v == cv else f"Ps {cp}:{cv}-{end_v}"
    return am_text, en_text, norm_ref


def load_wudasemariam_english(js_id: str) -> str:
    """Extract clean English prayer section from public tecleet/wudasemariam data.js."""
    dj_path = REPOS_DIR / "tecleet_wudasemariam/data.js"
    if not dj_path.exists():
        return ""
    dj = dj_path.read_text(encoding="utf-8", errors="replace")
    m = re.search(rf'id:\s*["\']{re.escape(js_id)}["\'].*?english:\s*`([^`]+)`', dj, flags=re.S)
    if not m:
        return ""
    raw_html = m.group(1)
    paras = [clean_html_fragment(p) for p in re.findall(r"<p[^>]*>(.*?)</p>", raw_html, flags=re.S | re.I)]
    cleaned = [p for p in paras if p]
    return "\n\n".join(cleaned) if cleaned else clean_html_fragment(raw_html)


ARCHIVE_WUDASE_ZEMA = {
    "monday": "https://archive.org/download/4zemazehamus_20190724/1%20Zema%20Zesenuy.mp3",
    "tuesday": "https://archive.org/download/4zemazehamus_20190724/2%20Zema%20Zeselus.mp3",
    "wednesday": "https://archive.org/download/4zemazehamus_20190724/3%20Zema%20Zerebue.mp3",
    "thursday": "https://archive.org/download/4zemazehamus_20190724/4%20Zema%20Zehamus.mp3",
    "friday": "https://archive.org/download/4zemazehamus_20190724/5%20Zema%20Zearb.mp3",
    "saturday": "https://archive.org/download/4zemazehamus_20190724/6%20Zema%20ZeKedamit.mp3",
    "sunday": "https://archive.org/download/4zemazehamus_20190724/7%20Zema%20Zesenbet.mp3",
}


def build_liturgy(
    profile: str,
    bsb_psa: dict[int, dict[int, str]] | None = None,
    kef_en: dict[int, dict[int, str]] | None = None,
    kef_am: dict[int, dict[int, str]] | None = None,
    kef_gz: dict[int, dict[int, str]] | None = None,
) -> list[dict]:
    liturgy_dir = OUT_DIR / "liturgy"
    liturgy_dir.mkdir(parents=True, exist_ok=True)
    catalog: list[dict] = []

    is_full = profile == "full-nc"

    # 1. Wudase Maryam & Daily Prayer (tecleet/wudase-mariam + sinq/sources/wudase)
    pj = json.loads((REPOS_DIR / "tecleet_wudase-mariam/prayers.json").read_text(encoding="utf-8"))
    sinq_base = json.loads((REPOS_DIR / "natinael96_sinq/sources/wudase/base.json").read_text(encoding="utf-8"))
    sinq_by_id = {s["id"]: s for s in sinq_base.get("sections", [])}
    zema_links = (
        [
            x
            for x in parse_eotc_page_links(
                "eotc/wudasemarzema.html",
                "https://www.ethiopianorthodox.org/amharic/yeqolotbet/wudasemarzema.html",
            )
            if x["format"] in ("mp3", "wma")
        ]
        if is_full
        else []
    )
    wudase_en_overrides = {
        "daily": load_wudasemariam_english("tselote-haymanot"),
        "anqetse_birhan": load_wudasemariam_english("anketse_brhan"),
        "yiwedsewa_melaekt": load_wudasemariam_english("ywedswa_melaekt"),
    }
    wudase_keys = [
        "daily",
        "monday",
        "tuesday",
        "wednesday",
        "thursday",
        "friday",
        "saturday",
        "sunday",
        "anqetse_birhan",
        "yiwedsewa_melaekt",
        "melka_mariam",
        "melka_eyesus",
    ]
    sections: dict[str, dict] = {}
    for k in wudase_keys:
        src = pj.get(k, {})
        titles = src.get("title", {})
        content = src.get("content", {})
        ge = clean_escaped_prayer_text(content.get("ge", ""))
        am = clean_escaped_prayer_text(content.get("am", ""))
        en = clean_wudase_english_ocr(clean_escaped_prayer_text(content.get("en", "")))
        # Avoid short English placeholders on sections lacking English body translations
        if en and len(en) < 40 and en.upper() == en:
            en = ""
        if not en and wudase_en_overrides.get(k):
            en = wudase_en_overrides[k]
        # Avoid Amharic apology placeholder in tecleet melka_mariam / melka_eyesus
        if "ይቅርታ!" in am:
            am = ""
        # Enrich from Apache-2.0 sinq base.json if needed
        sinq_sec = sinq_by_id.get(k)
        if not am and sinq_sec and sinq_sec.get("am"):
            am = "\n\n".join(clean_text(x) for x in sinq_sec["am"] if clean_text(x))
        day_audio = (
            ARCHIVE_WUDASE_ZEMA[k]
            if (is_full and k in ARCHIVE_WUDASE_ZEMA)
            else "/audio/mezmur/Wudase mariyam (3).mp3"
            if k in ARCHIVE_WUDASE_ZEMA
            else "/audio/begena.mp3"
        )
        sec_obj: dict = {
            "id": k,
            "title": {
                "en": clean_wudase_english_ocr(clean_text(titles.get("en", k.replace("_", " ").title()))),
                "am": clean_text(titles.get("am", "")),
                "gez": clean_text(titles.get("ge", "")),
            },
            "content": {
                **({"gez": ge} if ge else {}),
                **({"am": am} if am else {}),
                **({"en": en} if en else {}),
            },
            "audioUrl": day_audio,
            "audioTier": "human",
        }
        if k in ("monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"):
            local_fallback = {
                "label": "Wudase Maryam Zema (Full Choir · Offline MP3)",
                "url": "/audio/mezmur/Wudase mariyam (3).mp3",
                "format": "mp3",
            }
            if zema_links:
                day_tokens = {
                    "monday": ("zesenuy", "monday"),
                    "tuesday": ("seselus", "zeselus", "tuesday"),
                    "wednesday": ("zerebu", "wednesday"),
                    "thursday": ("zehamus", "hamus", "thursday"),
                    "friday": ("zeareb", "friday"),
                    "saturday": ("zekedamit", "kedamit", "saturday"),
                    "sunday": ("zesenbetekirstian", "zeehud", "ehud", "sunday"),
                }[k]
                day_match = [z for z in zema_links if any(tok in z["url"].lower() for tok in day_tokens)]
                sec_obj["zemaLinks"] = [local_fallback, *day_match[:14]]
            else:
                sec_obj["zemaLinks"] = [local_fallback]
        sections[k] = sec_obj
    write_json(liturgy_dir / "wudase.json", {"sections": sections})
    catalog.append({
        "id": "wudase",
        "title": {"en": "Weddase Maryam & Daily Prayer", "am": "ውዳሴ ማርያም እና የዘወትር ጸሎት", "gez": "ውዳሴ ማርያም"},
        "path": "liturgy/wudase.json",
        "languages": {"en": True, "am": True, "gez": True},
        "hasAudio": True,
        "count": len(sections),
    })

    # 2. 366-day Misbak (Keflemariam + sinq Gitsawe fills + EOTC audio links)
    sinq_gitsawe_dir = REPOS_DIR / "natinael96_sinq/sources/gitsawe/months"
    sinq_misbak_by_day: dict[tuple[int, int], tuple[list[str], str]] = {}
    for m_idx, m_en, _m_am, _s_fn, g_fn in ETHIOPIAN_MONTHS:
        gd = json.loads((sinq_gitsawe_dir / g_fn).read_text(encoding="utf-8"))
        for idx, day in enumerate(gd.get("days", []), 1):
            svc = day.get("services", {}).get("ዘቅዳሴ") or day.get("services", {}).get("ዘነግህ") or {}
            msb = svc.get("ምስባክ")
            if msb and msb.get("verses"):
                lines = [clean_text(v) for v in msb["verses"] if clean_text(v)]
                ref = clean_text(f"{msb.get('book', '')} {msb.get('chapter_verse', '')}")
                if lines:
                    sinq_misbak_by_day[(m_idx, idx)] = (lines, ref)

    month_name_to_idx = {m_en: m_idx for m_idx, m_en, *_ in ETHIOPIAN_MONTHS}
    month_name_to_idx["Pagume"] = 13
    misbak_audio_map = parse_misbak_audio_map() if is_full else {}
    am_to_can = build_psalm_am_to_canonical_map()
    misbak_by_day_resolved: dict[tuple[int, int], dict] = {}
    misbak_days: list[dict] = []

    if is_full:
        raw_misbak = json.loads((REPOS_DIR / "Keflemariam_mezmure-dawit/data/misbak_daily_canonical.json").read_text(encoding="utf-8"))
        for item in raw_misbak:
            m_en = item["ethiopianMonth"]
            if m_en == "Pagume":
                m_en = "Pagumen"
            elif m_en == "Miyazia":
                m_en = "Miyazya"
            m_idx = month_name_to_idx[m_en]
            dnum = int(item["ethiopianDay"])
            lines = [clean_text(x) for x in item.get("primaryMisbakLines", []) if clean_text(x)]
            ps_cand = item.get("psalmCandidate")
            vs_cand = item.get("verseCandidate")
            psalm_ref = f"Ps {ps_cand}:{vs_cand}" if ps_cand and vs_cand else ""
            if not lines and (m_idx, dnum) in sinq_misbak_by_day:
                lines, psalm_ref = sinq_misbak_by_day[(m_idx, dnum)]
            am_text, en_text, norm_ref = resolve_misbak_verses(
                lines,
                psalm_ref,
                am_to_can,
                kef_gz or {},
                kef_am or {},
                kef_en or {},
                bsb_psa or {},
            )
            entry: dict = {
                "ethiopianMonth": m_en,
                "monthIndex": m_idx,
                "ethiopianDay": dnum,
                "hasEntry": bool(lines),
                "lines": lines,
                **({"am": am_text} if am_text else {}),
                **({"en": en_text} if en_text else {}),
                **({"psalmRef": norm_ref or psalm_ref} if (norm_ref or psalm_ref) else {}),
                **({"type": item.get("primaryMisbakType")} if item.get("primaryMisbakType") else {}),
            }
            aud = misbak_audio_map.get((m_idx, dnum))
            if aud:
                entry["audioUrl"] = aud["url"]
                entry["audioFormat"] = aud["format"]
                if aud.get("needsTranscode"):
                    entry["needsTranscode"] = True
            misbak_by_day_resolved[(m_idx, dnum)] = entry
            misbak_days.append(entry)
    else:
        for m_idx, m_en, _m_am, _s_fn, _g_fn in ETHIOPIAN_MONTHS:
            max_d = 6 if m_idx == 13 else 30
            for dnum in range(1, max_d + 1):
                lines, psalm_ref = sinq_misbak_by_day.get((m_idx, dnum), ([], ""))
                entry = {
                    "ethiopianMonth": m_en,
                    "monthIndex": m_idx,
                    "ethiopianDay": dnum,
                    "hasEntry": bool(lines),
                    "lines": lines,
                    **({"psalmRef": psalm_ref} if psalm_ref else {}),
                }
                misbak_by_day_resolved[(m_idx, dnum)] = entry
                misbak_days.append(entry)
    write_json(liturgy_dir / "misbak-366.json", {"days": misbak_days})
    catalog.append({
        "id": "misbak-366",
        "title": {"en": "366-Day Misbak", "am": "የዓመቱ ዕለታዊ ምስባክ", "gez": "ምስባክ ዘዓመት"},
        "path": "liturgy/misbak-366.json",
        "languages": {
            "en": any(bool(d.get("en")) for d in misbak_days),
            "am": any(bool(d.get("am")) for d in misbak_days),
            "gez": True,
        },
        "hasAudio": is_full,
        "count": len(misbak_days),
    })

    # 3. Gitsawe (13 Ethiopian months)
    gitsawe_dir = liturgy_dir / "gitsawe"
    gitsawe_total = 0
    for m_idx, m_en, m_am, _s_fn, g_fn in ETHIOPIAN_MONTHS:
        gd = json.loads((sinq_gitsawe_dir / g_fn).read_text(encoding="utf-8"))
        days_out: list[dict] = []
        for idx, day in enumerate(gd.get("days", []), 1):
            comm = clean_text(day.get("commemoration", ""))
            readings: dict[str, str] = {}
            gez_parts: list[str] = []
            for svc_name, svc_val in day.get("services", {}).items():
                if not isinstance(svc_val, dict):
                    continue
                svc_chunks: list[str] = []
                for k, v in svc_val.items():
                    if isinstance(v, dict):
                        ref = clean_text(f"{v.get('book', '')} {v.get('chapter_verse', '')}")
                        inc = clean_text(v.get("incipit", ""))
                        vs_list = [clean_text(x) for x in v.get("verses", []) if clean_text(x)]
                        piece = " — ".join(p for p in [ref, inc or " / ".join(vs_list)] if p)
                        if piece:
                            svc_chunks.append(f"{k}: {piece}")
                            gez_parts.extend(vs_list)
                    elif isinstance(v, list):
                        for item in v:
                            if isinstance(item, dict):
                                piece = clean_text(
                                    f"{item.get('reading_type', '')} {item.get('chapter_verse', '')} — {item.get('incipit', '')}"
                                )
                                if piece:
                                    svc_chunks.append(piece)
                    elif isinstance(v, str) and clean_text(v):
                        svc_chunks.append(f"{k}: {clean_text(v)}")
                if svc_chunks:
                    readings[svc_name] = " | ".join(svc_chunks)
            day_mis = misbak_by_day_resolved.get((m_idx, idx), {})
            en_parts: list[str] = []
            if day_mis.get("en"):
                ref_lbl = day_mis.get("psalmRef") or "Misbak"
                en_parts.append(f"Daily Misbak ({ref_lbl}): {day_mis['en']}")
            am_text = "\n".join(f"{k}: {v}" for k, v in readings.items()) or comm
            if day_mis.get("am"):
                am_text = f"{am_text}\nምስባክ (አማርኛ): {day_mis['am']}" if am_text else day_mis["am"]
            days_out.append({
                "ethiopianMonth": m_en,
                "monthIndex": m_idx,
                "ethiopianDay": idx,
                **({"commemoration": comm} if comm else {}),
                **({"readings": readings} if readings else {}),
                "am": am_text,
                **({"en": "\n\n".join(en_parts)} if en_parts else {}),
                **({"gez": "\n".join(gez_parts)} if gez_parts else {}),
                **({"audioUrl": day_mis["audioUrl"], "audioFormat": day_mis.get("audioFormat", "mp3")} if day_mis.get("audioUrl") else {}),
            })
        gitsawe_total += len(days_out)
        write_json(gitsawe_dir / f"{m_idx}.json", {"monthIndex": m_idx, "ethiopianMonth": m_en, "days": days_out})
    catalog.append({
        "id": "gitsawe",
        "title": {"en": "Gitsawe (Daily Lectionary)", "am": "መጽሐፈ ግጻዌ", "gez": "ግጻዌ"},
        "path": "liturgy/gitsawe/1.json",
        "languages": {"en": is_full, "am": True, "gez": True},
        "hasAudio": is_full,
        "count": gitsawe_total,
    })

    # 4. Senkessar (13 Ethiopian months, trilingual Ge'ez + Amharic + English)
    sinksar_dir = REPOS_DIR / "natinael96_sinq/sources/sinksar"
    sinksar_en_dir = REPOS_DIR / "natinael96_sinq/app/src/main/assets/content/sinksar"
    senk_out_dir = liturgy_dir / "senkessar"
    senk_total = 0
    for m_idx, m_en, _m_am, s_fn, _g_fn in ETHIOPIAN_MONTHS:
        sd = json.loads((sinksar_dir / s_fn).read_text(encoding="utf-8"))
        en_file = sinksar_en_dir / f"en-{m_idx}.json"
        en_by_day: dict[int, str] = {}
        if en_file.exists():
            en_raw = json.loads(en_file.read_text(encoding="utf-8"))
            for ed in en_raw.get("days", []):
                paras: list[str] = []
                hdr = clean_text(ed.get("header", ""))
                if hdr:
                    paras.append(hdr)
                for ent in ed.get("entries", []):
                    for p_obj in ent.get("paragraphs", []):
                        ptxt = clean_text(p_obj.get("text", ""))
                        if ptxt:
                            paras.append(ptxt)
                if paras:
                    en_by_day[int(ed["day"])] = "\n\n".join(paras)
        days_out = []
        for day in sd.get("days", []):
            dnum = int(day["day"])
            lines = day.get("lines", [])
            gez_text = "\n\n".join(clean_text(ln.get("geez", "")) for ln in lines if clean_text(ln.get("geez", "")))
            am_text = "\n\n".join(clean_text(ln.get("amharic", "")) for ln in lines if clean_text(ln.get("amharic", "")))
            en_text = en_by_day.get(dnum, "")
            # Fix upstream OCR header typo on Hidar 21 & strip trailing OCR glyph artifact
            if m_idx == 3 and dnum == 21 and gez_text:
                gez_text = re.sub(r"አመ፡፳ወ፬፡ለኅዳር", "አመ፡፳ወ፩፡ለኅዳር", gez_text, count=2)
                gez_text = re.sub(r"\s+ንኘ$", "", gez_text)
            days_out.append({
                "ethiopianMonth": m_en,
                "monthIndex": m_idx,
                "ethiopianDay": dnum,
                **({"am": am_text} if am_text else {}),
                **({"gez": gez_text} if gez_text else {}),
                **({"en": en_text} if en_text else {}),
            })
        senk_total += len(days_out)
        write_json(senk_out_dir / f"{m_idx}.json", {"monthIndex": m_idx, "ethiopianMonth": m_en, "days": days_out})
    catalog.append({
        "id": "senkessar",
        "title": {"en": "Senkessar (Synaxarium)", "am": "መጽሐፈ ስንክሳር", "gez": "መጽሐፈ ስንክሳር"},
        "path": "liturgy/senkessar/1.json",
        "languages": {"en": True, "am": True, "gez": True},
        "hasAudio": False,
        "count": senk_total,
    })

    # 5. Seatat (Horologium)
    seatat_raw = json.loads((REPOS_DIR / "natinael96_sinq/sources/books/መጽሐፈ ሰዓታት.json").read_text(encoding="utf-8"))
    horologium_audio = (
        [
            x
            for x in parse_eotc_page_links(
                "eotc/horologium.html",
                "https://www.ethiopianorthodox.org/churchmusic/horologium.html",
            )
            if x["format"] in ("mp3", "wma")
        ]
        if is_full
        else []
    )
    hours_out: list[dict] = []
    for office in seatat_raw.get("offices", []):
        oid = office.get("id") or f"office_{len(hours_out) + 1}"
        gz_lines: list[str] = []
        am_lines: list[str] = []
        for item in office.get("items", []):
            tx = item.get("text", {})
            if isinstance(tx, dict):
                g = clean_text(tx.get("gez", ""))
                a = clean_text(tx.get("amh", "") or tx.get("am", ""))
                if g:
                    gz_lines.append(g)
                if a:
                    am_lines.append(a)
        hour_obj: dict = {
            "id": oid,
            "title": {
                "en": clean_text(office.get("hour_en", "") or office.get("name", oid)),
                "am": clean_text(office.get("hour", "") or office.get("name", "")),
                "gez": clean_text(office.get("name", "")),
            },
            **({"am": "\n\n".join(am_lines)} if am_lines else {}),
            **({"gez": "\n\n".join(gz_lines)} if gz_lines else {}),
        }
        if len(hours_out) == 0 and horologium_audio:
            hour_obj["audioLinks"] = horologium_audio
        hours_out.append(hour_obj)
    write_json(liturgy_dir / "seatat.json", {"hours": hours_out})
    catalog.append({
        "id": "seatat",
        "title": {"en": "Metsihafe Seatat (Book of Hours)", "am": "መጽሐፈ ሰዓታት", "gez": "መጽሐፈ ሰዓታት"},
        "path": "liturgy/seatat.json",
        "languages": {"en": False, "am": True, "gez": True},
        "hasAudio": bool(horologium_audio),
        "count": len(hours_out),
    })

    # 6. 32 Melka'a prayers
    melkaa_dir = liturgy_dir / "melkaa"
    melkaa_index: list[dict] = []
    melkaa_files = sorted((REPOS_DIR / "natinael96_sinq/sources/books").glob("መልክአ *.json"))
    for mf in melkaa_files:
        md = json.loads(mf.read_text(encoding="utf-8"))
        mid = md["id"]
        titles = md.get("title", {})
        stanzas_out: list[dict] = []
        gz_all: list[str] = []
        am_all: list[str] = []
        order_idx = 1
        for sec in md.get("sections", []):
            raw_items = sec.get("stanzas") or sec.get("strophes") or []
            for st in raw_items:
                tx = st.get("text", {})
                g = clean_text(tx.get("gez", ""), keep_newlines=True) if isinstance(tx, dict) else ""
                a = clean_text(tx.get("amh", "") or tx.get("am", ""), keep_newlines=True) if isinstance(tx, dict) else ""
                if g:
                    gz_all.append(g)
                if a:
                    am_all.append(a)
                if g or a:
                    stanzas_out.append({
                        "order": order_idx,
                        **({"gez": g} if g else {}),
                        **({"am": a} if a else {}),
                    })
                    order_idx += 1
        entry_payload = {
            "id": mid,
            "title": {
                "en": clean_text(titles.get("en", mid)),
                "am": clean_text(titles.get("amh", "") or titles.get("gez", "")),
                "gez": clean_text(titles.get("gez", "")),
            },
            **({"gez": "\n\n".join(gz_all)} if gz_all else {}),
            **({"am": "\n\n".join(am_all)} if am_all else {}),
            "stanzas": stanzas_out,
        }
        write_json(melkaa_dir / f"{mid}.json", entry_payload)
        melkaa_index.append({
            "id": mid,
            "title": entry_payload["title"],
            "path": f"liturgy/melkaa/{mid}.json",
        })
    write_json(melkaa_dir / "index.json", {"entries": melkaa_index})
    catalog.append({
        "id": "melkaa",
        "title": {"en": "Melka'a Prayers (32 Saints)", "am": "መልክአ ቅዱሳን", "gez": "መልክአ ቅዱሳን"},
        "path": "liturgy/melkaa/index.json",
        "languages": {"en": False, "am": False, "gez": True},
        "hasAudio": False,
        "count": len(melkaa_index),
    })

    # 7. Companions (Qiddase, Gebre Hemamat, Arganon, Haymanote Abew)
    liturgy_links = (
        parse_eotc_page_links("eotc/liturgy.html", "https://www.ethiopianorthodox.org/churchmusic/liturgy.html")
        if is_full
        else []
    )
    passion_links = (
        parse_eotc_page_links("eotc/passionfriday.html", "https://www.ethiopianorthodox.org/churchmusic/passionfriday.html")
        if is_full
        else []
    )
    companions = [
        {
            "id": "qiddase",
            "title": {"en": "Ser'ate Qiddase (Divine Liturgy & 14 Anaphoras)", "am": "መጽሐፈ ቅዳሴ (፲፬ ቅዳሴያት)", "gez": "መጽሐፈ ቅዳሴ"},
            "description": "Official EOTC Qiddase liturgy PDFs and Anaphora chant recordings.",
            "pdfs": [
                {"label": "Ser'ate Qiddase (Ge'ez & Amharic PDF)", "url": "https://www.ethiopianorthodox.org/amharic/yezemametsheft/14%20kidasewoch/01%20sereat%20kidasse.pdf"},
                *[x for x in liturgy_links if x["format"] == "pdf"],
            ],
            "audio": [x for x in liturgy_links if x["format"] in ("mp3", "wma")],
        },
        {
            "id": "gebre_hemamat",
            "title": {"en": "Gebre Hemamat (Holy Week & Passion Friday)", "am": "ግብረ ሕማማት", "gez": "ግብረ ሕማማት"},
            "description": "Official EOTC Passion Friday chant recordings and Holy Week liturgy PDFs.",
            "pdfs": [x for x in passion_links if x["format"] == "pdf"],
            "audio": [x for x in passion_links if x["format"] in ("mp3", "wma")],
        },
        {
            "id": "arganon",
            "title": {"en": "Arganona Weddase (Harp of Praise)", "am": "መጽሐፈ አርጋኖን", "gez": "አርጋኖነ ውዳሴ"},
            "description": "Official EOTC Ge'ez and Amharic Arganon PDF edition.",
            "pdfs": [
                {"label": "Metsihafe Arganon (PDF)", "url": "https://www.ethiopianorthodox.org/amharic/holybooks/metsehafearganon.pdf"}
            ],
            "audio": [],
        },
        {
            "id": "haymanote_abew",
            "title": {"en": "Haymanote Abew (Faith of the Fathers)", "am": "ሃይማኖተ አበው", "gez": "ሃይማኖተ አበው"},
            "description": "Official EOTC Haymanote Abew Ge'ez and Amharic patristic PDF volumes.",
            "pdfs": [
                {"label": "Haymanote Abew Introduction (PDF)", "url": "https://www.ethiopianorthodox.org/amharic/holybooks/haimanote/01haimanoteabewuintroduction.pdf"},
                {"label": "Haymanote Abew Part 2 (PDF)", "url": "https://www.ethiopianorthodox.org/amharic/holybooks/haimanote/02haimanoteabewu.pdf"},
                {"label": "Haymanote Abew Page 100 (PDF)", "url": "https://www.ethiopianorthodox.org/amharic/holybooks/haimanote/03haimanoteabewupage100.pdf"},
                {"label": "Haymanote Abew Page 200 (PDF)", "url": "https://www.ethiopianorthodox.org/amharic/holybooks/haimanote/04haimanoteabewupage200.pdf"},
                {"label": "Haymanote Abew Page 300 (PDF)", "url": "https://www.ethiopianorthodox.org/amharic/holybooks/haimanote/05haimanoteabewupage%20300.pdf"},
                {"label": "Haymanote Abew Page 400 (PDF)", "url": "https://www.ethiopianorthodox.org/amharic/holybooks/haimanote/06haimanoteabewupage400.pdf"},
                {"label": "Haymanote Abew Page 500 (PDF)", "url": "https://www.ethiopianorthodox.org/amharic/holybooks/haimanote/07haimanoteabewupage500.pdf"},
                {"label": "Kidane Welde Haymanote Abew Intro (PDF)", "url": "https://www.ethiopianorthodox.org/amharic/holybooks/kidaneweldehaimanoteabewu/01%20haimanoteabewuintro.pdf"},
                {"label": "Kidane Welde Haymanote Abew Vol. 2 (PDF)", "url": "https://www.ethiopianorthodox.org/amharic/holybooks/kidaneweldehaimanoteabewu/02%20haimanoteabwu.pdf"},
                {"label": "Kidane Welde Haymanote Abew Vol. 3 (PDF)", "url": "https://www.ethiopianorthodox.org/amharic/holybooks/kidaneweldehaimanoteabewu/03%20haimanoteabwu.pdf"},
            ],
            "audio": [],
        },
    ]
    write_json(liturgy_dir / "companions.json", {"companions": companions})
    catalog.append({
        "id": "companions",
        "title": {"en": "Qiddase, Gebre Hemamat, Arganon & Haymanote Abew", "am": "ቅዳሴ፣ ግብረ ሕማማት፣ አርጋኖን እና ሃይማኖተ አበው", "gez": "መጻሕፍተ ቅዳሴ ወአርጋኖን"},
        "path": "liturgy/companions.json",
        "languages": {"en": False, "am": True, "gez": True},
        "hasAudio": is_full,
        "count": len(companions),
    })

    return catalog


# ---------------------------------------------------------------------------
# Crosswalks
# ---------------------------------------------------------------------------


def build_crosswalks(
    profile: str,
    enoch_ch_map: dict[int, list[int]] | None = None,
    jub_ch_map: dict[int, list[int]] | None = None,
) -> None:
    cw_dir = OUT_DIR / "crosswalks"
    cw_dir.mkdir(parents=True, exist_ok=True)
    is_full = profile == "full-nc"

    # 1. Psalms 1..151 crosswalk
    chapters = []
    for c in range(1, 152):
        if c <= 8:
            am_l, gz_l, notes = c, c, None
        elif c == 9:
            am_l, gz_l, notes = 9, 9, "AM & GEZ merge canonical 9-10 into 9"
        elif c == 10:
            am_l, gz_l, notes = 9, 9, "Merged with canonical 9 in AM & GEZ"
        elif c <= 22:
            am_l, gz_l, notes = c - 1, c - 1, None
        elif c == 23:
            am_l, gz_l, notes = 22, 22, "GEZ merges canonical 23-24 into 22"
        elif c == 24:
            am_l, gz_l, notes = 23, 22, "Merged with canonical 23 in GEZ"
        elif c <= 113:
            am_l, gz_l, notes = c - 1, c - 2, None
        elif c == 114:
            am_l, gz_l, notes = 113, 112, "GEZ merges canonical 114-115 into 112"
        elif c == 115:
            am_l, gz_l, notes = 114, 112, "Merged with canonical 114 in GEZ"
        elif c == 116:
            am_l, gz_l, notes = 115, 113, "LXX/Ge'ez tradition splits canonical 116"
        elif c <= 125:
            am_l, gz_l, notes = c - 1, c - 2, None
        elif c == 126:
            am_l, gz_l, notes = 125, 124, "GEZ merges canonical 126-127 into 124"
        elif c == 127:
            am_l, gz_l, notes = 126, 124, "Merged with canonical 126 in GEZ"
        elif c <= 146:
            am_l, gz_l, notes = c - 1, c - 2, None
        elif c == 147:
            am_l, gz_l, notes = 146, 144, "Canonical 147 corresponds to split chapters 146-147 (AM) / 144-145 (GEZ)"
        elif c <= 150:
            am_l, gz_l, notes = c, c - 2, None
        else:
            am_l, gz_l, notes = 151, 151, "Psalm 151 (PS2 ch 1)"
        row: dict = {"canonical": c, "enLocal": c, "amLocal": am_l, "gezLocal": gz_l}
        if notes:
            row["notes"] = notes
        chapters.append(row)

    ts_map = parse_yonatannnn_timestamps() if is_full else {}
    psalms_payload: dict = {
        "chapters": chapters,
        "merges": {
            "amharic": [[9, 10]],
            "geez": [[9, 10], [23, 24], [114, 115], [126, 127]],
        },
        "ps151": {
            "canonId": "PS2",
            "chapter": 1,
            "enAudioUrl": "https://ebible.org/eng-webbe/mp3/eng-webbe_056_Psalm151.mp3",
        },
        **({"yonatannnnTimestamps": ts_map} if ts_map else {}),
    }
    write_json(cw_dir / "psalms.json", psalms_payload)

    # 2. Enoch & Jubilees structural concordance
    enoch_jub = {
        "enoch": {
            "canonId": "1EN",
            "chaptersByLang": {"en": 108, "am": 108 if (is_full and enoch_ch_map) else (42 if is_full else 0), "gez": 108 if is_full else 0},
            "divergenceNote": "Amharic EOTC 1 Enoch (42 traditional chapters) aligned chapter-by-chapter across all 108 Ge'ez and R.H. Charles English chapters.",
            "ranges": [
                {"amStart": 1, "amEnd": 10, "gezStart": 1, "gezEnd": 36, "enStart": 1, "enEnd": 36, "label": "Book of the Watchers"},
                {"amStart": 11, "amEnd": 20, "gezStart": 37, "gezEnd": 71, "enStart": 37, "enEnd": 71, "label": "Book of Parables"},
                {"amStart": 21, "amEnd": 25, "gezStart": 72, "gezEnd": 82, "enStart": 72, "enEnd": 82, "label": "Astronomical Book"},
                {"amStart": 26, "amEnd": 31, "gezStart": 83, "gezEnd": 90, "enStart": 83, "enEnd": 90, "label": "Book of Dream Visions"},
                {"amStart": 32, "amEnd": 42, "gezStart": 91, "gezEnd": 108, "enStart": 91, "enEnd": 108, "label": "Epistle of Enoch"},
            ],
            **({"amChapterMap": {str(k): v for k, v in sorted(enoch_ch_map.items())}} if enoch_ch_map else {}),
        },
        "jubilees": {
            "canonId": "JUB",
            "chaptersByLang": {"en": 50, "am": 50 if (is_full and jub_ch_map) else (34 if is_full else 0), "gez": 50 if is_full else 0},
            "divergenceNote": "Amharic EOTC Kufale (34 traditional chapters) aligned chapter-by-chapter across all 50 Ge'ez and English chapters.",
            "ranges": [
                {"amStart": 1, "amEnd": 8, "gezStart": 1, "gezEnd": 10, "enStart": 1, "enEnd": 10, "label": "Creation through Noah"},
                {"amStart": 9, "amEnd": 17, "gezStart": 11, "gezEnd": 23, "enStart": 11, "enEnd": 23, "label": "Abraham"},
                {"amStart": 18, "amEnd": 26, "gezStart": 24, "gezEnd": 38, "enStart": 24, "enEnd": 38, "label": "Isaac & Jacob"},
                {"amStart": 27, "amEnd": 34, "gezStart": 39, "gezEnd": 50, "enStart": 39, "enEnd": 50, "label": "Joseph & Sinai Covenant"},
            ],
            **({"amChapterMap": {str(k): v for k, v in sorted(jub_ch_map.items())}} if jub_ch_map else {}),
        },
    }
    write_json(cw_dir / "enoch-jubilees.json", enoch_jub)


# ---------------------------------------------------------------------------
# Main Corpus Compiler
# ---------------------------------------------------------------------------


def build_all(profile: str) -> None:
    is_full = profile == "full-nc"
    if OUT_DIR.exists():
        shutil.rmtree(OUT_DIR)
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    registry = json.loads((PIPELINE_DIR / "canon-registry.json").read_text(encoding="utf-8"))
    reg_books = registry["books"]

    print(f"Loading cached sources for profile={profile}...")
    bsb_books = load_helloao_books("bsb_complete.json")
    webbe_books, webbe_mp3s = load_webbe_dc_books()
    meq_books = parse_meqabyan_epub()
    enoch_en = parse_enoch_html()
    jub_en = parse_jubilees_html()
    clem_en = parse_1clement_html()
    did_en = parse_didascalia_html()
    jub_audio_urls = load_ia_mp3_list("ia/book_jubilees_librivox_files.json", "https://archive.org/download/book_jubilees_2108_librivox")
    enoch_audio_1812 = map_1enoch_1812_audio_urls()
    enoch_audio_urls = load_ia_mp3_list("ia/bookofenoch_201912_files.json", "https://archive.org/download/bookofenoch_201912")
    bar_ia_urls, man_ia_url = map_baruch_and_manasseh_ia_urls()
    clement_audio_ranges = map_1clement_audio_urls()
    myshe_en_secs = parse_ethiopic_clement_sections() if is_full else {}

    if is_full:
        amh_books = load_helloao_books("amh_complete.json")
        sinq_gz_books = load_sinq_gez_books()
        cpr_books = load_cpradmin_books()
        kef_en, kef_am, kef_gz = load_keflemariam_psalms()
        db_ps151_am = load_dawitbaslyos_psalm151()
        tau_bar, tau_lje = load_tau_baruch_and_lje()
        tau_exo, tau_ki1 = load_tau_exo_and_1ki()
        tau_sir = load_tau_sirach()
        tau_ps151 = load_tau_ps151()
        man_gz, man_am = load_sinq_manasseh()
        teach_gz_full = load_sinq_tehmherte_hebuat()
        yonatan_ts = parse_yonatannnn_timestamps()
    else:
        amh_books = {}
        sinq_gz_books = {}
        cpr_books = {}
        kef_en, kef_am, kef_gz = {}, {}, {}
        db_ps151_am = {}
        tau_bar, tau_lje = {}, {}
        tau_exo, tau_ki1 = {}, {}
        tau_sir = {}
        tau_ps151 = {}
        man_gz, man_am = {}, {}
        teach_gz_full = {}
        yonatan_ts = {}

    enoch_am_map_meta: dict[int, list[int]] = {}
    jub_am_map_meta: dict[int, list[int]] = {}

    canons_map: dict[str, list[str]] = {"protestant-66": [], "narrow-81": [], "broad-81": []}
    manifest_books: list[dict] = []
    stats = {"books": 0, "chapters": 0, "verses": 0, "merged_rows": 0}

    for entry in reg_books:
        cid = entry["canonId"]
        is_p66 = "protestant-66" in entry["canons"]
        source_ids: list[str] = []

        # Collect English chapters { cnum: { vnum: str } }
        en_chs: dict[int, dict[int, str]] = {}
        if cid in bsb_books:
            en_chs = {c: dict(vs) for c, vs in bsb_books[cid].items()}
            source_ids.append("helloao-bsb")
        elif cid in webbe_books:
            en_chs = {c: dict(vs) for c, vs in webbe_books[cid].items()}
            source_ids.append("ebible-eng-webbe")
            # ESG colophon (WEBBE ESG 10 ends with colophon -> Ch 11 in EOTC 11-ch Esther)
            if cid == "ESG" and 10 in en_chs:
                col_txt = en_chs[10].get(14) or en_chs[10].get(13) or ""
                if "Ptolemy" in col_txt or "Cleopatra" in col_txt or len(en_chs[10]) >= 14:
                    en_chs[11] = {1: en_chs[10][max(en_chs[10])]}
        elif cid in meq_books:
            en_chs = meq_books[cid]
            source_ids.append("ia-meqabyan-cc0")
        elif cid == "1EN":
            en_chs = enoch_en
            source_ids.append("pseudepigrapha-enoch")
        elif cid == "JUB":
            en_chs = jub_en
            source_ids.append("pseudepigrapha-jubilees")
        elif cid == "TEG":
            # EOTC Tegsats 1..5 = Proverbs 25..29; Ch 6 = Proverbs 31:10-31
            pro_bsb = bsb_books.get("PRO", {})
            for offset, target_c in enumerate(range(25, 30), 1):
                if target_c in pro_bsb:
                    en_chs[offset] = dict(pro_bsb[target_c])
            ch31 = pro_bsb.get(31, {})
            if ch31:
                en_chs[6] = {idx: ch31[v] for idx, v in enumerate(range(10, 32), 1) if v in ch31}
            source_ids.append("helloao-bsb")
        elif cid == "1CLM":
            en_chs = clem_en
            source_ids.append("newadvent-1clement")
        elif cid == "DID":
            en_chs = did_en
            source_ids.append("ia-harden-1920-didascalia" if len(did_en) >= 43 else "ecw-didascalia")
        elif cid == "MYSHE" and myshe_en_secs:
            for sc, paras in myshe_en_secs.items():
                en_chs[sc] = {i: p for i, p in enumerate(paras, 1)}
            source_ids.append("ia-ethiopic-clement")
        elif is_full and entry.get("cpr") in cpr_books:
            en_chs = cpr_books[entry["cpr"]][2]
            if en_chs:
                source_ids.append("cpradmin-ethiopian-bible")

        if cid == "4BAR" and is_full and "4Bar" in cpr_books and cpr_books["4Bar"][2]:
            en_chs = {c: dict(vs) for c, vs in cpr_books["4Bar"][2].items()}
            source_ids.append("cpradmin-ethiopian-bible")

        # Collect Amharic chapters
        am_chs: dict[int, dict[int, str]] = {}
        if is_full:
            if cid == "PSA":
                am_chs = kef_am
                source_ids.append("keflemariam-mezmure-dawit")
            elif cid == "PS2":
                if db_ps151_am:
                    merged_am = dict(db_ps151_am)
                    # Unify AM v7 + v8 onto Septuagint verse 7 to match GZ & WEBBE 7-verse PS2
                    if 7 in merged_am and 8 in merged_am:
                        merged_am[7] = clean_text(f"{merged_am[7]} {merged_am.pop(8)}")
                    am_chs = {1: merged_am}
                    source_ids.append("dawitbaslyos-eotc")
            elif cid == "MAN":
                if man_am:
                    am_chs = {1: man_am}
                    source_ids.append("sinq-tslot-nebiyat")
            elif cid == "TEG":
                # EOTC Tegsats 1..5 = PRO 25..29; Ch 6 = Hena 30-admonition ch 6 (Prov 31:10-31)
                am_pro = amh_books.get("PRO", {})
                for offset, target_c in enumerate(range(25, 30), 1):
                    if target_c in am_pro:
                        am_chs[offset] = dict(am_pro[target_c])
                raw_teg = load_henaorth16_book(entry["hena"])
                if 6 in raw_teg:
                    am_chs[6] = raw_teg[6]
                elif 31 in am_pro:
                    am_chs[6] = {idx: am_pro[31][v] for idx, v in enumerate(range(10, 32), 1) if v in am_pro[31]}
                source_ids.append("henaorth16-80-weahadu")
            elif cid == "4BAR" and entry.get("hena"):
                raw_4bar_am = load_henaorth16_book(entry["hena"])
                # Map EOTC 5-ch Terefe Baruch cleanly across the 9 Ethiopic chapters
                m_am = {
                    1: [raw_4bar_am.get(1, {}).get(i, "") for i in range(1, 19)],
                    2: [raw_4bar_am.get(1, {}).get(i, "") for i in range(19, 30)],
                    3: [raw_4bar_am.get(1, {}).get(30, "")] + [raw_4bar_am.get(2, {}).get(i, "") for i in range(1, 16)],
                    4: [raw_4bar_am.get(2, {}).get(i, "") for i in range(16, 30)],
                    5: [raw_4bar_am.get(3, {}).get(i, "") for i in sorted(raw_4bar_am.get(3, {}))],
                    6: [raw_4bar_am.get(4, {}).get(i, "") for i in sorted(raw_4bar_am.get(4, {}))],
                    7: [raw_4bar_am.get(5, {}).get(i, "") for i in range(1, 25)],
                    8: [raw_4bar_am.get(5, {}).get(i, "") for i in range(25, 36)],
                    9: [raw_4bar_am.get(5, {}).get(i, "") for i in range(36, 63)],
                }
                for ch_k, lst in m_am.items():
                    vs = {i: t for i, t in enumerate([clean_text(x) for x in lst if clean_text(x)], 1)}
                    if vs:
                        am_chs[ch_k] = vs
                source_ids.append("henaorth16-80-weahadu")
            elif cid == "MYSHE":
                raw_clm = load_henaorth16_book("82-1_celement.json")
                # Partition Ethiopic Qalementos Amharic chapters cleanly onto MysHE 1..7
                c_groups = {
                    1: [1, 2, 3, 4, 5],
                    2: [6],
                    3: [7],
                    4: [8, 9],
                    5: [12],
                    6: [10],
                    7: [11],
                }
                for mc, src_list in c_groups.items():
                    combined_v = [raw_clm[sc][vn] for sc in src_list if sc in raw_clm for vn in sorted(raw_clm[sc])]
                    target_k = len(en_chs.get(mc, {})) or len(combined_v)
                    if combined_v:
                        am_chs[mc] = align_list_to_target_count(combined_v, target_k)
                source_ids.append("henaorth16-80-weahadu")
            elif cid == "2ES" and entry.get("hena"):
                raw_2es_am = load_henaorth16_book(entry["hena"])
                for src_c, dst_c in [(1, 3), (2, 4), (3, 5), (4, 6), (7, 8), (8, 9), (9, 10), (10, 11), (11, 12), (12, 13), (13, 14)]:
                    if src_c in raw_2es_am:
                        am_chs[dst_c] = raw_2es_am[src_c]
                ch7_am: dict[int, str] = {}
                if 5 in raw_2es_am:
                    ch7_am.update(raw_2es_am[5])
                if 6 in raw_2es_am:
                    for vn, vt in raw_2es_am[6].items():
                        ch7_am[69 + vn] = vt
                if ch7_am:
                    am_chs[7] = ch7_am
                source_ids.append("henaorth16-80-weahadu")
            elif cid == "DAN" and "DAN" in amh_books:
                am_chs = {c: dict(vs) for c, vs in amh_books["DAN"].items()}
                source_ids.append("helloao-amh-1962")
            elif cid == "JUB" and entry.get("hena") and "Jub" in cpr_books:
                raw_jub_am = load_henaorth16_book(entry["hena"])
                jub_landmarks = [(1, 1), (8, 7), (13, 16), (16, 22), (18, 24), (21, 30), (24, 34), (28, 40), (32, 45), (34, 49)]
                t_cnts = {c: max(len(cpr_books["Jub"][0].get(c, {})), len(en_chs.get(c, {})), 1) for c in range(1, 51)}
                am_chs, jub_am_map_meta = align_am_chapters_with_anchors(raw_jub_am, cpr_books["Jub"][0], t_cnts, jub_landmarks)
                source_ids.append("henaorth16-80-weahadu")
            elif cid == "1EN" and entry.get("hena") and "1En" in cpr_books:
                raw_en_am = load_henaorth16_book(entry["hena"])
                en_landmarks = [(1, 1), (11, 37), (21, 72), (25, 76), (28, 83), (33, 89), (35, 93), (41, 106), (42, 108)]
                t_cnts = {c: max(len(cpr_books["1En"][0].get(c, {})), len(en_chs.get(c, {})), 1) for c in range(1, 109)}
                am_chs, enoch_am_map_meta = align_am_chapters_with_anchors(raw_en_am, cpr_books["1En"][0], t_cnts, en_landmarks)
                source_ids.append("henaorth16-80-weahadu")
            elif is_p66 and cid in amh_books:
                am_chs = {c: dict(vs) for c, vs in amh_books[cid].items()}
                source_ids.append("helloao-amh-1962")
            elif entry.get("hena"):
                am_chs = load_henaorth16_book(entry["hena"])
                source_ids.append("henaorth16-80-weahadu")

        # Align Harden English paragraphs directly to AM verse count in DID (all 43 Ethiopic chapters)
        if cid == "DID" and is_full and am_chs and len(en_chs) >= 43:
            aligned_did_en: dict[int, dict[int, str]] = {}
            for dc in sorted(am_chs):
                if dc in en_chs:
                    raw_p = [en_chs[dc][vn] for vn in sorted(en_chs[dc])]
                    aligned_did_en[dc] = align_list_to_target_count(raw_p, len(am_chs[dc]))
            if aligned_did_en:
                en_chs = aligned_did_en

        # Collect Ge'ez + transliteration chapters
        gz_chs: dict[int, dict[int, str]] = {}
        tr_chs: dict[int, dict[int, str]] = {}
        if is_full:
            cpr_spec = entry.get("cpr")
            if cid == "PSA":
                gz_chs = kef_gz
                if "Ps" in cpr_books:
                    tr_chs = {c: t for c, t in cpr_books["Ps"][1].items() if c <= 150}
                if "keflemariam-mezmure-dawit" not in source_ids:
                    source_ids.append("keflemariam-mezmure-dawit")
            elif cid == "PS2":
                if tau_ps151:
                    gz_chs = {1: tau_ps151}
                    source_ids.append("tau-biblia-aethiopica")
                elif "Ps" in cpr_books and 151 in cpr_books["Ps"][0]:
                    gz_chs = {1: cpr_books["Ps"][0][151]}
                if "Ps" in cpr_books and 151 in cpr_books["Ps"][1]:
                    tr_chs = {1: cpr_books["Ps"][1][151]}
                    if "cpradmin-ethiopian-bible" not in source_ids:
                        source_ids.append("cpradmin-ethiopian-bible")
            elif cid == "MAN":
                if man_gz:
                    gz_chs = {1: man_gz}
                    if "sinq-tslot-nebiyat" not in source_ids:
                        source_ids.append("sinq-tslot-nebiyat")
            elif cid == "BAR":
                if tau_bar:
                    gz_chs = tau_bar
                    source_ids.append("tau-biblia-aethiopica")
            elif cid == "LJE":
                if tau_lje:
                    gz_chs = tau_lje
                    source_ids.append("tau-biblia-aethiopica")
            elif cid == "PRO" and "PRO" in sinq_gz_books:
                # Remap Septuagint sinq PRO 24..31 -> canonical Hebrew chapter/verse positions
                p_gz = sinq_gz_books["PRO"]
                gz_chs = {c: dict(p_gz[c]) for c in range(1, 24) if c in p_gz}
                # Ch 24: 1..22 from p_gz[24], 23..34 from p_gz[25][12..24]
                ch24 = {v: p_gz[24][v] for v in range(1, 23) if v in p_gz.get(24, {})}
                for offset, sv in enumerate(range(12, 25), 23):
                    if sv in p_gz.get(25, {}):
                        ch24[offset] = p_gz[25][sv]
                if ch24:
                    gz_chs[24] = ch24
                if 27 in p_gz:
                    gz_chs[25] = dict(p_gz[27])
                if 28 in p_gz:
                    gz_chs[26] = dict(p_gz[28])
                if 29 in p_gz:
                    gz_chs[27] = dict(p_gz[29])
                if 30 in p_gz:
                    gz_chs[28] = dict(p_gz[30])
                if 31 in p_gz:
                    ch29 = {v: p_gz[31][v] for v in range(1, 27) if v in p_gz[31]}
                    if 25 in ch29 and len(am_chs.get(29, {})) >= 27:
                        pass
                    gz_chs[29] = ch29
                # Ch 30: p_gz[24][27..29] -> 1..3; p_gz[25][1..11] -> 4..14; p_gz[26][1..19] -> 15..33
                ch30: dict[int, str] = {}
                for dst_v, sv in [(1, 27), (2, 28), (3, 29)]:
                    if sv in p_gz.get(24, {}):
                        ch30[dst_v] = p_gz[24][sv]
                for dst_v, sv in enumerate(range(1, 12), 4):
                    if sv in p_gz.get(25, {}):
                        ch30[dst_v] = p_gz[25][sv]
                for dst_v, sv in enumerate(range(1, 20), 15):
                    if sv in p_gz.get(26, {}):
                        ch30[dst_v] = p_gz[26][sv]
                if ch30:
                    gz_chs[30] = ch30
                # Ch 31: p_gz[26][20..28] -> 1..9; p_gz[31][27..46] -> 10..29
                ch31: dict[int, str] = {}
                for dst_v, sv in enumerate(range(20, 29), 1):
                    if sv in p_gz.get(26, {}):
                        ch31[dst_v] = p_gz[26][sv]
                for dst_v, sv in enumerate(sorted(k for k in p_gz.get(31, {}) if k >= 27), 10):
                    ch31[dst_v] = p_gz[31][sv]
                if ch31:
                    gz_chs[31] = ch31
                source_ids.append("sinq-gez")
            elif cid == "DAN" and "DAN" in sinq_gz_books:
                # Strip Song of Three Youths insertion (v24..90) from canonical protocanonical Daniel ch 3
                gz_chs = {c: dict(vs) for c, vs in sinq_gz_books["DAN"].items()}
                if 3 in gz_chs:
                    d3 = gz_chs[3]
                    cleaned_d3 = {v: d3[v] for v in range(1, 24) if v in d3}
                    for off, old_v in enumerate(range(91, 101), 24):
                        if old_v in d3:
                            cleaned_d3[off] = d3[old_v]
                    gz_chs[3] = cleaned_d3
                source_ids.append("sinq-gez")
            elif is_p66 and cid in sinq_gz_books:
                gz_chs = {c: dict(vs) for c, vs in sinq_gz_books[cid].items()}
                source_ids.append("sinq-gez")
                if cid == "EXO" and tau_exo:
                    for tc, tvs in tau_exo.items():
                        if tc == 11:
                            gz_chs[11] = dict(tvs)
                        else:
                            dest = gz_chs.setdefault(tc, {})
                            for vn, vt in tvs.items():
                                if vn not in dest:
                                    dest[vn] = vt
                    source_ids.append("tau-biblia-aethiopica")
                elif cid == "1KI" and tau_ki1:
                    for tc, tvs in tau_ki1.items():
                        dest = gz_chs.setdefault(tc, {})
                        for vn, vt in tvs.items():
                            if vn not in dest:
                                dest[vn] = vt
                    source_ids.append("tau-biblia-aethiopica")
                if cpr_spec and ":" not in str(cpr_spec) and cpr_spec in cpr_books:
                    tr_chs = cpr_books[cpr_spec][1]
                    if "cpradmin-ethiopian-bible" not in source_ids:
                        source_ids.append("cpradmin-ethiopian-bible")
                elif cpr_spec == "Ezra:1-10" and "Ezra" in cpr_books:
                    tr_chs = {c: v for c, v in cpr_books["Ezra"][1].items() if 1 <= c <= 10}
            elif cid == "TEG" and "PRO" in sinq_gz_books:
                p_gz = sinq_gz_books["PRO"]
                for offset, sc in [(1, 27), (2, 28), (3, 29), (4, 30)]:
                    if sc in p_gz:
                        gz_chs[offset] = dict(p_gz[sc])
                if 31 in p_gz:
                    gz_chs[5] = {v: p_gz[31][v] for v in range(1, 27) if v in p_gz[31]}
                    gz_chs[6] = {idx: p_gz[31][v] for idx, v in enumerate(sorted(k for k in p_gz[31] if k >= 27), 1)}
                source_ids.append("sinq-gez")
            elif cid == "ESG" and "Esth" in cpr_books:
                # Reconcile 13-ch cpradmin Esth onto 11 EOTC/Septuagint chapters (combining 1+2->1, 9+10->8, 11->9, 12->10, 13->11)
                raw_g, raw_t, _ = cpr_books["Esth"]
                def merge_est(chs_list: list[int], src_map: dict[int, dict[int, str]]) -> dict[int, str]:
                    items = [src_map[sc][vn] for sc in chs_list if sc in src_map for vn in sorted(src_map[sc])]
                    return {i: t for i, t in enumerate(items, 1)}
                esg_groups = {
                    1: [1, 2], 2: [3], 3: [4], 4: [5], 5: [6], 6: [7], 7: [8],
                    8: [9, 10], 9: [11], 10: [12], 11: [13],
                }
                for dc, sl in esg_groups.items():
                    mg = merge_est(sl, raw_g)
                    if mg:
                        if dc == 11 and len(mg) > 1:
                            mg = {1: clean_text(" ".join(mg.values()))}
                        gz_chs[dc] = mg
                    mt = merge_est(sl, raw_t)
                    if mt:
                        tr_chs[dc] = mt
                source_ids.append("cpradmin-ethiopian-bible")
            elif cid == "TEACH" and teach_gz_full:
                gz_chs = teach_gz_full
                source_ids.append("sinq-seatat-tehmherte")
            elif cpr_spec == "Ezra:11-13" and "Ezra" in cpr_books:
                raw_g, raw_t, _ = cpr_books["Ezra"]
                gz_chs = {c + 1: raw_g[c] for c in (11, 12, 13) if c in raw_g}
                tr_chs = {c + 1: raw_t[c] for c in (11, 12, 13) if c in raw_t}
                if gz_chs and "cpradmin-ethiopian-bible" not in source_ids:
                    source_ids.append("cpradmin-ethiopian-bible")
            elif cpr_spec == "ApEz" and "ApEz" in cpr_books:
                raw_g, raw_t, _ = cpr_books["ApEz"]
                gz_chs = {c - 1: v for c, v in sorted(raw_g.items()) if c >= 2}
                tr_chs = {c - 1: v for c, v in sorted(raw_t.items()) if c >= 2}
                if gz_chs and "cpradmin-ethiopian-bible" not in source_ids:
                    source_ids.append("cpradmin-ethiopian-bible")
            elif cpr_spec and cpr_spec in cpr_books:
                gz_chs = {c: dict(vs) for c, vs in cpr_books[cpr_spec][0].items()}
                tr_chs = {c: dict(vs) for c, vs in cpr_books[cpr_spec][1].items()}
                if cid == "SIR" and tau_sir:
                    for sc, svs in tau_sir.items():
                        dest = gz_chs.setdefault(sc, {})
                        for vn, vt in svs.items():
                            if vn not in dest:
                                dest[vn] = vt
                    source_ids.append("tau-biblia-aethiopica")
                if gz_chs and "cpradmin-ethiopian-bible" not in source_ids:
                    source_ids.append("cpradmin-ethiopian-bible")

        # Post-process single-blob Ge'ez/EN multi-sentence chapters so every verse row has aligned text
        if cid == "4BAR" and is_full:
            for cnum in sorted(am_chs):
                target_n = len(am_chs[cnum])
                if len(gz_chs.get(cnum, {})) == 1 and 1 in gz_chs[cnum]:
                    blob_g = re.sub(r"^ክፍል\s+[፩-፺]+\s*።?\s*", "", gz_chs[cnum][1]).strip()
                    parts_g = split_text_into_n_parts(blob_g, target_n, is_geez=True)
                    if parts_g:
                        gz_chs[cnum] = {i: t for i, t in enumerate(parts_g, 1)}
                if len(en_chs.get(cnum, {})) == 1 and 1 in en_chs[cnum]:
                    blob_e = re.sub(r"\s+\d+\s*$", "", en_chs[cnum][1]).strip()
                    parts_e = split_text_into_n_parts(blob_e, target_n, is_geez=False)
                    if parts_e:
                        en_chs[cnum] = {i: t for i, t in enumerate(parts_e, 1)}
        elif cid == "DAG" and is_full:
            for cnum in (13, 14):
                target_n = max(len(am_chs.get(cnum, {})), len(en_chs.get(cnum, {})))
                if cnum in gz_chs and len(gz_chs[cnum]) < target_n // 2:
                    joined_g = " ".join(gz_chs[cnum][v] for v in sorted(gz_chs[cnum]))
                    parts_g = split_text_into_n_parts(joined_g, target_n, is_geez=True)
                    if parts_g:
                        gz_chs[cnum] = {i: t for i, t in enumerate(parts_g, 1)}
        elif cid == "1CLM" and is_full:
            for cnum, gmap in list(gz_chs.items()):
                if len(gmap) == 1 and 1 in gmap and cnum in en_chs and len(en_chs[cnum]) > 1:
                    parts_g = split_text_into_n_parts(gmap[1], len(en_chs[cnum]), is_geez=True)
                    if parts_g:
                        gz_chs[cnum] = {i: t for i, t in enumerate(parts_g, 1)}

        # Fill Protocanonical BSB omitted bracketed verses (MAT 17:21, 18:11, 23:14, MRK, REV 12:18, etc.) from WEBBE
        if is_p66 and cid in webbe_books:
            web_b = webbe_books[cid]
            patched = False
            for cnum, wvs in web_b.items():
                all_v = set(am_chs.get(cnum, {})) | set(gz_chs.get(cnum, {}))
                for vnum in all_v:
                    if vnum in wvs and (cnum not in en_chs or vnum not in en_chs[cnum]):
                        en_chs.setdefault(cnum, {})[vnum] = wvs[vnum]
                        patched = True
            if patched and "ebible-eng-webbe" not in source_ids:
                source_ids.append("ebible-eng-webbe")

        all_chapters = sorted(set(en_chs) | set(am_chs) | set(gz_chs))
        if not all_chapters:
            continue

        # Normalize chapter payloads
        book_out_dir = OUT_DIR / "books" / cid
        emitted_chapters: list[int] = []
        for cnum in all_chapters:
            rows = align_chapter_verses(
                en_chs.get(cnum, {}),
                am_chs.get(cnum, {}),
                gz_chs.get(cnum, {}),
                tr_chs.get(cnum, {}),
            )
            if not rows:
                continue
            emitted_chapters.append(cnum)
            stats["chapters"] += 1
            stats["verses"] += len(rows)
            stats["merged_rows"] += sum(1 for r in rows if "merged" in r)
            ch_payload: dict = {
                "canonId": cid,
                "chapter": cnum,
                "titles": {"en": entry["en"], "am": entry["am"], "gez": entry["gez"]},
                "verses": rows,
            }
            if entry.get("divergenceNote"):
                ch_payload["divergenceNotice"] = entry["divergenceNote"]
            write_json(book_out_dir / f"{cnum}.json", ch_payload)

        if not emitted_chapters:
            continue

        # Build audio tracks per chapter
        audio_chapters: list[dict] = []
        webbe_code = "PS2" if cid == "PS2" else "LJE" if cid == "LJE" else cid
        webbe_book_mp3s = webbe_mp3s.get(webbe_code, {})
        wp_book = entry.get("wpBook")
        en_audio_chs = 0
        am_audio_chs = 0
        en_audio_tier = "none"
        am_audio_tier = "none"
        en_audio_prov = ""
        am_audio_prov = ""

        for cnum in emitted_chapters:
            tracks: list[dict] = []
            # English Audio
            if cnum in webbe_book_mp3s:
                mp3_file = webbe_book_mp3s[cnum]
                tracks.append({
                    "lang": "en",
                    "tier": "human",
                    "provider": "eBible eng-webbe (Public Domain)",
                    "title": f"{entry['en']} {cnum} (WEBBE English)",
                    "url": f"https://ebible.org/eng-webbe/mp3/{mp3_file}",
                    "format": "mp3",
                })
                if cid == "BAR" and cnum in bar_ia_urls:
                    tracks.append({
                        "lang": "en",
                        "tier": "human",
                        "provider": "LibriVox (Public Domain)",
                        "title": f"Baruch {cnum} (LibriVox)",
                        "url": bar_ia_urls[cnum],
                        "format": "mp3",
                    })
                elif cid == "LJE" and 6 in bar_ia_urls:
                    tracks.append({
                        "lang": "en",
                        "tier": "human",
                        "provider": "LibriVox (Public Domain)",
                        "title": "Letter of Jeremiah (LibriVox)",
                        "url": bar_ia_urls[6],
                        "format": "mp3",
                    })
                elif cid == "MAN" and man_ia_url:
                    tracks.append({
                        "lang": "en",
                        "tier": "human",
                        "provider": "LibriVox (Public Domain)",
                        "title": "Prayer of Manasseh (LibriVox)",
                        "url": man_ia_url,
                        "format": "mp3",
                    })
                en_audio_chs += 1
                en_audio_tier = "human"
                en_audio_prov = "eBible eng-webbe (Public Domain)"
            elif cid == "ESG" and cnum == 11 and 10 in webbe_book_mp3s:
                mp3_file = webbe_book_mp3s[10]
                tracks.append({
                    "lang": "en",
                    "tier": "human",
                    "provider": "eBible eng-webbe (Public Domain)",
                    "title": "Greek Esther Colophon (WEBBE Ch 10)",
                    "url": f"https://ebible.org/eng-webbe/mp3/{mp3_file}",
                    "format": "mp3",
                })
                en_audio_chs += 1
                en_audio_tier = "human"
                en_audio_prov = "eBible eng-webbe (Public Domain)"
            elif cid == "TEG" and cnum <= 6:
                pro_ch = 24 + cnum if cnum <= 5 else 31
                mp3_file = webbe_mp3s.get("PRO", {}).get(pro_ch)
                if mp3_file:
                    tracks.append({
                        "lang": "en",
                        "tier": "human",
                        "provider": "eBible eng-webbe (Public Domain)",
                        "title": f"{entry['en']} {cnum} (Proverbs {pro_ch})",
                        "url": f"https://ebible.org/eng-webbe/mp3/{mp3_file}",
                        "format": "mp3",
                    })
                    en_audio_chs += 1
                    en_audio_tier = "human"
                    en_audio_prov = "eBible eng-webbe (Public Domain)"
            elif cid == "JUB" and 1 <= cnum <= len(jub_audio_urls):
                tracks.append({
                    "lang": "en",
                    "tier": "human",
                    "provider": "LibriVox (Public Domain)",
                    "title": f"Book of Jubilees {cnum} (LibriVox)",
                    "url": jub_audio_urls[cnum - 1],
                    "format": "mp3",
                })
                en_audio_chs += 1
                en_audio_tier = "human"
                en_audio_prov = "LibriVox (Public Domain)"
            elif cid == "1EN" and cnum in enoch_audio_1812:
                u_en, lbl_en = enoch_audio_1812[cnum]
                tracks.append({
                    "lang": "en",
                    "tier": "human",
                    "provider": "LibriVox (Public Domain)",
                    "title": lbl_en,
                    "url": u_en,
                    "format": "mp3",
                })
                if 1 <= cnum <= len(enoch_audio_urls):
                    tracks.append({
                        "lang": "en",
                        "tier": "human",
                        "provider": "Internet Archive Audio",
                        "title": f"1 Enoch Part {cnum} (Archive.org)",
                        "url": enoch_audio_urls[cnum - 1],
                        "format": "mp3",
                    })
                en_audio_chs += 1
                en_audio_tier = "human"
                en_audio_prov = "LibriVox (Public Domain)"
            elif cid == "1CLM" and cnum <= 65 and clement_audio_ranges:
                match = next(((s, e, u, t) for s, e, u, t in clement_audio_ranges if s <= cnum <= e), None)
                if match:
                    tracks.append({
                        "lang": "en",
                        "tier": "human",
                        "provider": "LibriVox (Public Domain)",
                        "title": match[3],
                        "url": match[2],
                        "format": "mp3",
                    })
                    en_audio_chs += 1
                    en_audio_tier = "human"
                    en_audio_prov = "LibriVox (Public Domain)"
            elif cnum in en_chs:
                tracks.append({
                    "lang": "en",
                    "tier": "tts",
                    "provider": "Read-Aloud (Browser + Offline Voice)",
                    "title": f"{entry['en']} {cnum} (Read-Aloud)",
                    "format": "mp3",
                })
                if en_audio_tier == "none":
                    en_audio_tier = "tts"
                    en_audio_prov = "Read-Aloud (Browser + Offline Voice)"

            # Amharic Audio
            if is_full and cnum in am_chs:
                if wp_book:
                    wp_ch = cnum
                    tracks.append({
                        "lang": "am",
                        "tier": "human",
                        "provider": "Wordproject Amharic Audio",
                        "title": f"{entry['am']} {cnum} (Wordproject)",
                        "url": f"https://www.wordproaudio.net/bibles/app/audio/17/{wp_book}/{wp_ch}.mp3",
                        "format": "mp3",
                    })
                    if cid == "PSA" and str(cnum) in yonatan_ts:
                        span = yonatan_ts[str(cnum)]
                        tracks.append({
                            "lang": "am",
                            "tier": "human",
                            "provider": "yonatannnn R2 Mezmure Dawit",
                            "title": f"መዝሙረ ዳዊት {cnum} (R2 Continuous M4A)",
                            "url": "https://pub-d3ef3793c5754c1bb80b42ca8b9f795e.r2.dev/mezmure-dawit-1-30_0Y7uayhV_compressed.m4a",
                            "format": "m4a",
                            "startSec": span["start"],
                            **({"endSec": span["end"]} if "end" in span else {}),
                        })
                    am_audio_chs += 1
                    am_audio_tier = "human"
                    am_audio_prov = "Wordproject + yonatannnn R2" if cid == "PSA" else "Wordproject Amharic Audio"
                else:
                    tracks.append({
                        "lang": "am",
                        "tier": "tts",
                        "provider": "Offline Amharic Read-Aloud (WASM)",
                        "title": f"{entry['am']} {cnum} (Read-Aloud)",
                        "format": "mp3",
                    })
                    if am_audio_tier == "none":
                        am_audio_tier = "tts"
                        am_audio_prov = "Offline Amharic Read-Aloud (WASM)"

            # Ge'ez Audio (Tier 3 honest Text Only — NEVER synthesized!)
            if is_full and cnum in gz_chs:
                tracks.append({
                    "lang": "gez",
                    "tier": "none",
                    "provider": "none",
                    "title": "Ge'ez reading audio unavailable (see Misbak/Zema chants)" if cid == "PSA" else "Ge'ez reading audio unavailable",
                })

            audio_chapters.append({"chapter": cnum, "tracks": tracks})

        write_json(OUT_DIR / "audio" / f"{cid}.json", {"canonId": cid, "chapters": audio_chapters})

        # Update manifest BookMeta
        audio_meta: dict = {}
        if en_audio_tier != "none":
            audio_meta["en"] = {
                "available": en_audio_tier == "human",
                "tier": en_audio_tier,
                "chapters": en_audio_chs if en_audio_tier == "human" else len(en_chs),
                "provider": en_audio_prov,
            }
        if am_audio_tier != "none":
            audio_meta["am"] = {
                "available": am_audio_tier == "human",
                "tier": am_audio_tier,
                "chapters": am_audio_chs if am_audio_tier == "human" else len(am_chs),
                "provider": am_audio_prov,
            }
        if gz_chs:
            audio_meta["gez"] = {"available": False, "tier": "none", "chapters": 0, "provider": "none"}

        book_meta: dict = {
            "canonId": cid,
            "order": entry["order"],
            "section": entry["section"],
            "titles": {"en": entry["en"], "am": entry["am"], "gez": entry["gez"]},
            "chapters": max(emitted_chapters),
            "chapterCountsByLang": {
                **({"en": len(en_chs)} if en_chs else {}),
                **({"am": len(am_chs)} if am_chs else {}),
                **({"gez": len(gz_chs)} if gz_chs else {}),
            },
            "languages": {
                "en": bool(en_chs),
                "am": bool(am_chs),
                "gez": bool(gz_chs),
            },
            "canons": entry["canons"],
            "audio": audio_meta,
            **({"divergenceNote": entry["divergenceNote"]} if entry.get("divergenceNote") else {}),
            "sourceIds": source_ids,
        }
        manifest_books.append(book_meta)
        for c_mode in entry["canons"]:
            canons_map[c_mode].append(cid)
        stats["books"] += 1

    print("Building crosswalks...")
    build_crosswalks(profile, enoch_am_map_meta, jub_am_map_meta)

    print("Building liturgy...")
    liturgy_catalog = build_liturgy(profile, bsb_books.get("PSA", {}), kef_en, kef_am, kef_gz)

    manifest = {
        "version": "1.0.0",
        "profile": profile,
        "generatedAt": GENERATED_AT,
        "canons": canons_map,
        "books": manifest_books,
        "liturgy": liturgy_catalog,
    }
    write_json(OUT_DIR / "manifest.json", manifest)

    print(
        f"Corpus built successfully ({profile}): {stats['books']} books, "
        f"{stats['chapters']} chapters, {stats['verses']} aligned verse rows, "
        f"{stats['merged_rows']} merged spans, {len(liturgy_catalog)} liturgy modules."
    )


def main() -> int:
    parser = argparse.ArgumentParser(description="Compile static chunked EOTC JSON dataset")
    parser.add_argument(
        "--profile",
        choices=["full-nc", "pd-apache-only"],
        default="full-nc",
        help="Dataset license profile (default: full-nc)",
    )
    args = parser.parse_args()
    build_all(args.profile)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
