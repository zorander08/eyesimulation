#!/usr/bin/env bash
set -euo pipefail

# Build the Rust/WASM core (wasm32-unknown-unknown) and inline it into src/wasm/eyeWasmBytes.ts
# so Vite + vite-plugin-singlefile produces a 100% offline dist/index.html.
cargo build --release -p eye-wasm --target wasm32-unknown-unknown

node -e '
const fs = require("fs");
const wasmPath = "target/wasm32-unknown-unknown/release/eye_wasm.wasm";
const outPath = "src/wasm/eyeWasmBytes.ts";
const b = fs.readFileSync(wasmPath);
fs.writeFileSync(
  outPath,
  `// Auto-generated from ${wasmPath} (${b.length} bytes)\n` +
  `export const EYE_WASM_BYTE_LENGTH = ${b.length};\n` +
  `export const EYE_WASM_BASE64 = "${b.toString("base64")}";\n`
);
console.log(`Embedded ${wasmPath} (${b.length} bytes) -> ${outPath}`);
'
