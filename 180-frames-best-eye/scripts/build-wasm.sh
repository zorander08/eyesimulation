#!/usr/bin/env bash
set -euo pipefail

export PATH="${HOME}/.cargo/bin:${PATH}"

echo "Building eye-wasm (release, wasm32-unknown-unknown)..."
cargo build --release --target wasm32-unknown-unknown -p eye-wasm

python3 - <<'PY'
import base64
from pathlib import Path

wasm = Path('target/wasm32-unknown-unknown/release/eye_wasm.wasm').read_bytes()
b64 = base64.b64encode(wasm).decode('ascii')
out = Path('src/eye/wasmBytes.ts')
out.write_text(
    '// Auto-generated from crates/eye-wasm (release, wasm32-unknown-unknown).\n'
    f'// Raw size: {len(wasm)} bytes\n'
    f'export const EYE_WASM_BASE64 = "{b64}";\n'
    f'export const EYE_WASM_BYTES_LEN = {len(wasm)};\n',
    encoding='utf-8',
)
print(f'Updated {out} ({len(wasm)} bytes raw, {len(b64)} chars base64)')
PY
