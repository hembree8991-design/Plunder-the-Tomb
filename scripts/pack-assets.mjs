import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(path.join(process.cwd(), "package.json"));
const sharp = require("sharp");

const ROOT = process.cwd();
const OUT_SPRITES = path.join(ROOT, "public/assets/sprites");
const OUT_TEXTURES = path.join(ROOT, "public/assets/textures");
const OUT_UI = path.join(ROOT, "public/assets/ui");

fs.mkdirSync(OUT_SPRITES, { recursive: true });
fs.mkdirSync(OUT_TEXTURES, { recursive: true });
fs.mkdirSync(OUT_UI, { recursive: true });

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

// ==================== New UI sheet slicer (2026-12 parchment redesign) ====================
// Three chroma-keyed Gemini sheets (see input/ui_redesign/details.md) get sliced
// into individual webp assets under public/assets/ui/. Rects below are the
// connected-component bounds measured from the shipped sheets (probe 2026-12-22,
// GAP=15 merge); re-probe if the raw sheets are ever re-rolled.
const UI_SHEET_SLICES = {
  "input/ui_redesign/ui_frames_sheet.jpeg": [
    ["ui_scroll_panel.webp", { left: 82, top: 100, width: 852, height: 898 }],
    ["ui_console_frame.webp", { left: 1004, top: 102, width: 1584, height: 899 }],
    ["ui_inset_well.webp", { left: 140, top: 1082, width: 736, height: 342 }],
    ["ui_item_card.webp", { left: 1000, top: 1098, width: 773, height: 309 }],
    ["ui_divider.webp", { left: 1854, top: 1117, width: 730, height: 103 }],
    ["ui_divider_brass.webp", { left: 1854, top: 1290, width: 730, height: 83 }],
  ],
  "input/ui_redesign/ui_controls_sheet.jpeg": [
    ["ui_btn_normal.webp", { left: 107, top: 167, width: 547, height: 191 }],
    ["ui_btn_hover.webp", { left: 749, top: 167, width: 548, height: 191 }],
    ["ui_btn_pressed.webp", { left: 1391, top: 166, width: 548, height: 192 }],
    ["ui_btn_disabled.webp", { left: 2034, top: 167, width: 547, height: 191 }],
    ["ui_btn_stamp_gold.webp", { left: 492, top: 503, width: 481, height: 216 }],
    ["ui_btn_stamp_neutral.webp", { left: 1103, top: 503, width: 482, height: 216 }],
    ["ui_btn_stamp_danger.webp", { left: 1714, top: 503, width: 482, height: 216 }],
    ["ui_tab_idle.webp", { left: 335, top: 818, width: 314, height: 329 }],
    ["ui_tab_active.webp", { left: 760, top: 782, width: 312, height: 365 }],
    ["ui_medallion_bronze.webp", { left: 1185, top: 818, width: 318, height: 318 }],
    ["ui_medallion_gold.webp", { left: 1609, top: 817, width: 319, height: 319 }],
    ["ui_medallion_close.webp", { left: 2034, top: 817, width: 318, height: 319 }],
    ["ui_toggle_off.webp", { left: 268, top: 1236, width: 394, height: 179 }],
    ["ui_toggle_on.webp", { left: 754, top: 1236, width: 394, height: 179 }],
    ["ui_slider_track.webp", { left: 1246, top: 1230, width: 986, height: 190 }],
    ["ui_slider_thumb.webp", { left: 2292, top: 1247, width: 133, height: 158 }],
  ],
  "input/ui_redesign/ui_accents_sheet.jpeg": [
    ["ui_socket_empty.webp", { left: 750, top: 101, width: 335, height: 333 }],
    ["ui_socket_filled.webp", { left: 1177, top: 101, width: 334, height: 334 }],
    ["ui_socket_locked.webp", { left: 1604, top: 101, width: 334, height: 334 }],
    ["ui_frame_common.webp", { left: 455, top: 512, width: 281, height: 280 }],
    ["ui_frame_gilded.webp", { left: 828, top: 511, width: 284, height: 283 }],
    ["ui_frame_royal.webp", { left: 1204, top: 513, width: 279, height: 278 }],
    ["ui_frame_mythic.webp", { left: 1543, top: 476, width: 349, height: 351 }],
    ["ui_frame_cursed.webp", { left: 1950, top: 511, width: 284, height: 282 }],
    ["ui_seal_gold.webp", { left: 205, top: 870, width: 298, height: 299 }],
    ["ui_seal_crimson.webp", { left: 583, top: 870, width: 297, height: 299 }],
    ["ui_seal_violet.webp", { left: 958, top: 870, width: 300, height: 299 }],
    ["ui_banner_swift.webp", { left: 1364, top: 866, width: 1122, height: 285 }],
    ["ui_pill_wide.webp", { left: 158, top: 1242, width: 539, height: 171 }],
    ["ui_pill_med.webp", { left: 776, top: 1259, width: 367, height: 137 }],
    ["ui_bezel_square.webp", { left: 1228, top: 1244, width: 169, height: 167 }],
    ["ui_pip_empty.webp", { left: 1485, top: 1293, width: 163, height: 69 }],
    ["ui_pip_filled.webp", { left: 1674, top: 1293, width: 164, height: 69 }],
    ["ui_pip_max.webp", { left: 1864, top: 1257, width: 167, height: 141 }],
    ["ui_keycap_square.webp", { left: 2122, top: 1246, width: 163, height: 162 }],
    ["ui_keycap_round.webp", { left: 2357, top: 1241, width: 172, height: 172 }],
  ],
};

async function packNewUiSheets() {
  const rows = [];
  for (const [srcRel, slices] of Object.entries(UI_SHEET_SLICES)) {
    const srcPath = path.join(ROOT, srcRel);
    if (!fs.existsSync(srcPath)) {
      console.warn(`[packNewUiSheets] missing ${srcRel} — skipping`);
      continue;
    }
    const { data, info } = await sharp(srcPath)
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const w = info.width;

    // Global chroma-key + edge despill (same math as extractGreenScreenProp)
    const total = info.width * info.height;
    const cleared = new Uint8Array(total);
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
    for (let y = 1; y < info.height - 1; y++) {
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

    const PAD = 4;
    for (const [outName, rect] of slices) {
      const left = Math.max(0, rect.left - PAD);
      const top = Math.max(0, rect.top - PAD);
      const right = Math.min(info.width, rect.left + rect.width + PAD);
      const bottom = Math.min(info.height, rect.top + rect.height + PAD);
      // Rectangular crops are NOT contiguous in a flat raster (each source row
      // is w px wide), so copy row-by-row into a tight buffer.
      const sliceW = right - left;
      const sliceH = bottom - top;
      const sliceBuf = Buffer.alloc(sliceW * sliceH * 4);
      for (let y = top; y < bottom; y++) {
        data.copy(sliceBuf, (y - top) * sliceW * 4, (y * w + left) * 4, (y * w + right) * 4);
      }
      const outPath = path.join(OUT_UI, outName);
      const trimmed = await sharp(sliceBuf, {
        raw: { width: right - left, height: bottom - top, channels: 4 },
      })
        .trim({ threshold: 12 })
        .webp({ quality: 90, alphaQuality: 95, effort: 5 })
        .toFile(outPath);
      rows.push({
        name: outName,
        dims: `${trimmed.width}x${trimmed.height}`,
        kb: Math.round(fs.statSync(outPath).size / 1024),
      });
    }
  }
  if (rows.length > 0) console.table(rows);
  console.log(`Sliced ${rows.length} UI assets -> public/assets/ui/`);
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

function chromaKeyStrictGreen(data, w, h) {
  const total = w * h;
  const sampleX = Math.min(w - 1, 8);
  const sampleY = Math.min(h - 1, 8);
  const sampleOff = (sampleY * w + sampleX) * 4;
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
    return dist < 82 && g > 135 && g - Math.max(r, b) > 62 && r < 92 && b < 105;
  };

  const tryPush = (idx) => {
    if (visited[idx]) return;
    visited[idx] = 1;
    if (isOuterGreen(idx)) {
      queue[qTail++] = idx;
    }
  };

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

  for (let idx = 0; idx < total; idx++) {
    if (cleared[idx]) continue;
    const o = idx * 4;
    const r = data[o];
    const g = data[o + 1];
    const b = data[o + 2];
    const dist = Math.hypot(r - bgR, g - bgG, b - bgB);
    if (dist < 68 && g > 155 && g - Math.max(r, b) > 88 && r < 68 && b < 88) {
      cleared[idx] = 1;
      data[o + 3] = 0;
    }
  }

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
        if (excess > 22 && g > 110 && r < 105) {
          data[o + 1] = Math.min(g, maxRB + 12);
          if (excess > 42 && g > 125) {
            const factor = Math.max(0.15, 1 - (excess - 42) / 55);
            data[o + 3] = Math.round(data[o + 3] * factor);
          }
        }
      }
    }
  }
}

