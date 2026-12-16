// @vitest-environment jsdom

import { describe, expect, it } from 'vitest';
import {
  clearDrawingHistory,
  createDrawingHistory,
  type DrawingStroke,
  exportDrawingToPngFile,
  hasDrawableInk,
  pushDrawingStroke,
  redoDrawingHistory,
  undoDrawingHistory,
} from './drawing';

const penStroke: DrawingStroke = {
  tool: 'pen',
  color: '#172033',
  size: 5,
  points: [
    { x: 10, y: 10 },
    { x: 30, y: 40 },
  ],
};

const eraserStroke: DrawingStroke = {
  tool: 'eraser',
  color: '#172033',
  size: 5,
  points: [{ x: 15, y: 15 }],
};

describe('drawing history and blank detection', () => {
  it('supports push, undo, redo, and undoable clear', () => {
    let history = createDrawingHistory();
    expect(hasDrawableInk(history.current)).toBe(false);

    history = pushDrawingStroke(history, eraserStroke);
    expect(hasDrawableInk(history.current)).toBe(false);

    history = pushDrawingStroke(history, penStroke);
    expect(hasDrawableInk(history.current)).toBe(true);
    expect(history.current).toHaveLength(2);

    history = undoDrawingHistory(history);
    expect(hasDrawableInk(history.current)).toBe(false);

    history = redoDrawingHistory(history);
    expect(hasDrawableInk(history.current)).toBe(true);

    history = clearDrawingHistory(history);
    expect(history.current).toHaveLength(0);
    expect(hasDrawableInk(history.current)).toBe(false);

    history = undoDrawingHistory(history);
    expect(hasDrawableInk(history.current)).toBe(true);
  });

  it('exports a non-empty PNG File and rejects empty blobs', async () => {
    const canvas = document.createElement('canvas');
    canvas.toBlob = (callback) => {
      callback(new Blob(['png-bytes'], { type: 'image/png' }));
    };

    const file = await exportDrawingToPngFile(canvas, 'sketch.png');
    expect(file).toBeInstanceOf(File);
    expect(file.name).toBe('sketch.png');
    expect(file.type).toBe('image/png');
    expect(file.size).toBeGreaterThan(0);

    canvas.toBlob = (callback) => callback(null);
    await expect(exportDrawingToPngFile(canvas)).rejects.toThrow(
      '生成涂鸦图片失败'
    );
  });
});
