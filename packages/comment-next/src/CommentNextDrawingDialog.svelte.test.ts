// @vitest-environment jsdom

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CommentNextDrawingDialog from './CommentNextDrawingDialog.svelte';
import CommentNextFooter from './CommentNextFooter.svelte';

let mounted: ReturnType<typeof mount> | undefined;

afterEach(async () => {
  if (mounted) {
    await unmount(mounted);
    mounted = undefined;
  }
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

describe('CommentNextDrawingDialog', () => {
  it('blocks blank submission, supports undo/redo/clear, and emits a PNG file after drawing', async () => {
    const onConfirm = vi.fn();
    const onClose = vi.fn();

    mounted = mount(CommentNextDrawingDialog, {
      target: document.body,
      props: { onConfirm, onClose },
    });
    flushSync();

    const insertBtn = Array.from(document.querySelectorAll('button')).find(
      (btn) => btn.textContent?.includes('插入涂鸦')
    )!;
    const undoBtn = document.querySelector<HTMLButtonElement>(
      'button[aria-label="撤销"]'
    )!;
    const redoBtn = document.querySelector<HTMLButtonElement>(
      'button[aria-label="重做"]'
    )!;
    const clearBtn = document.querySelector<HTMLButtonElement>(
      'button[aria-label="清空画布"]'
    )!;
    const canvas = document.querySelector<HTMLCanvasElement>('canvas')!;

    expect(insertBtn.disabled).toBe(true);
    expect(undoBtn.disabled).toBe(true);
    expect(clearBtn.disabled).toBe(true);

    canvas.getBoundingClientRect = () =>
      ({
        left: 0,
        top: 0,
        width: 720,
        height: 420,
        right: 720,
        bottom: 420,
        x: 0,
        y: 0,
        toJSON: () => {},
      }) as DOMRect;
    canvas.toBlob = (callback) =>
      callback(new Blob(['fake-png'], { type: 'image/png' }));

    canvas.dispatchEvent(
      new MouseEvent('pointerdown', {
        clientX: 40,
        clientY: 60,
        bubbles: true,
      })
    );
    canvas.dispatchEvent(
      new MouseEvent('pointermove', {
        clientX: 120,
        clientY: 90,
        bubbles: true,
      })
    );
    canvas.dispatchEvent(
      new MouseEvent('pointerup', {
        clientX: 120,
        clientY: 90,
        bubbles: true,
      })
    );
    flushSync();

    expect(insertBtn.disabled).toBe(false);
    expect(undoBtn.disabled).toBe(false);
    expect(clearBtn.disabled).toBe(false);

    undoBtn.click();
    flushSync();
    expect(insertBtn.disabled).toBe(true);
    expect(redoBtn.disabled).toBe(false);

    redoBtn.click();
    flushSync();
    expect(insertBtn.disabled).toBe(false);

    clearBtn.click();
    flushSync();
    expect(insertBtn.disabled).toBe(true);

    undoBtn.click();
    flushSync();
    expect(insertBtn.disabled).toBe(false);

    insertBtn.click();
    await vi.waitFor(() => expect(onConfirm).toHaveBeenCalledOnce());
    const uploadedFile = onConfirm.mock.calls[0][0] as File;
    expect(uploadedFile).toBeInstanceOf(File);
    expect(uploadedFile.type).toBe('image/png');
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('shows the drawing tool only when drawingEnabled is true', () => {
    mounted = mount(CommentNextFooter, {
      target: document.body,
      props: {
        showInsertTools: true,
        imageUploadEnabled: false,
        drawingEnabled: false,
      },
    });
    flushSync();
    expect(
      document.querySelector('[data-comment-next-tool="drawing"]')
    ).toBeNull();
  });
});
