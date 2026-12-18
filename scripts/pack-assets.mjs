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

async function main() {
  const outputs = [];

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
