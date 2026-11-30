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

MISBAK_URL_ABBREVS = {
    1: ["mesk", "zemeskerem", "/gitsawe/"],
    2: ["tik", "tikemet", "zetik"],
    3: ["hid", "hidar", "zehid"],
    4: ["tah", "tahesas", "zetahesas"],
    5: ["tir", "zetir"],
    6: ["yek", "yekatit", "zeyek"],
    7: ["meg", "megabit", "zemeg"],
    8: ["miy", "miazia", "miyazya", "zemiazia"],
    9: ["gin", "ginbot", "zeginbot", "zegnbot"],
    10: ["sen", "/sene/"],
    11: ["ham", "/hamle/"],
    12: ["neh", "nehase"],
    13: ["pag", "pagumen"],
}

ROMAN_MAP = {"I": 1, "V": 5, "X": 10, "L": 50, "C": 100}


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
    s = s.replace("\u00a0", " ")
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
    target_prefixes = ["TOB", "JDT", "ESG", "DAG", "WIS", "SIR", "BAR", "1ES", "2ES", "MAN", "PS2", "PSA"]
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


def parse_didascalia_html() -> dict[int, dict[int, str]]:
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


def load_sinq_manasseh() -> tuple[dict[int, str], dict[int, str]]:
    gz_path = REPOS_DIR / "natinael96_sinq/sources/books/ጸሎት ነቢያት በግእዝ.json"
    am_path = REPOS_DIR / "natinael96_sinq/sources/books/ጸሎት ነቢያት በአማርኛ.json"
    gz_vs: dict[int, str] = {}
    am_vs: dict[int, str] = {}
    if gz_path.exists():
        ch = json.loads(gz_path.read_text(encoding="utf-8"))["chapters"][5]
        paras = [clean_text(b.get("text", "")) for b in ch.get("blocks", []) if b.get("type") == "paragraph" and clean_text(b.get("text", ""))]
        # 16 Ge'ez clauses align 1..14 + final doxology (clauses 15-16 -> v15)
        for idx, p in enumerate(paras[:14], 1):
            gz_vs[idx] = p
        if len(paras) >= 15:
            gz_vs[15] = clean_text(" ".join(paras[14:]))
    if am_path.exists():
        ch = json.loads(am_path.read_text(encoding="utf-8"))["chapters"][5]
        paras = [clean_text(b.get("text", "")) for b in ch.get("blocks", []) if b.get("type") == "paragraph" and clean_text(b.get("text", ""))]
        # Split on sentence-ending Amharic '።' so verses display cleanly verse-by-verse against v1..15
        joined = clean_text(" ".join(paras))
        sents = [clean_text(s) for s in re.split(r"(?<=።)\s+", joined) if clean_text(s)]
        for idx, s in enumerate(sents[:14], 1):
            am_vs[idx] = s
        if len(sents) >= 15:
            am_vs[15] = clean_text(" ".join(sents[14:]))
    return gz_vs, am_vs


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
        for m_idx, tokens in MISBAK_URL_ABBREVS.items():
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


