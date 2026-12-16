export const DRAWING_CANVAS_WIDTH = 720;
export const DRAWING_CANVAS_HEIGHT = 420;
export const DRAWING_PAPER_BG = '#ffffff';

export const DRAWING_COLORS = [
  { label: '墨黑', value: '#172033' },
  { label: '朱红', value: '#dc2626' },
  { label: '暖橙', value: '#ea580c' },
  { label: '明黄', value: '#eab308' },
  { label: '森绿', value: '#16a34a' },
  { label: '天蓝', value: '#2563eb' },
  { label: '靛紫', value: '#7c3aed' },
  { label: '烟灰', value: '#64748b' },
] as const;

export const DRAWING_BRUSH_SIZES = [
  { label: '细', value: 2.5 },
  { label: '标准', value: 5 },
  { label: '粗', value: 9 },
  { label: '加粗', value: 15 },
] as const;

export type DrawingTool = 'pen' | 'eraser';

export interface DrawingPoint {
  x: number;
  y: number;
}

export interface DrawingStroke {
  tool: DrawingTool;
  color: string;
  size: number;
  points: DrawingPoint[];
}

export interface DrawingHistory {
  past: DrawingStroke[][];
  current: DrawingStroke[];
  future: DrawingStroke[][];
}

export function createDrawingHistory(): DrawingHistory {
  return {
    past: [],
    current: [],
    future: [],
  };
}

export function pushDrawingStroke(
  history: DrawingHistory,
  stroke: DrawingStroke
): DrawingHistory {
  if (!stroke.points.length) {
    return history;
  }

  return {
    past: [...history.past.slice(-49), history.current],
    current: [...history.current, stroke],
    future: [],
  };
}

export function undoDrawingHistory(history: DrawingHistory): DrawingHistory {
  if (!history.past.length) {
    return history;
  }

  const previous = history.past[history.past.length - 1];
  return {
    past: history.past.slice(0, -1),
    current: previous,
    future: [history.current, ...history.future.slice(0, 49)],
  };
}

export function redoDrawingHistory(history: DrawingHistory): DrawingHistory {
  if (!history.future.length) {
    return history;
  }

  const [next, ...rest] = history.future;
  return {
    past: [...history.past.slice(-49), history.current],
    current: next,
    future: rest,
  };
}

export function clearDrawingHistory(history: DrawingHistory): DrawingHistory {
  if (!history.current.length) {
    return history;
  }

  return {
    past: [...history.past.slice(-49), history.current],
    current: [],
    future: [],
  };
}

export function hasDrawableInk(strokes: readonly DrawingStroke[]): boolean {
  return strokes.some(
    (stroke) => stroke.tool === 'pen' && stroke.points.length > 0
  );
}

export function renderDrawingCanvas(
  ctx: CanvasRenderingContext2D,
  strokes: readonly DrawingStroke[],
  width = DRAWING_CANVAS_WIDTH,
  height = DRAWING_CANVAS_HEIGHT
): void {
  ctx.save();
  ctx.fillStyle = DRAWING_PAPER_BG;
  ctx.fillRect(0, 0, width, height);

  for (const stroke of strokes) {
    renderSingleStroke(ctx, stroke);
  }
  ctx.restore();
}

export function renderSingleStroke(
  ctx: CanvasRenderingContext2D,
  stroke: DrawingStroke
): void {
  if (!stroke.points.length) {
    return;
  }

  const strokeColor =
    stroke.tool === 'eraser' ? DRAWING_PAPER_BG : stroke.color;
  const lineWidth =
    stroke.tool === 'eraser' ? Math.max(stroke.size * 2.1, 10) : stroke.size;

  ctx.save();
  ctx.strokeStyle = strokeColor;
  ctx.fillStyle = strokeColor;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (stroke.points.length === 1) {
    const point = stroke.points[0];
    ctx.beginPath();
    ctx.arc(point.x, point.y, lineWidth / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  ctx.beginPath();
  ctx.moveTo(stroke.points[0].x, stroke.points[0].y);
  for (let index = 1; index < stroke.points.length - 1; index += 1) {
    const current = stroke.points[index];
    const next = stroke.points[index + 1];
    const midX = (current.x + next.x) / 2;
    const midY = (current.y + next.y) / 2;
    ctx.quadraticCurveTo(current.x, current.y, midX, midY);
  }
  const last = stroke.points[stroke.points.length - 1];
  ctx.lineTo(last.x, last.y);
  ctx.stroke();
  ctx.restore();
}

export function canvasHasNonWhitePixels(
  canvas: HTMLCanvasElement
): boolean | undefined {
  try {
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      return undefined;
    }
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    for (let index = 0; index < data.length; index += 4) {
      if (
        data[index] < 252 ||
        data[index + 1] < 252 ||
        data[index + 2] < 252 ||
        data[index + 3] < 250
      ) {
        return true;
      }
    }
    return false;
  } catch {
    return undefined;
  }
}

export function exportDrawingToPngFile(
  canvas: HTMLCanvasElement,
  filename = `comment-drawing-${Date.now()}.png`
): Promise<File> {
  return new Promise((resolve, reject) => {
    if (typeof canvas.toBlob !== 'function') {
      reject(new Error('当前浏览器不支持导出涂鸦图片。'));
      return;
    }

    canvas.toBlob((blob) => {
      if (!blob || blob.size === 0) {
        reject(new Error('生成涂鸦图片失败，请重试。'));
        return;
      }
      resolve(new File([blob], filename, { type: 'image/png' }));
    }, 'image/png');
  });
}
