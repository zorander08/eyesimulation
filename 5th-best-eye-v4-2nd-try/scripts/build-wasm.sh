#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

wasm-pack build crates/uncanny-wasm --release --target web --out-dir pkg --no-opt
mkdir -p src/wasm/pkg
cp crates/uncanny-wasm/pkg/uncanny_wasm.js crates/uncanny-wasm/pkg/uncanny_wasm.d.ts src/wasm/pkg/

# Prevent Vite from attempting to bundle an external relative .wasm URL when we embed it inline
node -e '
const fs = require("fs");
let js = fs.readFileSync("src/wasm/pkg/uncanny_wasm.js", "utf8");
js = js.replace(/new URL\([^\)]*uncanny_wasm_bg\.wasm[^\)]*\)/g, "undefined");
fs.writeFileSync("src/wasm/pkg/uncanny_wasm.js", js);
const b64 = fs.readFileSync("crates/uncanny-wasm/pkg/uncanny_wasm_bg.wasm").toString("base64");
fs.writeFileSync("src/wasm/wasmBytes.ts", "// Auto-generated inline WASM payload for single-file offline builds\nexport const WASM_BASE64 = \"" + b64 + "\";\n");
console.log("Embedded WASM:", fs.statSync("crates/uncanny-wasm/pkg/uncanny_wasm_bg.wasm").size, "bytes");
'
