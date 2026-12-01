"""Run the two-photo USGS reference pilot. See README for sources and usage."""
import argparse
import base64
import hashlib
import io
import json

from PIL import Image

from faculty_api import GroundFeatures, ground_assessment

REFERENCE_HASHES = {
    "flood": "9c98a852ac11d606fe26c9dd852d9caa2f15e106eed803cb5c72f30bf2fc2004",
    "landslide": "01fc6240ad6276b8d209731becb44e9925a17e9544faf298ea502115d1113b19",
}


def diagnostic_photo(path, expected):
    with open(path, "rb") as file:
        if hashlib.file_digest(file, "sha256").hexdigest() != expected:
            raise ValueError("Unexpected reference photograph")
        file.seek(0)
        with Image.open(file) as source:
            image = source.convert("RGB")
    image.thumbnail((1280, 1280))
    output = io.BytesIO()
    image.save(output, format="JPEG", quality=82)
    data = output.getvalue()
    return {"position": 1, "sha256": hashlib.sha256(data).hexdigest(),
            "jpeg": base64.b64encode(data).decode()}


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    for name in REFERENCE_HASHES:
        parser.add_argument(name)
    args = parser.parse_args()
    cases = [
        ("flood", "Flooding over the roadway"),
        ("flood", "Thick smoke and fire"),
        ("landslide", "Landslide damage across the road"),
        ("landslide", "Telephone service is unavailable."),
        ("flood", "There is no flooding here."),
    ]
    for name, caption in cases:
        photo = diagnostic_photo(getattr(args, name), REFERENCE_HASHES[name])
        result = ground_assessment(GroundFeatures(description=caption, photos=[photo]))
        print(json.dumps({"reference": name, "testCaption": caption, "consistency": result["consistency"],
                          "image": result["images"][0], "model": result["imageModel"]}, sort_keys=True))
