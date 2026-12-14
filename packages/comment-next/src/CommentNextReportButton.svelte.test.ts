import { mount, tick, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CommentNextReportButton from './CommentNextReportButton.svelte';

let component: ReturnType<typeof mount> | undefined;

beforeEach(() => {
  HTMLDialogElement.prototype.showModal = vi.fn(function (
    this: HTMLDialogElement
  ) {
    this.setAttribute('open', '');
  });
  HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) {
    this.removeAttribute('open');
  });
});

afterEach(async () => {
  if (component) {
    await unmount(component);
  }
  component = undefined;
  document.getElementById('comment-next-portal-styles')?.remove();
  vi.restoreAllMocks();
});

describe('CommentNextReportButton', () => {
  it('opens a viewport-constrained scrollable report dialog with fade-in styles in portal', async () => {
    component = mount(CommentNextReportButton, {
      target: document.body,
      props: {
        targetType: 'COMMENT',
        name: 'comment-1',
        loggedIn: true,
        demoData: true,
        config: {
          enabled: true,
          commentEnabled: true,
          allowAnonymous: true,
        },
      },
    });

    await tick();
    const trigger = document.body.querySelector<HTMLButtonElement>(
      '.comment-next-report-button'
    );
    expect(trigger).not.toBeNull();
    trigger?.click();
    await tick();

    const dialog = document.body.querySelector<HTMLDialogElement>(
      'dialog.comment-next-report-dialog-shell'
    );
    expect(dialog?.hasAttribute('open')).toBe(true);
    expect(
      dialog?.querySelector('.comment-next-report-dialog-header')
    ).not.toBeNull();
    expect(
      dialog?.querySelector('.comment-next-report-dialog-body')
    ).not.toBeNull();
    expect(
      dialog?.querySelector('.comment-next-report-dialog-actions')
    ).not.toBeNull();

    const portalStyle =
      document.getElementById('comment-next-portal-styles')?.textContent ?? '';
    expect(portalStyle).toContain('max-height: calc(100dvh - 1.5rem');
    expect(portalStyle).toContain('overflow-y: auto');
    expect(portalStyle).toContain('comment-next-portal-dialog-in');
    expect(portalStyle).toContain('comment-next-portal-backdrop-in');
  });
});
