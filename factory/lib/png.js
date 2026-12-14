'use strict';
// factory/lib/png.js — minimal zero-dependency PNG decoder (8-bit, colorType 2/6, non-interlaced)
// and a tolerance-based image diff. Uses Node's zlib; no external libraries.
const zlib = require('zlib');

function decode(buf) {
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error('not a PNG');
  let pos = 8, width = 0, height = 0, bitDepth = 0, colorType = 0, interlace = 0;
  const idat = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString('ascii', pos + 4, pos + 8);
    const data = buf.slice(pos + 8, pos + 8 + len);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0); height = data.readUInt32BE(4);
      bitDepth = data[8]; colorType = data[9]; interlace = data[12];
    } else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
    pos += 12 + len;
  }
  if (bitDepth !== 8) throw new Error('unsupported bit depth ' + bitDepth);
  if (interlace !== 0) throw new Error('interlaced PNG unsupported');
  const bpp = colorType === 6 ? 4 : (colorType === 2 ? 3 : (colorType === 0 ? 1 : -1));
  if (bpp < 0) throw new Error('unsupported color type ' + colorType);
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const stride = width * bpp;
  const out = Buffer.alloc(width * height * bpp);
  let rp = 0;
  for (let y = 0; y < height; y++) {
    const filter = raw[rp++];
    const line = raw.slice(rp, rp + stride); rp += stride;
    const prev = y > 0 ? out.slice((y - 1) * stride, y * stride) : Buffer.alloc(stride);
    const cur = out.slice(y * stride, (y + 1) * stride);
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? cur[x - bpp] : 0;
      const b = prev[x];
      const c = x >= bpp ? prev[x - bpp] : 0;
      let v = line[x];
      if (filter === 1) v = (v + a) & 0xff;
      else if (filter === 2) v = (v + b) & 0xff;
      else if (filter === 3) v = (v + ((a + b) >> 1)) & 0xff;
      else if (filter === 4) {
        const pa = Math.abs(b - c), pb = Math.abs(a - c), pc = Math.abs(a + b - 2 * c);
        v = (v + (pa <= pb && pa <= pc ? a : (pb <= pc ? b : c))) & 0xff;
      }
      cur[x] = v;
    }
  }
  return { width, height, bpp, data: out };
}

// Tolerance diff. Returns changed-pixel ratio + clustered bounding boxes of changed regions.
function diff(imgA, imgB, opts) {
  opts = opts || {};
  const tol = opts.tolerance || 12;
  const regionMin = opts.regionMin || 64;
  if (imgA.width !== imgB.width || imgA.height !== imgB.height) {
    return { sizeMismatch: true, changedRatio: 1, regions: [] };
  }
  const { width, height, bpp } = imgA;
  const changed = new Uint8Array(width * height);
  let n = 0;
  for (let i = 0; i < width * height; i++) {
    const o = i * bpp;
    let d = 0;
    for (let c = 0; c < bpp; c++) {
      const dv = Math.abs(imgA.data[o + c] - imgB.data[o + c]);
      if (dv > d) d = dv;
    }
    if (d > tol) { changed[i] = 1; n++; }
  }
  // coarse region clustering on a 32px grid (good enough for regression reports)
  const regions = {};
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (!changed[y * width + x]) continue;
    const gx = Math.floor(x / 32), gy = Math.floor(y / 32), k = gx + ',' + gy;
    const r = regions[k] = regions[k] || { x0: Infinity, y0: Infinity, x1: -1, y1: -1, count: 0 };
    if (x < r.x0) r.x0 = x; if (x > r.x1) r.x1 = x;
    if (y < r.y0) r.y0 = y; if (y > r.y1) r.y1 = y;
    r.count++;
  }
  const out = Object.entries(regions)
    .filter(([, r]) => r.count >= regionMin)
    .map(([k, r]) => ({ x: r.x0, y: r.y0, w: r.x1 - r.x0 + 1, h: r.y1 - r.y0 + 1, changedPixels: r.count }))
    .sort((a, b) => b.changedPixels - a.changedPixels).slice(0, 12);
  return { sizeMismatch: false, changedPixels: n, totalPixels: width * height,
    changedRatio: +(n / (width * height)).toFixed(5), regions: out };
}

function diffFiles(pathA, pathB, opts) {
  const fs = require('fs');
  return diff(decode(fs.readFileSync(pathA)), decode(fs.readFileSync(pathB)), opts);
}

module.exports = { decode, diff, diffFiles };
