"""Construct small synthetic intake fixtures and exercise the real parser."""
from io import BytesIO
import sys
import unittest

from pypdf import PdfWriter
from pypdf.generic import DictionaryObject, DecodedStreamObject, NameObject

from extract import extract


def fixture(mode="text"):
    writer = PdfWriter()
    page = writer.add_blank_page(200, 200)
    if mode != "blank":
        names = lambda **values: DictionaryObject({NameObject(f"/{k}"): v for k, v in values.items()})
        font = names(Type=NameObject("/Font"), Subtype=NameObject("/Type1"), BaseFont=NameObject("/Helvetica"))
        page[NameObject("/Resources")] = names(Font=names(F1=font))
        stream = DecodedStreamObject()
        stream.set_data(b"BT /F1 12 Tf 10 100 Td (Synthetic supporting evidence) Tj ET")
        page[NameObject("/Contents")] = stream
    if mode == "partial":
        writer.add_blank_page(200, 200)
    if mode == "active":
        writer.root_object[NameObject("/OpenAction")] = DictionaryObject({
            NameObject("/S"): NameObject("/JavaScript"),
        })
    if mode == "encrypted":
        writer.encrypt("synthetic-password")
    output = BytesIO()
    writer.write(output)
    return output.getvalue()


class ExtractTest(unittest.TestCase):
    def test_valid_pdf_preserves_page_text_and_provenance(self):
        result = extract(fixture())
        self.assertEqual(result["pages"], ["Synthetic supporting evidence"])
        self.assertEqual(result["quality"], "TEXT_EXTRACTED")
        self.assertEqual(result["parserVersion"], "pypdf-7.2.0")

    def test_partial_text_is_explicit(self):
        result = extract(fixture("partial"))
        self.assertEqual(result["pages"], ["Synthetic supporting evidence", ""])
        self.assertEqual(result["quality"], "PARTIAL_TEXT")

    def test_invalid_content_rejected(self):
        for data in (fixture("blank"), fixture("encrypted"), fixture("active"),
                     b"%PDF-1.7\nmalformed\n%%EOF", fixture() + b"trailing content"):
            with self.subTest(data=data[:12]), self.assertRaises(Exception):
                extract(data)


if __name__ == "__main__":
    if len(sys.argv) == 2 and sys.argv[1] in {"text", "partial", "blank", "active", "encrypted"}:
        sys.stdout.buffer.write(fixture(sys.argv[1]))
    else:
        unittest.main()
