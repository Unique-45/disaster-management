"""Isolated, bounded plain-text extraction. Reads and writes only inherited pipes."""
import io
import json
import logging
import re
import resource
import sys
import unicodedata

from pypdf import PdfReader, __version__
from pypdf.generic import ArrayObject, DictionaryObject, IndirectObject, NameObject

MAX_BYTES = 600 * 1024
MAX_PAGES = 12
MAX_TEXT = 16_000
FORBIDDEN = {
    "/AA", "/AcroForm", "/Action", "/Annots", "/Collection", "/EF",
    "/EmbeddedFile", "/EmbeddedFiles", "/GoToE", "/GoToR", "/JavaScript",
    "/JS", "/Launch", "/OpenAction", "/RichMedia", "/SubmitForm", "/XFA",
}
HEADER = re.compile(rb"^%PDF-(?:1\.[0-7]|2\.0)[\r\n]")


def validate_objects(root):
    pending = [root]
    seen = set()
    budget = 20_000
    while pending:
        budget -= 1
        if budget < 0:
            raise ValueError("Object limit")
        value = pending.pop()
        if isinstance(value, IndirectObject):
            key = (value.idnum, value.generation)
            if key not in seen:
                seen.add(key)
                pending.append(value.get_object())
        elif isinstance(value, DictionaryObject):
            if FORBIDDEN.intersection(value.keys()):
                raise ValueError("Active/interactive content")
            pending.extend(value.values())
        elif isinstance(value, ArrayObject):
            pending.extend(value)
        elif isinstance(value, NameObject) and value in FORBIDDEN:
            raise ValueError("Active/interactive content")


def extract(data):
    if not HEADER.match(data) or not data.rstrip().endswith(b"%%EOF"):
        raise ValueError("Invalid header or trailer")
    reader = PdfReader(io.BytesIO(data), strict=True, root_object_recovery_limit=0,
                       xref_stream_maximum_entries=20_000, xref_rebuild_maximum_entries=20_000)
    if reader.is_encrypted:
        raise ValueError("Encrypted PDF")
    validate_objects(reader.trailer)
    count = len(reader.pages)
    if not 1 <= count <= MAX_PAGES:
        raise ValueError("Page limit")
    pages = []
    remaining = MAX_TEXT
    full = True
    for page in reader.pages:
        plain = "".join(c for c in page.extract_text() or ""
                        if c in "\n\t" or not unicodedata.category(c).startswith("C")).strip()
        if not plain or len(plain) > remaining:
            full = False
        if remaining and plain:
            pages.append(plain[:remaining])
            remaining -= min(len(plain), remaining)
        else:
            pages.append("")
    if not any(pages):
        raise ValueError("No extractable text")
    return {"parserVersion": f"pypdf-{__version__}", "quality": "TEXT_EXTRACTED" if full else "PARTIAL_TEXT",
            "pages": pages}


def main():
    logging.disable(logging.CRITICAL)
    resource.setrlimit(resource.RLIMIT_CPU, (2, 2))
    resource.setrlimit(resource.RLIMIT_CORE, (0, 0))
    # Linux enforces the address-space limit on the worker process.
    if sys.platform == "linux":
        resource.setrlimit(resource.RLIMIT_AS, (192 * 1024 * 1024, 192 * 1024 * 1024))
    data = sys.stdin.buffer.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        return 2
    try:
        result = extract(data)
    except Exception:
        return 2
    sys.stdout.write(json.dumps(result, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
