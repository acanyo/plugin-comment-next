<script lang="ts">
import { onMount } from 'svelte';
import CommentNextIcon from './CommentNextIcon.svelte';
import {
  canvasHasNonWhitePixels,
  clearDrawingHistory,
  createDrawingHistory,
  DRAWING_BRUSH_SIZES,
  DRAWING_CANVAS_HEIGHT,
  DRAWING_CANVAS_WIDTH,
  DRAWING_COLORS,
  type DrawingStroke,
  type DrawingTool,
  exportDrawingToPngFile,
  hasDrawableInk,
  pushDrawingStroke,
  redoDrawingHistory,
  renderDrawingCanvas,
  renderSingleStroke,
  undoDrawingHistory,
} from './utils/drawing';
import { isolateTypingShortcuts } from './utils/isolate-typing-shortcuts';

const {
  onConfirm,
  onClose,
}: {
  onConfirm: (file: File) => Promise<void> | void;
  onClose: () => void;
} = $props();

let dialog: HTMLDialogElement;
let canvas: HTMLCanvasElement;
// biome-ignore lint/style/useConst: Updated in the template.
let tool = $state<DrawingTool>('pen');
// biome-ignore lint/style/useConst: Updated in the template.
let color = $state<string>(DRAWING_COLORS[0].value);
// biome-ignore lint/style/useConst: Updated in the template.
let brushSize = $state<number>(DRAWING_BRUSH_SIZES[1].value);
let history = $state(createDrawingHistory());
let activeStroke = $state<DrawingStroke | undefined>();
let activePointerId: number | undefined;
let exporting = $state(false);
let errorMessage = $state('');

const canUndo = $derived(history.past.length > 0 && !exporting);
const canRedo = $derived(history.future.length > 0 && !exporting);
const canClear = $derived(history.current.length > 0 && !exporting);
const hasInk = $derived(
  hasDrawableInk(history.current) ||
    Boolean(activeStroke && activeStroke.tool === 'pen')
);

onMount(() => {
  const element = dialog;
  if (typeof element.showModal === 'function') element.showModal();
  else element.open = true;
  redraw();
  return () => {
    if (!element.open) return;
    if (typeof element.close === 'function') element.close();
    else element.open = false;
  };
});

function redraw(strokes = history.current) {
  const ctx = canvas?.getContext('2d');
  if (!ctx) return;
  renderDrawingCanvas(
    ctx,
    strokes,
    DRAWING_CANVAS_WIDTH,
    DRAWING_CANVAS_HEIGHT
  );
  if (activeStroke) {
    renderSingleStroke(ctx, activeStroke);
  }
}

function resolveCanvasPoint(event: PointerEvent) {
  const rect = canvas.getBoundingClientRect();
  const scaleX = rect.width > 0 ? DRAWING_CANVAS_WIDTH / rect.width : 1;
  const scaleY = rect.height > 0 ? DRAWING_CANVAS_HEIGHT / rect.height : 1;
  return {
    x: (event.clientX - rect.left) * scaleX,
    y: (event.clientY - rect.top) * scaleY,
  };
}

function handlePointerDown(event: PointerEvent) {
  if (exporting || (event.pointerType === 'mouse' && event.button !== 0)) {
    return;
  }

  event.preventDefault();
  errorMessage = '';
  activePointerId = event.pointerId;
  canvas.setPointerCapture?.(event.pointerId);

  const point = resolveCanvasPoint(event);
  activeStroke = {
    tool,
    color,
    size: brushSize,
    points: [point],
  };
  redraw();
}

function handlePointerMove(event: PointerEvent) {
  if (!activeStroke || activePointerId !== event.pointerId) {
    return;
  }

  event.preventDefault();
  const point = resolveCanvasPoint(event);
  const last = activeStroke.points[activeStroke.points.length - 1];
  if (last && Math.hypot(point.x - last.x, point.y - last.y) < 1.2) {
    return;
  }
  activeStroke = {
    ...activeStroke,
    points: [...activeStroke.points, point],
  };
  redraw();
}

