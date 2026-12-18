import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(path.join(process.cwd(), "package.json"));
const sharp = require("sharp");

const ROOT = process.cwd();
const OUT_SPRITES = path.join(ROOT, "public/assets/sprites");
const OUT_TEXTURES = path.join(ROOT, "public/assets/textures");

fs.mkdirSync(OUT_SPRITES, { recursive: true });
fs.mkdirSync(OUT_TEXTURES, { recursive: true });

function pad4(n) {
  return String(n).padStart(4, "0");
}

function range(a, b) {
  const out = [];
  for (let i = a; i <= b; i++) out.push(i);
  return out;
}

async function getAlphaBounds(filePath, stride = 2) {
  const { data, info } = await sharp(filePath)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const w = info.width;
  const h = info.height;
  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < h; y += stride) {
    const rowOff = y * w * 4;
    for (let x = 0; x < w; x += stride) {
      if (data[rowOff + x * 4 + 3] >= 40) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  return { width: w, height: h, minX, minY, maxX, maxY };
}

async function packSpriteSheet({
  name,
  srcDir,
  filePrefix,
  clips,
  cellW,
  cellH,
  cols,
  refClipName,
}) {
  // Collect unique ordered frame numbers
  const frameSet = new Set();
  const clipFrameLists = {};
  for (const [clipName, def] of Object.entries(clips)) {
    if (def.reuseFrom) continue;
    const nums = range(def.from, def.to);
    clipFrameLists[clipName] = nums;
    for (const n of nums) frameSet.add(n);
  }

  const uniqueFrames = [...frameSet];
  const frameIndexMap = new Map();
  uniqueFrames.forEach((n, idx) => frameIndexMap.set(n, idx));

  const framePath = (n) => path.join(srcDir, `${filePrefix}${pad4(n)}.png`);

  // Measure reference frame (first frame of refClipName) for anchor & bodyHeight
  const refNum = clipFrameLists[refClipName][0];
  const refBounds = await getAlphaBounds(framePath(refNum), 1);
  const idleCenterX = Math.round((refBounds.minX + refBounds.maxX) * 0.5);
  const idleTopY = refBounds.minY;
  const idleBottomY = refBounds.maxY;

  // Union bounding box across all selected frames
  let uMinX = refBounds.minX;
  let uMinY = refBounds.minY;
  let uMaxX = refBounds.maxX;
  let uMaxY = refBounds.maxY;

  for (let i = 0; i < uniqueFrames.length; i += 12) {
    const batch = uniqueFrames.slice(i, i + 12);
    const boundsList = await Promise.all(
      batch.map((n) => getAlphaBounds(framePath(n), 2)),
    );
    for (const b of boundsList) {
      if (b.maxX < 0) continue;
      if (b.minX < uMinX) uMinX = b.minX;
      if (b.minY < uMinY) uMinY = b.minY;
      if (b.maxX > uMaxX) uMaxX = b.maxX;
      if (b.maxY > uMaxY) uMaxY = b.maxY;
    }
  }

  const pad = 20;
  const srcW = refBounds.width;
  const srcH = refBounds.height;
  const rawMinX = Math.max(0, uMinX - pad);
  const rawMaxX = Math.min(srcW - 1, uMaxX + pad);
  const rawMinY = Math.max(0, uMinY - pad);
  const rawMaxY = Math.min(srcH - 1, uMaxY + pad);

  // Keep idleCenterX horizontally centered in the crop box
  const halfW = Math.max(idleCenterX - rawMinX, rawMaxX - idleCenterX);
  const cropLeft = Math.max(0, idleCenterX - halfW);
  const cropRight = Math.min(srcW - 1, idleCenterX + halfW);
  const cropW = cropRight - cropLeft + 1;
  const cropH = rawMaxY - rawMinY + 1;

  // Fit uniformly inside cellW x cellH
  const scale = Math.min((cellW - 4) / cropW, (cellH - 4) / cropH);
  const scaledW = Math.max(1, Math.round(cropW * scale));
  const scaledH = Math.max(1, Math.round(cropH * scale));
  const pasteLeft = Math.floor((cellW - scaledW) * 0.5);
  const pasteTop = Math.floor((cellH - scaledH) * 0.5);

  const anchorX = Number(
    (pasteLeft + (idleCenterX - cropLeft) * scale).toFixed(2),
  );
  const anchorY = Number(
    (pasteTop + (idleBottomY - rawMinY) * scale).toFixed(2),
  );
  const bodyHeight = Number(((idleBottomY - idleTopY) * scale).toFixed(2));

  const rows = Math.ceil(uniqueFrames.length / cols);
  const sheetW = cols * cellW;
  const sheetH = rows * cellH;
  const composites = [];

  for (let i = 0; i < uniqueFrames.length; i += 10) {
    const batch = uniqueFrames.slice(i, i + 10);
    const bufs = await Promise.all(
      batch.map((n) =>
        sharp(framePath(n))
          .ensureAlpha()
          .extract({
            left: cropLeft,
            top: rawMinY,
            width: cropW,
            height: cropH,
          })
          .resize(scaledW, scaledH, { fit: "fill" })
          .png()
          .toBuffer(),
      ),
    );
    for (let j = 0; j < batch.length; j++) {
      const idx = i + j;
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      composites.push({
        input: bufs[j],
        left: col * cellW + pasteLeft,
        top: row * cellH + pasteTop,
      });
    }
  }

  const outWebp = path.join(OUT_SPRITES, `${name}.webp`);
  await sharp({
    create: {
      width: sheetW,
      height: sheetH,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite(composites)
    .webp({ quality: 88, alphaQuality: 95, effort: 5 })
    .toFile(outWebp);

  // Build clip manifest
  const manifestClips = {};
  for (const [clipName, def] of Object.entries(clips)) {
    if (def.reuseFrom) {
      const baseStart = frameIndexMap.get(clipFrameLists[def.reuseFrom][0]);
      manifestClips[clipName] = {
        start: baseStart + (def.offset || 0),
        count: def.count || 1,
        fps: def.fps,
        loop: def.loop,
      };
    } else {
      const nums = clipFrameLists[clipName];
      manifestClips[clipName] = {
        start: frameIndexMap.get(nums[0]),
        count: nums.length,
        fps: def.fps,
        loop: def.loop,
      };
    }
  }

  const manifest = {
    name,
    cellW,
    cellH,
    cols,
    rows,
    frameCount: uniqueFrames.length,
    sheetW,
    sheetH,
    anchorX,
    anchorY,
    bodyHeight,
    clips: manifestClips,
  };

  const outJson = path.join(OUT_SPRITES, `${name}.json`);
  fs.writeFileSync(outJson, JSON.stringify(manifest, null, 2));

  return {
    outWebp,
    outJson,
    sheetW,
    sheetH,
    frameCount: uniqueFrames.length,
    bytes: fs.statSync(outWebp).size,
  };
}

async function packGridSpriteSheet({
  name,
  srcPath,
  gridCols,
  gridRows,
  cellW,
  cellH,
  clips,
}) {
  const { data: srcData, info } = await sharp(srcPath)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const srcCellW = Math.floor(info.width / gridCols);
  const srcCellH = Math.floor(info.height / gridRows);
  const sampleOff = (8 * info.width + 8) * 4;
  const bgR = srcData[sampleOff];
  const bgG = srcData[sampleOff + 1];
  const bgB = srcData[sampleOff + 2];

  const totalCells = gridCols * gridRows;
  const cleanedCells = [];
  const cellBounds = [];

  for (let cellIdx = 0; cellIdx < totalCells; cellIdx++) {
    const gc = cellIdx % gridCols;
    const gr = Math.floor(cellIdx / gridCols);
    const ox = gc * srcCellW;
    const oy = gr * srcCellH;

    const buf = await sharp(srcPath)
      .extract({ left: ox, top: oy, width: srcCellW, height: srcCellH })
      .ensureAlpha()
      .raw()
      .toBuffer();

    const total = srcCellW * srcCellH;
    const cleared = new Uint8Array(total);
    const visited = new Uint8Array(total);
    const queue = new Int32Array(total);
    let qHead = 0;
    let qTail = 0;

    const isOuterGreen = (idx) => {
      const o = idx * 4;
      const r = buf[o];
      const g = buf[o + 1];
      const b = buf[o + 2];
      const dist = Math.hypot(r - bgR, g - bgG, b - bgB);
      return dist < 68 && g > r + 40 && g > b + 30 && r < 98;
    };

    const tryPush = (idx) => {
      if (visited[idx]) return;
      visited[idx] = 1;
      if (isOuterGreen(idx)) {
        queue[qTail++] = idx;
      }
    };

    for (let x = 0; x < srcCellW; x++) {
      tryPush(x);
      tryPush((srcCellH - 1) * srcCellW + x);
    }
    for (let y = 1; y < srcCellH - 1; y++) {
      tryPush(y * srcCellW);
      tryPush(y * srcCellW + (srcCellW - 1));
    }

    while (qHead < qTail) {
      const idx = queue[qHead++];
      cleared[idx] = 1;
      buf[idx * 4 + 3] = 0;
      const x = idx % srcCellW;
      const y = (idx - x) / srcCellW;
      if (x > 0) tryPush(idx - 1);
      if (x < srcCellW - 1) tryPush(idx + 1);
      if (y > 0) tryPush(idx - srcCellW);
      if (y < srcCellH - 1) tryPush(idx + srcCellW);
    }

    // Also clear enclosed flat/shadow green-screen pockets inside leg loops
    for (let idx = 0; idx < total; idx++) {
      if (cleared[idx]) continue;
      const o = idx * 4;
      const r = buf[o];
      const g = buf[o + 1];
      const b = buf[o + 2];
      const dist = Math.hypot(r - bgR, g - bgG, b - bgB);
      if (dist < 95 && g > r + 35 && g > b + 25 && r < 85) {
        cleared[idx] = 1;
        buf[o + 3] = 0;
      }
    }

    // Light anti-alias feather on pixels directly touching cleared background
    for (let y = 1; y < srcCellH - 1; y++) {
      for (let x = 1; x < srcCellW - 1; x++) {
        const idx = y * srcCellW + x;
        if (cleared[idx]) continue;
        if (
          cleared[idx - 1] ||
          cleared[idx + 1] ||
          cleared[idx - srcCellW] ||
          cleared[idx + srcCellW]
        ) {
          const o = idx * 4;
          const r = buf[o];
          const g = buf[o + 1];
          const b = buf[o + 2];
          const dist = Math.hypot(r - bgR, g - bgG, b - bgB);
          if (dist < 105 && g > Math.max(r, b) + 18 && r < 115) {
            const factor = Math.max(0.15, (dist - 50) / 55);
            buf[o + 3] = Math.round(buf[o + 3] * factor);
            buf[o + 1] = Math.min(g, Math.max(r, b) + 14);
          }
        }
      }
    }

    // Measure alpha bounds for this cell
    let minX = srcCellW;
    let minY = srcCellH;
    let maxX = -1;
    let maxY = -1;
    for (let y = 0; y < srcCellH; y++) {
      const rowOff = y * srcCellW * 4;
      for (let x = 0; x < srcCellW; x++) {
        if (buf[rowOff + x * 4 + 3] >= 40) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    cleanedCells.push(buf);
    cellBounds.push({ minX, minY, maxX, maxY });
  }

  const refBounds = cellBounds[0];
  const idleCenterX = Math.round((refBounds.minX + refBounds.maxX) * 0.5);
  const idleTopY = refBounds.minY;
  const idleBottomY = refBounds.maxY;

  let uMinX = refBounds.minX;
  let uMinY = refBounds.minY;
  let uMaxX = refBounds.maxX;
  let uMaxY = refBounds.maxY;
  for (const b of cellBounds) {
    if (b.maxX < 0) continue;
    if (b.minX < uMinX) uMinX = b.minX;
    if (b.minY < uMinY) uMinY = b.minY;
    if (b.maxX > uMaxX) uMaxX = b.maxX;
    if (b.maxY > uMaxY) uMaxY = b.maxY;
  }

  const pad = 12;
  const rawMinX = Math.max(0, uMinX - pad);
  const rawMaxX = Math.min(srcCellW - 1, uMaxX + pad);
  const rawMinY = Math.max(0, uMinY - pad);
  const rawMaxY = Math.min(srcCellH - 1, uMaxY + pad);

  const halfW = Math.max(idleCenterX - rawMinX, rawMaxX - idleCenterX);
  const cropLeft = Math.max(0, idleCenterX - halfW);
  const cropRight = Math.min(srcCellW - 1, idleCenterX + halfW);
  const cropW = cropRight - cropLeft + 1;
  const cropH = rawMaxY - rawMinY + 1;

  const scale = Math.min((cellW - 4) / cropW, (cellH - 4) / cropH);
  const scaledW = Math.max(1, Math.round(cropW * scale));
  const scaledH = Math.max(1, Math.round(cropH * scale));
  const pasteLeft = Math.floor((cellW - scaledW) * 0.5);
  const pasteTop = Math.floor((cellH - scaledH) * 0.5);

  const anchorX = Number(
    (pasteLeft + (idleCenterX - cropLeft) * scale).toFixed(2),
  );
  const anchorY = Number(
    (pasteTop + (idleBottomY - rawMinY) * scale).toFixed(2),
  );
  const bodyHeight = Number(((idleBottomY - idleTopY) * scale).toFixed(2));

  const sheetW = gridCols * cellW;
  const sheetH = gridRows * cellH;
  const composites = [];

  for (let i = 0; i < totalCells; i++) {
    const col = i % gridCols;
    const row = Math.floor(i / gridCols);
    const resized = await sharp(cleanedCells[i], {
      raw: { width: srcCellW, height: srcCellH, channels: 4 },
    })
      .extract({ left: cropLeft, top: rawMinY, width: cropW, height: cropH })
      .resize(scaledW, scaledH, { fit: "fill" })
      .png()
      .toBuffer();

    composites.push({
      input: resized,
      left: col * cellW + pasteLeft,
      top: row * cellH + pasteTop,
    });
  }

  const outWebp = path.join(OUT_SPRITES, `${name}.webp`);
  await sharp({
    create: {
      width: sheetW,
      height: sheetH,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite(composites)
    .webp({ quality: 88, alphaQuality: 95, effort: 5 })
    .toFile(outWebp);

  const manifest = {
    name,
    cellW,
    cellH,
    cols: gridCols,
    rows: gridRows,
    frameCount: totalCells,
    sheetW,
    sheetH,
    anchorX,
    anchorY,
    bodyHeight,
    clips,
  };
  const outJson = path.join(OUT_SPRITES, `${name}.json`);
  fs.writeFileSync(outJson, JSON.stringify(manifest, null, 2));

  return {
    outWebp,
    outJson,
    sheetW,
    sheetH,
    frameCount: totalCells,
    bytes: fs.statSync(outWebp).size,
  };
}

async function extractProp(srcRelPath, rect, outName, maxDim) {
  const srcPath = path.join(ROOT, srcRelPath);
  const { data, info } = await sharp(srcPath)
    .extract(rect)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const w = info.width;
  const h = info.height;
  const total = w * h;
  const cleared = new Uint8Array(total);
  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);
  let qHead = 0;
  let qTail = 0;

  const isBgWhite = (idx) => {
    const o = idx * 4;
    const r = data[o];
    const g = data[o + 1];
    const b = data[o + 2];
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    return r >= 230 && g >= 230 && b >= 230 && maxC - minC <= 22;
  };

  const tryPush = (idx) => {
    if (visited[idx]) return;
    visited[idx] = 1;
    if (isBgWhite(idx)) {
      queue[qTail++] = idx;
    }
  };

  // Seed BFS from all 4 edges
  for (let x = 0; x < w; x++) {
    tryPush(x);
    tryPush((h - 1) * w + x);
  }
  for (let y = 1; y < h - 1; y++) {
    tryPush(y * w);
    tryPush(y * w + (w - 1));
  }

  while (qHead < qTail) {
    const idx = queue[qHead++];
    cleared[idx] = 1;
    data[idx * 4 + 3] = 0;
    const x = idx % w;
    const y = (idx - x) / w;
    if (x > 0) tryPush(idx - 1);
    if (x < w - 1) tryPush(idx + 1);
    if (y > 0) tryPush(idx - w);
    if (y < h - 1) tryPush(idx + w);
  }

  // Light anti-alias feather on pixels directly touching cleared background
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = y * w + x;
      if (cleared[idx]) continue;
      if (
        cleared[idx - 1] ||
        cleared[idx + 1] ||
        cleared[idx - w] ||
        cleared[idx + w]
      ) {
        const o = idx * 4;
        const minC = Math.min(data[o], data[o + 1], data[o + 2]);
        if (minC >= 200) {
          const factor = Math.max(0.15, (255 - minC) / 55);
          data[o + 3] = Math.round(data[o + 3] * factor);
        }
      }
    }
  }

  const outPath = path.join(OUT_SPRITES, outName);
  const trimmed = await sharp(data, { raw: { width: w, height: h, channels: 4 } })
    .trim({ threshold: 10 })
    .resize(maxDim, maxDim, { fit: "inside" })
    .webp({ quality: 88, alphaQuality: 95 })
    .toFile(outPath);

  return {
    outPath,
    width: trimmed.width,
    height: trimmed.height,
    bytes: fs.statSync(outPath).size,
  };
}

async function extractGreenScreenProp(srcRelPath, outName, maxW, maxH) {
  const srcPath = path.join(ROOT, srcRelPath);
  const { data, info } = await sharp(srcPath)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const w = info.width;
  const h = info.height;
  const total = w * h;
  const cleared = new Uint8Array(total);

  // Pass 1: remove global pure neon green-screen pixels (outer, scaffolding & window)
  for (let idx = 0; idx < total; idx++) {
    const o = idx * 4;
    const r = data[o];
    const g = data[o + 1];
    const b = data[o + 2];
    if (g > 140 && g - Math.max(r, b) > 70) {
      data[o + 3] = 0;
      cleared[idx] = 1;
    }
  }

  // Pass 2: 1px edge despill & anti-alias feather on pixels bordering cleared green
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = y * w + x;
      if (cleared[idx]) continue;
      if (
        cleared[idx - 1] ||
        cleared[idx + 1] ||
        cleared[idx - w] ||
        cleared[idx + w]
      ) {
        const o = idx * 4;
        const r = data[o];
        const g = data[o + 1];
        const b = data[o + 2];
        const maxRB = Math.max(r, b);
        const excess = g - maxRB;
        if (excess > 18) {
          data[o + 1] = Math.min(g, maxRB + 8);
          if (excess > 35 && g > 110) {
            const factor = Math.max(0.2, 1 - (excess - 35) / 55);
            data[o + 3] = Math.round(data[o + 3] * factor);
          }
        }
      }
    }
  }

  const outPath = path.join(OUT_SPRITES, outName);
  const trimmed = await sharp(data, { raw: { width: w, height: h, channels: 4 } })
    .trim({ threshold: 12 })
    .resize(maxW, maxH, { fit: "inside" })
    .webp({ quality: 86, alphaQuality: 95, effort: 5 })
    .toFile(outPath);

  return {
    outPath,
    width: trimmed.width,
    height: trimmed.height,
    bytes: fs.statSync(outPath).size,
  };
}

function bboxEdgeDistance(a, b) {
  const dx = a.maxX < b.minX ? b.minX - a.maxX : b.maxX < a.minX ? a.minX - b.maxX : 0;
  const dy = a.maxY < b.minY ? b.minY - a.maxY : b.maxY < a.minY ? a.minY - b.maxY : 0;
  return Math.hypot(dx, dy);
}

async function packTownsfolkSheet({ name, srcPath, outDir, cellW, cellH, clips }) {
  fs.mkdirSync(outDir, { recursive: true });
  const { data, info } = await sharp(srcPath)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const w = info.width;
  const h = info.height;
  const total = w * h;
  const sampleOff = (8 * w + 8) * 4;
  const bgR = data[sampleOff];
  const bgG = data[sampleOff + 1];
  const bgB = data[sampleOff + 2];

  const cleared = new Uint8Array(total);
  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);
  let qHead = 0;
  let qTail = 0;

  const isOuterGreen = (idx) => {
    const o = idx * 4;
    const r = data[o];
    const g = data[o + 1];
    const b = data[o + 2];
    const dist = Math.hypot(r - bgR, g - bgG, b - bgB);
    return dist < 90 && g > 140 && g - Math.max(r, b) > 55 && r < 110 && b < 110;
  };

  const tryPush = (idx) => {
    if (visited[idx]) return;
    visited[idx] = 1;
    if (isOuterGreen(idx)) {
      queue[qTail++] = idx;
    }
  };

  // Pass 1: outer BFS seeded from all 4 edges
  for (let x = 0; x < w; x++) {
    tryPush(x);
    tryPush((h - 1) * w + x);
  }
  for (let y = 1; y < h - 1; y++) {
    tryPush(y * w);
    tryPush(y * w + (w - 1));
  }

  while (qHead < qTail) {
    const idx = queue[qHead++];
    cleared[idx] = 1;
    data[idx * 4 + 3] = 0;
    const x = idx % w;
    const y = (idx - x) / w;
    if (x > 0) tryPush(idx - 1);
    if (x < w - 1) tryPush(idx + 1);
    if (y > 0) tryPush(idx - w);
    if (y < h - 1) tryPush(idx + w);
  }

  // Pass 2: enclosed pure neon-green pockets (strict thresholds preserve muted greens)
  for (let idx = 0; idx < total; idx++) {
    if (cleared[idx]) continue;
    const o = idx * 4;
    const r = data[o];
    const g = data[o + 1];
    const b = data[o + 2];
    const dist = Math.hypot(r - bgR, g - bgG, b - bgB);
    if (dist < 75 && g > 180 && g - Math.max(r, b) > 100 && r < 70 && b < 70) {
      cleared[idx] = 1;
      data[o + 3] = 0;
    }
  }

  // Pass 3: 1px edge despill & anti-alias feather on pixels touching cleared background
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = y * w + x;
      if (cleared[idx]) continue;
      if (
        cleared[idx - 1] ||
        cleared[idx + 1] ||
        cleared[idx - w] ||
        cleared[idx + w]
      ) {
        const o = idx * 4;
        const r = data[o];
        const g = data[o + 1];
        const b = data[o + 2];
        const maxRB = Math.max(r, b);
        const excess = g - maxRB;
        if (excess > 18 && g > 95) {
          data[o + 1] = Math.min(g, maxRB + 10);
          if (excess > 35 && g > 115) {
            const factor = Math.max(0.15, 1 - (excess - 35) / 60);
            data[o + 3] = Math.round(data[o + 3] * factor);
          }
        }
      }
    }
  }

  // Extract 12 frames via per-row connected components (6 columns x 2 rows)
  const midY = Math.floor(h / 2);
  const rowRanges = [
    [0, midY],
    [midY, h],
  ];
  const rawFrames = [];

  for (let rowIdx = 0; rowIdx < rowRanges.length; rowIdx++) {
    const [y0, y1] = rowRanges[rowIdx];
    const rowH = y1 - y0;
    const rowTotal = w * rowH;
    const labels = new Int32Array(rowTotal);
    const bfsQueue = new Int32Array(rowTotal);
    const comps = [];
    let nextLabel = 1;

    for (let ry = 0; ry < rowH; ry++) {
      const gy = y0 + ry;
      for (let x = 0; x < w; x++) {
        const rIdx = ry * w + x;
        if (labels[rIdx] !== 0) continue;
        if (data[(gy * w + x) * 4 + 3] < 40) continue;

        const label = nextLabel++;
        let head = 0;
        let tail = 0;
        labels[rIdx] = label;
        bfsQueue[tail++] = rIdx;

        let area = 0;
        let sumX = 0;
        let minX = w;
        let maxX = -1;
        let minY = h;
        let maxY = -1;

        while (head < tail) {
          const cur = bfsQueue[head++];
          const cx = cur % w;
          const cy = (cur - cx) / w;
          const cgy = y0 + cy;
          area++;
          sumX += cx;
          if (cx < minX) minX = cx;
          if (cx > maxX) maxX = cx;
          if (cgy < minY) minY = cgy;
          if (cgy > maxY) maxY = cgy;

          if (cx > 0) {
            const ni = cur - 1;
            if (labels[ni] === 0 && data[(cgy * w + cx - 1) * 4 + 3] >= 40) {
              labels[ni] = label;
              bfsQueue[tail++] = ni;
            }
          }
          if (cx < w - 1) {
            const ni = cur + 1;
            if (labels[ni] === 0 && data[(cgy * w + cx + 1) * 4 + 3] >= 40) {
              labels[ni] = label;
              bfsQueue[tail++] = ni;
            }
          }
          if (cy > 0) {
            const ni = cur - w;
            if (labels[ni] === 0 && data[((cgy - 1) * w + cx) * 4 + 3] >= 40) {
              labels[ni] = label;
              bfsQueue[tail++] = ni;
            }
          }
          if (cy < rowH - 1) {
            const ni = cur + w;
            if (labels[ni] === 0 && data[((cgy + 1) * w + cx) * 4 + 3] >= 40) {
              labels[ni] = label;
              bfsQueue[tail++] = ni;
            }
          }
        }

        comps.push({
          label,
          area,
          centroidX: sumX / area,
          minX,
          maxX,
          minY,
          maxY,
        });
      }
    }

    const bigComps = comps.filter((c) => c.area >= 2000);
    if (bigComps.length >= 6) {
      bigComps.sort((a, b) => b.area - a.area);
      const mainSix = bigComps.slice(0, 6).sort((a, b) => a.centroidX - b.centroidX);
      const labelToPose = new Int32Array(nextLabel);
      labelToPose.fill(-1);
      const poseBounds = mainSix.map((c, idx) => {
        labelToPose[c.label] = idx;
        return { minX: c.minX, maxX: c.maxX, minY: c.minY, maxY: c.maxY };
      });

      for (const comp of comps) {
        if (labelToPose[comp.label] !== -1 || comp.area < 4) continue;
        let bestPose = -1;
        let bestDist = Infinity;
        for (let pIdx = 0; pIdx < 6; pIdx++) {
          const d = bboxEdgeDistance(comp, mainSix[pIdx]);
          if (d < bestDist) {
            bestDist = d;
            bestPose = pIdx;
          }
        }
        if (bestPose !== -1 && bestDist <= 180) {
          labelToPose[comp.label] = bestPose;
          const pb = poseBounds[bestPose];
          if (comp.minX < pb.minX) pb.minX = comp.minX;
          if (comp.maxX > pb.maxX) pb.maxX = comp.maxX;
          if (comp.minY < pb.minY) pb.minY = comp.minY;
          if (comp.maxY > pb.maxY) pb.maxY = comp.maxY;
        }
      }

      for (let pIdx = 0; pIdx < 6; pIdx++) {
        const pb = poseBounds[pIdx];
        const fw = pb.maxX - pb.minX + 1;
        const fh = pb.maxY - pb.minY + 1;
        const fBuf = Buffer.alloc(fw * fh * 4);
        for (let gy = pb.minY; gy <= pb.maxY; gy++) {
          const ry = gy - y0;
          for (let gx = pb.minX; gx <= pb.maxX; gx++) {
            const lbl = labels[ry * w + gx];
            if (lbl > 0 && labelToPose[lbl] === pIdx) {
              const srcOff = (gy * w + gx) * 4;
              const dstOff = ((gy - pb.minY) * fw + (gx - pb.minX)) * 4;
              fBuf[dstOff] = data[srcOff];
              fBuf[dstOff + 1] = data[srcOff + 1];
              fBuf[dstOff + 2] = data[srcOff + 2];
              fBuf[dstOff + 3] = data[srcOff + 3];
            }
          }
        }
        rawFrames.push({ buf: fBuf, w: fw, h: fh });
      }
    } else {
      console.warn(
        `[packTownsfolkSheet] ${name} row ${rowIdx}: found ${bigComps.length} large components; using vertical minimum-density seam cuts.`,
      );
      const cuts = [0];
      for (let c = 1; c < 6; c++) {
        const target = Math.round((c * w) / 6);
        const searchStart = Math.max(1, target - 80);
        const searchEnd = Math.min(w - 2, target + 80);
        let bestX = target;
        let bestCount = Infinity;
        for (let x = searchStart; x <= searchEnd; x++) {
          let cnt = 0;
          for (let gy = y0; gy < y1; gy++) {
            if (data[(gy * w + x) * 4 + 3] >= 40) cnt++;
          }
          if (cnt < bestCount) {
            bestCount = cnt;
            bestX = x;
          }
        }
        cuts.push(bestX);
      }
      cuts.push(w);

      for (let pIdx = 0; pIdx < 6; pIdx++) {
        const x0 = cuts[pIdx];
        const x1 = cuts[pIdx + 1];
        const fw = x1 - x0;
        const fh = rowH;
        const fBuf = Buffer.alloc(fw * fh * 4);
        for (let gy = y0; gy < y1; gy++) {
          const srcStart = (gy * w + x0) * 4;
          const srcEnd = (gy * w + x1) * 4;
          const dstStart = (gy - y0) * fw * 4;
          data.copy(fBuf, dstStart, srcStart, srcEnd);
        }
        rawFrames.push({ buf: fBuf, w: fw, h: fh });
      }
    }
  }

  // Foot-anchored uniform alignment across all 12 frames
  const frameStats = rawFrames.map((f) => {
    let minX = f.w;
    let minY = f.h;
    let maxX = -1;
    let maxY = -1;
    for (let y = 0; y < f.h; y++) {
      for (let x = 0; x < f.w; x++) {
        if (f.buf[(y * f.w + x) * 4 + 3] >= 40) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX < 0) {
      return { ...f, minX: 0, minY: 0, maxX: 0, maxY: 0, footY: 0, footCenterX: 0 };
    }
    const footY = maxY;
    const bandTop = Math.max(minY, footY - Math.max(8, Math.round((maxY - minY) * 0.12)));
    let sumX = 0;
    let count = 0;
    for (let y = bandTop; y <= footY; y++) {
      for (let x = minX; x <= maxX; x++) {
        if (f.buf[(y * f.w + x) * 4 + 3] >= 40) {
          sumX += x;
          count++;
        }
      }
    }
    const footCenterX = count > 0 ? Math.round(sumX / count) : Math.round((minX + maxX) * 0.5);
    return { ...f, minX, minY, maxX, maxY, footY, footCenterX };
  });

  const halfW =
    Math.max(...frameStats.map((f) => Math.max(f.footCenterX - f.minX, f.maxX - f.footCenterX))) +
    8;
  const maxAbove = Math.max(...frameStats.map((f) => f.footY - f.minY)) + 8;
  const cropW = halfW * 2;
  const cropH = maxAbove + 6;
  const scale = Math.min((cellW - 4) / cropW, (cellH - 4) / cropH);
  const scaledW = Math.max(1, Math.round(cropW * scale));
  const scaledH = Math.max(1, Math.round(cropH * scale));
  const pasteLeft = Math.floor((cellW - scaledW) * 0.5);
  const pasteTop = cellH - 4 - Math.round(maxAbove * scale);

  const anchorX = Number((cellW / 2).toFixed(2));
  const anchorY = cellH - 4;
  const bodyHeight = Number(((frameStats[0].footY - frameStats[0].minY) * scale).toFixed(2));

  const gridCols = 6;
  const gridRows = 2;
  const sheetW = gridCols * cellW;
  const sheetH = gridRows * cellH;
  const composites = [];

  for (let i = 0; i < frameStats.length; i++) {
    const f = frameStats[i];
    const aligned = Buffer.alloc(cropW * cropH * 4);
    const dxOff = halfW - f.footCenterX;
    const dyOff = maxAbove - f.footY;

    for (let sy = f.minY; sy <= f.maxY; sy++) {
      const dy = sy + dyOff;
      if (dy < 0 || dy >= cropH) continue;
      for (let sx = f.minX; sx <= f.maxX; sx++) {
        const dx = sx + dxOff;
        if (dx < 0 || dx >= cropW) continue;
        const srcOff = (sy * f.w + sx) * 4;
        if (f.buf[srcOff + 3] === 0) continue;
        const dstOff = (dy * cropW + dx) * 4;
        aligned[dstOff] = f.buf[srcOff];
        aligned[dstOff + 1] = f.buf[srcOff + 1];
        aligned[dstOff + 2] = f.buf[srcOff + 2];
        aligned[dstOff + 3] = f.buf[srcOff + 3];
      }
    }

    const resized = await sharp(aligned, {
      raw: { width: cropW, height: cropH, channels: 4 },
    })
      .resize(scaledW, scaledH, { fit: "fill" })
      .png()
      .toBuffer();

    const col = i % gridCols;
    const row = Math.floor(i / gridCols);
    composites.push({
      input: resized,
      left: col * cellW + pasteLeft,
      top: row * cellH + pasteTop,
    });
  }

  const outWebp = path.join(outDir, `${name}.webp`);
  await sharp({
    create: {
      width: sheetW,
      height: sheetH,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite(composites)
    .webp({ quality: 88, alphaQuality: 95, effort: 5 })
    .toFile(outWebp);

  const manifest = {
    name,
    cellW,
    cellH,
    cols: gridCols,
    rows: gridRows,
    frameCount: frameStats.length,
    sheetW,
    sheetH,
    anchorX,
    anchorY,
    bodyHeight,
    clips,
  };
  const outJson = path.join(outDir, `${name}.json`);
  fs.writeFileSync(outJson, JSON.stringify(manifest, null, 2));

  return {
    outWebp,
    outJson,
    sheetW,
    sheetH,
    frameCount: frameStats.length,
    bytes: fs.statSync(outWebp).size,
  };
}

async function chromaKeyGreen(
  data,
  w,
  h,
  {
    extraDespill = false,
    stripGlow = false,
    despillAll = false,
    aggressiveMesh = false,
    unmixWhite = false,
  } = {},
) {
  const total = w * h;
  const sampleOff = (8 * w + 8) * 4;
  const bgR = data[sampleOff];
  const bgG = data[sampleOff + 1];
  const bgB = data[sampleOff + 2];

  const cleared = new Uint8Array(total);
  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);
  let qHead = 0;
  let qTail = 0;

  const isOuterGreen = (idx) => {
    const o = idx * 4;
    const r = data[o];
    const g = data[o + 1];
    const b = data[o + 2];
    if (stripGlow) {
      return g > Math.max(r, b) + 18;
    }
    const dist = Math.hypot(r - bgR, g - bgG, b - bgB);
    return dist < 92 && g > 140 && g - Math.max(r, b) > 55 && r < 115 && b < 115;
  };

  const tryPush = (idx) => {
    if (visited[idx]) return;
    visited[idx] = 1;
    if (isOuterGreen(idx)) {
      queue[qTail++] = idx;
    }
  };

  // Pass 1: outer BFS seeded from all 4 edges
  for (let x = 0; x < w; x++) {
    tryPush(x);
    tryPush((h - 1) * w + x);
  }
  for (let y = 1; y < h - 1; y++) {
    tryPush(y * w);
    tryPush(y * w + (w - 1));
  }

  while (qHead < qTail) {
    const idx = queue[qHead++];
    cleared[idx] = 1;
    data[idx * 4 + 3] = 0;
    const x = idx % w;
    const y = (idx - x) / w;
    if (x > 0) tryPush(idx - 1);
    if (x < w - 1) tryPush(idx + 1);
    if (y > 0) tryPush(idx - w);
    if (y < h - 1) tryPush(idx + w);
  }

  // Pass 2: enclosed neon-green pockets
  for (let idx = 0; idx < total; idx++) {
    if (cleared[idx]) continue;
    const o = idx * 4;
    const r = data[o];
    const g = data[o + 1];
    const b = data[o + 2];
    if (aggressiveMesh) {
      if (g > Math.max(r, b) + 28 && g > 70) {
        cleared[idx] = 1;
        data[o + 3] = 0;
      }
      continue;
    }
    const dist = Math.hypot(r - bgR, g - bgG, b - bgB);
    if (dist < 78 && g > 175 && g - Math.max(r, b) > 95 && r < 80 && b < 80) {
      cleared[idx] = 1;
      data[o + 3] = 0;
    }
  }

  // Pass 3: 1px edge despill & anti-alias feather on 4-neighbors of cleared pixels
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = y * w + x;
      if (cleared[idx]) continue;
      if (
        cleared[idx - 1] ||
        cleared[idx + 1] ||
        cleared[idx - w] ||
        cleared[idx + w]
      ) {
        const o = idx * 4;
        const r = data[o];
        const g = data[o + 1];
        const b = data[o + 2];
        const maxRB = Math.max(r, b);
        const excess = g - maxRB;
        if (excess > 18 && g > 95) {
          data[o + 1] = Math.min(g, maxRB + 10);
          if (excess > 35 && g > 115) {
            const factor = Math.max(0.15, 1 - (excess - 35) / 60);
            data[o + 3] = Math.round(data[o + 3] * factor);
          }
        }
      }
    }
  }

  if (aggressiveMesh) {
    for (let idx = 0; idx < total; idx++) {
      const o = idx * 4;
      if (data[o + 3] === 0) continue;
      const r = data[o];
      const g = data[o + 1];
      const b = data[o + 2];
      if (g > Math.max(r, b) + 8) {
        data[o + 1] = Math.round((r + b) * 0.5);
      }
    }
  }

  if (unmixWhite) {
    for (let idx = 0; idx < total; idx++) {
      const o = idx * 4;
      const a = data[o + 3];
      if (a === 0) continue;
      const maxRB = Math.max(data[o], data[o + 2]);
      const excess = data[o + 1] - maxRB;
      if (excess > 12) {
        data[o + 1] = maxRB;
        if (excess > 18) {
          const factor = Math.max(0, 1 - (excess - 18) / 140);
          data[o + 3] = Math.round(a * factor);
        }
      }
    }
  }

  if (despillAll) {
    for (let idx = 0; idx < total; idx++) {
      const o = idx * 4;
      const a = data[o + 3];
      if (a === 0) continue;
      const maxRB = Math.max(data[o], data[o + 2]);
      const excess = data[o + 1] - maxRB;
      if (excess > 10) {
        data[o + 1] = maxRB;
        const factor = Math.max(0, 1 - excess / 45);
        data[o + 3] = Math.round(a * factor);
      }
    }
  }

  if (extraDespill) {
    for (let idx = 0; idx < total; idx++) {
      const o = idx * 4;
      const a = data[o + 3];
      if (a > 0 && a < 250) {
        const maxRB = Math.max(data[o], data[o + 2]);
        if (data[o + 1] > maxRB + 12) {
          data[o + 1] = Math.min(data[o + 1], maxRB + 12);
        }
      }
    }
  }
}

async function extractGreenScreenRect(srcRelPath, rect, outRelPath, maxDim, opts = {}) {
  const srcPath = path.join(ROOT, srcRelPath);
  const { data, info } = await sharp(srcPath)
    .extract(rect)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  await chromaKeyGreen(data, info.width, info.height, opts);

  if (Array.isArray(opts.maskOut)) {
    for (const m of opts.maskOut) {
      const xStart = Math.max(0, m.x);
      const yStart = Math.max(0, m.y);
      const xEnd = Math.min(info.width, m.x + m.w);
      const yEnd = Math.min(info.height, m.y + m.h);
      for (let py = yStart; py < yEnd; py++) {
        for (let px = xStart; px < xEnd; px++) {
          data[(py * info.width + px) * 4 + 3] = 0;
        }
      }
    }
  }

  const outPath = path.join(OUT_SPRITES, outRelPath);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const trimmed = await sharp(data, {
    raw: { width: info.width, height: info.height, channels: 4 },
  })
    .trim({ threshold: 10 })
    .resize(maxDim, maxDim, { fit: "inside" })
    .webp({ quality: 88, alphaQuality: 95, effort: 5 })
    .toFile(outPath);

  return {
    outPath,
    width: trimmed.width,
    height: trimmed.height,
    bytes: fs.statSync(outPath).size,
  };
}

async function packEliteCoffin(srcPath, outDir) {
  fs.mkdirSync(outDir, { recursive: true });
  const { data, info } = await sharp(srcPath)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const W = info.width;
  const H = info.height;
  await chromaKeyGreen(data, W, H);

  const rects = [
    { left: 130, top: 230, width: 730, height: 430 },
    { left: 980, top: 230, width: 730, height: 430 },
    { left: 1830, top: 230, width: 730, height: 430 },
    { left: 130, top: 880, width: 730, height: 515 },
    { left: 980, top: 880, width: 760, height: 515 },
    { left: 1830, top: 880, width: 760, height: 515 },
  ];

  const rawFrames = rects.map((r) => {
    const fBuf = Buffer.alloc(r.width * r.height * 4);
    let minX = r.width;
    let minY = r.height;
    let maxX = -1;
    let maxY = -1;
    for (let y = 0; y < r.height; y++) {
      for (let x = 0; x < r.width; x++) {
        const srcOff = ((r.top + y) * W + (r.left + x)) * 4;
        const dstOff = (y * r.width + x) * 4;
        const a = data[srcOff + 3];
        fBuf[dstOff] = data[srcOff];
        fBuf[dstOff + 1] = data[srcOff + 1];
        fBuf[dstOff + 2] = data[srcOff + 2];
        fBuf[dstOff + 3] = a;
        if (a >= 40) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    return { buf: fBuf, w: r.width, h: r.height, minX, minY, maxX, maxY };
  });

  const frame0 = rawFrames[0];
  const baseHalfSpan = Math.round((frame0.maxX - frame0.minX) * 0.5);
  const frames = rawFrames.map((f) => ({
    ...f,
    refX: f.minX + baseHalfSpan,
    refY: f.maxY,
  }));

  const cellW = 256;
  const cellH = 144;
  const cols = 3;
  const rows = 2;

  const halfW =
    Math.max(...frames.map((f) => Math.max(f.refX - f.minX, f.maxX - f.refX))) + 8;
  const maxAbove = Math.max(...frames.map((f) => f.refY - f.minY)) + 8;
  const cropW = halfW * 2;
  const cropH = maxAbove + 6;
  const scale = Math.min((cellW - 4) / cropW, (cellH - 4) / cropH);
  const scaledW = Math.max(1, Math.round(cropW * scale));
  const scaledH = Math.max(1, Math.round(cropH * scale));
  const pasteLeft = Math.floor((cellW - scaledW) * 0.5);
  const pasteTop = cellH - 4 - Math.round(maxAbove * scale);

  const anchorX = 128;
  const anchorY = 140;
  const bodyHeight = Number(((frame0.maxY - frame0.minY) * scale).toFixed(2));
  const sheetW = cols * cellW;
  const sheetH = rows * cellH;
  const composites = [];

  for (let i = 0; i < frames.length; i++) {
    const f = frames[i];
    const aligned = Buffer.alloc(cropW * cropH * 4);
    const dxOff = halfW - f.refX;
    const dyOff = maxAbove - f.refY;
    for (let sy = f.minY; sy <= f.maxY; sy++) {
      const dy = sy + dyOff;
      if (dy < 0 || dy >= cropH) continue;
      for (let sx = f.minX; sx <= f.maxX; sx++) {
        const dx = sx + dxOff;
        if (dx < 0 || dx >= cropW) continue;
        const srcOff = (sy * f.w + sx) * 4;
        if (f.buf[srcOff + 3] === 0) continue;
        const dstOff = (dy * cropW + dx) * 4;
        aligned[dstOff] = f.buf[srcOff];
        aligned[dstOff + 1] = f.buf[srcOff + 1];
        aligned[dstOff + 2] = f.buf[srcOff + 2];
        aligned[dstOff + 3] = f.buf[srcOff + 3];
      }
    }
    const resized = await sharp(aligned, {
      raw: { width: cropW, height: cropH, channels: 4 },
    })
      .resize(scaledW, scaledH, { fit: "fill" })
      .png()
      .toBuffer();

    const col = i % cols;
    const row = Math.floor(i / cols);
    composites.push({
      input: resized,
      left: col * cellW + pasteLeft,
      top: row * cellH + pasteTop,
    });
  }

  const outWebp = path.join(outDir, "elite_coffin.webp");
  await sharp({
    create: {
      width: sheetW,
      height: sheetH,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite(composites)
    .webp({ quality: 88, alphaQuality: 95, effort: 5 })
    .toFile(outWebp);

  const manifest = {
    name: "elite_coffin",
    cellW,
    cellH,
    cols,
    rows,
    frameCount: frames.length,
    sheetW,
    sheetH,
    anchorX,
    anchorY,
    bodyHeight,
    clips: {
      closed: { start: 0, count: 1, fps: 1, loop: "once" },
      opening: { start: 0, count: 6, fps: 10, loop: "once" },
      open: { start: 5, count: 1, fps: 1, loop: "once" },
    },
  };
  const outJson = path.join(outDir, "elite_coffin.json");
  fs.writeFileSync(outJson, JSON.stringify(manifest, null, 2));

  return {
    outWebp,
    outJson,
    sheetW,
    sheetH,
    frameCount: frames.length,
    bytes: fs.statSync(outWebp).size,
  };
}

async function main() {
  const onlyTownsfolk = process.argv.includes("--only-townsfolk");
  const onlyNew = process.argv.includes("--only-new");
  const onlyBg = process.argv.includes("--only-bg");
  const outputs = [];

  if (!onlyTownsfolk && !onlyNew && !onlyBg) {

  console.log("Packing main_character sprite sheet...");
  const mc = await packSpriteSheet({
    name: "main_character",
    srcDir: path.join(ROOT, "sliced vireo output/Sprites/main_character"),
    filePrefix: "gemini_generated_video_e5d34b09_frame_",
    cellW: 192,
    cellH: 144,
    cols: 10,
    refClipName: "idle",
    clips: {
      idle: { from: 0, to: 6, fps: 10, loop: "pingpong" },
      run: { from: 160, to: 207, fps: 30, loop: "loop" },
      attack: { from: 100, to: 115, fps: 56, loop: "once" },
      roll: { from: 133, to: 144, fps: 44, loop: "once" },
      throw: { from: 127, to: 132, fps: 26, loop: "once" },
      jump: { reuseFrom: "run", offset: 8, count: 1, fps: 1, loop: "once" },
      fall: { reuseFrom: "run", offset: 12, count: 1, fps: 1, loop: "once" },
    },
  });
  outputs.push({
    rel: "public/assets/sprites/main_character.webp",
    info: `${mc.frameCount} frames, ${mc.sheetW}x${mc.sheetH}`,
    bytes: mc.bytes,
  });

  const mcShotgunDir = path.join(ROOT, "sliced vireo output/Sprites/main_character_shotgun");
  if (fs.existsSync(mcShotgunDir)) {
    console.log("Packing player_shotgun sprite sheet...");
    const mcs = await packSpriteSheet({
      name: "player_shotgun",
      srcDir: mcShotgunDir,
      filePrefix: "gemini_generated_video_d87759d2_frame_",
      cellW: 192,
      cellH: 144,
      cols: 6,
      refClipName: "all",
      clips: {
        all: { from: 20, to: 48, fps: 30, loop: "once" },
        shoot: { reuseFrom: "all", offset: 0, count: 19, fps: 54, loop: "once" },
        shoot_fast: { reuseFrom: "all", offset: 13, count: 10, fps: 42, loop: "once" },
        hold_run: { reuseFrom: "all", offset: 19, count: 10, fps: 28, loop: "loop" },
        hold_idle: { reuseFrom: "all", offset: 5, count: 1, fps: 1, loop: "once" },
      },
    });
    outputs.push({
      rel: "public/assets/sprites/player_shotgun.webp",
      info: `${mcs.frameCount} frames, ${mcs.sheetW}x${mcs.sheetH}`,
      bytes: mcs.bytes,
    });
  }

  console.log("Packing scarab sprite sheet...");
  const sc = await packSpriteSheet({
    name: "scarab",
    srcDir: path.join(ROOT, "sliced vireo output/Sprites/enemies/scarab/scarab"),
    filePrefix: "gemini_generated_video_51d54bc4_frame_",
    cellW: 144,
    cellH: 108,
    cols: 11,
    refClipName: "walk",
    clips: {
      walk: { from: 0, to: 39, fps: 28, loop: "loop" },
      chase: { from: 60, to: 91, fps: 30, loop: "loop" },
      attack: { from: 114, to: 127, fps: 36, loop: "once" },
      stun: { from: 150, to: 173, fps: 24, loop: "loop" },
    },
  });
  outputs.push({
    rel: "public/assets/sprites/scarab.webp",
    info: `${sc.frameCount} frames, ${sc.sheetW}x${sc.sheetH}`,
    bytes: sc.bytes,
  });

  const anubisDir = path.join(ROOT, "sliced vireo output/Sprites/enemies/anubis/gemini_generated_video_315d77cc");
  if (fs.existsSync(anubisDir)) {
    console.log("Packing anubis sprite sheet...");
    const an = await packSpriteSheet({
      name: "anubis",
      srcDir: anubisDir,
      filePrefix: "gemini_generated_video_315d77cc_frame_",
      cellW: 160,
      cellH: 120,
      cols: 12,
      refClipName: "idle",
      clips: {
        idle: { from: 0, to: 11, fps: 10, loop: "pingpong" },
        walk: { from: 36, to: 75, fps: 24, loop: "loop" },
        chase: { reuseFrom: "walk", offset: 0, count: 40, fps: 32, loop: "loop" },
        attack: { from: 100, to: 135, fps: 38, loop: "once" },
        death: { from: 164, to: 207, fps: 30, loop: "once" },
        stun: { reuseFrom: "death", offset: 4, count: 8, fps: 12, loop: "pingpong" },
      },
    });
    outputs.push({
      rel: "public/assets/sprites/anubis.webp",
      info: `${an.frameCount} frames, ${an.sheetW}x${an.sheetH}`,
      bytes: an.bytes,
    });
  }

  const mummyDir = path.join(ROOT, "sliced vireo output/Sprites/enemies/mummy");
  if (fs.existsSync(mummyDir)) {
    console.log("Packing mummy sprite sheet...");
    const mu = await packSpriteSheet({
      name: "mummy",
      srcDir: mummyDir,
      filePrefix: "gemini_generated_video_b3afd631_frame_",
      cellW: 160,
      cellH: 120,
      cols: 12,
      refClipName: "idle",
      clips: {
        idle: { from: 0, to: 11, fps: 10, loop: "pingpong" },
        walk: { from: 36, to: 83, fps: 22, loop: "loop" },
        chase: { reuseFrom: "walk", offset: 0, count: 48, fps: 28, loop: "loop" },
        attack: { from: 100, to: 139, fps: 36, loop: "once" },
        death: { from: 172, to: 219, fps: 30, loop: "once" },
        stun: { reuseFrom: "death", offset: 4, count: 8, fps: 12, loop: "pingpong" },
      },
    });
    outputs.push({
      rel: "public/assets/sprites/mummy.webp",
      info: `${mu.frameCount} frames, ${mu.sheetW}x${mu.sheetH}`,
      bytes: mu.bytes,
    });
  }

  const scorpionSrc = path.join(ROOT, "sliced vireo output/Sprites/enemies/scorpion/scorpion.jpeg");
  if (fs.existsSync(scorpionSrc)) {
    console.log("Packing scorpion sprite sheet...");
    const sp = await packGridSpriteSheet({
      name: "scorpion",
      srcPath: scorpionSrc,
      gridCols: 4,
      gridRows: 3,
      cellW: 160,
      cellH: 120,
      clips: {
        walk: { start: 0, count: 4, fps: 8, loop: "loop" },
        chase: { start: 0, count: 4, fps: 12, loop: "loop" },
        attack: { start: 4, count: 4, fps: 8, loop: "once" },
        death: { start: 8, count: 4, fps: 8, loop: "once" },
        stun: { start: 8, count: 1, fps: 1, loop: "once" },
      },
    });
    outputs.push({
      rel: "public/assets/sprites/scorpion.webp",
      info: `${sp.frameCount} frames, ${sp.sheetW}x${sp.sheetH}`,
      bytes: sp.bytes,
    });
  }

  console.log("Compressing sand texture...");
  const sandOut = path.join(OUT_TEXTURES, "sand.webp");
  const sandInfo = await sharp(path.join(ROOT, "sliced vireo output/Textures/sand.jpeg"))
    .resize(1024, 576, { fit: "fill" })
    .webp({ quality: 82 })
    .toFile(sandOut);
  outputs.push({
    rel: "public/assets/textures/sand.webp",
    info: `${sandInfo.width}x${sandInfo.height}`,
    bytes: fs.statSync(sandOut).size,
  });

  const pyramidSrc = path.join(ROOT, "sliced vireo output/Textures/pyrimid_background.jpeg");
  if (fs.existsSync(pyramidSrc)) {
    console.log("Compressing pyramid background texture...");
    const pyramidOut = path.join(OUT_TEXTURES, "pyramid_background.webp");
    const pyramidInfo = await sharp(pyramidSrc)
      .resize(1024, 576, { fit: "fill" })
      .webp({ quality: 78 })
      .toFile(pyramidOut);
    outputs.push({
      rel: "public/assets/textures/pyramid_background.webp",
      info: `${pyramidInfo.width}x${pyramidInfo.height}`,
      bytes: fs.statSync(pyramidOut).size,
    });
  }

  const townSrc = "sliced vireo output/Sprites/props/town/Gemini_Generated_Image_c24ca08e02493a4f.jpeg";
  if (fs.existsSync(path.join(ROOT, townSrc))) {
    console.log("Extracting compound & town props...");
    const townProps = [
      ["cleaning_station.webp", { left: 0, top: 0, width: 512, height: 590 }, 220],
      ["identifier_desk.webp", { left: 512, top: 0, width: 512, height: 590 }, 220],
      ["unknown_chest.webp", { left: 1024, top: 0, width: 512, height: 590 }, 200],
      ["buyer_desk.webp", { left: 0, top: 590, width: 512, height: 590 }, 220],
      ["pedestal_set.webp", { left: 512, top: 590, width: 512, height: 590 }, 200],
      ["tea_house.webp", { left: 1536, top: 590, width: 512, height: 590 }, 240],
      ["outfitter_table.webp", { left: 1536, top: 1180, width: 512, height: 590 }, 230],
    ];
    for (const [outName, rect, maxDim] of townProps) {
      const res = await extractProp(townSrc, rect, outName, maxDim);
      outputs.push({
        rel: `public/assets/sprites/${outName}`,
        info: `${res.width}x${res.height}`,
        bytes: res.bytes,
      });
    }
  }

  console.log("Extracting tomb props...");
  const tombSrc0 = "sliced vireo output/Sprites/props/tomb/Gemini_Generated_Image_3fa4e575d4a072a5.jpeg";
  const tombSrc1 = "sliced vireo output/Sprites/props/tomb/Gemini_Generated_Image_3fa4e575d4a072a5 (1).jpeg";
  const tombSrc2 = "sliced vireo output/Sprites/props/tomb/Gemini_Generated_Image_3fa4e575d4a072a5 (2).jpeg";
  const tombProps = [
    [tombSrc0, "tomb_sarcophagus.webp", { left: 0, top: 0, width: 512, height: 512 }, 160],
    [tombSrc0, "tomb_mummy_niche.webp", { left: 0, top: 512, width: 512, height: 512 }, 150],
    [tombSrc0, "tomb_canopic.webp", { left: 0, top: 1024, width: 512, height: 512 }, 110],
    [tombSrc1, "tomb_torch.webp", { left: 1228, top: 818, width: 409, height: 409 }, 96],
    [tombSrc1, "tomb_crates.webp", { left: 409, top: 1228, width: 409, height: 409 }, 120],
    [tombSrc2, "tomb_pots.webp", { left: 1228, top: 818, width: 409, height: 409 }, 96],
  ];
  for (const [src, outName, rect, maxDim] of tombProps) {
    if (!fs.existsSync(path.join(ROOT, src))) continue;
    const res = await extractProp(src, rect, outName, maxDim);
    outputs.push({
      rel: `public/assets/sprites/${outName}`,
      info: `${res.width}x${res.height}`,
      bytes: res.bytes,
    });
  }

  console.log("Packing Surface Hub building sprites...");
    const buildingProps = [
      ["sliced vireo output/Sprites/props/town/compound.jpeg", "compound.webp", 1600, 420],
      ["sliced vireo output/Sprites/props/town/pyramid.jpeg", "pyramid.webp", 1100, 720],
      ["sliced vireo output/Sprites/props/town/market.jpeg", "market.webp", 1100, 480],
    ];
    for (const [src, outName, maxW, maxH] of buildingProps) {
      if (!fs.existsSync(path.join(ROOT, src))) continue;
      const res = await extractGreenScreenProp(src, outName, maxW, maxH);
      outputs.push({
        rel: `public/assets/sprites/${outName}`,
        info: `${res.width}x${res.height}`,
        bytes: res.bytes,
      });
    }
  } // end !onlyTownsfolk && !onlyNew && !onlyBg

  if (!onlyTownsfolk || onlyNew || onlyBg) {
    const townBkgSrc = path.join(ROOT, "sliced vireo output/Textures/town_bkg.jpeg");
    if (fs.existsSync(townBkgSrc)) {
      console.log("Compressing town background texture...");
      const townBgOut = path.join(OUT_TEXTURES, "town_background.webp");
      const info = await sharp(townBkgSrc)
        .resize(1920, 1080, { fit: "fill" })
        .webp({ quality: 84, effort: 5 })
        .toFile(townBgOut);
      outputs.push({
        rel: "public/assets/textures/town_background.webp",
        info: `${info.width}x${info.height}`,
        bytes: fs.statSync(townBgOut).size,
      });
    }

    const stage2BkgSrc = path.join(ROOT, "sliced vireo output/Textures/stage2.jpeg");
    if (fs.existsSync(stage2BkgSrc)) {
      console.log("Compressing stage 2 background texture...");
      const stage2BgOut = path.join(OUT_TEXTURES, "stage2_background.webp");
      const info = await sharp(stage2BkgSrc)
        .resize(1024, 1820, { fit: "fill" })
        .webp({ quality: 82, effort: 5 })
        .toFile(stage2BgOut);
      outputs.push({
        rel: "public/assets/textures/stage2_background.webp",
        info: `${info.width}x${info.height}`,
        bytes: fs.statSync(stage2BgOut).size,
      });
    }
  }

  if ((!onlyTownsfolk || onlyNew) && !onlyBg) {

    const coffinSrc = path.join(ROOT, "sliced vireo output/Sprites/props/tomb/elite_coffin.jpeg");
    if (fs.existsSync(coffinSrc)) {
      console.log("Packing elite_coffin sprite sheet...");
      const ec = await packEliteCoffin(coffinSrc, OUT_SPRITES);
      outputs.push({
        rel: "public/assets/sprites/elite_coffin.webp",
        info: `${ec.frameCount} frames, ${ec.sheetW}x${ec.sheetH}`,
        bytes: ec.bytes,
      });
    }

    const relicsSrc = "sliced vireo output/Sprites/props/tomb/relics.jpeg";
    if (fs.existsSync(path.join(ROOT, relicsSrc))) {
      console.log("Extracting relic tier pickup icons...");
      const relicIcons = [
        ["relic_common.webp", { left: 150, top: 440, width: 320, height: 620 }, { extraDespill: true }],
        ["relic_gilded.webp", { left: 660, top: 440, width: 330, height: 620 }, { extraDespill: true }],
        ["relic_royal.webp", { left: 1110, top: 440, width: 470, height: 620 }, { stripGlow: true, extraDespill: true }],
        ["relic_mythic.webp", { left: 1620, top: 440, width: 480, height: 620 }, { stripGlow: true, despillAll: true, extraDespill: true }],
        ["relic_cursed.webp", { left: 2150, top: 440, width: 450, height: 620 }, { stripGlow: true, despillAll: true, extraDespill: true }],
      ];
      for (const [outRel, rect, opts] of relicIcons) {
        const res = await extractGreenScreenRect(relicsSrc, rect, outRel, 128, opts);
        outputs.push({
          rel: `public/assets/sprites/${outRel}`,
          info: `${res.width}x${res.height}`,
          bytes: res.bytes,
        });
      }
    }

    const props1Src = "sliced vireo output/Sprites/props/tomb/props.jpeg";
    if (fs.existsSync(path.join(ROOT, props1Src))) {
      console.log("Extracting tomb & camp props (sheet 1)...");
      const props1 = [
        ["props/prop_anubis_statue.webp", { left: 80, top: 200, width: 295, height: 710 }, 180],
        ["props/prop_horus_statue.webp", { left: 390, top: 200, width: 340, height: 710 }, 180],
        ["props/prop_mummy_statue.webp", { left: 770, top: 200, width: 255, height: 710 }, 190],
        ["props/prop_rope_ladder.webp", { left: 1080, top: 200, width: 215, height: 710 }, 200],
        ["props/prop_coiled_rope.webp", { left: 1340, top: 200, width: 205, height: 710 }, 140],
        ["props/prop_hoist_bucket.webp", { left: 1555, top: 200, width: 375, height: 710 }, 200],
        ["props/prop_wall_lantern.webp", { left: 1945, top: 200, width: 195, height: 710 }, 130],
        ["props/prop_wall_sconce.webp", { left: 2185, top: 200, width: 140, height: 710 }, 130],
        ["props/prop_wood_ladder.webp", { left: 2360, top: 200, width: 235, height: 710 }, 200],
        ["props/prop_chest_large.webp", { left: 75, top: 955, width: 305, height: 375 }, 150],
        ["props/prop_chest_small.webp", { left: 405, top: 955, width: 225, height: 375 }, 120],
        ["props/prop_sifter.webp", { left: 645, top: 955, width: 255, height: 375 }, 150, { aggressiveMesh: true }],
        ["props/prop_work_table.webp", { left: 905, top: 955, width: 365, height: 375 }, 180],
        ["props/prop_pots_cluster.webp", { left: 1280, top: 955, width: 280, height: 375 }, 150],
        ["props/prop_broken_pot.webp", { left: 1560, top: 1100, width: 255, height: 230 }, 120, { maskOut: [{ x: 230, y: 0, w: 30, h: 65 }] }],
        ["props/prop_tool_basket.webp", { left: 1790, top: 955, width: 241, height: 375 }, 140, { maskOut: [{ x: 0, y: 245, w: 22, h: 130 }] }],
        ["props/prop_broken_pillar.webp", { left: 2040, top: 955, width: 240, height: 375 }, 170],
        ["props/prop_rubble_blocks.webp", { left: 2285, top: 955, width: 335, height: 375 }, 160],
      ];
      for (const [outRel, rect, maxDim, opts] of props1) {
        const res = await extractGreenScreenRect(props1Src, rect, outRel, maxDim, opts);
        outputs.push({
          rel: `public/assets/sprites/${outRel}`,
          info: `${res.width}x${res.height}`,
          bytes: res.bytes,
        });
      }
    }

    const props2Src = "sliced vireo output/Sprites/props/tomb/props2.jpeg";
    if (fs.existsSync(path.join(ROOT, props2Src))) {
      console.log("Extracting tomb & camp props (sheet 2)...");
      const props2 = [
        ["props/prop_sphinx.webp", { left: 60, top: 265, width: 415, height: 510 }, 200],
        ["props/prop_anubis_sarcophagus.webp", { left: 495, top: 265, width: 195, height: 510 }, 190],
        ["props/prop_stone_table.webp", { left: 715, top: 265, width: 335, height: 510 }, 170],
        ["props/prop_obelisk.webp", { left: 1080, top: 265, width: 205, height: 510 }, 200],
        ["props/prop_banner.webp", { left: 1290, top: 265, width: 245, height: 510 }, 160],
        ["props/prop_chains.webp", { left: 1555, top: 265, width: 165, height: 510 }, 150],
        ["props/prop_cobweb_beam.webp", { left: 1740, top: 265, width: 297, height: 510 }, 160, { unmixWhite: true, maskOut: [{ x: 285, y: 450, w: 20, h: 60 }] }],
        ["props/prop_chair.webp", { left: 2028, top: 265, width: 229, height: 510 }, 150, { maskOut: [{ x: 0, y: 150, w: 15, h: 200 }] }],
        ["props/prop_cot.webp", { left: 2270, top: 265, width: 360, height: 510 }, 170],
        ["props/prop_wheelbarrow.webp", { left: 55, top: 925, width: 375, height: 335 }, 170],
        ["props/prop_supply_sacks.webp", { left: 440, top: 925, width: 295, height: 335 }, 150],
        ["props/prop_canopic_chest.webp", { left: 745, top: 925, width: 245, height: 335 }, 140],
        ["props/prop_gold_pile.webp", { left: 1000, top: 925, width: 305, height: 335 }, 150],
        ["props/prop_canteens.webp", { left: 1310, top: 925, width: 175, height: 335 }, 130],
        ["props/prop_surveyor.webp", { left: 1495, top: 925, width: 185, height: 335 }, 160],
        ["props/prop_portcullis.webp", { left: 1700, top: 925, width: 240, height: 335 }, 170],
        ["props/prop_skeleton.webp", { left: 1950, top: 925, width: 290, height: 335 }, 150],
        ["props/prop_tent.webp", { left: 2245, top: 925, width: 390, height: 335 }, 220],
      ];
      for (const [outRel, rect, maxDim, opts] of props2) {
        const res = await extractGreenScreenRect(props2Src, rect, outRel, maxDim, opts);
        outputs.push({
          rel: `public/assets/sprites/${outRel}`,
          info: `${res.width}x${res.height}`,
          bytes: res.bytes,
        });
      }
    }
  }

  if (!onlyNew && !onlyBg) {
    const townsfolkDir = path.join(ROOT, "sliced vireo output/Sprites/townsfolk");
  if (fs.existsSync(townsfolkDir)) {
    console.log("Packing townsfolk sprite sheets...");
    const outTownsfolk = path.join(OUT_SPRITES, "townsfolk");
    const defaultClips = {
      idle: { start: 0, count: 6, fps: 3, loop: "loop" },
      work: { start: 6, count: 6, fps: 4, loop: "loop" },
    };
    const townsfolkList = [
      ["accountant", 144, 192],
      ["antiques_buyer", 144, 192],
      ["archivist", 144, 192],
      ["cleaner", 144, 192],
      ["courier", 192, 192],
      ["curse_remover", 144, 192],
      ["identifier", 144, 192],
      ["outfitter", 144, 192],
      ["site_guide", 144, 192],
      ["watchguard", 144, 192],
    ];
    for (const [name, cellW, cellH] of townsfolkList) {
      const srcPath = path.join(townsfolkDir, `${name}.jpeg`);
      if (!fs.existsSync(srcPath)) continue;
      const res = await packTownsfolkSheet({
        name,
        srcPath,
        outDir: outTownsfolk,
        cellW,
        cellH,
        clips: defaultClips,
      });
      outputs.push({
        rel: `public/assets/sprites/townsfolk/${name}.webp`,
        info: `${res.frameCount} frames, ${res.sheetW}x${res.sheetH}`,
        bytes: res.bytes,
      });
    }
  }
  } // end !onlyNew

  let totalBytes = 0;
  console.log("\n=== Packed Assets Summary ===");
  for (const o of outputs) {
    totalBytes += o.bytes;
    console.log(`${o.rel} | ${o.info} | ${(o.bytes / 1024).toFixed(1)} KB`);
  }
  console.log(`TOTAL: ${(totalBytes / (1024 * 1024)).toFixed(2)} MB (${outputs.length} files)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
