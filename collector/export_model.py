"""Export public Bekko INT8 tables. Run in collector with numpy, onnx and a local model folder."""
from pathlib import Path
import hashlib
import json
import sys

import numpy as np
import onnx
from onnx import numpy_helper

source = Path(sys.argv[1])
target = Path(__file__).resolve().parents[1] / "public" / "bekko-v1"
target.mkdir(parents=True, exist_ok=True)
tokenizer = (source / "tokenizer.json").read_bytes()
weights = (source / "onnx/model_int8_dim128.onnx").read_bytes()
if (hashlib.sha256(tokenizer).hexdigest() != "308823060352e35bf9fff6b42ef343f31cc68fa800e284568cc44e9cc0f70a73"
    or hashlib.sha256(weights).hexdigest() != "b848886b593c3b00e99815482ac1e963f93f194ed087390c2ee769d14206e1ab"):
    raise ValueError("Expected hotchpotch/bekko-static-embedding-v1 revision c18167b8f244c1bc6de21ce9b710bac8a29c4615")
model = onnx.load_model_from_string(weights)
params = {item.name: numpy_helper.to_array(item) for item in model.graph.initializer}
matrix = params['embedding_int8']
scales = params['row_scales'].astype('<f4')
assert matrix.shape == (200000,128) and matrix.dtype == np.int8
assert scales.shape == (200000,1)
# StaticEmbedding: one INT8 row and float scale per token. Pack by ID for lazy loading.
data = np.concatenate([matrix.view(np.uint8), scales.view(np.uint8)], axis=1)
for i in range(0, len(data), 4096):
    (target / f"{i // 4096}.bin").write_bytes(data[i:i+4096].tobytes())
(target / "tokenizer.json").write_bytes(tokenizer)
print("exported", len(data), "vectors")
