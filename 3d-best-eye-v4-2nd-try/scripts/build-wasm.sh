#!/usr/bin/env bash
set -euo pipefail

wasm-pack build crates/eye-wasm --target web --release --no-opt --out-dir ../../src/wasm/pkg
rm -f src/wasm/pkg/.gitignore src/wasm/pkg/package.json

node -e '
const fs = require("fs");
const bytes = fs.readFileSync("src/wasm/pkg/eye_wasm_bg.wasm");
fs.writeFileSync("src/wasm/wasmBytes.ts", "export const EYE_WASM_BASE64 = \"" + bytes.toString("base64") + "\";\n");
// Remove fallback `new URL("eye_wasm_bg.wasm", import.meta.url)` so vite-plugin-singlefile
// does not inline a duplicate copy of the WASM binary alongside wasmBytes.ts.
let js = fs.readFileSync("src/wasm/pkg/eye_wasm.js", "utf8");
js = js.replace(/module_or_path\s*=\s*new URL\([^)]*\);/g, "throw new Error(\"Pass WASM bytes directly\");");
fs.writeFileSync("src/wasm/pkg/eye_wasm.js", js);
fs.unlinkSync("src/wasm/pkg/eye_wasm_bg.wasm");
console.log("Embedded eye_wasm_bg.wasm:", (bytes.length / 1024).toFixed(1), "KB raw");
'
