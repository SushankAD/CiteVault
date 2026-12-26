"""Fetch the same MiniLM assets for local builds and Vercel deployments."""

from pathlib import Path
from urllib.request import urlretrieve

REVISION = "1110a243fdf4706b3f48f1d95db1a4f5529b4d41"
BASE_URL = f"https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2/resolve/{REVISION}"
MODEL_DIR = Path(__file__).resolve().parents[1] / "app" / "services" / "model"


def download_model() -> None:
    MODEL_DIR.mkdir(parents=True, exist_ok=True)
    for asset in ("onnx/model.onnx", "tokenizer.json"):
        target = MODEL_DIR / Path(asset).name
        temporary = target.with_suffix(".download")
        urlretrieve(f"{BASE_URL}/{asset}", temporary)
        temporary.replace(target)


if __name__ == "__main__":
    download_model()
