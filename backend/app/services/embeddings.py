from functools import lru_cache
from pathlib import Path

import numpy as np
import onnxruntime as ort
from tokenizers import Tokenizer

MODEL_DIR = Path(__file__).parent / "model"


@lru_cache(maxsize=1)
def get_embedding_model():
    tokenizer = Tokenizer.from_file(str(MODEL_DIR / "tokenizer.json"))
    tokenizer.enable_truncation(max_length=256)
    tokenizer.enable_padding()
    options = ort.SessionOptions()
    options.intra_op_num_threads = 1
    model = ort.InferenceSession(
        str(MODEL_DIR / "model.onnx"), options, providers=["CPUExecutionProvider"]
    )
    return tokenizer, model


def embed_texts(texts: list[str]) -> list[list[float]]:
    """Generate L2-normalized 384-d embeddings for a batch of text chunks."""
    if not texts:
        return []
    tokenizer, model = get_embedding_model()
    vectors = []
    for start in range(0, len(texts), 16):
        tokens = tokenizer.encode_batch(texts[start : start + 16])
        mask = np.array([t.attention_mask for t in tokens], dtype=np.int64)
        inputs = {
            "input_ids": np.array([t.ids for t in tokens], dtype=np.int64),
            "attention_mask": mask,
            "token_type_ids": np.array([t.type_ids for t in tokens], dtype=np.int64),
        }
        hidden = model.run(None, inputs)[0]
        pooled = (hidden * mask[:, :, None]).sum(axis=1) / mask.sum(axis=1, keepdims=True)
        vectors.extend((pooled / np.linalg.norm(pooled, axis=1, keepdims=True)).tolist())
    return vectors


def embed_query(query: str) -> list[float]:
    """Generate an L2-normalized 384-d embedding for a single search query."""
    return embed_texts([query])[0]