function finishStroke(event?: PointerEvent) {
  if (!activeStroke) {
    return;
  }
  if (
    event &&
    activePointerId !== undefined &&
    event.pointerId !== activePointerId
  ) {
    return;
  }

  if (activePointerId !== undefined) {
    try {
      canvas.releasePointerCapture?.(activePointerId);
    } catch {
      // Ignore capture release errors on detached pointers.
    }
  }

  const finished = activeStroke;
  activeStroke = undefined;
  activePointerId = undefined;
  history = pushDrawingStroke(history, finished);
  redraw();
}

function handleUndo() {
  if (!canUndo) return;
  history = undoDrawingHistory(history);
  errorMessage = '';
  redraw();
}

function handleRedo() {
  if (!canRedo) return;
  history = redoDrawingHistory(history);
  errorMessage = '';
  redraw();
}

function handleClear() {
  if (!canClear) return;
  history = clearDrawingHistory(history);
  errorMessage = '';
  redraw();
}

function handleKeydown(event: KeyboardEvent) {
  const mod = event.metaKey || event.ctrlKey;
  if (!mod || exporting) {
    return;
  }
  const key = event.key.toLowerCase();
  if (key === 'z' && !event.shiftKey) {
    event.preventDefault();
    handleUndo();
  } else if ((key === 'z' && event.shiftKey) || key === 'y') {
    event.preventDefault();
    handleRedo();
  }
}

function handleCancel(event: Event) {
  event.preventDefault();
  if (!exporting) {
    onClose();
  }
}

function handleBackdrop(event: MouseEvent) {
  if (event.target === dialog && !exporting) {
    onClose();
  }
}

async function handleInsert() {
  if (exporting) return;

  if (!hasInk) {
    errorMessage = '画布还是空白的，请先画点什么再插入。';
    return;
  }

  redraw();
  const hasVisiblePixels = canvasHasNonWhitePixels(canvas);
  if (hasVisiblePixels === false) {
    errorMessage = '画布上没有可见笔迹，请绘制后再插入。';
    return;
  }

  exporting = true;
  errorMessage = '';
  try {
    const file = await exportDrawingToPngFile(canvas);
    await onConfirm(file);
    onClose();
  } catch (cause) {
    errorMessage =
      cause instanceof Error && cause.message
        ? cause.message
        : '导出涂鸦失败，请稍后重试。';
  } finally {
    exporting = false;
  }
}
</script>

<dialog
  bind:this={dialog}
  use:isolateTypingShortcuts
  class="comment-next-drawing-dialog"
  aria-labelledby="comment-next-drawing-title"
  oncancel={handleCancel}
  onclick={handleBackdrop}
  onkeydown={handleKeydown}
