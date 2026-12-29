"""Pinned multilingual E5 artifacts for Transformers.js. No model-supplied code runs."""
from pathlib import Path
from hashlib import sha256
from urllib.request import urlopen
import time

base = "https://huggingface.co/Xenova/multilingual-e5-small/resolve/761b726dd34fb83930e26aab4e9ac3899aa1fa78/"
files = {
    "config.json": "cb99455288675345e1a4f411438d5d0adbba5fbd3a67ea4fb03c015433b996c1",
    "tokenizer.json": "0b44a9d7b51c3c62626640cda0e2c2f70fdacdc25bbbd68038369d14ebdf4c39",
    "tokenizer_config.json": "a1d6bc8734a6f635dc158508bef000f8e2e5a759c7d92f984b2c86e5ff53425b",
    "onnx/model_int8.onnx": "4d24e2bc01a447951524466ef533e52944bf48509e6552810bcee1a2711cb02c",
}
root=Path(".models/e5")
root.mkdir(exist_ok=True,parents=True)
(root/"ready").unlink(missing_ok=True)
for name, expected in files.items():
    target=root/name
    if target.exists() and sha256(target.read_bytes()).hexdigest()==expected:
        continue
    target.parent.mkdir(exist_ok=True,parents=True)
    for attempt in range(3):
        try:
            with urlopen(base+name+("?download=true" if attempt else ""), timeout=65) as response:
                data=response.read(125000000)
            if sha256(data).hexdigest()!=expected:
                raise ValueError("unexpected asset hash")
            target.write_bytes(data)
            break
        except Exception:
            if attempt==2:
                print("Unable to verify",name,"using fallback")
                raise SystemExit(0)
            time.sleep(2)
(root/"ready").write_text("verified")
print("Verified pinned E5 model")
