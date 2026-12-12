import { GIFEncoder, quantize, applyPalette } from "gifenc";
import {
  getAspectPreset,
  getFilterPreset,
  getLayoutPreset,
  getSlotAssignments,
  STICKER_PRESETS,
  type BoothAspectId,
  type BoothLayoutId,
  type BoothPatternId,
  type StripFilterId,
  type StripFrameId,
  type StripSticker,
} from "@/types/booth";

export interface ExportStripOptions {
  leftPhotos: string[];
  rightPhotos: string[];
  leftClips?: string[][];
  rightClips?: string[][];
  heartAccent?: boolean;
  leftCity?: string;
  rightCity?: string;
  customNote?: string;
  stickers?: StripSticker[];
  filterId?: StripFilterId;
  frameStyle?: StripFrameId;
  layoutId?: BoothLayoutId;
  aspectId?: BoothAspectId;
  patternId?: BoothPatternId;
}

let cachedFilterSupport: boolean | null = null;

function supportsCanvasFilter(): boolean {
  if (cachedFilterSupport !== null) return cachedFilterSupport;
  if (typeof document === "undefined") return false;
  try {
    const testCanvas = document.createElement("canvas");
    testCanvas.width = 2;
    testCanvas.height = 2;
    const tCtx = testCanvas.getContext("2d");
    if (!tCtx || typeof tCtx.filter !== "string") {
      cachedFilterSupport = false;
      return false;
    }
    tCtx.filter = "grayscale(100%)";
    tCtx.fillStyle = "#ff0000";
    tCtx.fillRect(0, 0, 2, 2);
    const px = tCtx.getImageData(0, 0, 1, 1).data;
    // If grayscale worked, red channel drops sharply and matches green/blue
    cachedFilterSupport = Math.abs(px[0] - px[1]) < 8 && px[0] < 200;
    return cachedFilterSupport;
  } catch {
    cachedFilterSupport = false;
    return false;
  }
}

function clampByte(n: number): number {
  return n < 0 ? 0 : n > 255 ? 255 : Math.round(n);
}