>
  <div class="comment-next-drawing-surface">
    <header class="comment-next-drawing-header">
      <div class="comment-next-drawing-heading">
        <CommentNextIcon name="brush" size={17} />
        <h3 id="comment-next-drawing-title">手绘涂鸦</h3>
      </div>
      <button
        class="comment-next-drawing-close"
        type="button"
        aria-label="关闭画板"
        disabled={exporting}
        onclick={onClose}
      >
        <CommentNextIcon name="x" size={16} />
      </button>
    </header>

    <div class="comment-next-drawing-toolbar" role="toolbar" aria-label="画板工具">
      <div class="comment-next-drawing-group" role="group" aria-label="画笔模式">
        <button
          class="comment-next-drawing-chip"
          class:comment-next-drawing-chip-active={tool === 'pen'}
          type="button"
          aria-pressed={tool === 'pen'}
          disabled={exporting}
          onclick={() => (tool = 'pen')}
        >
          <CommentNextIcon name="pencil" size={14} />
          <span>画笔</span>
        </button>
        <button
          class="comment-next-drawing-chip"
          class:comment-next-drawing-chip-active={tool === 'eraser'}
          type="button"
          aria-pressed={tool === 'eraser'}
          disabled={exporting}
          onclick={() => (tool = 'eraser')}
        >
          <CommentNextIcon name="eraser" size={14} />
          <span>橡皮</span>
        </button>
      </div>

      <div class="comment-next-drawing-group" role="group" aria-label="画笔颜色">
        {#each DRAWING_COLORS as swatch (swatch.value)}
          <button
            class="comment-next-drawing-swatch"
            class:comment-next-drawing-swatch-active={tool === 'pen' && color === swatch.value}
            type="button"
            aria-label={`颜色：${swatch.label}`}
            aria-pressed={tool === 'pen' && color === swatch.value}
            title={swatch.label}
            disabled={exporting}
            style={`--swatch-color:${swatch.value}`}
            onclick={() => {
              color = swatch.value;
              tool = 'pen';
            }}
          ></button>
        {/each}
      </div>

      <div class="comment-next-drawing-group" role="group" aria-label="笔触粗细">
        {#each DRAWING_BRUSH_SIZES as preset (preset.value)}
          <button
            class="comment-next-drawing-size"
            class:comment-next-drawing-size-active={brushSize === preset.value}
            type="button"
            aria-label={`笔粗：${preset.label}`}
            aria-pressed={brushSize === preset.value}
            title={preset.label}
            disabled={exporting}
            onclick={() => (brushSize = preset.value)}
          >
            <span
              class="comment-next-drawing-size-dot"
              style={`width:${Math.min(14, Math.max(4, preset.value + 1))}px;height:${Math.min(14, Math.max(4, preset.value + 1))}px`}
            ></span>
          </button>
        {/each}
      </div>

      <div class="comment-next-drawing-group comment-next-drawing-history" role="group" aria-label="画板历史">
        <button
          class="comment-next-drawing-icon-btn"
          type="button"
          aria-label="撤销"
          title="撤销 (Ctrl/⌘+Z)"
          disabled={!canUndo}
          onclick={handleUndo}
        >
          <CommentNextIcon name="undo" size={15} />
        </button>
        <button
          class="comment-next-drawing-icon-btn"
          type="button"
          aria-label="重做"
          title="重做 (Ctrl/⌘+Shift+Z)"
          disabled={!canRedo}
          onclick={handleRedo}
        >
          <CommentNextIcon name="redo" size={15} />
        </button>
        <button
          class="comment-next-drawing-icon-btn comment-next-drawing-icon-btn-danger"
          type="button"
          aria-label="清空画布"
          title="清空画布"
          disabled={!canClear}
          onclick={handleClear}
        >
          <CommentNextIcon name="trash" size={15} />
        </button>
      </div>
    </div>

    <div class="comment-next-drawing-stage">
      <canvas
        bind:this={canvas}
        class="comment-next-drawing-canvas"
        class:comment-next-drawing-canvas-eraser={tool === 'eraser'}
        width={DRAWING_CANVAS_WIDTH}
        height={DRAWING_CANVAS_HEIGHT}
        aria-label="手绘涂鸦画布"
        onpointerdown={handlePointerDown}
        onpointermove={handlePointerMove}
        onpointerup={finishStroke}
        onpointercancel={finishStroke}
      ></canvas>
      {#if !hasInk}
        <span class="comment-next-drawing-placeholder" aria-hidden="true">
          在此自由绘制涂鸦，支持触屏与鼠标
        </span>
      {/if}
    </div>

    {#if errorMessage}
      <p class="comment-next-drawing-error" role="alert">
        <CommentNextIcon name="circleAlert" size={14} />
        <span>{errorMessage}</span>
      </p>
    {/if}

    <footer class="comment-next-drawing-footer">
      <span class="comment-next-drawing-tip">
        将以 PNG 图片加入草稿并在发布时上传
      </span>
      <div class="comment-next-drawing-actions">
        <button
          class="comment-next-drawing-btn"
          type="button"
          disabled={exporting}
          onclick={onClose}
        >
          取消
        </button>
        <button
          class="comment-next-drawing-btn comment-next-drawing-btn-primary"
          type="button"
          disabled={!hasInk || exporting}
          aria-busy={exporting}
          onclick={handleInsert}
        >
          {#if exporting}
            <span class="comment-next-drawing-spin">
              <CommentNextIcon name="loader" size={14} />
            </span>
          {:else}
            <CommentNextIcon name="check" size={14} />
          {/if}
          <span>{exporting ? '生成中…' : '插入涂鸦'}</span>
        </button>
      </div>
    </footer>
  </div>
</dialog>

<style>
  .comment-next-drawing-dialog {
    margin: auto;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--comment-next-text-color, #172033);
    max-width: min(94vw, 42rem);
    width: min(94vw, 42rem);
    max-height: 92dvh;
    overflow: visible;
    font-family: var(--comment-next-font-family, inherit);
  }

  .comment-next-drawing-dialog::backdrop {
    background: var(--comment-next-modal-backdrop-color, rgb(2 6 23 / 0.68));
    backdrop-filter: blur(4px);
  }

  .comment-next-drawing-surface {
    display: flex;
    flex-direction: column;
    gap: 0.625rem;
    box-sizing: border-box;
    max-height: 92dvh;
    overflow-y: auto;
    padding: 0.875rem 1rem;
    border: 1px solid var(--comment-next-border-subtle-color, #e3e9f0);
    border-radius: 1rem;
    background: var(--comment-next-modal-bg-color, #ffffff);
    box-shadow: 0 22px 54px rgb(15 23 42 / 0.24);
  }

  .comment-next-drawing-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
  }

  .comment-next-drawing-heading {
    display: inline-flex;
    align-items: center;
    gap: 0.4375rem;
    color: var(--comment-next-text-color, #172033);
  }

  .comment-next-drawing-heading h3 {
    margin: 0;
    font-size: 0.9375rem;
    font-weight: 700;
  }

  .comment-next-drawing-close {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 2rem;
    height: 2rem;
    border: 0;
    border-radius: 0.5rem;
    background: transparent;
    color: var(--comment-next-muted-color, #6b7687);
    cursor: pointer;
    transition: background-color 140ms ease, color 140ms ease;
  }

  .comment-next-drawing-close:hover:not(:disabled) {
    background: var(--comment-next-control-hover-bg-color, #eef2f4);
    color: var(--comment-next-text-color, #172033);
  }

  .comment-next-drawing-toolbar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.4375rem 0.625rem;
    padding: 0.4375rem 0.5625rem;
    border: 1px solid var(--comment-next-border-subtle-color, #e3e9f0);
    border-radius: 0.75rem;
    background: color-mix(
      in srgb,
      var(--comment-next-modal-bg-color, #ffffff) 94%,
      var(--comment-next-text-color, #172033)
    );
  }

  .comment-next-drawing-group {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.25rem;
  }

  .comment-next-drawing-history {
    margin-inline-start: auto;
  }

  .comment-next-drawing-chip,
  .comment-next-drawing-size,
  .comment-next-drawing-icon-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.25rem;
    min-height: 2rem;
    border: 1px solid transparent;
    border-radius: 0.5rem;
    background: transparent;
    color: var(--comment-next-muted-color, #5c6677);
    font: inherit;
    font-size: 0.75rem;
    font-weight: 620;
    cursor: pointer;
    transition: background-color 140ms ease, border-color 140ms ease, color 140ms ease;
  }

  .comment-next-drawing-chip {
    padding: 0 0.5625rem;
  }

  .comment-next-drawing-size,
  .comment-next-drawing-icon-btn {
    width: 2rem;
    padding: 0;
  }

  .comment-next-drawing-chip:hover:not(:disabled),
  .comment-next-drawing-size:hover:not(:disabled),
  .comment-next-drawing-icon-btn:hover:not(:disabled) {
    background: var(--comment-next-control-hover-bg-color, #eef2f4);
    color: var(--comment-next-text-color, #172033);
  }

  .comment-next-drawing-chip-active,
  .comment-next-drawing-size-active {
    border-color: color-mix(in srgb, var(--comment-next-primary-color, #2563eb) 36%, transparent);
    background: var(--comment-next-pill-active-bg-color, #eff6ff);
    color: var(--comment-next-primary-color, #2563eb);
  }

  .comment-next-drawing-icon-btn-danger:hover:not(:disabled) {
    color: var(--comment-next-danger-color, #dc2626);
  }

  .comment-next-drawing-swatch {
    width: 1.375rem;
    height: 1.375rem;
    padding: 0;
    border: 2px solid transparent;
    border-radius: 999px;
    background: var(--swatch-color);
    box-shadow: inset 0 0 0 1px rgb(15 23 42 / 0.14);
    cursor: pointer;
    transition: transform 120ms ease, box-shadow 140ms ease;
  }

  .comment-next-drawing-swatch:hover:not(:disabled) {
    transform: scale(1.1);
  }

  .comment-next-drawing-swatch-active {
    border-color: var(--comment-next-modal-bg-color, #ffffff);
    box-shadow: 0 0 0 2px var(--comment-next-primary-color, #2563eb);
  }

  .comment-next-drawing-size-dot {
    display: block;
    border-radius: 999px;
    background: currentColor;
  }

  .comment-next-drawing-stage {
    position: relative;
    overflow: hidden;
    border: 1px solid var(--comment-next-border-color, #d5dde7);
    border-radius: 0.75rem;
    background: #ffffff;
  }

  .comment-next-drawing-canvas {
    display: block;
    width: 100%;
    height: auto;
    aspect-ratio: 720 / 420;
    touch-action: none;
    user-select: none;
    cursor: crosshair;
  }

  .comment-next-drawing-canvas-eraser {
    cursor: cell;
  }

  .comment-next-drawing-placeholder {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 1rem;
    color: #94a3b8;
    font-size: 0.875rem;
    text-align: center;
    pointer-events: none;
  }

  .comment-next-drawing-error {
    display: flex;
    align-items: center;
    gap: 0.375rem;
    margin: 0;
    padding: 0.4375rem 0.625rem;
    border: 1px solid var(--comment-next-error-border-color, rgb(254 202 202 / 0.72));
    border-radius: 0.5rem;
    background: var(--comment-next-error-bg-color, rgb(254 242 242 / 0.72));
    color: var(--comment-next-error-color, #dc2626);
    font-size: 0.75rem;
  }

  .comment-next-drawing-footer {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
  }

  .comment-next-drawing-tip {
    color: var(--comment-next-muted-color, #6b7687);
    font-size: 0.75rem;
  }

  .comment-next-drawing-actions {
    display: inline-flex;
    align-items: center;
    gap: 0.4375rem;
    margin-inline-start: auto;
  }

  .comment-next-drawing-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.3125rem;
    min-height: 2.125rem;
    padding: 0 0.875rem;
    border: 1px solid var(--comment-next-border-subtle-color, #dfe5ec);
    border-radius: 0.5625rem;
    background: transparent;
    color: var(--comment-next-text-color, #172033);
    font: inherit;
    font-size: 0.8125rem;
    font-weight: 620;
    cursor: pointer;
    transition: background-color 140ms ease, border-color 140ms ease, opacity 140ms ease;
  }

  .comment-next-drawing-btn:hover:not(:disabled) {
    background: var(--comment-next-control-hover-bg-color, #eef2f4);
  }

  .comment-next-drawing-btn-primary {
    border-color: transparent;
    background: var(--comment-next-primary-color, #2563eb);
    color: var(--comment-next-composer-on-accent, #ffffff);
  }

  .comment-next-drawing-btn-primary:hover:not(:disabled) {
    background: var(--comment-next-primary-hover-color, #1d4ed8);
  }

  .comment-next-drawing-chip:disabled,
  .comment-next-drawing-size:disabled,
  .comment-next-drawing-icon-btn:disabled,
  .comment-next-drawing-swatch:disabled,
  .comment-next-drawing-btn:disabled,
  .comment-next-drawing-close:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }

  .comment-next-drawing-close:focus-visible,
  .comment-next-drawing-chip:focus-visible,
  .comment-next-drawing-size:focus-visible,
  .comment-next-drawing-icon-btn:focus-visible,
  .comment-next-drawing-swatch:focus-visible,
  .comment-next-drawing-btn:focus-visible {
    outline: 2px solid var(--comment-next-focus-border-color, var(--comment-next-primary-color, #2563eb));
    outline-offset: 2px;
  }

  .comment-next-drawing-spin {
    display: inline-flex;
    animation: comment-next-drawing-rotate 900ms linear infinite;
  }

  @keyframes comment-next-drawing-rotate {
    to {
      transform: rotate(360deg);
    }
  }

  @media (max-width: 36rem) {
    .comment-next-drawing-surface {
      padding: 0.75rem;
      border-radius: 0.875rem;
    }

    .comment-next-drawing-history {
      margin-inline-start: 0;
    }

    .comment-next-drawing-swatch {
      width: 1.625rem;
      height: 1.625rem;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .comment-next-drawing-close,
    .comment-next-drawing-chip,
    .comment-next-drawing-size,
    .comment-next-drawing-icon-btn,
    .comment-next-drawing-swatch,
    .comment-next-drawing-btn {
      transition: none;
    }

    .comment-next-drawing-spin {
      animation: none;
    }
  }
</style>