def build_liturgy(profile: str) -> list[dict]:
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
        # Avoid Amharic apology placeholder in tecleet melka_mariam / melka_eyesus
        if "ይቅርታ!" in am:
            am = ""
        # Enrich from Apache-2.0 sinq base.json if needed
        sinq_sec = sinq_by_id.get(k)
        if not am and sinq_sec and sinq_sec.get("am"):
            am = "\n\n".join(clean_text(x) for x in sinq_sec["am"] if clean_text(x))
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
            "audioUrl": "/audio/begena.mp3" if k == "daily" else "/audio/mezmur/Wudase mariyam (3).mp3" if k in ("monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday") else "/audio/begena.mp3",
            "audioTier": "human",
        }
        if k in ("monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday") and zema_links:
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
            if day_match:
                sec_obj["zemaLinks"] = day_match[:15]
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
            entry: dict = {
                "ethiopianMonth": m_en,
                "monthIndex": m_idx,
                "ethiopianDay": dnum,
                "hasEntry": bool(lines),
                "lines": lines,
                **({"psalmRef": psalm_ref} if psalm_ref else {}),
                **({"type": item.get("primaryMisbakType")} if item.get("primaryMisbakType") else {}),
            }
            aud = misbak_audio_map.get((m_idx, dnum))
            if aud:
                entry["audioUrl"] = aud["url"]
                entry["audioFormat"] = aud["format"]
                if aud.get("needsTranscode"):
                    entry["needsTranscode"] = True
            misbak_days.append(entry)
    else:
        for m_idx, m_en, _m_am, _s_fn, _g_fn in ETHIOPIAN_MONTHS:
            max_d = 6 if m_idx == 13 else 30
            for dnum in range(1, max_d + 1):
                lines, psalm_ref = sinq_misbak_by_day.get((m_idx, dnum), ([], ""))
                misbak_days.append({
                    "ethiopianMonth": m_en,
                    "monthIndex": m_idx,
                    "ethiopianDay": dnum,
                    "hasEntry": bool(lines),
                    "lines": lines,
                    **({"psalmRef": psalm_ref} if psalm_ref else {}),
                })
    write_json(liturgy_dir / "misbak-366.json", {"days": misbak_days})
    catalog.append({
        "id": "misbak-366",
        "title": {"en": "366-Day Misbak", "am": "የዓመቱ ዕለታዊ ምስባክ", "gez": "ምስባክ ዘዓመት"},
        "path": "liturgy/misbak-366.json",
        "languages": {"en": False, "am": False, "gez": True},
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
            days_out.append({
                "ethiopianMonth": m_en,
                "monthIndex": m_idx,
                "ethiopianDay": idx,
                **({"commemoration": comm} if comm else {}),
                **({"readings": readings} if readings else {}),
                "am": "\n".join(f"{k}: {v}" for k, v in readings.items()) or comm,
                **({"gez": "\n".join(gez_parts)} if gez_parts else {}),
            })
        gitsawe_total += len(days_out)
        write_json(gitsawe_dir / f"{m_idx}.json", {"monthIndex": m_idx, "ethiopianMonth": m_en, "days": days_out})
    catalog.append({
        "id": "gitsawe",
        "title": {"en": "Gitsawe (Daily Lectionary)", "am": "መጽሐፈ ግጻዌ", "gez": "ግጻዌ"},
        "path": "liturgy/gitsawe/1.json",
        "languages": {"en": False, "am": True, "gez": True},
        "hasAudio": False,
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


def build_crosswalks(profile: str) -> None:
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
            "chaptersByLang": {"en": 108, "am": 42 if is_full else 0, "gez": 108 if is_full else 0},
            "divergenceNote": "Amharic EOTC 1 Enoch uses 42 chapters, whereas Ge'ez (cpradmin) and R.H. Charles English use 108 chapters across the 5 classical books.",
            "ranges": [
                {"amStart": 1, "amEnd": 10, "gezStart": 1, "gezEnd": 36, "enStart": 1, "enEnd": 36, "label": "Book of the Watchers"},
                {"amStart": 11, "amEnd": 20, "gezStart": 37, "gezEnd": 71, "enStart": 37, "enEnd": 71, "label": "Book of Parables"},
                {"amStart": 21, "amEnd": 25, "gezStart": 72, "gezEnd": 82, "enStart": 72, "enEnd": 82, "label": "Astronomical Book"},
                {"amStart": 26, "amEnd": 31, "gezStart": 83, "gezEnd": 90, "enStart": 83, "enEnd": 90, "label": "Book of Dream Visions"},
                {"amStart": 32, "amEnd": 42, "gezStart": 91, "gezEnd": 108, "enStart": 91, "enEnd": 108, "label": "Epistle of Enoch"},
            ],
        },
        "jubilees": {
            "canonId": "JUB",
            "chaptersByLang": {"en": 50, "am": 34 if is_full else 0, "gez": 50 if is_full else 0},
            "divergenceNote": "Amharic EOTC Kufale uses 34 chapters, whereas Ge'ez and English use 50 chapters.",
            "ranges": [
                {"amStart": 1, "amEnd": 8, "gezStart": 1, "gezEnd": 10, "enStart": 1, "enEnd": 10, "label": "Creation through Noah"},
                {"amStart": 9, "amEnd": 17, "gezStart": 11, "gezEnd": 23, "enStart": 11, "enEnd": 23, "label": "Abraham"},
                {"amStart": 18, "amEnd": 26, "gezStart": 24, "gezEnd": 38, "enStart": 24, "enEnd": 38, "label": "Isaac & Jacob"},
                {"amStart": 27, "amEnd": 34, "gezStart": 39, "gezEnd": 50, "enStart": 39, "enEnd": 50, "label": "Joseph & Sinai Covenant"},
            ],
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
    enoch_audio_urls = load_ia_mp3_list("ia/bookofenoch_201912_files.json", "https://archive.org/download/bookofenoch_201912")
    clement_audio_ranges = map_1clement_audio_urls()

    if is_full:
        amh_books = load_helloao_books("amh_complete.json")
        sinq_gz_books = load_sinq_gez_books()
        cpr_books = load_cpradmin_books()
        kef_en, kef_am, kef_gz = load_keflemariam_psalms()
        db_ps151_am = load_dawitbaslyos_psalm151()
        tau_bar, tau_lje = load_tau_baruch_and_lje()
        tau_exo, tau_ki1 = load_tau_exo_and_1ki()
        man_gz, man_am = load_sinq_manasseh()
        yonatan_ts = parse_yonatannnn_timestamps()
    else:
        amh_books = {}
        sinq_gz_books = {}
        cpr_books = {}
        kef_en, kef_am, kef_gz = {}, {}, {}
        db_ps151_am = {}
        tau_bar, tau_lje = {}, {}
        tau_exo, tau_ki1 = {}, {}
        man_gz, man_am = {}, {}
        yonatan_ts = {}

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
            en_chs = bsb_books[cid]
            source_ids.append("helloao-bsb")
        elif cid in webbe_books:
            en_chs = webbe_books[cid]
            source_ids.append("ebible-eng-webbe")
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
            # Proverbs 25..31 mapped 1..6 (25..29 -> 1..5, 30+31 -> 6)
            pro_bsb = bsb_books.get("PRO", {})
            for offset, target_c in enumerate(range(25, 30), 1):
                if target_c in pro_bsb:
                    en_chs[offset] = pro_bsb[target_c]
            ch30 = dict(pro_bsb.get(30, {}))
            ch31 = pro_bsb.get(31, {})
            if ch31:
                base_n = max(ch30) if ch30 else 0
                for k_v, txt_v in ch31.items():
                    ch30[base_n + k_v] = txt_v
            if ch30:
                en_chs[6] = ch30
            source_ids.append("helloao-bsb")
        elif cid == "1CLM":
            en_chs = clem_en
            source_ids.append("newadvent-1clement")
        elif cid == "DID":
            en_chs = did_en
            source_ids.append("ecw-didascalia")
        elif is_full and entry.get("cpr") in cpr_books:
            en_chs = cpr_books[entry["cpr"]][2]
            if en_chs:
                source_ids.append("cpradmin-ethiopian-bible")

        # Note: for 4BAR English in full-nc, pull from cpradmin 4Bar English (9 chapters)
        if cid == "4BAR" and is_full and "4Bar" in cpr_books and cpr_books["4Bar"][2]:
            en_chs = cpr_books["4Bar"][2]
            source_ids.append("cpradmin-ethiopian-bible")

        # Collect Amharic chapters
        am_chs: dict[int, dict[int, str]] = {}
        if is_full:
            if cid == "PSA":
                am_chs = kef_am
                source_ids.append("keflemariam-mezmure-dawit")
            elif cid == "PS2":
                if db_ps151_am:
                    am_chs = {1: db_ps151_am}
                    source_ids.append("dawitbaslyos-eotc")
            elif cid == "MAN":
                if man_am:
                    am_chs = {1: man_am}
                    source_ids.append("sinq-tslot-nebiyat")
            elif cid == "2ES" and entry.get("hena"):
                raw_2es_am = load_henaorth16_book(entry["hena"])
                # Map EOTC 13-ch Ezra Sutuel (1..13) cleanly onto canonical 2ES chapters 3..14
                # (EOTC ch 5+6 correspond to WEBBE 2ES ch 7:1-69 and ch 7:70-138).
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
            elif is_p66 and cid in amh_books:
                am_chs = amh_books[cid]
                source_ids.append("helloao-amh-1962")
            elif entry.get("hena"):
                am_chs = load_henaorth16_book(entry["hena"])
                source_ids.append("henaorth16-80-weahadu")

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
                if "Ps" in cpr_books:
                    if 151 in cpr_books["Ps"][0]:
                        gz_chs = {1: cpr_books["Ps"][0][151]}
                    if 151 in cpr_books["Ps"][1]:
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
            elif is_p66 and cid in sinq_gz_books:
                gz_chs = {c: dict(vs) for c, vs in sinq_gz_books[cid].items()}
                source_ids.append("sinq-gez")
                # Fill missing Ge'ez verses in EXO & 1KI from Tau Biblia Aethiopica
                if cid == "EXO" and tau_exo:
                    for tc, tvs in tau_exo.items():
                        if tc == 11:
                            # sinq 02_exodus.json mis-numbered ch 11 verses as 39..41; replace cleanly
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
                for offset, sc in enumerate(range(25, 30), 1):
                    if sc in p_gz:
                        gz_chs[offset] = p_gz[sc]
                c30 = dict(p_gz.get(30, {}))
                c31 = p_gz.get(31, {})
                if c31:
                    base_n = max(c30) if c30 else 0
                    for kv, tv in c31.items():
                        c30[base_n + kv] = tv
                if c30:
                    gz_chs[6] = c30
                source_ids.append("sinq-gez")
            elif cpr_spec == "Ezra:11-13" and "Ezra" in cpr_books:
                raw_g, raw_t, _ = cpr_books["Ezra"]
                # cpradmin Ezra ch 11..13 corresponds directly to canonical 2 Esdras ch 12..14
                gz_chs = {c + 1: raw_g[c] for c in (11, 12, 13) if c in raw_g}
                tr_chs = {c + 1: raw_t[c] for c in (11, 12, 13) if c in raw_t}
                if gz_chs and "cpradmin-ethiopian-bible" not in source_ids:
                    source_ids.append("cpradmin-ethiopian-bible")
            elif cpr_spec == "ApEz" and "ApEz" in cpr_books:
                # ApEz ch 2..10 maps cleanly to 1..9 EZK/1ES
                raw_g, raw_t, _ = cpr_books["ApEz"]
                gz_chs = {c - 1: v for c, v in sorted(raw_g.items()) if c >= 2}
                tr_chs = {c - 1: v for c, v in sorted(raw_t.items()) if c >= 2}
                if gz_chs and "cpradmin-ethiopian-bible" not in source_ids:
                    source_ids.append("cpradmin-ethiopian-bible")
            elif cpr_spec and cpr_spec in cpr_books:
                gz_chs = cpr_books[cpr_spec][0]
                tr_chs = cpr_books[cpr_spec][1]
                if gz_chs and "cpradmin-ethiopian-bible" not in source_ids:
                    source_ids.append("cpradmin-ethiopian-bible")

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
                en_audio_chs += 1
                en_audio_tier = "human"
                en_audio_prov = "eBible eng-webbe (Public Domain)"
            elif cid == "TEG" and (24 + cnum) in webbe_mp3s.get("PRO", {}) and cnum <= 6:
                # TEG ch 1-6 corresponds to Proverbs 25-30 audio
                mp3_file = webbe_mp3s["PRO"][24 + cnum]
                tracks.append({
                    "lang": "en",
                    "tier": "human",
                    "provider": "eBible eng-webbe (Public Domain)",
                    "title": f"{entry['en']} {cnum} (Proverbs {24 + cnum})",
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
            elif cid == "1EN" and 1 <= cnum <= len(enoch_audio_urls):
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
                en_audio_prov = "Internet Archive Audio"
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
                    "provider": "Azure/GCP Neural TTS (Tier 2)",
                    "title": f"{entry['en']} {cnum} (AI Read-Aloud)",
                    "format": "mp3",
                })
                if en_audio_tier == "none":
                    en_audio_tier = "tts"
                    en_audio_prov = "Azure/GCP Neural TTS (Tier 2)"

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
                        "provider": "Azure am-ET-MekdesNeural (Tier 2)",
                        "title": f"{entry['am']} {cnum} (AI Read-Aloud)",
                        "format": "mp3",
                    })
                    if am_audio_tier == "none":
                        am_audio_tier = "tts"
                        am_audio_prov = "Azure am-ET-MekdesNeural (Tier 2)"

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
    build_crosswalks(profile)

    print("Building liturgy...")
    liturgy_catalog = build_liturgy(profile)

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