function applyPixelFilter(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  filterId: StripFilterId
) {
  if (filterId === "normal") return;
  const imageData = ctx.getImageData(x, y, w, h);
  const data = imageData.data;

  for (let i = 0; i < data.length; i += 4) {
    let r = data[i];
    let g = data[i + 1];
    let b = data[i + 2];

    if (filterId === "original-bw" || filterId === "cool-bw") {
      const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      const contrast = filterId === "cool-bw" ? 1.3 : 1.16;
      const brightness = filterId === "cool-bw" ? 1.08 : 1.02;
      const val = (lum * brightness - 128) * contrast + 128;
      r = val;
      g = val;
      b = val;
    } else if (filterId === "sepia" || filterId === "warm-film" || filterId === "vintage-flash") {
      const sepiaAmt =
        filterId === "sepia" ? 0.76 : filterId === "warm-film" ? 0.24 : 0.14;
      const sr = 0.393 * r + 0.769 * g + 0.189 * b;
      const sg = 0.349 * r + 0.686 * g + 0.168 * b;
      const sb = 0.272 * r + 0.534 * g + 0.131 * b;
      r = r * (1 - sepiaAmt) + sr * sepiaAmt;
      g = g * (1 - sepiaAmt) + sg * sepiaAmt;
      b = b * (1 - sepiaAmt) + sb * sepiaAmt;

      const contrast =
        filterId === "vintage-flash" ? 1.24 : filterId === "warm-film" ? 1.06 : 1.1;
      const brightness =
        filterId === "vintage-flash" ? 1.04 : filterId === "warm-film" ? 1.03 : 1.01;
      r = (r * brightness - 128) * contrast + 128;
      g = (g * brightness - 128) * contrast + 128;
      b = (b * brightness - 128) * contrast + 128;
    } else if (filterId === "dreamy") {
      const gray = 0.299 * r + 0.587 * g + 0.114 * b;
      const sat = 1.16;
      r = gray + (r - gray) * sat;
      g = gray + (g - gray) * sat;
      b = gray + (b - gray) * sat;
      r = (r * 1.08 - 128) * 0.94 + 128;
      g = (g * 1.08 - 128) * 0.94 + 128;
      b = (b * 1.08 - 128) * 0.94 + 128;
    }

    data[i] = clampByte(r);
    data[i + 1] = clampByte(g);
    data[i + 2] = clampByte(b);
  }

  ctx.putImageData(imageData, x, y);
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

function drawTornStripPaper(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  toothDepth = 10,
  toothWidth = 18
) {
  ctx.beginPath();
  ctx.moveTo(0, toothDepth);

  const topSteps = Math.ceil(width / toothWidth);
  for (let i = 0; i < topSteps; i++) {
    const xMid = Math.min(width, i * toothWidth + toothWidth / 2);
    const xEnd = Math.min(width, (i + 1) * toothWidth);
    const jitter = i % 3 === 0 ? 2 : i % 2 === 0 ? -1 : 0;
    ctx.lineTo(xMid, Math.max(0, jitter));
    ctx.lineTo(xEnd, toothDepth + (i % 2 === 0 ? 1 : -1));
  }

  ctx.lineTo(width, height - toothDepth);

  for (let i = topSteps - 1; i >= 0; i--) {
    const xMid = Math.max(0, i * toothWidth + toothWidth / 2);
    const xStart = Math.max(0, i * toothWidth);
    const jitter = i % 3 === 0 ? -2 : i % 2 === 0 ? 1 : 0;
    ctx.lineTo(xMid, Math.min(height, height + jitter));
    ctx.lineTo(xStart, height - toothDepth + (i % 2 === 0 ? -1 : 1));
  }

  ctx.closePath();
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  radius = 12
) {
  ctx.beginPath();
  ctx.roundRect(0, 0, width, height, radius);
  ctx.closePath();
}

function drawRedHeart(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = "#D92D20";
  ctx.shadowColor = "rgba(0,0,0,0.28)";
  ctx.shadowBlur = 8;
  ctx.beginPath();
  const s = size;
  ctx.moveTo(0, s * 0.35);
  ctx.bezierCurveTo(-s * 0.05, -s * 0.25, -s * 0.95, -s * 0.2, -s * 0.95, s * 0.32);
  ctx.bezierCurveTo(-s * 0.95, s * 0.72, -s * 0.35, s * 1.05, 0, s * 1.32);
  ctx.bezierCurveTo(s * 0.35, s * 1.05, s * 0.95, s * 0.72, s * 0.95, s * 0.32);
  ctx.bezierCurveTo(s * 0.95, -s * 0.2, s * 0.05, -s * 0.25, 0, s * 0.35);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function paintFrameBackdrop(
  ctx: CanvasRenderingContext2D,
  frameStyle: StripFrameId,
  stripW: number,
  stripH: number,
  scaleFactor = 1
) {
  if (frameStyle === "classic-dark" || frameStyle === "film-35mm") {
    const darkGrad = ctx.createLinearGradient(0, 0, stripW, stripH);
    darkGrad.addColorStop(0, "#1A1A1C");
    darkGrad.addColorStop(1, "#101012");
    ctx.fillStyle = darkGrad;
    ctx.fillRect(0, 0, stripW, stripH);

    if (frameStyle === "film-35mm") {
      const holeW = Math.round(14 * scaleFactor);
      const holeH = Math.round(22 * scaleFactor);
      const step = Math.round(44 * scaleFactor);
      const padX = Math.round(11 * scaleFactor);
      ctx.fillStyle = "#EAE6DC";
      for (let y = Math.round(26 * scaleFactor); y < stripH - holeH; y += step) {
        ctx.beginPath();
        ctx.roundRect(padX, y, holeW, holeH, 3 * scaleFactor);
        ctx.roundRect(stripW - padX - holeW, y, holeW, holeH, 3 * scaleFactor);
        ctx.fill();
      }
    }
    return;
  }

  if (frameStyle === "pastel-pink") {
    ctx.fillStyle = "#FBE8EE";
    ctx.fillRect(0, 0, stripW, stripH);
    return;
  }

  if (frameStyle === "baby-blue") {
    ctx.fillStyle = "#E6F0FA";
    ctx.fillRect(0, 0, stripW, stripH);
    return;
  }

  if (frameStyle === "gingham") {
    ctx.fillStyle = "#FFF8FA";
    ctx.fillRect(0, 0, stripW, stripH);
    const cell = Math.round(28 * scaleFactor);
    ctx.fillStyle = "rgba(235, 168, 190, 0.28)";
    for (let x = 0; x < stripW; x += cell * 2) {
      ctx.fillRect(x, 0, cell, stripH);
    }
    for (let y = 0; y < stripH; y += cell * 2) {
      ctx.fillRect(0, y, stripW, cell);
    }
    return;
  }

  const paperGrad = ctx.createLinearGradient(0, 0, stripW, stripH);
  paperGrad.addColorStop(0, "#FAF8F3");
  paperGrad.addColorStop(1, "#F2EEE5");
  ctx.fillStyle = paperGrad;
  ctx.fillRect(0, 0, stripW, stripH);
}

function drawStickersOnCanvas(
  ctx: CanvasRenderingContext2D,
  stickers: StripSticker[],
  stripW: number,
  stripH: number,
  scaleFactor = 1
) {
  for (const sticker of stickers) {
    const preset = STICKER_PRESETS.find((s) => s.kind === sticker.kind);
    if (!preset) continue;

    const x = (sticker.xPct / 100) * stripW;
    const y = (sticker.yPct / 100) * stripH;
    const size = Math.round(54 * (sticker.scale ?? 1) * scaleFactor);

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(((sticker.rotate ?? 0) * Math.PI) / 180);
    ctx.font = `700 ${size}px "Segoe UI Emoji", "Apple Color Emoji", system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = preset.color;
    ctx.shadowColor = "rgba(0,0,0,0.22)";
    ctx.shadowBlur = 8 * scaleFactor;
    ctx.fillText(preset.glyph, 0, 0);
    ctx.restore();
  }
}

async function renderStripToCanvas(
  options: ExportStripOptions,
  leftImgs: (HTMLImageElement | null)[],
  rightImgs: (HTMLImageElement | null)[],
  targetWidth = 1120,
  opaqueBackground?: string
): Promise<HTMLCanvasElement> {
  const {
    heartAccent = true,
    leftCity,
    rightCity,
    customNote,
    stickers = [],
    filterId = "original-bw",
    frameStyle = "torn-paper",
    layoutId = "2x4",
    aspectId = "classic",
    patternId = "split",
  } = options;

  const preset = getFilterPreset(filterId);
  const layout = getLayoutPreset(layoutId);
  const aspect = getAspectPreset(aspectId);
  const slots = getSlotAssignments(layoutId, patternId);

  const isDarkStrip =
    frameStyle === "classic-dark" || frameStyle === "film-35mm";
  const isTorn = frameStyle === "torn-paper";
  const isFilm = frameStyle === "film-35mm";

  const baseW = layout.cols === 4 ? 1480 : layout.cols === 1 ? 760 : 1120;
  const scaleFactor = targetWidth / baseW;

  const stripW = targetWidth;
  const sidePad = Math.round((isFilm ? 68 : 42) * scaleFactor);
  const topPad = Math.round((isTorn ? 46 : 52) * scaleFactor);
  const bottomPad = Math.round(76 * scaleFactor);
  const rowGap = Math.round((layout.cols === 4 ? 14 : 20) * scaleFactor);
  const colGap = Math.max(2, Math.round(4 * scaleFactor));

  const contentW = stripW - sidePad * 2;
  const cellW = Math.floor(
    (contentW - colGap * (layout.cols - 1)) / layout.cols
  );
  const cellH = Math.round(cellW / aspect.ratio);

  const stripH =
    topPad + cellH * layout.rows + rowGap * (layout.rows - 1) + bottomPad;

  const canvas = document.createElement("canvas");
  canvas.width = stripW;
  canvas.height = stripH;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Could not create export canvas context");
  }

  if (opaqueBackground) {
    ctx.fillStyle = opaqueBackground;
    ctx.fillRect(0, 0, stripW, stripH);
  } else {
    ctx.clearRect(0, 0, stripW, stripH);
  }

  ctx.save();
  if (isTorn) {
    drawTornStripPaper(
      ctx,
      stripW,
      stripH,
      Math.max(4, Math.round(10 * scaleFactor)),
      Math.max(8, Math.round(18 * scaleFactor))
    );
  } else {
    drawRoundedRectPath(ctx, stripW, stripH, Math.round(10 * scaleFactor));
  }
  ctx.clip();

  paintFrameBackdrop(ctx, frameStyle, stripW, stripH, scaleFactor);

  let heartColSplit: number | null = null;
  if (layout.cols >= 2) {
    const row0 = slots.filter((s) => s.row === 0);
    const mid = Math.floor(layout.cols / 2) - 1;
    if (
      row0[mid] &&
      row0[mid + 1] &&
      row0[mid].owner !== row0[mid + 1].owner
    ) {
      heartColSplit = mid;
    } else {
      for (let c = 0; c < layout.cols - 1; c++) {
        if (row0[c].owner !== row0[c + 1].owner) {
          heartColSplit = c;
          break;
        }
      }
    }
  }

  for (let row = 0; row < layout.rows; row++) {
    const y = topPad + row * (cellH + rowGap);
    const rowSlots = slots.filter((s) => s.row === row);

    const borderPad = Math.max(1, Math.round(3 * scaleFactor));
    ctx.fillStyle = isDarkStrip ? "#090909" : "#111111";
    ctx.fillRect(
      sidePad - borderPad,
      y - borderPad,
      contentW + borderPad * 2,
      cellH + borderPad * 2
    );

    for (let col = 0; col < layout.cols; col++) {
      const slot = rowSlots[col];
      const img =
        slot.owner === "left"
          ? (leftImgs[slot.photoIndex] ?? null)
          : (rightImgs[slot.photoIndex] ?? null);
      const x = sidePad + col * (cellW + colGap);

      ctx.fillStyle = "#0F0F0F";
      ctx.fillRect(x, y, cellW, cellH);

      if (img) {
        const imgAspect = img.width / img.height;
        const cellAspect = cellW / cellH;
        let sx = 0;
        let sy = 0;
        let sw = img.width;
        let sh = img.height;

        if (imgAspect > cellAspect) {
          sw = img.height * cellAspect;
          sx = (img.width - sw) / 2;
        } else {
          sh = img.width / cellAspect;
          sy = (img.height - sh) / 2;
        }

        const canNativeFilter = supportsCanvasFilter();
        ctx.save();
        if (canNativeFilter && preset.cssFilter !== "none") {
          ctx.filter = preset.cssFilter;
        }
        ctx.drawImage(img, sx, sy, sw, sh, x, y, cellW, cellH);
        ctx.restore();

        if (!canNativeFilter) {
          applyPixelFilter(ctx, x, y, cellW, cellH, filterId);
        }

        if (preset.tintOverlay) {
          ctx.fillStyle = preset.tintOverlay;
          ctx.fillRect(x, y, cellW, cellH);
        }

        if (preset.vignette) {
          const vig = ctx.createRadialGradient(
            x + cellW / 2,
            y + cellH / 2,
            cellW * 0.28,
            x + cellW / 2,
            y + cellH / 2,
            cellW * 0.72
          );
          vig.addColorStop(0, "rgba(0,0,0,0)");
          vig.addColorStop(1, "rgba(0,0,0,0.42)");
          ctx.fillStyle = vig;
          ctx.fillRect(x, y, cellW, cellH);
        }
      }

      if (col < layout.cols - 1) {
        ctx.fillStyle = isDarkStrip ? "#090909" : "#111111";
        ctx.fillRect(x + cellW, y, colGap, cellH);
      }
    }

    if (row === 0 && heartAccent && heartColSplit !== null) {
      const sLeft = rowSlots[heartColSplit];
      const sRight = rowSlots[heartColSplit + 1];
      const hasLeft =
        sLeft &&
        Boolean(
          (sLeft.owner === "left" ? leftImgs : rightImgs)[sLeft.photoIndex]
        );
      const hasRight =
        sRight &&
        Boolean(
          (sRight.owner === "left" ? leftImgs : rightImgs)[sRight.photoIndex]
        );
      if (hasLeft && hasRight) {
        const seamX =
          sidePad +
          (heartColSplit + 1) * cellW +
          heartColSplit * colGap +
          colGap / 2;
        drawRedHeart(
          ctx,
          seamX,
          y + cellH * 0.54,
          Math.round((layout.cols === 4 ? 18 : 26) * scaleFactor)
        );
      }
    }
  }

  // Footer text
  const fontSize = Math.max(11, Math.round(20 * scaleFactor));
  ctx.fillStyle = isDarkStrip
    ? "rgba(255,255,255,0.62)"
    : frameStyle === "pastel-pink" || frameStyle === "gingham"
      ? "#6A3649"
      : frameStyle === "baby-blue"
        ? "#35516B"
        : "#4A4740";
  ctx.font = `600 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.textAlign = "left";

  const footerLabel = customNote?.trim()
    ? customNote.trim().toUpperCase()
    : leftCity && rightCity
      ? `${leftCity.toUpperCase()} × ${rightCity.toUpperCase()}`
      : "14TH NOVEMBER ★ PHOTOBOOTH";
  ctx.fillText(footerLabel, sidePad, stripH - Math.round(28 * scaleFactor));

  const dateStr = new Date().toLocaleDateString("en-US", {
    month: "short",
    day: "2-digit",
    year: "numeric",
  });
  ctx.textAlign = "right";
  ctx.fillText(
    dateStr.toUpperCase(),
    stripW - sidePad,
    stripH - Math.round(28 * scaleFactor)
  );

  // Draggable stickers
  if (stickers.length > 0) {
    drawStickersOnCanvas(ctx, stickers, stripW, stripH, scaleFactor);
  }

  ctx.restore();
  return canvas;
}

export async function renderStripToDataUrl(
  options: ExportStripOptions
): Promise<string> {
  const layout = getLayoutPreset(options.layoutId);
  const baseW = layout.cols === 4 ? 1480 : layout.cols === 1 ? 760 : 1120;

  const [leftImgs, rightImgs] = await Promise.all([
    Promise.all(
      options.leftPhotos.map((src) =>
        src ? loadImage(src) : Promise.resolve(null)
      )
    ),
    Promise.all(
      options.rightPhotos.map((src) =>
        src ? loadImage(src) : Promise.resolve(null)
      )
    ),
  ]);

  const canvas = await renderStripToCanvas(options, leftImgs, rightImgs, baseW);
  return canvas.toDataURL("image/png");
}

export async function downloadStripPng(options: ExportStripOptions) {
  const dataUrl = await renderStripToDataUrl(options);
  const link = document.createElement("a");
  link.href = dataUrl;
  link.download = `14th-november-strip-${Date.now()}.png`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export async function downloadAnimatedStripGif(options: ExportStripOptions) {
  const layout = getLayoutPreset(options.layoutId);
  const targetWidth = layout.cols === 4 ? 640 : layout.cols === 1 ? 360 : 480;

  const leftClipSources = options.leftClips ?? [];
  const rightClipSources = options.rightClips ?? [];

  const maxClipFrames = Math.max(
    1,
    ...leftClipSources.map((c) => c?.length ?? 0),
    ...rightClipSources.map((c) => c?.length ?? 0)
  );

  // Preload all clip frames (falling back to still photos when a slot lacks a burst)
  const loadBurst = async (
    photos: string[],
    clips: string[][]
  ): Promise<(HTMLImageElement | null)[][]> => {
    return Promise.all(
      photos.map(async (still, shotIdx) => {
        const burst = clips[shotIdx];
        if (burst && burst.length > 0) {
          return Promise.all(burst.map((src) => loadImage(src)));
        }
        const img = still ? await loadImage(still) : null;
        return [img];
      })
    );
  };

  const [leftLoaded, rightLoaded] = await Promise.all([
    loadBurst(options.leftPhotos, leftClipSources),
    loadBurst(options.rightPhotos, rightClipSources),
  ]);

  // Build ping-pong or forward loop indices for smooth motion
  const frameSequence: number[] = [];
  for (let i = 0; i < maxClipFrames; i++) frameSequence.push(i);
  if (maxClipFrames > 2) {
    for (let i = maxClipFrames - 2; i >= 1; i--) frameSequence.push(i);
  }

  const gif = GIFEncoder();

  for (let step = 0; step < frameSequence.length; step++) {
    const fIdx = frameSequence[step];
    const leftImgs = leftLoaded.map(
      (burst) => burst[fIdx % burst.length] ?? null
    );
    const rightImgs = rightLoaded.map(
      (burst) => burst[fIdx % burst.length] ?? null
    );

    const canvas = await renderStripToCanvas(
      options,
      leftImgs,
      rightImgs,
      targetWidth,
      "#F3EFE6"
    );
    const ctx = canvas.getContext("2d");
    if (!ctx) continue;

    const { data, width, height } = ctx.getImageData(
      0,
      0,
      canvas.width,
      canvas.height
    );
    const palette = quantize(data, 256);
    const index = applyPalette(data, palette);

    gif.writeFrame(index, width, height, {
      palette,
      delay: 190,
      repeat: 0,
    });
  }

  gif.finish();
  const bytes = gif.bytes();
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy.buffer], { type: "image/gif" });
  const url = URL.createObjectURL(blob);

  const link = document.createElement("a");
  link.href = url;
  link.download = `14th-november-live-${Date.now()}.gif`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}
