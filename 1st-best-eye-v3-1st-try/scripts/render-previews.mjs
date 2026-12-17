// Renders a contact sheet of key anatomy / emotion / skin combinations via uncanny-eye-cli
// and encodes PNGs using Node's built-in zlib so they can be visually inspected directly.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import zlib from "node:zlib";

const CLI = "./target/release/uncanny-eye-cli";
const OUT_DIR = "/tmp/eye-previews";
fs.mkdirSync(OUT_DIR, { recursive: true });

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const t = Buffer.from(type, "ascii");
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
  return Buffer.concat([len, t, data, crc]);
}

function encodePng(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const raw = Buffer.alloc(height * (1 + width * 4));
  for (let y = 0; y < height; y++) {
    raw[y * (1 + width * 4)] = 0;
    rgba.copy(raw, y * (1 + width * 4) + 1, y * width * 4, (y + 1) * width * 4);
  }
  const idat = zlib.deflateSync(raw, { level: 6 });
  return Buffer.concat([
    sig,
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", idat),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

function renderTile(w, h, args) {
  const rawPath = `${OUT_DIR}/tile.rgba`;
  execFileSync(CLI, ["--width", String(w), "--height", String(h), "--zoom", "1.12", ...args, "--dump-raw", rawPath]);
  return fs.readFileSync(rawPath);
}

function makeSheet(filename, cols, rows, tw, th, tiles) {
  const W = cols * tw;
  const H = rows * th;
  const out = Buffer.alloc(W * H * 4);
  for (let i = 0; i < tiles.length; i++) {
    const cx = i % cols;
    const cy = Math.floor(i / cols);
    const tile = renderTile(tw, th, tiles[i]);
    for (let y = 0; y < th; y++) {
      tile.copy(out, ((cy * th + y) * W + cx * tw) * 4, y * tw * 4, (y + 1) * tw * 4);
    }
  }
  fs.writeFileSync(`${OUT_DIR}/${filename}`, encodePng(W, H, out));
  console.log(`Saved ${OUT_DIR}/${filename} (${W}x${H})`);
}

// Sheet 1: 3x4 core emotions across Entity, Masculine (v1), Feminine (v2)
makeSheet("sheet_emotions.png", 4, 3, 360, 220, [
  ["--anatomy", "entity", "--emotion", "neutral", "--iris", "ochre"],
  ["--anatomy", "entity", "--emotion", "rage", "--iris", "amber"],
  ["--anatomy", "entity", "--emotion", "love", "--iris", "cephalopod"],
  ["--anatomy", "entity", "--emotion", "strongly-in-love", "--iris", "crimson"],

  ["--anatomy", "masculine", "--emotion", "neutral", "--iris", "steel", "--skin", "fair"],
  ["--anatomy", "masculine", "--emotion", "rage", "--iris", "steel", "--skin", "fair"],
  ["--anatomy", "masculine", "--emotion", "love", "--iris", "steel", "--skin", "fair"],
  ["--anatomy", "masculine", "--emotion", "strongly-in-love", "--iris", "sapphire", "--skin", "fair"],

  ["--anatomy", "feminine", "--emotion", "neutral", "--iris", "sapphire", "--skin", "very-fair"],
  ["--anatomy", "feminine", "--emotion", "rage", "--iris", "crimson", "--skin", "very-fair"],
  ["--anatomy", "feminine", "--emotion", "love", "--iris", "amethyst-rose", "--skin", "very-fair"],
  ["--anatomy", "feminine", "--emotion", "strongly-in-love", "--iris", "amethyst-rose", "--skin", "very-fair"],
]);

// Sheet 2: Skin tone extremes (Porcelain White, Medium, Deep Black) on Masculine & Feminine + Sadness + Feminine with brow
makeSheet("sheet_skins.png", 4, 2, 360, 220, [
  ["--anatomy", "masculine", "--emotion", "neutral", "--iris", "steel", "--skin", "porcelain-white"],
  ["--anatomy", "masculine", "--emotion", "neutral", "--iris", "amber", "--skin", "medium"],
  ["--anatomy", "masculine", "--emotion", "neutral", "--iris", "obsidian-silver", "--skin", "deep-black"],
  ["--anatomy", "masculine", "--emotion", "sadness", "--iris", "steel", "--skin", "very-dark"],

  ["--anatomy", "feminine", "--emotion", "neutral", "--iris", "sapphire", "--skin", "porcelain-white"],
  ["--anatomy", "feminine", "--emotion", "neutral", "--iris", "honey", "--skin", "dark"],
  ["--anatomy", "feminine", "--emotion", "neutral", "--iris", "celestial-jade", "--skin", "deep-black"],
  ["--anatomy", "feminine", "--emotion", "neutral", "--iris", "sapphire", "--skin", "porcelain-white", "--brow", "1"],
]);