function measureOpaqueBounds(buf, w, h, { minYLimit = 0, maxYLimit = h - 1 } = {}) {
  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;
  for (let y = Math.max(0, minYLimit); y <= Math.min(h - 1, maxYLimit); y++) {
    const rowOff = y * w * 4;
    for (let x = 0; x < w; x++) {
      if (buf[rowOff + x * 4 + 3] >= 40) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  return { minX, minY, maxX, maxY };
}

async function extractStrictGreenRect(srcRelPath, rect, outRelPath, maxDim) {
  const srcPath = path.join(ROOT, srcRelPath);
  const { data, info } = await sharp(srcPath)
    .extract(rect)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  chromaKeyStrictGreen(data, info.width, info.height);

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

// Slice a combined green-screen prop sheet into individual cutouts.
// Keys + despills the WHOLE sheet first (background green is contiguous, so
// the edge flood-fill works sheet-wide and the broad despill kills the dark
// green JPEG fringe left along art outlines), then finds connected components
// globally and assigns each to the grid cell containing its centroid. Small
// stray fragments (neighbour-cell bleed slivers, debris) are dropped by size.
async function sliceGreenScreenSheet({ srcRelPath, cells, minFrac = 0.1, minPixels = 500 }) {
  const srcPath = path.join(ROOT, srcRelPath);
  const { data, info } = await sharp(srcPath)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const W = info.width;
  const H = info.height;

  chromaKeyStrictGreen(data, W, H);

  // Broad green despill on every remaining pixel
  for (let p = 0; p < W * H; p++) {
    const o = p * 4;
    if (data[o + 3] === 0) continue;
    const r = data[o];
    const g = data[o + 1];
    const b = data[o + 2];
    const maxRB = Math.max(r, b);
    const excess = g - maxRB;
    if (excess > 12) {
      data[o + 3] = Math.round(data[o + 3] * Math.max(0, 1 - (excess - 12) / 44));
      data[o + 1] = Math.min(g, maxRB + 10);
    }
  }

  // Global 4-connected components over opaque pixels
  const seen = new Uint8Array(W * H);
  const stack = new Int32Array(W * H);
  const comps = [];
  for (let start = 0; start < W * H; start++) {
    if (seen[start] || data[start * 4 + 3] === 0) continue;
    let sp = 0;
    stack[sp++] = start;
    seen[start] = 1;
    const comp = { size: 0, minX: W, maxX: -1, minY: H, maxY: -1, sx: 0, sy: 0 };
    while (sp > 0) {
      const idx = stack[--sp];
      const x = idx % W;
      const y = (idx - x) / W;
      comp.size++;
      comp.sx += x;
      comp.sy += y;
      if (x < comp.minX) comp.minX = x;
      if (x > comp.maxX) comp.maxX = x;
      if (y < comp.minY) comp.minY = y;
      if (y > comp.maxY) comp.maxY = y;
      if (x > 0 && !seen[idx - 1] && data[(idx - 1) * 4 + 3] > 0) {
        seen[idx - 1] = 1;
        stack[sp++] = idx - 1;
      }
      if (x < W - 1 && !seen[idx + 1] && data[(idx + 1) * 4 + 3] > 0) {
        seen[idx + 1] = 1;
        stack[sp++] = idx + 1;
      }
      if (y > 0 && !seen[idx - W] && data[(idx - W) * 4 + 3] > 0) {
        seen[idx - W] = 1;
        stack[sp++] = idx - W;
      }
      if (y < H - 1 && !seen[idx + W] && data[(idx + W) * 4 + 3] > 0) {
        seen[idx + W] = 1;
        stack[sp++] = idx + W;
      }
    }
    comp.cx = comp.sx / comp.size;
    comp.cy = comp.sy / comp.size;
    comps.push(comp);
  }

  const results = [];
  for (const cell of cells) {
    const inCell = comps.filter(
      (c) =>
        c.cx >= cell.left &&
        c.cx < cell.left + cell.width &&
        c.cy >= cell.top &&
        c.cy < cell.top + cell.height,
    );
    if (inCell.length === 0) {
      console.warn(`No prop found for ${cell.outRelPath}`);
      results.push(null);
      continue;
    }
    const largest = Math.max(...inCell.map((c) => c.size));
    const keepMin = Math.max(minPixels, largest * minFrac);
    const keep = inCell.filter((c) => c.size >= keepMin);
    if (keep.length === 0) keep.push(...inCell.filter((c) => c.size === largest));
    console.log(
      `${cell.outRelPath}: ${inCell.length} comps, largest=${largest}px, kept=${keep.length}`,
    );
    const minX = Math.min(...keep.map((c) => c.minX));
    const maxX = Math.max(...keep.map((c) => c.maxX));
    const minY = Math.min(...keep.map((c) => c.minY));
    const maxY = Math.max(...keep.map((c) => c.maxY));
    const cropW = maxX - minX + 1;
    const cropH = maxY - minY + 1;

    const outPath = path.join(OUT_SPRITES, cell.outRelPath);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    const trimmed = await sharp(data, { raw: { width: W, height: H, channels: 4 } })
      .extract({ left: minX, top: minY, width: cropW, height: cropH })
      .resize(cell.maxDim, cell.maxDim, { fit: "inside" })
      .webp({ quality: 88, alphaQuality: 95, effort: 5 })
      .toFile(outPath);
    results.push({
      outPath,
      width: trimmed.width,
      height: trimmed.height,
      bytes: fs.statSync(outPath).size,
    });
  }
  return results;
}

async function packStage2GridSheet({
  name,
  srcPath,
  gridCols,
  gridRows,
  maxRows = gridRows,
  rowOffset = 0,
  rowBands = null,
  cellW,
  cellH,
  clips,
  refFrame = 0,
  despillFire = false,
  dropSmallFragments = false,
}) {
  const meta = await sharp(srcPath).metadata();
  const srcCellW = Math.floor(meta.width / gridCols);
  const srcCellH = Math.floor(meta.height / gridRows);
  const totalCells = gridCols * maxRows;
  const cells = [];

  for (let i = 0; i < totalCells; i++) {
    const gc = i % gridCols;
    const gr = rowOffset + Math.floor(i / gridCols);
    const top = rowBands ? rowBands[gr].top : gr * srcCellH;
    const h = rowBands ? rowBands[gr].height : srcCellH;
    const buf = await sharp(srcPath)
      .extract({ left: gc * srcCellW, top, width: srcCellW, height: h })
      .ensureAlpha()
      .raw()
      .toBuffer();

    chromaKeyStrictGreen(buf, srcCellW, h);
    if (dropSmallFragments) {
      // Level 4 sheets were generated with loose 6-column grids: limbs
      // occasionally bleed across a cell boundary, leaving detached
      // fingertip/foot fragments in the neighbouring cell. Drop opaque
      // components much smaller than the main sprite (keeps real
      // disconnected effects such as burst flames, which are large).
      const seen = new Uint8Array(srcCellW * h);
      const comps = [];
      const stack = [];
      for (let idx = 0; idx < srcCellW * h; idx++) {
        if (seen[idx] || buf[idx * 4 + 3] === 0) continue;
        const pixels = [];
        stack.length = 0;
        stack.push(idx);
        seen[idx] = 1;
        while (stack.length) {
          const p = stack.pop();
          pixels.push(p);
          const x = p % srcCellW;
          const y = (p / srcCellW) | 0;
          if (x > 0 && !seen[p - 1] && buf[(p - 1) * 4 + 3] > 0) { seen[p - 1] = 1; stack.push(p - 1); }
          if (x < srcCellW - 1 && !seen[p + 1] && buf[(p + 1) * 4 + 3] > 0) { seen[p + 1] = 1; stack.push(p + 1); }
          if (y > 0 && !seen[p - srcCellW] && buf[(p - srcCellW) * 4 + 3] > 0) { seen[p - srcCellW] = 1; stack.push(p - srcCellW); }
          if (y < h - 1 && !seen[p + srcCellW] && buf[(p + srcCellW) * 4 + 3] > 0) { seen[p + srcCellW] = 1; stack.push(p + srcCellW); }
        }
        comps.push(pixels);
      }
      if (comps.length > 1) {
        const largest = Math.max(...comps.map((c) => c.length));
        const keepMin = Math.max(200, largest * 0.1);
        for (const c of comps) {
          if (c.length >= keepMin) continue;
          for (const p of c) buf[p * 4 + 3] = 0;
        }
      }
    }
    if (despillFire) {
      for (let p = 0; p < srcCellW * h; p++) {
        const o = p * 4;
        if (buf[o + 3] === 0) continue;
        const r = buf[o];
        const g = buf[o + 1];
        const b = buf[o + 2];
        const maxRB = Math.max(r, b);
        const excess = g - maxRB;
        if (excess > 16 && g > 70 && b < 115) {
          if (r < 115 && g > r + 24) {
            buf[o + 3] = 0;
          } else if (excess > 20 && r < 200) {
            buf[o + 3] = Math.round(buf[o + 3] * Math.max(0, 1 - (excess - 20) / 34));
            buf[o + 1] = Math.min(g, r + 10);
          } else {
            buf[o + 1] = Math.min(g, maxRB + 8);
          }
        }
      }
    }
    const bounds = measureOpaqueBounds(buf, srcCellW, h);
    cells.push({ buf, w: srcCellW, h, bounds });
  }

  let maxSpanW = 1;
  let maxSpanH = 1;
  for (const c of cells) {
    if (c.bounds.maxX < 0) continue;
    maxSpanW = Math.max(maxSpanW, c.bounds.maxX - c.bounds.minX + 1);
    maxSpanH = Math.max(maxSpanH, c.bounds.maxY - c.bounds.minY + 1);
  }

  const scale = Math.min((cellW - 4) / maxSpanW, (cellH - 4) / maxSpanH);
  const anchorX = Number((cellW * 0.5).toFixed(2));
  const anchorY = Number((cellH - 4).toFixed(2));
  const refCell = cells[Math.min(cells.length - 1, refFrame)] || cells[0];
  const bodyHeight = Number(
    (Math.max(1, refCell.bounds.maxY - refCell.bounds.minY + 1) * scale).toFixed(2),
  );

  const sheetCols = gridCols;
  const sheetRows = maxRows;
  const sheetW = sheetCols * cellW;
  const sheetH = sheetRows * cellH;
  const composites = [];

  for (let i = 0; i < cells.length; i++) {
    const c = cells[i];
    if (c.bounds.maxX < 0) continue;
    const cropW = c.bounds.maxX - c.bounds.minX + 1;
    const cropH = c.bounds.maxY - c.bounds.minY + 1;
    const scaledW = Math.max(1, Math.round(cropW * scale));
    const scaledH = Math.max(1, Math.round(cropH * scale));

    const resized = await sharp(c.buf, {
      raw: { width: c.w, height: c.h, channels: 4 },
    })
      .extract({ left: c.bounds.minX, top: c.bounds.minY, width: cropW, height: cropH })
      .resize(scaledW, scaledH, { fit: "fill" })
      .png()
      .toBuffer();

    const col = i % sheetCols;
    const row = Math.floor(i / sheetCols);
    const destX = Math.max(0, Math.min(cellW - scaledW, Math.round(anchorX - scaledW * 0.5)));
    const destY = Math.max(0, Math.min(cellH - scaledH, Math.round(anchorY - scaledH)));

    composites.push({
      input: resized,
      left: col * cellW + destX,
      top: row * cellH + destY,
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
    cols: sheetCols,
    rows: sheetRows,
    frameCount: cells.length,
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
    frameCount: cells.length,
    bytes: fs.statSync(outWebp).size,
  };
}

async function packWaterPitSheet(srcPath) {
  const gridCols = 4;
  const gridRows = 3;
  const meta = await sharp(srcPath).metadata();
  const srcCellW = Math.floor(meta.width / gridCols);
  const srcCellH = Math.floor(meta.height / gridRows);
  const totalCells = gridCols * gridRows;

  const cleaned = [];
  const cubeStats = [];
  for (let i = 0; i < totalCells; i++) {
    const gc = i % gridCols;
    const gr = Math.floor(i / gridCols);
    const buf = await sharp(srcPath)
      .extract({ left: gc * srcCellW, top: gr * srcCellH, width: srcCellW, height: srcCellH })
      .ensureAlpha()
      .raw()
      .toBuffer();

    chromaKeyStrictGreen(buf, srcCellW, srcCellH);
    const cubeBounds = measureOpaqueBounds(buf, srcCellW, srcCellH, { minYLimit: 350 });
    const fullBounds = measureOpaqueBounds(buf, srcCellW, srcCellH);
    cleaned.push(buf);
    cubeStats.push({ cubeBounds, fullBounds });
  }

  let sumMinX = 0;
  let sumMaxX = 0;
  let count = 0;
  for (const st of cubeStats) {
    if (st.cubeBounds.maxX >= 0) {
      sumMinX += st.cubeBounds.minX;
      sumMaxX += st.cubeBounds.maxX;
      count++;
    }
  }
  const avgCubeMinX = Math.round(sumMinX / Math.max(1, count));
  const avgCubeMaxX = Math.round(sumMaxX / Math.max(1, count));
  const targetBotY = 550;
  const cropLeft = 48;
  const cropTop = 48;
  const cropW = 464;
  const cropH = 512;
  const cellW = 116;
  const cellH = 128;
  const scale = 0.25;

  const refTopY = cubeStats[0].fullBounds.minY;
  const cubeLeft = Number(((avgCubeMinX - cropLeft) * scale).toFixed(2));
  const cubeWidth = Number(((avgCubeMaxX - avgCubeMinX + 1) * scale).toFixed(2));
  const cubeTop = Number(((refTopY - cropTop) * scale).toFixed(2));
  const cubeBottom = Number(((targetBotY - cropTop) * scale).toFixed(2));

  const sheetW = gridCols * cellW;
  const sheetH = gridRows * cellH;
  const composites = [];

  for (let i = 0; i < totalCells; i++) {
    const cMaxY = cubeStats[i].cubeBounds.maxY >= 0 ? cubeStats[i].cubeBounds.maxY : targetBotY;
    const shiftY = targetBotY - cMaxY;
    const shifted = Buffer.alloc(cropW * cropH * 4);
    for (let dy = 0; dy < cropH; dy++) {
      const sy = cropTop + dy - shiftY;
      if (sy < 0 || sy >= srcCellH) continue;
      for (let dx = 0; dx < cropW; dx++) {
        const sx = cropLeft + dx;
        if (sx < 0 || sx >= srcCellW) continue;
        const srcOff = (sy * srcCellW + sx) * 4;
        const dstOff = (dy * cropW + dx) * 4;
        shifted[dstOff] = cleaned[i][srcOff];
        shifted[dstOff + 1] = cleaned[i][srcOff + 1];
        shifted[dstOff + 2] = cleaned[i][srcOff + 2];
        shifted[dstOff + 3] = cleaned[i][srcOff + 3];
      }
    }

    const resized = await sharp(shifted, {
      raw: { width: cropW, height: cropH, channels: 4 },
    })
      .resize(cellW, cellH, { fit: "fill" })
      .png()
      .toBuffer();

    const col = i % gridCols;
    const row = Math.floor(i / gridCols);
    composites.push({
      input: resized,
      left: col * cellW,
      top: row * cellH,
    });
  }

  const outWebp = path.join(OUT_SPRITES, "water_pit.webp");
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
    name: "water_pit",
    cellW,
    cellH,
    cols: gridCols,
    rows: gridRows,
    frameCount: totalCells,
    sheetW,
    sheetH,
    cubeLeft,
    cubeWidth,
    cubeTop,
    cubeBottom,
    anchorX: Number((cellW * 0.5).toFixed(2)),
    anchorY: cubeBottom,
    bodyHeight: Number((cubeBottom - cubeTop).toFixed(2)),
    clips: {
      idle: { start: 0, count: 4, fps: 4, loop: "loop" },
      gush: { start: 4, count: 4, fps: 8, loop: "once" },
      splash: { start: 8, count: 4, fps: 9, loop: "once" },
    },
  };
  const outJson = path.join(OUT_SPRITES, "water_pit.json");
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

async function packToadSheet(srcPath) {
  const rowH = 432;
  const frameRects = [
    { left: 0, top: 0, width: 576, height: rowH },
    { left: 576, top: 0, width: 576, height: rowH },
    { left: 1152, top: 0, width: 576, height: rowH },
    { left: 1728, top: 0, width: 576, height: rowH },
    { left: 0, top: rowH, width: 576, height: rowH },
    { left: 576, top: rowH, width: 585, height: rowH },
    { left: 1160, top: rowH, width: 1144, height: rowH },
    { left: 0, top: rowH * 2, width: 576, height: rowH },
    { left: 576, top: rowH * 2, width: 576, height: rowH },
    { left: 1152, top: rowH * 2, width: 576, height: rowH },
    { left: 1728, top: rowH * 2, width: 576, height: rowH },
  ];

  const frames = [];
  for (const rect of frameRects) {
    const buf = await sharp(srcPath).extract(rect).ensureAlpha().raw().toBuffer();
    chromaKeyStrictGreen(buf, rect.width, rect.height);
    const bounds = measureOpaqueBounds(buf, rect.width, rect.height);
    frames.push({ buf, w: rect.width, h: rect.height, bounds });
  }

  let maxNormalW = 1;
  let maxNormalH = 1;
  for (let i = 0; i < frames.length; i++) {
    const b = frames[i].bounds;
    if (b.maxX < 0) continue;
    maxNormalH = Math.max(maxNormalH, b.maxY - b.minY + 1);
    if (i !== 6) {
      maxNormalW = Math.max(maxNormalW, b.maxX - b.minX + 1);
    }
  }

  const cellW = 240;
  const cellH = 112;
  const anchorX = 76;
  const anchorY = 106;

  const refBounds = frames[0].bounds;
  const refHalfW = (refBounds.maxX - refBounds.minX + 1) * 0.5;
  const tongueBounds = frames[6].bounds;
  const tongueSpanW = tongueBounds.maxX - tongueBounds.minX + 1;

  const scale = Math.min(
    (cellH - 8) / maxNormalH,
    (anchorX * 2 - 8) / maxNormalW,
    (cellW - 4 - (anchorX - refHalfW * ((cellH - 8) / maxNormalH))) / tongueSpanW,
  );
  const bodyHeight = Number(((refBounds.maxY - refBounds.minY + 1) * scale).toFixed(2));

  const cols = 4;
  const rows = 3;
  const sheetW = cols * cellW;
  const sheetH = rows * cellH;
  const composites = [];

  for (let i = 0; i < frames.length; i++) {
    const f = frames[i];
    if (f.bounds.maxX < 0) continue;
    const cropW = f.bounds.maxX - f.bounds.minX + 1;
    const cropH = f.bounds.maxY - f.bounds.minY + 1;
    const scaledW = Math.max(1, Math.round(cropW * scale));
    const scaledH = Math.max(1, Math.round(cropH * scale));

    const resized = await sharp(f.buf, {
      raw: { width: f.w, height: f.h, channels: 4 },
    })
      .extract({ left: f.bounds.minX, top: f.bounds.minY, width: cropW, height: cropH })
      .resize(scaledW, scaledH, { fit: "fill" })
      .png()
      .toBuffer();

    const col = i % cols;
    const row = Math.floor(i / cols);
    const rawDestX =
      i === 6
        ? Math.round(anchorX - refHalfW * scale)
        : Math.round(anchorX - scaledW * 0.5);
    const destX = Math.max(0, Math.min(cellW - scaledW, rawDestX));
    const destY = Math.max(0, Math.min(cellH - scaledH, Math.round(anchorY - scaledH)));

    composites.push({
      input: resized,
      left: col * cellW + destX,
      top: row * cellH + destY,
    });
  }

  const outWebp = path.join(OUT_SPRITES, "toad.webp");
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
    name: "toad",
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
      walk: { start: 0, count: 4, fps: 8, loop: "loop" },
      chase: { start: 0, count: 4, fps: 11, loop: "loop" },
      attack: { start: 4, count: 3, fps: 9, loop: "once" },
      death: { start: 7, count: 4, fps: 8, loop: "once" },
      stun: { start: 7, count: 1, fps: 1, loop: "once" },
    },
  };
  const outJson = path.join(OUT_SPRITES, "toad.json");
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

async function packFireGratesSheet(srcPath) {
  const { data, info } = await sharp(srcPath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width;
  const H = info.height;
  chromaKeyStrictGreen(data, W, H);
  // Strip green glow halo around orange fire flames (and dark green smoke fringe)
  for (let i = 0; i < W * H; i++) {
    const o = i * 4;
    if (data[o + 3] === 0) continue;
    const r = data[o];
    const g = data[o + 1];
    const b = data[o + 2];
    const maxRB = Math.max(r, b);
    const excess = g - maxRB;
    if (excess > 18 && g > 70 && b < 115) {
      if (r < 115 && g > r + 28) {
        data[o + 3] = 0;
      } else if (excess > 24 && r < 185) {
        data[o + 3] = Math.round(data[o + 3] * Math.max(0, 1 - (excess - 24) / 38));
        data[o + 1] = Math.min(g, r + 14);
      } else {
        data[o + 1] = Math.min(g, maxRB + 10);
      }
    }
  }

  // Detect 6 grate horizontal spans cleanly
  const hasFg = new Uint8Array(W);
  for (let x = 0; x < W; x++) {
    for (let y = 0; y < H; y += 2) {
      if (data[(y * W + x) * 4 + 3] >= 40) {
        hasFg[x] = 1;
        break;
      }
    }
  }
  const segs = [];
  let inSeg = false;
  let start = 0;
  for (let x = 0; x < W; x++) {
    if (hasFg[x] && !inSeg) {
      inSeg = true;
      start = x;
    } else if (!hasFg[x] && inSeg) {
      inSeg = false;
      if (x - start > 60) segs.push({ x0: Math.max(0, start - 6), x1: Math.min(W - 1, x + 5) });
    }
  }
  if (inSeg && W - start > 60) segs.push({ x0: Math.max(0, start - 6), x1: W - 1 });

  const cellW = 128;
  const cellH = 256;
  const cols = segs.length;
  const rows = 1;
  const sheetW = cols * cellW;
  const sheetH = rows * cellH;
  const globalMinY = 56;
  const globalMaxY = 1236;
  const maxSpanH = globalMaxY - globalMinY + 1;
  const maxSpanW = Math.max(...segs.map((s) => s.x1 - s.x0 + 1));
  const scale = Math.min((cellW - 8) / maxSpanW, (cellH - 8) / maxSpanH);
  const anchorX = Number((cellW * 0.5).toFixed(2));
  const anchorY = Number((cellH - 4).toFixed(2));

  // Measure base grate height from frame 0
  let f0MinY = H;
  let f0MaxY = 0;
  for (let y = 0; y < H; y++) {
    for (let x = segs[0].x0; x <= segs[0].x1; x++) {
      if (data[(y * W + x) * 4 + 3] >= 40) {
        if (y < f0MinY) f0MinY = y;
        if (y > f0MaxY) f0MaxY = y;
      }
    }
  }
  const bodyHeight = Number(((f0MaxY - f0MinY + 1) * scale).toFixed(2));
  const composites = [];

  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    const cw = s.x1 - s.x0 + 1;
    const ch = maxSpanH;
    const sw = Math.max(1, Math.round(cw * scale));
    const sh = Math.max(1, Math.round(ch * scale));
    const resized = await sharp(data, { raw: { width: W, height: H, channels: 4 } })
      .extract({ left: s.x0, top: globalMinY, width: cw, height: ch })
      .resize(sw, sh, { fit: "fill" })
      .png()
      .toBuffer();
    const destX = Math.max(0, Math.min(cellW - sw, Math.round(anchorX - sw * 0.5)));
    const destY = Math.max(0, Math.min(cellH - sh, Math.round(anchorY - sh)));
    composites.push({ input: resized, left: i * cellW + destX, top: destY });
  }

  const outWebp = path.join(OUT_SPRITES, "fire_grates.webp");
  await sharp({
    create: { width: sheetW, height: sheetH, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .composite(composites)
    .webp({ quality: 88, alphaQuality: 95, effort: 5 })
    .toFile(outWebp);

  const manifest = {
    name: "fire_grates",
    cellW,
    cellH,
    cols,
    rows,
    frameCount: cols,
    sheetW,
    sheetH,
    anchorX,
    anchorY,
    bodyHeight,
    clips: {
      dormant: { start: 0, count: 1, fps: 1, loop: "once" },
      telegraph: { start: 1, count: 1, fps: 1, loop: "once" },
      ignite: { start: 2, count: 1, fps: 1, loop: "once" },
      active: { start: 3, count: 2, fps: 10, loop: "loop" },
      cooldown: { start: 5, count: 1, fps: 1, loop: "once" },
    },
  };
  const outJson = path.join(OUT_SPRITES, "fire_grates.json");
  fs.writeFileSync(outJson, JSON.stringify(manifest, null, 2));
  return { outWebp, outJson, sheetW, sheetH, frameCount: cols, bytes: fs.statSync(outWebp).size };
}

// Speed Boost Platform sheet (input/speed_platform.jpeg): 6x2 green-screen
// grid — top row is the 6-frame arrow-flow idle loop, bottom row is the
// 6-frame power-on lightning burst. The platform is a floor inlay, so the
// manifest carries the idle frame's content box (platLeft/platTop/
// platWidth/platHeight) with the anchor at the platform's top-center:
// WorldRenderer seats anchorY exactly on floorY so the deck reads as recessed
// plating flush with the floor, and mirrors it for the room's run direction.
async function packSpeedPlatformSheet(srcPath) {
  const gridCols = 6;
  const gridRows = 2;
  const { data, info } = await sharp(srcPath)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const W = info.width;
  const H = info.height;
  const srcCellW = Math.floor(W / gridCols);
  const srcCellH = Math.floor(H / gridRows);

  chromaKeyStrictGreen(data, W, H);

  // Slice the keyed sheet into cells and measure each cell's content bounds.
  const cells = [];
  for (let i = 0; i < gridCols * gridRows; i++) {
    const gc = i % gridCols;
    const gr = Math.floor(i / gridCols);
    const buf = Buffer.alloc(srcCellW * srcCellH * 4);
    for (let y = 0; y < srcCellH; y++) {
      const srcOff = ((gr * srcCellH + y) * W + gc * srcCellW) * 4;
      data.copy(buf, y * srcCellW * 4, srcOff, srcOff + srcCellW * 4);
    }
    cells.push({ buf, bounds: measureOpaqueBounds(buf, srcCellW, srcCellH) });
  }

  const union = (list) => {
    const u = { minX: Infinity, minY: Infinity, maxX: -1, maxY: -1 };
    for (const b of list) {
      if (b.maxX < 0) continue;
      u.minX = Math.min(u.minX, b.minX);
      u.minY = Math.min(u.minY, b.minY);
      u.maxX = Math.max(u.maxX, b.maxX);
      u.maxY = Math.max(u.maxY, b.maxY);
    }
    return u;
  };
  const idle = union(cells.slice(0, gridCols).map((c) => c.bounds));
  const all = union(cells.map((c) => c.bounds));
  if (idle.maxX < 0 || all.maxX < 0) {
    throw new Error("speed_platform sheet has no visible content after chroma key");
  }

  // One shared crop rectangle for every cell so frames stay aligned; the
  // union spans both rows so the burst lightning is never cut off.
  const pad = 10;
  const cropLeft = Math.max(0, all.minX - pad);
  const cropTop = Math.max(0, all.minY - pad);
  const cropW = Math.min(srcCellW - cropLeft, all.maxX + pad - cropLeft + 1);
  const cropH = Math.min(srcCellH - cropTop, all.maxY + pad - cropTop + 1);

  // Target ~3x resolution headroom over the 96px (3-tile) in-game width.
  const idleW = idle.maxX - idle.minX + 1;
  const scale = 288 / idleW;
  const outW = Math.max(1, Math.round(cropW * scale));
  const outH = Math.max(1, Math.round(cropH * scale));
  const cellW = outW + 8;
  const cellH = outH + 8;
  const offX = Math.floor((cellW - outW) / 2);
  const offY = Math.floor((cellH - outH) / 2);

  const sheetW = gridCols * cellW;
  const sheetH = gridRows * cellH;
  const composites = [];
  for (let i = 0; i < cells.length; i++) {
    const resized = await sharp(cells[i].buf, {
      raw: { width: srcCellW, height: srcCellH, channels: 4 },
    })
      .extract({ left: cropLeft, top: cropTop, width: cropW, height: cropH })
      .resize(outW, outH, { fit: "fill" })
      .png()
      .toBuffer();
    const col = i % gridCols;
    const row = Math.floor(i / gridCols);
    composites.push({ input: resized, left: col * cellW + offX, top: row * cellH + offY });
  }

  const outWebp = path.join(OUT_SPRITES, "speed_platform.webp");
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

  // Idle content box in output cell coordinates — the renderer seats the
  // platform's top-center anchor exactly on floorY.
  const platLeft = Number(((idle.minX - cropLeft) * scale + offX).toFixed(2));
  const platTop = Number(((idle.minY - cropTop) * scale + offY).toFixed(2));
  const platWidth = Number((idleW * scale).toFixed(2));
  const platHeight = Number(((idle.maxY - idle.minY + 1) * scale).toFixed(2));

  const manifest = {
    name: "speed_platform",
    cellW,
    cellH,
    cols: gridCols,
    rows: gridRows,
    frameCount: gridCols * gridRows,
    sheetW,
    sheetH,
    platLeft,
    platTop,
    platWidth,
    platHeight,
    anchorX: Number((platLeft + platWidth / 2).toFixed(2)),
    anchorY: platTop,
    bodyHeight: platHeight,
    clips: {
      flow: { start: 0, count: 6, fps: 9, loop: "loop" },
      burst: { start: 6, count: 6, fps: 14, loop: "once" },
    },
  };
  const outJson = path.join(OUT_SPRITES, "speed_platform.json");
  fs.writeFileSync(outJson, JSON.stringify(manifest, null, 2));

  return {
    outWebp,
    outJson,
    sheetW,
    sheetH,
    frameCount: gridCols * gridRows,
    platWidth,
    platHeight,
    bytes: fs.statSync(outWebp).size,
  };
}

async function packSwingingBladeSheet(srcPath) {
  const { data, info } = await sharp(srcPath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width;
  const H = info.height;
  chromaKeyStrictGreen(data, W, H);
  // Strip green glow halo around orange fire flames (and dark green smoke fringe)
  for (let i = 0; i < W * H; i++) {
    const o = i * 4;
    if (data[o + 3] === 0) continue;
    const r = data[o];
    const g = data[o + 1];
    const b = data[o + 2];
    const maxRB = Math.max(r, b);
    const excess = g - maxRB;
    if (excess > 18 && g > 70 && b < 115) {
      if (r < 115 && g > r + 28) {
        data[o + 3] = 0;
      } else if (excess > 24 && r < 185) {
        data[o + 3] = Math.round(data[o + 3] * Math.max(0, 1 - (excess - 24) / 38));
        data[o + 1] = Math.min(g, r + 14);
      } else {
        data[o + 1] = Math.min(g, maxRB + 10);
      }
    }
  }

  // Locate each of the 6 ceiling ring mounts along the top band
  const hasFg = new Uint8Array(W);
  for (let x = 0; x < W; x++) {
    for (let y = 100; y < 145; y++) {
      if (data[(y * W + x) * 4 + 3] >= 40) {
        hasFg[x] = 1;
        break;
      }
    }
  }
  const mounts = [];
  let inSeg = false;
  let start = 0;
  for (let x = 0; x < W; x++) {
    if (hasFg[x] && !inSeg) {
      inSeg = true;
      start = x;
    } else if (!hasFg[x] && inSeg) {
      inSeg = false;
      if (x - start > 30) mounts.push({ mx0: start, mx1: x - 1, mcx: Math.round((start + x - 1) * 0.5) });
    }
  }

  // Extract each pendulum independently via connected-component flood-fill from its ceiling mount
  const visited = new Uint8Array(W * H);
  const extracted = [];
  let maxHalfX = 1;
  let maxBelowY = 1;

  for (const m of mounts) {
    const q = [];
    for (let x = m.mx0; x <= m.mx1; x++) {
      const idx = 120 * W + x;
      if (data[idx * 4 + 3] >= 20 && !visited[idx]) {
        visited[idx] = 1;
        q.push(idx);
      }
    }
    let minX = W, maxX = 0, minY = H, maxY = 0;
    let head = 0;
    while (head < q.length) {
      const cur = q[head++];
      const cy = (cur / W) | 0;
      const cx = cur - cy * W;
      if (cx < minX) minX = cx;
      if (cx > maxX) maxX = cx;
      if (cy < minY) minY = cy;
      if (cy > maxY) maxY = cy;
      if (cx > 0 && !visited[cur - 1] && data[(cur - 1) * 4 + 3] >= 20) { visited[cur - 1] = 1; q.push(cur - 1); }
      if (cx < W - 1 && !visited[cur + 1] && data[(cur + 1) * 4 + 3] >= 20) { visited[cur + 1] = 1; q.push(cur + 1); }
      if (cy > 0 && !visited[cur - W] && data[(cur - W) * 4 + 3] >= 20) { visited[cur - W] = 1; q.push(cur - W); }
      if (cy < H - 1 && !visited[cur + W] && data[(cur + W) * 4 + 3] >= 20) { visited[cur + W] = 1; q.push(cur + W); }
    }
    maxHalfX = Math.max(maxHalfX, m.mcx - minX, maxX - m.mcx);
    maxBelowY = Math.max(maxBelowY, maxY - minY);
    extracted.push({ m, pixels: q, minX, maxX, minY, maxY });
  }

  const cellW = 224;
  const cellH = 256;
  const cols = extracted.length;
  const rows = 1;
  const sheetW = cols * cellW;
  const sheetH = rows * cellH;
  const anchorX = Number((cellW * 0.5).toFixed(2));
  const anchorY = 6;
  const scale = Math.min((cellW - 24) / (maxHalfX * 2 + 1), (cellH - 16) / (maxBelowY + 1));
  const cropW = maxHalfX * 2 + 4;
  const cropH = maxBelowY + 4;
  const scaledW = Math.max(1, Math.round(cropW * scale));
  const scaledH = Math.max(1, Math.round(cropH * scale));
  const bodyHeight = Number(((extracted[2]?.maxY - extracted[2]?.minY || maxBelowY) * scale).toFixed(2));
  const composites = [];

  for (let i = 0; i < extracted.length; i++) {
    const e = extracted[i];
    const buf = Buffer.alloc(cropW * cropH * 4);
    const ox = Math.floor(cropW * 0.5) - e.m.mcx;
    const oy = -e.minY;
    for (const cur of e.pixels) {
      const sy = (cur / W) | 0;
      const sx = cur - sy * W;
      const dx = sx + ox;
      const dy = sy + oy;
      if (dx < 0 || dx >= cropW || dy < 0 || dy >= cropH) continue;
      const so = cur * 4;
      const doff = (dy * cropW + dx) * 4;
      buf[doff] = data[so];
      buf[doff + 1] = data[so + 1];
      buf[doff + 2] = data[so + 2];
      buf[doff + 3] = data[so + 3];
    }
    const resized = await sharp(buf, { raw: { width: cropW, height: cropH, channels: 4 } })
      .resize(scaledW, scaledH, { fit: "fill" })
      .png()
      .toBuffer();
    const destX = Math.max(0, Math.min(cellW - scaledW, Math.round(anchorX - scaledW * 0.5)));
    composites.push({ input: resized, left: i * cellW + destX, top: Math.round(anchorY) });
  }

  const outWebp = path.join(OUT_SPRITES, "swinging_blade.webp");
  await sharp({
    create: { width: sheetW, height: sheetH, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .composite(composites)
    .webp({ quality: 88, alphaQuality: 95, effort: 5 })
    .toFile(outWebp);

  const manifest = {
    name: "swinging_blade",
    cellW,
    cellH,
    cols,
    rows,
    frameCount: cols,
    sheetW,
    sheetH,
    anchorX,
    anchorY,
    bodyHeight,
    clips: {
      swing: { start: 0, count: cols, fps: 8, loop: "pingpong" },
    },
  };
  const outJson = path.join(OUT_SPRITES, "swinging_blade.json");
  fs.writeFileSync(outJson, JSON.stringify(manifest, null, 2));
  return { outWebp, outJson, sheetW, sheetH, frameCount: cols, bytes: fs.statSync(outWebp).size };
}

// Find the tallest connected component inside one cell region; returns null if empty.
function largestCellComponent(data, W, H, x0, x1, visited) {
  let best = null;
  const q = [];
  for (let y = 0; y < H; y++) {
    for (let x = x0; x < x1; x++) {
      const gi = y * W + x;
      if (visited[gi] || data[gi * 4 + 3] < 40) continue;
      let head = 0;
      q.length = 0;
      visited[gi] = 1;
      q.push(gi);
      let area = 0;
      let minX = x1 - x0;
      let maxX = -1;
      let minY = H;
      let maxY = -1;
      while (head < q.length) {
        const cur = q[head++];
        const cy = (cur / W) | 0;
        const cx = cur - cy * W;
        area++;
        const lx = cx - x0;
        if (lx < minX) minX = lx;
        if (lx > maxX) maxX = lx;
        if (cy < minY) minY = cy;
        if (cy > maxY) maxY = cy;
        if (cx > x0 && !visited[cur - 1] && data[(cur - 1) * 4 + 3] >= 40) { visited[cur - 1] = 1; q.push(cur - 1); }
        if (cx < x1 - 1 && !visited[cur + 1] && data[(cur + 1) * 4 + 3] >= 40) { visited[cur + 1] = 1; q.push(cur + 1); }
        if (cy > 0 && !visited[cur - W] && data[(cur - W) * 4 + 3] >= 40) { visited[cur - W] = 1; q.push(cur - W); }
        if (cy < H - 1 && !visited[cur + W] && data[(cur + W) * 4 + 3] >= 40) { visited[cur + W] = 1; q.push(cur + W); }
      }
      const h = maxY - minY;
      const bw = maxX - minX + 1;
      // Narrow blobs (sparks, debris, neighbor bleed slivers) are never the
      // character; the main figure always spans most of the cell width.
      if (bw < (x1 - x0) * 0.45) continue;
      const score = h * 1000 + area;
      if (!best || score > best.score) {
        best = { minX, maxX, minY, maxY, h, area, score };
      }
    }
  }
  if (!best || best.maxX < 0) return null;
  const fw = best.maxX - best.minX + 1;
  const fh = best.maxY - best.minY + 1;
  const buf = Buffer.alloc(fw * fh * 4);
  for (let y = best.minY; y <= best.maxY; y++) {
    for (let x = best.minX; x <= best.maxX; x++) {
      const so = (y * W + x0 + x) * 4;
      const dOff = ((y - best.minY) * fw + (x - best.minX)) * 4;
      data.copy(buf, dOff, so, so + 4);
    }
  }
  return { buf, w: fw, h: fh };
}

// Weapon attack-anim sheets (green-screen, 6 cells across). Each kept cell is
// cleaned to its widest/tallest connected component (drops bleed slivers and
// debris; optional per-cell cuts trim joined neighbor bleed), then foot-aligned
// like packTownsfolkSheet. keepCells: [{ cell, cutLeft?, cutRight? }].
async function packWeaponAnimSheet({ name, srcPath, outDir, keepCells, cellW, cellH, clips }) {
  const { data, info } = await sharp(srcPath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width;
  const H = info.height;
  chromaKeyStrictGreen(data, W, H);

  const cellSrcW = Math.round(W / 6);
  const visited = new Uint8Array(W * H);
  const rawFrames = [];
  for (const spec of keepCells) {
    const x0 = Math.round(spec.cell * cellSrcW) + (spec.cutLeft || 0);
    const x1 =
      spec.cell === 5 ? W - (spec.cutRight || 0) : Math.round((spec.cell + 1) * cellSrcW) - (spec.cutRight || 0);
    const f = largestCellComponent(data, W, H, x0, x1, visited);
    if (f) rawFrames.push(f);
  }
  if (rawFrames.length === 0) throw new Error(`${name}: no usable frames`);

  const frameStats = rawFrames.map((f) => {
    let footY = 0;
    let sumX = 0;
    let count = 0;
    const bandTop = Math.max(0, f.h - Math.max(8, Math.round(f.h * 0.12)));
    for (let y = 0; y < f.h; y++) {
      for (let x = 0; x < f.w; x++) {
        if (f.buf[(y * f.w + x) * 4 + 3] >= 40) {
          if (y >= bandTop) {
            sumX += x;
            count++;
          }
          if (y > footY) footY = y;
        }
      }
    }
    const footCenterX = count > 0 ? Math.round(sumX / count) : Math.round(f.w * 0.5);
    return { ...f, footY, footCenterX };
  });

  const halfW =
    Math.max(...frameStats.map((f) => Math.max(f.footCenterX, f.w - f.footCenterX))) + 8;
  const maxAbove = Math.max(...frameStats.map((f) => f.footY)) + 8;
  const cropW = halfW * 2;
  const cropH = maxAbove + 6;
  const scale = Math.min((cellW - 4) / cropW, (cellH - 4) / cropH);
  const scaledW = Math.max(1, Math.round(cropW * scale));
  const scaledH = Math.max(1, Math.round(cropH * scale));
  const pasteLeft = Math.floor((cellW - scaledW) * 0.5);
  const pasteTop = cellH - 4 - Math.round(maxAbove * scale);

  const anchorX = Number((cellW / 2).toFixed(2));
  const anchorY = cellH - 4;
  const bodyHeight = Number(
    (Math.max(...frameStats.map((f) => f.footY)) * scale).toFixed(2),
  );

  const gridCols = frameStats.length;
  const gridRows = 1;
  const sheetW = gridCols * cellW;
  const sheetH = gridRows * cellH;
  const composites = [];

  for (let i = 0; i < frameStats.length; i++) {
    const f = frameStats[i];
    const aligned = Buffer.alloc(cropW * cropH * 4);
    const dxOff = halfW - f.footCenterX;
    const dyOff = maxAbove - f.footY;
    for (let sy = 0; sy < f.h; sy++) {
      const dy = sy + dyOff;
      if (dy < 0 || dy >= cropH) continue;
      for (let sx = 0; sx < f.w; sx++) {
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
    const resized = await sharp(aligned, { raw: { width: cropW, height: cropH, channels: 4 } })
      .resize(scaledW, scaledH, { fit: "fill" })
      .png()
      .toBuffer();
    composites.push({ input: resized, left: i * cellW + pasteLeft, top: pasteTop });
  }

  const outWebp = path.join(outDir, `${name}.webp`);
  await sharp({
    create: { width: sheetW, height: sheetH, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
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

// max_speed.png: 4x4 grid of rainbow trail streaks on transparent bg.
// Repacked to uniform cells, center-anchored, single once-through clip.
async function packMaxSpeedSheet(srcPath, outDir) {
  const { data, info } = await sharp(srcPath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width;
  const H = info.height;
  const cols = 4;
  const rows = 4;
  const srcCW = Math.round(W / cols);
  const srcCH = Math.round(H / rows);

  const stats = [];
  for (let i = 0; i < cols * rows; i++) {
    const x0 = (i % cols) * srcCW;
    const y0 = Math.floor(i / cols) * srcCH;
    let minX = srcCW;
    let maxX = -1;
    let minY = srcCH;
    let maxY = -1;
    for (let y = 0; y < srcCH; y++) {
      for (let x = 0; x < srcCW; x++) {
        if (data[((y0 + y) * W + x0 + x) * 4 + 3] >= 25) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX < 0) {
      minX = 0;
      minY = 0;
      maxX = srcCW - 1;
      maxY = srcCH - 1;
    }
    stats.push({ x0, y0, minX, maxX, minY, maxY });
  }

  const maxW = Math.max(...stats.map((s) => s.maxX - s.minX + 1));
  const maxH = Math.max(...stats.map((s) => s.maxY - s.minY + 1));
  const cellW = 176;
  const cellH = 100;
  const scale = Math.min((cellW - 6) / maxW, (cellH - 6) / maxH);
  const scaledW = Math.max(1, Math.round(maxW * scale));
  const scaledH = Math.max(1, Math.round(maxH * scale));

  const composites = [];
  for (let i = 0; i < stats.length; i++) {
    const s = stats[i];
    const buf = Buffer.alloc((s.maxX - s.minX + 1) * (s.maxY - s.minY + 1) * 4);
    const bw = s.maxX - s.minX + 1;
    for (let y = s.minY; y <= s.maxY; y++) {
      data.copy(
        buf,
        (y - s.minY) * bw * 4,
        ((s.y0 + y) * W + s.x0 + s.minX) * 4,
        ((s.y0 + y) * W + s.x0 + s.maxX + 1) * 4,
      );
    }
    const resized = await sharp(buf, { raw: { width: bw, height: s.maxY - s.minY + 1, channels: 4 } })
      .resize(scaledW, scaledH, { fit: "fill" })
      .png()
      .toBuffer();
    composites.push({
      input: resized,
      left: (i % cols) * cellW + Math.floor((cellW - scaledW) * 0.5),
      top: Math.floor(i / cols) * cellH + Math.floor((cellH - scaledH) * 0.5),
    });
  }

  const sheetW = cols * cellW;
  const sheetH = rows * cellH;
  const outWebp = path.join(outDir, "max_speed.webp");
  await sharp({
    create: { width: sheetW, height: sheetH, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .composite(composites)
    .webp({ quality: 88, alphaQuality: 95, effort: 5 })
    .toFile(outWebp);

  const manifest = {
    name: "max_speed",
    cellW,
    cellH,
    cols,
    rows,
    frameCount: stats.length,
    sheetW,
    sheetH,
    anchorX: cellW / 2,
    anchorY: cellH / 2,
    bodyHeight: Number(scaledH.toFixed(2)),
    clips: {
      // Loops forever: the max-speed aura cycles the rainbow frames around
      // the player for as long as the momentum cap is latched.
      burst: { start: 0, count: stats.length, fps: 22, loop: "loop" },
    },
  };
  fs.writeFileSync(path.join(outDir, "max_speed.json"), JSON.stringify(manifest, null, 2));
  return {
    outWebp,
    sheetW,
    sheetH,
    frameCount: stats.length,
    bytes: fs.statSync(outWebp).size,
  };
}

// Extract the standalone starburst projectile from scepter sheet cell 5
// (rightmost blob of the reference frame) as a single-frame sheet.
async function packScepterBolt(srcPath, outDir) {
  const { data, info } = await sharp(srcPath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width;
  const H = info.height;
  chromaKeyStrictGreen(data, W, H);

  const cellSrcW = Math.round(W / 6);
  const x0 = 5 * cellSrcW;
  const x1 = W;
  const visited = new Uint8Array(W * H);
  // Find components; the bolt is the tallest component in the right half.
  let best = null;
  const q = [];
  for (let y = 0; y < H; y++) {
    for (let x = x0 + Math.round((x1 - x0) * 0.45); x < x1; x++) {
      const gi = y * W + x;
      if (visited[gi] || data[gi * 4 + 3] < 40) continue;
      let head = 0;
      q.length = 0;
      visited[gi] = 1;
      q.push(gi);
      let area = 0;
      let minX = x1 - x0;
      let maxX = -1;
      let minY = H;
      let maxY = -1;
      while (head < q.length) {
        const cur = q[head++];
        const cy = (cur / W) | 0;
        const cx = cur - cy * W;
        area++;
        const lx = cx - x0;
        if (lx < minX) minX = lx;
        if (lx > maxX) maxX = lx;
        if (cy < minY) minY = cy;
        if (cy > maxY) maxY = cy;
        if (cx > x0 && !visited[cur - 1] && data[(cur - 1) * 4 + 3] >= 40) { visited[cur - 1] = 1; q.push(cur - 1); }
        if (cx < x1 - 1 && !visited[cur + 1] && data[(cur + 1) * 4 + 3] >= 40) { visited[cur + 1] = 1; q.push(cur + 1); }
        if (cy > 0 && !visited[cur - W] && data[(cur - W) * 4 + 3] >= 40) { visited[cur - W] = 1; q.push(cur - W); }
        if (cy < H - 1 && !visited[cur + W] && data[(cur + W) * 4 + 3] >= 40) { visited[cur + W] = 1; q.push(cur + W); }
      }
      if (!best || area > best.area) best = { minX, maxX, minY, maxY, area };
    }
  }
  if (!best) throw new Error("scepter bolt: no component found");

  const bw = best.maxX - best.minX + 1;
  const bh = best.maxY - best.minY + 1;
  const scale = 48 / bh;
  const scaledW = Math.max(1, Math.round(bw * scale));
  const scaledH = Math.max(1, Math.round(bh * scale));
  const buf = Buffer.alloc(bw * bh * 4);
  for (let y = best.minY; y <= best.maxY; y++) {
    data.copy(
      buf,
      (y - best.minY) * bw * 4,
      (y * W + x0 + best.minX) * 4,
      (y * W + x0 + best.maxX + 1) * 4,
    );
  }
  const resized = await sharp(buf, { raw: { width: bw, height: bh, channels: 4 } })
    .resize(scaledW, scaledH, { fit: "fill" })
    .png()
    .toBuffer();

  const pad = 4;
  const cellW = scaledW + pad * 2;
  const cellH = scaledH + pad * 2;
  const outWebp = path.join(outDir, "scepter_bolt.webp");
  await sharp({
    create: { width: cellW, height: cellH, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .composite([{ input: resized, left: pad, top: pad }])
    .webp({ quality: 90, alphaQuality: 98, effort: 5 })
    .toFile(outWebp);

  const manifest = {
    name: "scepter_bolt",
    cellW,
    cellH,
    cols: 1,
    rows: 1,
    frameCount: 1,
    sheetW: cellW,
    sheetH: cellH,
    anchorX: cellW / 2,
    anchorY: cellH / 2,
    bodyHeight: scaledH,
    clips: { all: { start: 0, count: 1, fps: 1, loop: "loop" } },
  };
  fs.writeFileSync(path.join(outDir, "scepter_bolt.json"), JSON.stringify(manifest, null, 2));
  return {
    outWebp,
    sheetW: cellW,
    sheetH: cellH,
    frameCount: 1,
    bytes: fs.statSync(outWebp).size,
  };
}

// ==================== Relic Sheet Art (icons + VFX) ====================

/**
 * Exact replica of the runtime chromaKeyCanvas rule in RelicSheetLibrary.js,
 * so packed sheets look pixel-identical to the runtime-keyed raw JPEGs:
 * green-dominant pixels are cleared, greenish spill is suppressed.
 */
function relicSheetChromaKey(data) {
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const maxRB = Math.max(r, b);
    if (g > 90 && g > maxRB * 1.45) {
      data[i + 3] = 0;
    } else if (g > 70 && g > maxRB * 1.1) {
      data[i + 1] = maxRB;
      const spill = Math.min(1, (g - maxRB) / 120);
      data[i + 3] = Math.round(data[i + 3] * (1 - spill * 0.85));
    }
  }
}

/**
 * Pack the spec relic icon + VFX sheets (relic_sheets_manifest.json `sheets`)
 * from the local-only raw green-screen JPEGs into tracked chroma-keyed webp
 * files under public/assets/relic_icons/. Keeps the full sheet grid intact —
 * RelicSheetLibrary slices uniform grids (icons: sheet+cell, vfx: sheet+row).
 */
async function packRelicSheetArt() {
  const manifest = JSON.parse(
    fs.readFileSync(path.join(ROOT, "src/data/relic_sheets_manifest.json"), "utf8"),
  );
  const RAW_DIR = path.join(ROOT, "public/assets/relics_animations/icon_animations");
  const OUT_DIR = path.join(ROOT, "public/assets/relic_icons");
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const rows = [];
  for (const [id, def] of Object.entries(manifest.sheets)) {
    const src = path.join(RAW_DIR, def.file);
    if (!fs.existsSync(src)) {
      console.warn(`[relic-art] skip ${id}: raw sheet missing (${def.file})`);
      continue;
    }
    const { data, info } = await sharp(src)
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    relicSheetChromaKey(data);
    const outName = `${id}.webp`;
    const outFile = path.join(OUT_DIR, outName);
    await sharp(data, {
      raw: { width: info.width, height: info.height, channels: 4 },
    })
      .webp({ quality: 80 })
      .toFile(outFile);
    rows.push({
      sheet: id,
      out: `relic_icons/${outName}`,
      dims: `${info.width}x${info.height}`,
      kb: Math.round(fs.statSync(outFile).size / 1024),
    });
  }
  if (rows.length > 0) console.table(rows);
  const totalMb = rows.reduce((s, r) => s + r.kb, 0) / 1024;
  console.log(
    `Packed ${rows.length}/${Object.keys(manifest.sheets).length} relic sheets -> public/assets/relic_icons/ (${totalMb.toFixed(2)} MB total)`,
  );
}

async function main() {
  const onlyTownsfolk = process.argv.includes("--only-townsfolk");
  const onlyNew = process.argv.includes("--only-new");
  const onlyBg = process.argv.includes("--only-bg");
  const onlyStage2 = process.argv.includes("--only-stage2");
  const onlyStage3 = process.argv.includes("--stage3");
  const onlyStage4 = process.argv.includes("--only-stage4") || process.argv.includes("--stage4");
  const onlyStage5 = process.argv.includes("--only-stage5") || process.argv.includes("--stage5");
  const onlyWeapons = process.argv.includes("--only-weapons");
  const onlyCurseChase =
    process.argv.includes("--only-cursechase") || process.argv.includes("--cursechase");
  const onlyMainChar = process.argv.includes("--only-mainchar");
  const onlyRelicSheets =
    process.argv.includes("--only-relicsheets") || process.argv.includes("--relicsheets");
  const onlySpeedPlatform =
    process.argv.includes("--only-speedplatform") || process.argv.includes("--speedplatform");
  const onlyNewUi = process.argv.includes("--only-newui") || process.argv.includes("--newui");
  const onlyHubBuildings =
    process.argv.includes("--only-hubbuildings") || process.argv.includes("--hubbuildings");
  const outputs = [];

  if (onlyNewUi) {
    console.log("Slicing new parchment UI sheets (green-screen keyed webp)...");
    await packNewUiSheets();
    return;
  }

  if (onlyHubBuildings) {
    console.log("Packing redesigned Surface Hub buildings (compound + pyramid)...");
    const hubBuildings = [
      ["input/ui_redesign/compound.jpeg", "compound.webp", 1200, 600],
      ["input/ui_redesign/pyrimid.jpeg", "pyramid.webp", 1100, 720],
    ];
    for (const [src, outName, maxW, maxH] of hubBuildings) {
      if (!fs.existsSync(path.join(ROOT, src))) {
        console.warn(`missing ${src} — skipping`);
        continue;
      }
      const res = await extractGreenScreenProp(src, outName, maxW, maxH);
      outputs.push({
        rel: `public/assets/sprites/${outName}`,
        info: `${res.width}x${res.height}`,
        bytes: res.bytes,
      });
    }
    console.table(
      outputs.map((o) => ({ file: o.rel, dims: o.info, kb: Math.round(o.bytes / 1024) })),
    );
    return;
  }

  if (onlySpeedPlatform) {
    console.log("Packing speed_platform sprite sheet (green-screen keyed webp)...");
    const res = await packSpeedPlatformSheet(path.join(ROOT, "input/speed_platform.jpeg"));
    console.table([
      {
        name: "speed_platform",
        frames: res.frameCount,
        sheet: `${res.sheetW}x${res.sheetH}`,
        plat: `${Math.round(res.platWidth)}x${Math.round(res.platHeight)}`,
        kb: Math.round(res.bytes / 1024),
      },
    ]);
    return;
  }

  if (onlyRelicSheets) {
    console.log("Packing relic icon + VFX sheets (green-screen keyed webp)...");
    await packRelicSheetArt();
    return;
  }

  if (onlyWeapons) {
    console.log("Packing weapon anim sheets (pistol / scepter / max speed trail)...");
    const pistol = await packWeaponAnimSheet({
      name: "player_pistol",
      srcPath: path.join(ROOT, "input/pistol.jpeg"),
      outDir: OUT_SPRITES,
      keepCells: [{ cell: 0 }, { cell: 1 }, { cell: 2 }, { cell: 3 }, { cell: 4 }],
      cellW: 176,
      cellH: 152,
      clips: {
        all: { start: 0, count: 5, fps: 12, loop: "once" },
        shoot: { start: 1, count: 3, fps: 24, loop: "once" },
        hold_run: { start: 4, count: 1, fps: 1, loop: "loop" },
        hold_idle: { start: 0, count: 1, fps: 1, loop: "loop" },
      },
    });
    outputs.push({ name: "player_pistol", ...pistol });

    const scepter = await packWeaponAnimSheet({
      name: "player_scepter",
      srcPath: path.join(ROOT, "input/scepter.jpeg"),
      outDir: OUT_SPRITES,
      // Cell 2 (burst) is joined to the next frame's bleed via spark overlap
      // and cell 3 is cut at the sheet edge, so the cast pose is the clean
      // glowing wind-up (cell 1); the flying bolt + particles sell the attack.
      keepCells: [{ cell: 0 }, { cell: 1 }, { cell: 4 }],
      cellW: 176,
      cellH: 152,
      clips: {
        all: { start: 0, count: 3, fps: 12, loop: "once" },
        cast: { start: 1, count: 1, fps: 1, loop: "loop" },
        hold_run: { start: 2, count: 1, fps: 1, loop: "loop" },
        hold_idle: { start: 0, count: 1, fps: 1, loop: "loop" },
      },
    });
    outputs.push({ name: "player_scepter", ...scepter });

    const bolt = await packScepterBolt(
      path.join(ROOT, "input/scepter.jpeg"),
      OUT_SPRITES,
    );
    outputs.push({ name: "scepter_bolt", ...bolt });

    const trail = await packMaxSpeedSheet(
      path.join(ROOT, "input/max_speed.png"),
      OUT_SPRITES,
    );
    outputs.push({ name: "max_speed", ...trail });

    console.table(
      outputs.map((o) => ({
        name: o.name,
        frames: o.frameCount,
        sheet: `${o.sheetW}x${o.sheetH}`,
        kb: Math.round(o.bytes / 1024),
      })),
    );
    return;
  }

  if (onlyMainChar) {
    // Repack just the player sheets at 2x cell resolution (384x288) so the
    // hero keeps the same ~2.8x native-to-screen pixel headroom as the
    // townsfolk NPCs (was 192x144 cells -> only ~1.4x, lines looked soft).
    console.log("Packing main_character + player_shotgun at 2x resolution...");
    const mc = await packSpriteSheet({
      name: "main_character",
      srcDir: path.join(ROOT, "sliced vireo output/Sprites/main_character"),
      filePrefix: "gemini_generated_video_e5d34b09_frame_",
      cellW: 384,
      cellH: 288,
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
      name: "main_character",
      outWebp: "public/assets/sprites/main_character.webp",
      frameCount: mc.frameCount,
      sheetW: mc.sheetW,
      sheetH: mc.sheetH,
      bytes: mc.bytes,
    });

    const mcShotgunDir = path.join(ROOT, "sliced vireo output/Sprites/main_character_shotgun");
    if (fs.existsSync(mcShotgunDir)) {
      const mcs = await packSpriteSheet({
        name: "player_shotgun",
        srcDir: mcShotgunDir,
        filePrefix: "gemini_generated_video_d87759d2_frame_",
        cellW: 384,
        cellH: 288,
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
        name: "player_shotgun",
        outWebp: "public/assets/sprites/player_shotgun.webp",
        frameCount: mcs.frameCount,
        sheetW: mcs.sheetW,
        sheetH: mcs.sheetH,
        bytes: mcs.bytes,
      });
    }

    console.table(
      outputs.map((o) => ({
        name: o.name,
        frames: o.frameCount,
        sheet: `${o.sheetW}x${o.sheetH}`,
        kb: Math.round(o.bytes / 1024),
      })),
    );
    return;
  }

  if (onlyCurseChase) {
    // Pursuing Curse wraith (all stages + Stage 4 curse-plate events).
    // Green-screen 6x2 sheet: top row = 6 chase frames, bottom row =
    // 2 flare-stun frames (violet glow) + 4 shatter/dissolve frames.
    console.log("Packing curse_chase sprite sheet...");
    const cc = await packStage2GridSheet({
      name: "curse_chase",
      srcPath: path.join(ROOT, "input/curse_chase.jpeg"),
      gridCols: 6,
      gridRows: 2,
      // Half-res cells: wraiths render ~56px tall on screen, so 224x378
      // still leaves plenty of native-to-screen pixel headroom.
      cellW: 224,
      cellH: 378,
      refFrame: 0,
      dropSmallFragments: true,
      clips: {
        chase: { start: 0, count: 6, fps: 8, loop: "loop" },
        stun: { start: 6, count: 2, fps: 3, loop: "loop" },
        dissolve: { start: 8, count: 4, fps: 6, loop: "once" },
        // Engine-state aliases (CurseStalker uses chase loop / stun hold)
        walk: { start: 0, count: 6, fps: 8, loop: "loop" },
        idle: { start: 0, count: 6, fps: 8, loop: "loop" },
        attack: { start: 6, count: 2, fps: 3, loop: "loop" },
      },
    });
    outputs.push({
      rel: "public/assets/sprites/curse_chase.webp",
      info: `${cc.frameCount} frames, ${cc.sheetW}x${cc.sheetH}`,
      bytes: cc.bytes,
    });
    console.table(
      outputs.map((o) => ({
        name: o.rel,
        info: o.info,
        kb: Math.round(o.bytes / 1024),
      })),
    );
    return;
  }

  if (onlyStage4) {
    // Level 4: The Hollowed Court — raw green-screen sheets live in
    // input/stage4/ (gitignored). All are 6-column grids: enemies 2 rows
    // (row 0 = locomotion/idle, row 1 = attack/cast), the Sovereign
    // Reliquary 3 rows (idle / chorus / slam), hazards 1 row.
    console.log("Packing Level 4 (Hollowed Court) sprite sheets...");
    const stage4BgSrc = path.join(ROOT, "input/stage4/stage4_background.jpeg");
    if (fs.existsSync(stage4BgSrc)) {
      console.log("Compressing stage4 background texture...");
      const stage4BgOut = path.join(OUT_TEXTURES, "stage4_background.webp");
      const info = await sharp(stage4BgSrc)
        .resize(1024, 1820, { fit: "fill" })
        .webp({ quality: 82, effort: 5 })
        .toFile(stage4BgOut);
      outputs.push({
        rel: "public/assets/textures/stage4_background.webp",
        info: `${info.width}x${info.height}`,
        bytes: fs.statSync(stage4BgOut).size,
      });
    }
    const sheets = [
      { name: "husked_pharaoh", file: "husked_pharaoh.jpeg", cellW: 176, cellH: 224, clips: {
          walk: { start: 0, count: 6, fps: 8, loop: "loop" },
          attack: { start: 6, count: 6, fps: 10, loop: "once" },
          // Engine-state aliases (Scarab behavior machine uses walk/attack)
          idle: { start: 0, count: 6, fps: 8, loop: "loop" },
          wake: { start: 0, count: 6, fps: 8, loop: "loop" },
          death: { start: 6, count: 6, fps: 4, loop: "once" } } },
      { name: "crowned_wraith", file: "crowned_wraith.jpeg", cellW: 176, cellH: 144, clips: {
          idle: { start: 0, count: 6, fps: 6, loop: "loop" },
          swoop: { start: 6, count: 6, fps: 12, loop: "loop" },
          // Engine-state aliases (perched pouncer uses perch/telegraph/pounce)
          perch: { start: 0, count: 6, fps: 6, loop: "loop" },
          wake: { start: 0, count: 6, fps: 6, loop: "loop" },
          walk: { start: 0, count: 6, fps: 6, loop: "loop" },
          telegraph: { start: 0, count: 6, fps: 10, loop: "once" },
          pounce: { start: 6, count: 6, fps: 12, loop: "once" },
          attack: { start: 6, count: 6, fps: 12, loop: "once" } } },
      { name: "crown_amalgam", file: "crown_amalgam.jpeg", cellW: 224, cellH: 144, clips: {
          walk: { start: 0, count: 6, fps: 10, loop: "loop" },
          pounce: { start: 6, count: 6, fps: 11, loop: "once" },
          // Engine-state aliases (perched pouncer uses perch/telegraph/pounce)
          perch: { start: 0, count: 6, fps: 10, loop: "loop" },
          wake: { start: 0, count: 6, fps: 10, loop: "loop" },
          idle: { start: 0, count: 6, fps: 10, loop: "loop" },
          telegraph: { start: 0, count: 6, fps: 14, loop: "once" },
          attack: { start: 6, count: 6, fps: 11, loop: "once" } } },
      { name: "split_mask_cantor", file: "split_mask_cantor.jpeg", cellW: 176, cellH: 224, clips: {
          stalk: { start: 0, count: 6, fps: 6, loop: "loop" },
          cast: { start: 6, count: 6, fps: 9, loop: "once" },
          // Engine-state aliases (walk = locomotion, attack = ranged cast)
          walk: { start: 0, count: 6, fps: 6, loop: "loop" },
          idle: { start: 0, count: 6, fps: 6, loop: "loop" },
          attack: { start: 6, count: 6, fps: 9, loop: "once" },
          death: { start: 6, count: 6, fps: 4, loop: "once" } } },
      { name: "ossuary_wheel", file: "ossuary_wheel.jpeg", cellW: 176, cellH: 176, clips: {
          patrol: { start: 0, count: 6, fps: 6, loop: "loop" },
          spin: { start: 6, count: 6, fps: 12, loop: "loop" },
          // Engine-state aliases (walk = patrol roll, attack = blade spin)
          walk: { start: 0, count: 6, fps: 6, loop: "loop" },
          idle: { start: 0, count: 6, fps: 6, loop: "loop" },
          attack: { start: 6, count: 6, fps: 12, loop: "once" } } },
      { name: "weeping_stele", file: "weeping_stele.jpeg", cellW: 160, cellH: 224, clips: {
          idle: { start: 0, count: 6, fps: 5, loop: "loop" },
          summon: { start: 6, count: 6, fps: 8, loop: "once" },
          // Engine-state aliases (dormant sentinel wakes then summons/casts)
          wake: { start: 0, count: 6, fps: 8, loop: "once" },
          attack: { start: 6, count: 6, fps: 8, loop: "once" },
          death: { start: 0, count: 6, fps: 3, loop: "once" } } },
      { name: "sovereign_reliquary", file: "sovereign_reliquary.jpeg", gridRows: 3, cellW: 224, cellH: 224, clips: {
          idle: { start: 0, count: 6, fps: 6, loop: "loop" },
          chorus: { start: 6, count: 6, fps: 8, loop: "once" },
          slam: { start: 12, count: 6, fps: 8, loop: "once" } } },
      { name: "weeping_mask_effigy", file: "weeping_mask_effigy.jpeg", gridRows: 1, cellW: 176, cellH: 224, clips: {
          fire: { start: 0, count: 6, fps: 10, loop: "once" } } },
      { name: "spirit_crescent", file: "spirit_crescent.jpeg", gridRows: 1, cellW: 160, cellH: 256, clips: {
          fly: { start: 0, count: 6, fps: 10, loop: "loop" } } },
      { name: "curse_trigger", file: "curse_trigger.jpeg", gridRows: 1, cellW: 224, cellH: 112, clips: {
          trigger: { start: 0, count: 6, fps: 10, loop: "once" } } },
      { name: "vessel_plinth", file: "vessel_plinth.jpeg", gridRows: 1, cellW: 176, cellH: 224, clips: {
          detonate: { start: 0, count: 6, fps: 9, loop: "once" } } },
    ];
    for (const s of sheets) {
      const srcPath = path.join(ROOT, "input/stage4", s.file);
      if (!fs.existsSync(srcPath)) {
        console.warn(`Skipping ${s.name}: missing ${srcPath}`);
        continue;
      }
      console.log(`Packing ${s.name} sprite sheet...`);
      const res = await packStage2GridSheet({
        name: s.name,
        srcPath,
        gridCols: 6,
        gridRows: s.gridRows || 2,
        maxRows: s.gridRows || 2,
        cellW: s.cellW,
        cellH: s.cellH,
        refFrame: 0,
        dropSmallFragments: true,
        clips: s.clips,
      });
      outputs.push({
        rel: `public/assets/sprites/${s.name}.webp`,
        info: `${res.frameCount} frames, ${res.sheetW}x${res.sheetH}`,
        bytes: res.bytes,
      });
    }
    // Dedicated Hollowed Court props: one combined green-screen sheet
    // (input/stage4/stage4_props_sheet.jpeg, 2688x1512 = 5 cols x 3 rows of
    // 537.6x504 cells) sliced into individual prop cutouts. The spilled
    // vessel (row 0, col 3) and chained stele (row 0, col 4) are deliberately
    // skipped — vessel/pedestal silhouettes stay exclusive to the detonating
    // vessel hazard so players never confuse decor with the blast trap.
    const stage4PropSheet = path.join(ROOT, "input/stage4/stage4_props_sheet.jpeg");
    if (!fs.existsSync(stage4PropSheet)) {
      console.warn(`Skipping Stage 4 props: missing ${stage4PropSheet}`);
    } else {
      // Props aren't on a strict column grid — assignment rects below cover
      // the nominal 537.6px columns (plus a merged col 3-4 span for the
      // broken bolt, whose two halves straddle the boundary). Components are
      // assigned by centroid, so edge bleed never cuts a prop in half.
      const colX = [0, 538, 1075, 1613, 2150];
      const colW = [538, 537, 538, 537, 538];
      const rowY = [0, 504, 1008];
      const rowH = 504;
      // [left, top, width, outName, maxDim]
      const stage4Props = [
        [colX[0], rowY[0], colW[0], "props/prop_s4_shrouded_sarcophagus.webp", 320],
        [colX[1], rowY[0], colW[1], "props/prop_s4_broken_canopic.webp", 280],
        [colX[2], rowY[0], colW[2], "props/prop_s4_pharaoh_bust.webp", 280],
        [colX[0], rowY[1], colW[0], "props/prop_s4_door_ring_plate.webp", 200],
        [colX[1], rowY[1], colW[1], "props/prop_s4_banner.webp", 280],
        [colX[2], rowY[1], colW[2], "props/prop_s4_incense_bracket.webp", 220],
        [colX[3], rowY[1], colW[3] + colW[4], "props/prop_s4_broken_bolt.webp", 240],
        [colX[0], rowY[2], colW[0], "props/prop_s4_hanging_chains.webp", 260],
        [colX[1], rowY[2], colW[1], "props/prop_s4_hanging_bell.webp", 240],
        [colX[2], rowY[2], colW[2], "props/prop_s4_drape.webp", 300],
        [colX[4], rowY[2], colW[4], "props/prop_s4_rubble_corner.webp", 280],
      ];
      const sliceResults = await sliceGreenScreenSheet({
        srcRelPath: path.join("input/stage4", "stage4_props_sheet.jpeg"),
        cells: stage4Props.map(([left, top, width, outRelPath, maxDim]) => ({
          left,
          top,
          width,
          height: rowH,
          outRelPath,
          maxDim,
        })),
      });
      for (let i = 0; i < sliceResults.length; i++) {
        const res = sliceResults[i];
        if (!res) continue;
        outputs.push({
          rel: `public/assets/sprites/${stage4Props[i][3]}`,
          info: `${res.width}x${res.height}`,
          bytes: res.bytes,
        });
      }
    }
    console.table(
      outputs.map((o) => ({
        name: o.rel,
        info: o.info,
        kb: Math.round(o.bytes / 1024),
      })),
    );
    return;
  }

  if (onlyStage5) {
    // Level 5: The Uncharted Hull — raw green-screen sheets live in
    // input/stage5/ (gitignored). Enemy/hazard sheets are 6-column grids:
    // row 0 = locomotion/dormant loop, row 1 = attack/active sequence.
    // Weld-Skitter is 3 rows (run / torch-charge / standalone arc sparks),
    // Gate-Arbiter is 3 rows (idle / split-wing punish / rift-spear),
    // the VFX sheet is 4 cols x 5 rows, and the props + hull platform
    // sheets are combined sheets sliced into individual cutouts.
    console.log("Packing Level 5 (Uncharted Hull) sprite sheets...");
    const sheets = [
      { name: "weld_skitter", file: "weld_skitter.jpeg", gridRows: 3, cellW: 224, cellH: 144,
        // Content rows are NOT aligned to equal 504px thirds (measured via
        // occupancy scan): run 476-704, torch-charge 888-1152, sparks
        // 1256-1462. Explicit bands keep sprites from straddling cell cuts.
        rowBands: [
          { top: 456, height: 268 },
          { top: 868, height: 304 },
          { top: 1236, height: 246 },
        ],
        clips: {
          run: { start: 0, count: 6, fps: 12, loop: "loop" },
          charge: { start: 6, count: 6, fps: 9, loop: "once" },
          sparks: { start: 12, count: 6, fps: 10, loop: "loop" },
          // Engine-state aliases (Scarab behavior machine uses walk/attack)
          walk: { start: 0, count: 6, fps: 12, loop: "loop" },
          idle: { start: 0, count: 6, fps: 12, loop: "loop" },
          wake: { start: 0, count: 6, fps: 8, loop: "loop" },
          attack: { start: 6, count: 6, fps: 9, loop: "once" },
          telegraph: { start: 6, count: 6, fps: 12, loop: "once" },
          death: { start: 6, count: 6, fps: 4, loop: "once" } } },
      { name: "optic_orb", file: "optic_orb.jpeg", cellW: 176, cellH: 176, clips: {
          hover: { start: 0, count: 6, fps: 6, loop: "loop" },
          fire: { start: 6, count: 6, fps: 10, loop: "once" },
          // Engine-state aliases (aerial sniper hovers then locks & fires)
          walk: { start: 0, count: 6, fps: 6, loop: "loop" },
          idle: { start: 0, count: 6, fps: 6, loop: "loop" },
          wake: { start: 0, count: 6, fps: 6, loop: "loop" },
          telegraph: { start: 6, count: 6, fps: 12, loop: "once" },
          attack: { start: 6, count: 6, fps: 10, loop: "once" } } },
      { name: "aegis_automaton", file: "aegis_automaton.jpeg", cellW: 176, cellH: 224, clips: {
          march: { start: 0, count: 6, fps: 6, loop: "loop" },
          brace: { start: 6, count: 6, fps: 7, loop: "once" },
          // Engine-state aliases (slow marcher, shield brace/shove)
          walk: { start: 0, count: 6, fps: 6, loop: "loop" },
          idle: { start: 0, count: 6, fps: 6, loop: "loop" },
          wake: { start: 0, count: 6, fps: 6, loop: "loop" },
          telegraph: { start: 6, count: 6, fps: 12, loop: "once" },
          attack: { start: 6, count: 6, fps: 7, loop: "once" },
          death: { start: 6, count: 6, fps: 4, loop: "once" } } },
      { name: "grav_mine", file: "grav_mine.jpeg", cellW: 160, cellH: 160, clips: {
          dormant: { start: 0, count: 6, fps: 6, loop: "loop" },
          detonate: { start: 6, count: 6, fps: 9, loop: "once" },
          // Engine-state aliases (aerial proximity mine)
          walk: { start: 0, count: 6, fps: 6, loop: "loop" },
          idle: { start: 0, count: 6, fps: 6, loop: "loop" },
          wake: { start: 0, count: 6, fps: 6, loop: "loop" },
          attack: { start: 6, count: 6, fps: 9, loop: "once" } } },
      { name: "rail_cutter", file: "rail_cutter.jpeg", cellW: 176, cellH: 176, clips: {
          glide: { start: 0, count: 6, fps: 8, loop: "loop" },
          ignite: { start: 6, count: 6, fps: 10, loop: "once" },
          // Engine-state aliases (ceiling sweeper glides, then ignites)
          walk: { start: 0, count: 6, fps: 8, loop: "loop" },
          idle: { start: 0, count: 6, fps: 8, loop: "loop" },
          wake: { start: 0, count: 6, fps: 8, loop: "loop" },
          telegraph: { start: 6, count: 6, fps: 12, loop: "once" },
          attack: { start: 6, count: 6, fps: 10, loop: "once" } } },
      { name: "blink_sentinel", file: "blink_sentinel.jpeg", cellW: 176, cellH: 224, clips: {
          phase: { start: 0, count: 6, fps: 8, loop: "loop" },
          swipe: { start: 6, count: 6, fps: 11, loop: "once" },
          // Engine-state aliases (phase-blink duelist)
          walk: { start: 0, count: 6, fps: 8, loop: "loop" },
          idle: { start: 0, count: 6, fps: 8, loop: "loop" },
          wake: { start: 0, count: 6, fps: 8, loop: "loop" },
          telegraph: { start: 0, count: 6, fps: 10, loop: "once" },
          pounce: { start: 6, count: 6, fps: 11, loop: "once" },
          attack: { start: 6, count: 6, fps: 11, loop: "once" } } },
      { name: "pulse_pylon", file: "pulse_pylon.jpeg", gridRows: 1, cellW: 176, cellH: 224, clips: {
          // Single row of 6: dormant → charge glow → full charge → shock-ring
          // release → settle → idle. Frames 0-2 build the charge, 3-5 slam.
          idle: { start: 0, count: 1, fps: 1, loop: "loop" },
          charge: { start: 0, count: 3, fps: 4, loop: "once" },
          slam: { start: 3, count: 3, fps: 8, loop: "once" },
          // Engine-state aliases (planted turret: dormant → shock slam)
          walk: { start: 0, count: 1, fps: 1, loop: "loop" },
          wake: { start: 0, count: 3, fps: 4, loop: "once" },
          telegraph: { start: 0, count: 3, fps: 5, loop: "once" },
          attack: { start: 3, count: 3, fps: 8, loop: "once" } } },
      { name: "gate_arbiter", file: "gate_arbiter.jpeg", gridRows: 3, cellW: 224, cellH: 224, clips: {
          idle: { start: 0, count: 6, fps: 5, loop: "loop" },
          punish: { start: 6, count: 6, fps: 8, loop: "once" },
          spear: { start: 12, count: 6, fps: 7, loop: "once" },
          // Engine-state aliases
          walk: { start: 0, count: 6, fps: 5, loop: "loop" },
          wake: { start: 0, count: 6, fps: 5, loop: "loop" },
          attack: { start: 12, count: 6, fps: 7, loop: "once" },
          death: { start: 0, count: 6, fps: 3, loop: "once" } } },
      { name: "laser_sweep", file: "laser_sweep.jpeg", gridRows: 1, cellW: 352, cellH: 128, clips: {
          sweep: { start: 0, count: 6, fps: 10, loop: "loop" },
          // Engine-state aliases (wall-mounted containment beam)
          idle: { start: 0, count: 1, fps: 1, loop: "loop" },
          attack: { start: 0, count: 6, fps: 10, loop: "loop" } } },
      { name: "grav_flux_vent", file: "grav_flux_vent.jpeg", gridRows: 1, cellW: 224, cellH: 320, clips: {
          erupt: { start: 0, count: 6, fps: 10, loop: "loop" },
          // Engine-state aliases (floor updraft vent)
          idle: { start: 0, count: 1, fps: 1, loop: "loop" },
          attack: { start: 0, count: 6, fps: 10, loop: "loop" } } },
      { name: "star_gate_portal", file: "star_gate_portal.jpeg", gridRows: 2, cellW: 320, cellH: 384, clips: {
          activate: { start: 0, count: 6, fps: 6, loop: "once" },
          vortex: { start: 6, count: 6, fps: 8, loop: "loop" },
          // Engine-state alias (active portal spins the vortex loop)
          idle: { start: 6, count: 6, fps: 8, loop: "loop" } } },
      { name: "stage5_vfx", file: "stage5_vfx_sheet.jpeg", gridCols: 4, gridRows: 5, cellW: 256, cellH: 192, clips: {
          beam: { start: 0, count: 4, fps: 12, loop: "loop" },
          bolt: { start: 4, count: 4, fps: 14, loop: "loop" },
          slash: { start: 8, count: 4, fps: 12, loop: "once" },
          slag: { start: 12, count: 4, fps: 10, loop: "once" },
          lance: { start: 16, count: 4, fps: 10, loop: "loop" },
          // Engine-state aliases (projectile sheets use beam/bolt/lance)
          walk: { start: 0, count: 4, fps: 12, loop: "loop" },
          idle: { start: 0, count: 4, fps: 12, loop: "loop" },
          attack: { start: 4, count: 4, fps: 14, loop: "loop" } } },
    ];
    for (const s of sheets) {
      const srcPath = path.join(ROOT, "input/stage5", s.file);
      if (!fs.existsSync(srcPath)) {
        console.warn(`Skipping ${s.name}: missing ${srcPath}`);
        continue;
      }
      console.log(`Packing ${s.name} sprite sheet...`);
      const res = await packStage2GridSheet({
        name: s.name,
        srcPath,
        gridCols: s.gridCols || 6,
        gridRows: s.gridRows || 2,
        maxRows: s.gridRows || 2,
        rowBands: s.rowBands || null,
        cellW: s.cellW,
        cellH: s.cellH,
        refFrame: 0,
        dropSmallFragments: true,
        clips: s.clips,
      });
      outputs.push({
        rel: `public/assets/sprites/${s.name}.webp`,
        info: `${res.frameCount} frames, ${res.sheetW}x${res.sheetH}`,
        bytes: res.bytes,
      });
    }

    // Stage 5 prop sheet (input/stage5/stage5_props_sheet.jpeg, 2688x1512):
    // 3 rows — row 0: 5 floor props (~538px columns), row 1: 4 wall props,
    // row 2: 4 ceiling props (672px columns). Components are assigned by
    // centroid, so slight bleed across the nominal grid never cuts a prop.
    const stage5PropSheet = path.join(ROOT, "input/stage5/stage5_props_sheet.jpeg");
    if (!fs.existsSync(stage5PropSheet)) {
      console.warn(`Skipping Stage 5 props: missing ${stage5PropSheet}`);
    } else {
      const rowH = 504;
      const row0ColX = [0, 538, 1075, 1613, 2150];
      const row0ColW = [538, 537, 538, 537, 538];
      const rowHalfColX = [0, 672, 1344, 2016];
      const rowHalfColW = 672;
      // [left, top, width, outName, maxDim]
      const stage5Props = [
        // Row 0 — floor props
        [row0ColX[0], 0, row0ColW[0], "props/prop_s5_supply_crate.webp", 320],
        [row0ColX[1], 0, row0ColW[1], "props/prop_s5_nav_console.webp", 280],
        [row0ColX[2], 0, row0ColW[2], "props/prop_s5_incubator_pod.webp", 300],
        [row0ColX[3], 0, row0ColW[3], "props/prop_s5_pipe_bundle.webp", 320],
        [row0ColX[4], 0, row0ColW[4], "props/prop_s5_workbench.webp", 320],
        // Row 1 — wall props
        [rowHalfColX[0], rowH, rowHalfColW, "props/prop_s5_hatch_round.webp", 300],
        [rowHalfColX[1], rowH, rowHalfColW, "props/prop_s5_piston_actuator.webp", 280],
        [rowHalfColX[2], rowH, rowHalfColW, "props/prop_s5_claw_arm.webp", 260],
        [rowHalfColX[3], rowH, rowHalfColW, "props/prop_s5_signal_strip.webp", 300],
        // Row 2 — ceiling props
        [rowHalfColX[0], rowH * 2, rowHalfColW, "props/prop_s5_ceiling_rail.webp", 320],
        [rowHalfColX[1], rowH * 2, rowHalfColW, "props/prop_s5_arch_truss.webp", 340],
        [rowHalfColX[2], rowH * 2, rowHalfColW, "props/prop_s5_cable_bundle.webp", 300],
        [rowHalfColX[3], rowH * 2, rowHalfColW, "props/prop_s5_ceiling_light.webp", 320],
      ];
      const sliceResults = await sliceGreenScreenSheet({
        srcRelPath: path.join("input/stage5", "stage5_props_sheet.jpeg"),
        cells: stage5Props.map(([left, top, width, outRelPath, maxDim]) => ({
          left,
          top,
          width,
          height: rowH,
          outRelPath,
          maxDim,
        })),
      });
      for (let i = 0; i < sliceResults.length; i++) {
        const res = sliceResults[i];
        if (!res) continue;
        outputs.push({
          rel: `public/assets/sprites/${stage5Props[i][3]}`,
          info: `${res.width}x${res.height}`,
          bytes: res.bytes,
        });
      }
    }

    // Hull platform art (replaces stone-block platforms in Stage 5):
    // stacked sheet = chunky crate-style hull blocks (2 rows x 4 cols of
    // 672x756 cells: left cap / tileable middle / right cap / corner cube,
    // then thin deck sections / left / middle / right / step platform).
    // deck sheet = 4 isolated flat-ended strips in loose 2x2 quadrants.
    const platformSheets = [
      {
        src: "input/stage5/stage5_platforms_stacked.jpeg",
        cells: [
          [0, 0, 672, 756, "platforms/hull_block_left.webp", 720],
          [672, 0, 672, 756, "platforms/hull_block_mid.webp", 720],
          [1344, 0, 672, 756, "platforms/hull_block_right.webp", 720],
          [2016, 0, 672, 756, "platforms/hull_block_corner.webp", 720],
          [0, 756, 672, 756, "platforms/hull_deck_left.webp", 720],
          [672, 756, 672, 756, "platforms/hull_deck_mid.webp", 720],
          [1344, 756, 672, 756, "platforms/hull_deck_right.webp", 720],
          [2016, 756, 672, 756, "platforms/hull_step_platform.webp", 720],
        ],
      },
      {
        src: "input/stage5/stage5_platforms_deck.jpeg",
        cells: [
          [0, 0, 1360, 765, "platforms/hull_strip_thick.webp", 800],
          [1360, 0, 1360, 765, "platforms/hull_strip_under.webp", 800],
          [0, 765, 1360, 765, "platforms/hull_strip_thin.webp", 800],
          [1360, 765, 1360, 765, "platforms/hull_strip_support.webp", 800],
        ],
      },
    ];
    for (const sheet of platformSheets) {
      const srcPath = path.join(ROOT, sheet.src);
      if (!fs.existsSync(srcPath)) {
        console.warn(`Skipping platform sheet: missing ${srcPath}`);
        continue;
      }
      const results = await sliceGreenScreenSheet({
        srcRelPath: sheet.src,
        cells: sheet.cells.map(([left, top, width, height, outRelPath, maxDim]) => ({
          left,
          top,
          width,
          height,
          outRelPath,
          maxDim,
        })),
      });
      for (let i = 0; i < results.length; i++) {
        const res = results[i];
        if (!res) continue;
        outputs.push({
          rel: `public/assets/sprites/${sheet.cells[i][4]}`,
          info: `${res.width}x${res.height}`,
          bytes: res.bytes,
        });
      }
    }

    console.table(
      outputs.map((o) => ({
        name: o.rel,
        info: o.info,
        kb: Math.round(o.bytes / 1024),
      })),
    );
    return;
  }

  if (!onlyTownsfolk && !onlyNew && !onlyBg && !onlyStage2 && !onlyStage3) {

  console.log("Packing main_character sprite sheet...");
  const mc = await packSpriteSheet({
    name: "main_character",
    srcDir: path.join(ROOT, "sliced vireo output/Sprites/main_character"),
    filePrefix: "gemini_generated_video_e5d34b09_frame_",
    // 2x cells: keeps ~2.8x native-to-screen pixel headroom like the
    // townsfolk NPCs (192x144 cells rendered the hero's lines soft).
    cellW: 384,
    cellH: 288,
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
      cellW: 384,
      cellH: 288,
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
    // Compound + pyramid were re-rolled 2026-12-22 (input/ui_redesign/); the
    // compound art now bakes in all three service bays (Cleaner / Identifier /
    // Enchanter) so no separate desk props are drawn over it.
    const buildingProps = [
      ["input/ui_redesign/compound.jpeg", "compound.webp", 1200, 600],
      ["input/ui_redesign/pyrimid.jpeg", "pyramid.webp", 1100, 720],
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

  if ((!onlyTownsfolk || onlyNew || onlyBg) && !onlyStage2 && !onlyStage3) {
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

  if ((!onlyTownsfolk || onlyNew) && !onlyBg && !onlyStage2 && !onlyStage3) {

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

  if (!onlyNew && !onlyBg && !onlyStage2 && !onlyStage3) {
    const townsfolkDir = path.join(ROOT, "sliced vireo output/Sprites/townsfolk");
  if (fs.existsSync(townsfolkDir)) {
    console.log("Packing townsfolk sprite sheets...");
    const outTownsfolk = path.join(OUT_SPRITES, "townsfolk");
    const defaultClips = {
      idle: { start: 0, count: 6, fps: 3, loop: "loop" },
      work: { start: 6, count: 6, fps: 4, loop: "loop" },
    };
    const townsfolkList = [
      ["antiques_buyer", 144, 192],
      ["archivist", 144, 192],
      ["cleaner", 144, 192],
      ["identifier", 144, 192],
      ["outfitter", 144, 192],
      ["site_guide", 144, 192],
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

  if (onlyStage2 || (!onlyTownsfolk && !onlyNew && !onlyBg && !onlyStage3)) {
    const s2PropsSrc = "sliced vireo output/Sprites/props/tomb/stage2_props.jpeg";
    if (fs.existsSync(path.join(ROOT, s2PropsSrc))) {
      console.log("Extracting Stage 2 flooded vault props...");
      const s2Names = [
        "props/prop_s2_cattail.webp",
        "props/prop_s2_reed_tall.webp",
        "props/prop_s2_papyrus.webp",
        "props/prop_s2_reed_pair.webp",
        "props/prop_s2_moss_bush.webp",
        "props/prop_s2_leaf_bush.webp",
        "props/prop_s2_fern.webp",
        "props/prop_s2_vine_bush.webp",
        "props/prop_s2_grass_clump.webp",
        "props/prop_s2_lotus.webp",
        "props/prop_s2_reed_clump.webp",
        "props/prop_s2_marsh_patch.webp",
        "props/prop_s2_moss_rocks.webp",
        "props/prop_s2_tree_stump.webp",
        "props/prop_s2_vines_a.webp",
        "props/prop_s2_vines_b.webp",
      ];
      const cellW = 576;
      const rowBands = [
        { top: 60, height: 470 },
        { top: 575, height: 375 },
        { top: 965, height: 385 },
        { top: 1390, height: 310 },
      ];
      for (let i = 0; i < s2Names.length; i++) {
        const col = i % 4;
        const row = Math.floor(i / 4);
        const band = rowBands[row];
        const res = await extractStrictGreenRect(
          s2PropsSrc,
          { left: col * cellW, top: band.top, width: cellW, height: band.height },
          s2Names[i],
          200,
        );
        outputs.push({
          rel: `public/assets/sprites/${s2Names[i]}`,
          info: `${res.width}x${res.height}`,
          bytes: res.bytes,
        });
      }
    }

    const waterSrc = path.join(ROOT, "sliced vireo output/Textures/stage2_water.jpeg");
    if (fs.existsSync(waterSrc)) {
      console.log("Packing water_pit sprite sheet...");
      const res = await packWaterPitSheet(waterSrc);
      outputs.push({
        rel: "public/assets/sprites/water_pit.webp",
        info: `${res.frameCount} frames, ${res.sheetW}x${res.sheetH}`,
        bytes: res.bytes,
      });
    }

    const waveSrc = path.join(ROOT, "sliced vireo output/Textures/wave_trap.jpeg");
    if (fs.existsSync(waveSrc)) {
      console.log("Packing wave_trap sprite sheet...");
      const res = await packStage2GridSheet({
        name: "wave_trap",
        srcPath: waveSrc,
        gridCols: 4,
        gridRows: 3,
        maxRows: 3,
        cellW: 160,
        cellH: 144,
        refFrame: 4,
        clips: {
          rise: { start: 0, count: 4, fps: 12, loop: "once" },
          surge: { start: 3, count: 4, fps: 10, loop: "loop" },
          crash: { start: 7, count: 5, fps: 12, loop: "once" },
        },
      });
      outputs.push({
        rel: "public/assets/sprites/wave_trap.webp",
        info: `${res.frameCount} frames, ${res.sheetW}x${res.sheetH}`,
        bytes: res.bytes,
      });
    }

    const crocSrc = path.join(ROOT, "sliced vireo output/Sprites/enemies/croc.jpeg");
    if (fs.existsSync(crocSrc)) {
      console.log("Packing croc sprite sheet...");
      const res = await packStage2GridSheet({
        name: "croc",
        srcPath: crocSrc,
        gridCols: 4,
        gridRows: 3,
        maxRows: 3,
        cellW: 160,
        cellH: 108,
        refFrame: 0,
        clips: {
          walk: { start: 0, count: 4, fps: 8, loop: "loop" },
          chase: { start: 0, count: 4, fps: 13, loop: "loop" },
          attack: { start: 4, count: 4, fps: 10, loop: "once" },
          death: { start: 8, count: 4, fps: 8, loop: "once" },
          stun: { start: 8, count: 1, fps: 1, loop: "once" },
        },
      });
      outputs.push({
        rel: "public/assets/sprites/croc.webp",
        info: `${res.frameCount} frames, ${res.sheetW}x${res.sheetH}`,
        bytes: res.bytes,
      });
    }

    const dampMummySrc = path.join(ROOT, "sliced vireo output/Sprites/enemies/damp_mummy.jpeg");
    if (fs.existsSync(dampMummySrc)) {
      console.log("Packing damp_mummy sprite sheet...");
      const res = await packStage2GridSheet({
        name: "damp_mummy",
        srcPath: dampMummySrc,
        gridCols: 4,
        gridRows: 4,
        maxRows: 3,
        rowBands: [
          { top: 32, height: 452 },
          { top: 515, height: 452 },
          { top: 990, height: 452 },
        ],
        cellW: 160,
        cellH: 128,
        refFrame: 0,
        clips: {
          walk: { start: 0, count: 4, fps: 7, loop: "loop" },
          chase: { start: 0, count: 4, fps: 10, loop: "loop" },
          attack: { start: 4, count: 4, fps: 9, loop: "once" },
          death: { start: 8, count: 4, fps: 8, loop: "once" },
          stun: { start: 8, count: 1, fps: 1, loop: "once" },
        },
      });
      outputs.push({
        rel: "public/assets/sprites/damp_mummy.webp",
        info: `${res.frameCount} frames, ${res.sheetW}x${res.sheetH}`,
        bytes: res.bytes,
      });
    }

    const spearcrocSrc = path.join(ROOT, "sliced vireo output/Sprites/enemies/spearcroc.jpeg");
    if (fs.existsSync(spearcrocSrc)) {
      console.log("Packing spearcroc sprite sheet...");
      const res = await packStage2GridSheet({
        name: "spearcroc",
        srcPath: spearcrocSrc,
        gridCols: 4,
        gridRows: 4,
        maxRows: 4,
        cellW: 176,
        cellH: 132,
        refFrame: 0,
        clips: {
          walk: { start: 0, count: 4, fps: 8, loop: "loop" },
          chase: { start: 0, count: 4, fps: 12, loop: "loop" },
          attack: { start: 4, count: 4, fps: 10, loop: "once" },
          slam: { start: 8, count: 4, fps: 9, loop: "once" },
          death: { start: 12, count: 4, fps: 8, loop: "once" },
          stun: { start: 12, count: 1, fps: 1, loop: "once" },
        },
      });
      outputs.push({
        rel: "public/assets/sprites/spearcroc.webp",
        info: `${res.frameCount} frames, ${res.sheetW}x${res.sheetH}`,
        bytes: res.bytes,
      });
    }

    const snakeSrc = path.join(ROOT, "sliced vireo output/Sprites/enemies/snake.jpeg");
    if (fs.existsSync(snakeSrc)) {
      console.log("Packing snake & snake_venom sprite sheets...");
      const res = await packStage2GridSheet({
        name: "snake",
        srcPath: snakeSrc,
        gridCols: 4,
        gridRows: 4,
        maxRows: 3,
        cellW: 160,
        cellH: 128,
        refFrame: 0,
        clips: {
          walk: { start: 0, count: 4, fps: 8, loop: "loop" },
          chase: { start: 0, count: 4, fps: 11, loop: "loop" },
          attack: { start: 4, count: 4, fps: 9, loop: "once" },
          death: { start: 8, count: 4, fps: 8, loop: "once" },
          stun: { start: 8, count: 1, fps: 1, loop: "once" },
        },
      });
      outputs.push({
        rel: "public/assets/sprites/snake.webp",
        info: `${res.frameCount} frames, ${res.sheetW}x${res.sheetH}`,
        bytes: res.bytes,
      });

      const venomRes = await packStage2GridSheet({
        name: "snake_venom",
        srcPath: snakeSrc,
        gridCols: 4,
        gridRows: 4,
        maxRows: 1,
        rowOffset: 3,
        cellW: 112,
        cellH: 72,
        refFrame: 0,
        clips: {
          fly: { start: 0, count: 2, fps: 12, loop: "loop" },
          splash: { start: 2, count: 2, fps: 12, loop: "once" },
        },
      });
      outputs.push({
        rel: "public/assets/sprites/snake_venom.webp",
        info: `${venomRes.frameCount} frames, ${venomRes.sheetW}x${venomRes.sheetH}`,
        bytes: venomRes.bytes,
      });
    }

    const toadSrc = path.join(ROOT, "sliced vireo output/Sprites/enemies/toad.jpeg");
    if (fs.existsSync(toadSrc)) {
      console.log("Packing toad sprite sheet...");
      const res = await packToadSheet(toadSrc);
      outputs.push({
        rel: "public/assets/sprites/toad.webp",
        info: `${res.frameCount} frames, ${res.sheetW}x${res.sheetH}`,
        bytes: res.bytes,
      });
    }
  }

  if (onlyStage3 || (!onlyTownsfolk && !onlyNew && !onlyBg && !onlyStage2)) {
    const stage3BkgSrc = path.join(ROOT, "sliced vireo output/Textures/stage3_background.jpeg");
    if (fs.existsSync(stage3BkgSrc)) {
      console.log("Compressing stage 3 background texture...");
      const stage3BgOut = path.join(OUT_TEXTURES, "stage3_background.webp");
      const info = await sharp(stage3BkgSrc)
        .resize(1024, 1820, { fit: "fill" })
        .webp({ quality: 82, effort: 5 })
        .toFile(stage3BgOut);
      outputs.push({
        rel: "public/assets/textures/stage3_background.webp",
        info: `${info.width}x${info.height}`,
        bytes: fs.statSync(stage3BgOut).size,
      });
    }

    const fireGratesSrc = path.join(ROOT, "sliced vireo output/Textures/fire_grates.jpeg");
    if (fs.existsSync(fireGratesSrc)) {
      console.log("Packing fire_grates sprite sheet...");
      const res = await packFireGratesSheet(fireGratesSrc);
      outputs.push({
        rel: "public/assets/sprites/fire_grates.webp",
        info: `${res.frameCount} frames, ${res.sheetW}x${res.sheetH}`,
        bytes: res.bytes,
      });
    }

    const bladeSrc = path.join(ROOT, "sliced vireo output/Textures/swinging_blade.jpeg");
    if (fs.existsSync(bladeSrc)) {
      console.log("Packing swinging_blade sprite sheet...");
      const res = await packSwingingBladeSheet(bladeSrc);
      outputs.push({
        rel: "public/assets/sprites/swinging_blade.webp",
        info: `${res.frameCount} frames, ${res.sheetW}x${res.sheetH}`,
        bytes: res.bytes,
      });
    }

    const s3PropsSrc = "sliced vireo output/Sprites/props/tomb/stage3_props.jpeg";
    if (fs.existsSync(path.join(ROOT, s3PropsSrc))) {
      console.log("Extracting Stage 3 noble tomb props...");
      const s3Names = [
        "props/prop_s3_banquet_table.webp",
        "props/prop_s3_canopic_trio.webp",
        "props/prop_s3_brazier_stand.webp",
        "props/prop_s3_chests_baskets.webp",
        "props/prop_s3_royal_stool.webp",
        "props/prop_s3_broken_amphorae.webp",
        "props/prop_s3_royal_banner.webp",
        "props/prop_s3_lotus_sconce.webp",
        "props/prop_s3_weapon_rack.webp",
        "props/prop_s3_chandelier.webp",
        "props/prop_s3_gold_chains.webp",
        "props/prop_s3_crimson_drape.webp",
      ];
      const cellW = 576;
      const cellH = 576;
      for (let i = 0; i < s3Names.length; i++) {
        const col = i % 4;
        const row = Math.floor(i / 4);
        const res = await extractStrictGreenRect(
          s3PropsSrc,
          { left: col * cellW, top: row * cellH, width: cellW, height: cellH },
          s3Names[i],
          200,
        );
        outputs.push({
          rel: `public/assets/sprites/${s3Names[i]}`,
          info: `${res.width}x${res.height}`,
          bytes: res.bytes,
        });
      }
    }

    const sphinxSrc = path.join(ROOT, "sliced vireo output/Sprites/enemies/guilded_sphinx.jpeg");
    if (fs.existsSync(sphinxSrc)) {
      console.log("Packing gilded_sphinx sprite sheet...");
      const res = await packStage2GridSheet({
        name: "gilded_sphinx",
        srcPath: sphinxSrc,
        gridCols: 4,
        gridRows: 4,
        maxRows: 4,
        rowBands: [
          { top: 0, height: 508 },
          { top: 508, height: 472 },
          { top: 980, height: 404 },
          { top: 1384, height: 344 },
        ],
        cellW: 224,
        cellH: 168,
        refFrame: 0,
        despillFire: true,
        clips: {
          idle: { start: 0, count: 1, fps: 1, loop: "once" },
          fire_breath: { start: 1, count: 3, fps: 8, loop: "once" },
          walk: { start: 4, count: 4, fps: 8, loop: "loop" },
          chase: { start: 4, count: 4, fps: 12, loop: "loop" },
          attack: { start: 8, count: 4, fps: 10, loop: "once" },
          death: { start: 12, count: 4, fps: 7, loop: "once" },
          stun: { start: 12, count: 1, fps: 1, loop: "once" },
        },
      });
      outputs.push({
        rel: "public/assets/sprites/gilded_sphinx.webp",
        info: `${res.frameCount} frames, ${res.sheetW}x${res.sheetH}`,
        bytes: res.bytes,
      });
    }

    const bastetSrc = path.join(ROOT, "sliced vireo output/Sprites/enemies/bastet_dancer.jpeg");
    if (fs.existsSync(bastetSrc)) {
      console.log("Packing bastet_dancer sprite sheet...");
      const res = await packStage2GridSheet({
        name: "bastet_dancer",
        srcPath: bastetSrc,
        gridCols: 4,
        gridRows: 3,
        maxRows: 3,
        cellW: 176,
        cellH: 176,
        refFrame: 6,
        clips: {
          perch: { start: 0, count: 2, fps: 3, loop: "pingpong" },
          telegraph: { start: 2, count: 2, fps: 8, loop: "once" },
          walk: { start: 4, count: 2, fps: 8, loop: "loop" },
          chase: { start: 4, count: 2, fps: 12, loop: "loop" },
          pounce: { start: 4, count: 2, fps: 10, loop: "loop" },
          attack: { start: 6, count: 2, fps: 10, loop: "once" },
          death: { start: 8, count: 4, fps: 8, loop: "once" },
          stun: { start: 8, count: 1, fps: 1, loop: "once" },
        },
      });
      outputs.push({
        rel: "public/assets/sprites/bastet_dancer.webp",
        info: `${res.frameCount} frames, ${res.sheetW}x${res.sheetH}`,
        bytes: res.bytes,
      });
    }

    const censerSrc = path.join(ROOT, "sliced vireo output/Sprites/enemies/censer_mummy.jpeg");
    if (fs.existsSync(censerSrc)) {
      console.log("Packing censer_mummy sprite sheet...");
      const res = await packStage2GridSheet({
        name: "censer_mummy",
        srcPath: censerSrc,
        gridCols: 4,
        gridRows: 3,
        maxRows: 3,
        cellW: 176,
        cellH: 176,
        refFrame: 0,
        clips: {
          walk: { start: 0, count: 4, fps: 7, loop: "loop" },
          chase: { start: 0, count: 4, fps: 10, loop: "loop" },
          attack: { start: 4, count: 4, fps: 9, loop: "once" },
          death: { start: 8, count: 4, fps: 8, loop: "once" },
          stun: { start: 8, count: 1, fps: 1, loop: "once" },
        },
      });
      outputs.push({
        rel: "public/assets/sprites/censer_mummy.webp",
        info: `${res.frameCount} frames, ${res.sheetW}x${res.sheetH}`,
        bytes: res.bytes,
      });
    }

    const ushabtiSrc = path.join(ROOT, "sliced vireo output/Sprites/enemies/Painted_Ushabti.jpeg");
    if (fs.existsSync(ushabtiSrc)) {
      console.log("Packing painted_ushabti sprite sheet...");
      const res = await packStage2GridSheet({
        name: "painted_ushabti",
        srcPath: ushabtiSrc,
        gridCols: 4,
        gridRows: 3,
        maxRows: 3,
        cellW: 176,
        cellH: 176,
        refFrame: 0,
        clips: {
          idle: { start: 0, count: 1, fps: 1, loop: "once" },
          wake: { start: 0, count: 4, fps: 9, loop: "once" },
          walk: { start: 2, count: 2, fps: 6, loop: "pingpong" },
          chase: { start: 4, count: 2, fps: 10, loop: "loop" },
          attack: { start: 4, count: 4, fps: 11, loop: "once" },
          death: { start: 8, count: 4, fps: 9, loop: "once" },
          stun: { start: 8, count: 1, fps: 1, loop: "once" },
        },
      });
      outputs.push({
        rel: "public/assets/sprites/painted_ushabti.webp",
        info: `${res.frameCount} frames, ${res.sheetW}x${res.sheetH}`,
        bytes: res.bytes,
      });
    }

    const beetleSrc = path.join(ROOT, "sliced vireo output/Sprites/enemies/brazier_beetle.jpeg");
    if (fs.existsSync(beetleSrc)) {
      console.log("Packing brazier_beetle sprite sheet...");
      const res = await packStage2GridSheet({
        name: "brazier_beetle",
        srcPath: beetleSrc,
        gridCols: 4,
        gridRows: 3,
        maxRows: 3,
        cellW: 160,
        cellH: 144,
        refFrame: 0,
        clips: {
          walk: { start: 0, count: 4, fps: 9, loop: "loop" },
          chase: { start: 0, count: 4, fps: 14, loop: "loop" },
          attack: { start: 4, count: 4, fps: 10, loop: "once" },
          death: { start: 8, count: 4, fps: 11, loop: "once" },
          stun: { start: 4, count: 1, fps: 1, loop: "once" },
        },
      });
      outputs.push({
        rel: "public/assets/sprites/brazier_beetle.webp",
        info: `${res.frameCount} frames, ${res.sheetW}x${res.sheetH}`,
        bytes: res.bytes,
      });
    }
  }

  // UI Textures: Title Background, Title Buttons, and Parchment Inventory Kit
  const extractUiWhiteBg = async (srcRel, rect, outName, { maxW = 420, maxH = 420, glow = false } = {}) => {
    const srcPath = path.join(ROOT, srcRel);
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

    const isBg = (idx) => {
      const o = idx * 4;
      const r = data[o];
      const g = data[o + 1];
      const b = data[o + 2];
      if (glow) {
        return r >= 210 && g >= 225 && b >= 230 && r >= b - 35;
      }
      return r >= 232 && g >= 232 && b >= 232 && Math.max(r, g, b) - Math.min(r, g, b) <= 22;
    };

    const tryPush = (idx) => {
      if (visited[idx]) return;
      visited[idx] = 1;
      if (isBg(idx)) queue[qTail++] = idx;
    };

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
      const o = idx * 4;
      const r = data[o];
      const g = data[o + 1];
      const b = data[o + 2];
      if (glow) {
        const whiteness = Math.max(255 - r, 255 - g, 255 - b);
        data[o + 3] = r >= 245 && g >= 245 && b >= 245 ? 0 : Math.min(255, Math.round(whiteness * 3.2));
      } else {
        data[o + 3] = 0;
      }
      const x = idx % w;
      const y = (idx - x) / w;
      if (x > 0) tryPush(idx - 1);
      if (x < w - 1) tryPush(idx + 1);
      if (y > 0) tryPush(idx - w);
      if (y < h - 1) tryPush(idx + w);
    }

    if (!glow) {
      for (let y = 1; y < h - 1; y++) {
        for (let x = 1; x < w - 1; x++) {
          const idx = y * w + x;
          if (cleared[idx]) continue;
          if (cleared[idx - 1] || cleared[idx + 1] || cleared[idx - w] || cleared[idx + w]) {
            const o = idx * 4;
            const minC = Math.min(data[o], data[o + 1], data[o + 2]);
            if (minC >= 200) {
              data[o + 3] = Math.round(data[o + 3] * Math.max(0.12, (255 - minC) / 55));
            }
          }
        }
      }
    }

    const outPath = path.join(OUT_UI, outName);
    const res = await sharp(data, { raw: { width: w, height: h, channels: 4 } })
      .trim({ threshold: 8 })
      .resize(maxW, maxH, { fit: "inside" })
      .webp({ quality: 90, alphaQuality: 96, effort: 5 })
      .toFile(outPath);
    outputs.push({
      rel: `public/assets/ui/${outName}`,
      info: `${res.width}x${res.height}`,
      bytes: fs.statSync(outPath).size,
    });
  };

  const titleBgSrc = path.join(ROOT, "sliced vireo output/Textures/title_menuebk.jpeg");
  if (fs.existsSync(titleBgSrc)) {
    const outPath = path.join(OUT_TEXTURES, "title_bg.webp");
    const res = await sharp(titleBgSrc).webp({ quality: 86, effort: 5 }).toFile(outPath);
    outputs.push({
      rel: "public/assets/textures/title_bg.webp",
      info: `${res.width}x${res.height}`,
      bytes: fs.statSync(outPath).size,
    });
  }

  const titleBtnsRel = "sliced vireo output/Textures/title_buttons.png";
  if (fs.existsSync(path.join(ROOT, titleBtnsRel))) {
    const titleCutouts = [
      [{ left: 56, top: 78, width: 726, height: 390 }, "btn_start.webp", { maxW: 420, maxH: 260 }],
      [{ left: 804, top: 78, width: 726, height: 390 }, "btn_continue.webp", { maxW: 420, maxH: 260 }],
      [{ left: 1552, top: 78, width: 700, height: 390 }, "btn_load_game.webp", { maxW: 420, maxH: 260 }],
      [{ left: 56, top: 496, width: 726, height: 390 }, "btn_options.webp", { maxW: 420, maxH: 260 }],
      [{ left: 804, top: 496, width: 726, height: 390 }, "btn_credits.webp", { maxW: 420, maxH: 260 }],
      [{ left: 1552, top: 496, width: 726, height: 390 }, "btn_exit.webp", { maxW: 420, maxH: 260 }],
      [{ left: 56, top: 914, width: 726, height: 390 }, "btn_scroll_blank.webp", { maxW: 420, maxH: 260 }],
      [{ left: 786, top: 904, width: 746, height: 416 }, "btn_scroll_glow.webp", { maxW: 420, maxH: 260, glow: true }],
      [{ left: 1552, top: 914, width: 726, height: 390 }, "btn_scroll_dark.webp", { maxW: 420, maxH: 260 }],
      [{ left: 256, top: 1348, width: 240, height: 330 }, "icon_settings.webp", { maxW: 128, maxH: 128 }],
      [{ left: 566, top: 1386, width: 240, height: 238 }, "icon_sound.webp", { maxW: 128, maxH: 128 }],
      [{ left: 876, top: 1386, width: 240, height: 240 }, "icon_music.webp", { maxW: 128, maxH: 128 }],
      [{ left: 1188, top: 1386, width: 238, height: 240 }, "icon_help.webp", { maxW: 128, maxH: 128 }],
      [{ left: 1498, top: 1386, width: 240, height: 238 }, "icon_close.webp", { maxW: 128, maxH: 128 }],
      [{ left: 1808, top: 1348, width: 240, height: 330 }, "icon_back.webp", { maxW: 128, maxH: 128 }],
    ];
    for (const [rect, outName, opts] of titleCutouts) {
      await extractUiWhiteBg(titleBtnsRel, rect, outName, opts);
    }
  }

  const invBtnsRel = "sliced vireo output/Textures/inventory_buttons.png";
  if (fs.existsSync(path.join(ROOT, invBtnsRel))) {
    const invCutouts = [
      [{ left: 56, top: 58, width: 728, height: 512 }, "inv_panel_scroll.webp", { maxW: 640, maxH: 640 }],
      [{ left: 1526, top: 58, width: 720, height: 522 }, "inv_panel_parchment.webp", { maxW: 680, maxH: 680 }],
      [{ left: 60, top: 1384, width: 508, height: 306 }, "inv_panel_ornate.webp", { maxW: 520, maxH: 520 }],
      [{ left: 60, top: 624, width: 574, height: 198 }, "inv_banner_ribbon.webp", { maxW: 480, maxH: 480 }],
      [{ left: 1220, top: 654, width: 380, height: 142 }, "inv_banner_small.webp", { maxW: 340, maxH: 340 }],
      [{ left: 60, top: 850, width: 516, height: 320 }, "inv_card_rect.webp", { maxW: 420, maxH: 420 }],
      [{ left: 1514, top: 1468, width: 170, height: 168 }, "inv_slot_normal.webp", { maxW: 144, maxH: 144 }],
      [{ left: 1682, top: 1456, width: 190, height: 194 }, "inv_slot_glow.webp", { maxW: 156, maxH: 156, glow: true }],
      [{ left: 1870, top: 1470, width: 166, height: 164 }, "inv_slot_empty.webp", { maxW: 144, maxH: 144 }],
      [{ left: 2054, top: 1434, width: 190, height: 124 }, "inv_tab_rect.webp", { maxW: 180, maxH: 180 }],
      [{ left: 2054, top: 1558, width: 190, height: 112 }, "inv_tab_small.webp", { maxW: 170, maxH: 170 }],
      [{ left: 58, top: 1204, width: 524, height: 76 }, "inv_rod.webp", { maxW: 420, maxH: 420 }],
      [{ left: 2034, top: 900, width: 194, height: 274 }, "inv_seal.webp", { maxW: 160, maxH: 160 }],
    ];
    for (const [rect, outName, opts] of invCutouts) {
      await extractUiWhiteBg(invBtnsRel, rect, outName, opts);
    }
  }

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
