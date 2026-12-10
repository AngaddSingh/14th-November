import {
  getFilterPreset,
  type StripFilterId,
  type StripFrameId,
} from "@/types/booth";

export interface ExportStripOptions {
  leftPhotos: string[];
  rightPhotos: string[];
  heartAccent?: boolean;
  leftCity?: string;
  rightCity?: string;
  filterId?: StripFilterId;
  frameStyle?: StripFrameId;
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

export async function renderStripToDataUrl(
  options: ExportStripOptions
): Promise<string> {
  const {
    leftPhotos,
    rightPhotos,
    heartAccent = true,
    leftCity,
    rightCity,
    filterId = "original-bw",
    frameStyle = "torn-paper",
  } = options;

  const preset = getFilterPreset(filterId);
  const isDarkStrip = frameStyle === "classic-dark";
  const isTorn = frameStyle === "torn-paper";

  const stripW = 1120;
  const sidePad = 42;
  const topPad = isTorn ? 46 : 52;
  const bottomPad = 76;
  const rowGap = 20;
  const colGap = 4;

  const contentW = stripW - sidePad * 2;
  const cellW = Math.floor((contentW - colGap) / 2);
  const cellH = Math.round(cellW * 0.96);

  const stripH = topPad + cellH * 4 + rowGap * 3 + bottomPad;

  const canvas = document.createElement("canvas");
  canvas.width = stripW;
  canvas.height = stripH;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Could not create export canvas context");
  }

  ctx.clearRect(0, 0, stripW, stripH);

  ctx.save();
  if (isTorn) {
    drawTornStripPaper(ctx, stripW, stripH, 10, 18);
  } else {
    drawRoundedRectPath(ctx, stripW, stripH, 10);
  }
  ctx.clip();

  if (isDarkStrip) {
    const darkGrad = ctx.createLinearGradient(0, 0, stripW, stripH);
    darkGrad.addColorStop(0, "#171717");
    darkGrad.addColorStop(1, "#111111");
    ctx.fillStyle = darkGrad;
  } else {
    const paperGrad = ctx.createLinearGradient(0, 0, stripW, stripH);
    paperGrad.addColorStop(0, "#FAF8F3");
    paperGrad.addColorStop(1, "#F2EEE5");
    ctx.fillStyle = paperGrad;
  }
  ctx.fillRect(0, 0, stripW, stripH);

  const [leftImgs, rightImgs] = await Promise.all([
    Promise.all(leftPhotos.map((src) => (src ? loadImage(src) : Promise.resolve(null)))),
    Promise.all(rightPhotos.map((src) => (src ? loadImage(src) : Promise.resolve(null)))),
  ]);

  for (let row = 0; row < 4; row++) {
    const y = topPad + row * (cellH + rowGap);

    ctx.fillStyle = isDarkStrip ? "#090909" : "#111111";
    ctx.fillRect(sidePad - 3, y - 3, contentW + 6, cellH + 6);

    const drawCell = (img: HTMLImageElement | null, x: number) => {
      ctx.fillStyle = "#0F0F0F";
      ctx.fillRect(x, y, cellW, cellH);

      if (!img) return;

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

      ctx.save();
      ctx.filter = preset.cssFilter;
      ctx.drawImage(img, sx, sy, sw, sh, x, y, cellW, cellH);
      ctx.restore();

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
    };

    const leftX = sidePad;
    const rightX = sidePad + cellW + colGap;

    drawCell(leftImgs[row] ?? null, leftX);
    drawCell(rightImgs[row] ?? null, rightX);

    ctx.fillStyle = isDarkStrip ? "#090909" : "#111111";
    ctx.fillRect(sidePad + cellW, y, colGap, cellH);

    if (row === 0 && heartAccent && leftImgs[0] && rightImgs[0]) {
      drawRedHeart(ctx, sidePad + cellW + colGap / 2, y + cellH * 0.56, 26);
    }
  }

  ctx.fillStyle = isDarkStrip ? "rgba(255,255,255,0.58)" : "#4A4740";
  ctx.font = "600 20px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.textAlign = "left";
  const cityLabel =
    leftCity && rightCity
      ? `${leftCity.toUpperCase()} × ${rightCity.toUpperCase()}`
      : "OTHER HALF ★ PHOTOBOOTH";
  ctx.fillText(cityLabel, sidePad, stripH - 28);

  const dateStr = new Date().toLocaleDateString("en-US", {
    month: "short",
    day: "2-digit",
    year: "numeric",
  });
  ctx.textAlign = "right";
  ctx.fillText(dateStr.toUpperCase(), stripW - sidePad, stripH - 28);

  ctx.restore();

  return canvas.toDataURL("image/png");
}

export async function downloadStripPng(options: ExportStripOptions) {
  const dataUrl = await renderStripToDataUrl(options);
  const link = document.createElement("a");
  link.href = dataUrl;
  link.download = `other-half-strip-${Date.now()}.png`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
