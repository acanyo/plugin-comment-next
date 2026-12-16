// @vitest-environment jsdom

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import CommentNextContent from './CommentNextContent.svelte';
import CommentNextFooter from './CommentNextFooter.svelte';

let mounted: ReturnType<typeof mount> | undefined;

afterEach(async () => {
  if (mounted) {
    await unmount(mounted);
    mounted = undefined;
  }
  document.body.innerHTML = '';
});

describe('CommentNextContent spoiler interactions', () => {
  it('reveals and hides text spoilers on click and keyboard Enter/Space', () => {
    mounted = mount(CommentNextContent, {
      target: document.body,
      props: {
        content:
          '<p>不要剧透：<code class="comment-next-spoiler">凶手是管家</code></p>',
      },
    });
    flushSync();

    const spoiler = document.querySelector<HTMLElement>(
      'code.comment-next-spoiler'
    );
    expect(spoiler).not.toBeNull();
    expect(spoiler?.getAttribute('role')).toBe('button');
    expect(spoiler?.getAttribute('tabindex')).toBe('0');
    expect(spoiler?.getAttribute('aria-expanded')).toBe('false');
    expect(spoiler?.dataset.spoilerRevealed).toBe('false');

    spoiler?.click();
    expect(spoiler?.getAttribute('aria-expanded')).toBe('true');
    expect(spoiler?.dataset.spoilerRevealed).toBe('true');

    spoiler?.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })
    );
    expect(spoiler?.getAttribute('aria-expanded')).toBe('false');
    expect(spoiler?.dataset.spoilerRevealed).toBe('false');

    spoiler?.dispatchEvent(
      new KeyboardEvent('keydown', { key: ' ', bubbles: true })
    );
    expect(spoiler?.getAttribute('aria-expanded')).toBe('true');
  });

  it('reveals image spoilers before allowing the lightbox to open', () => {
    mounted = mount(CommentNextContent, {
      target: document.body,
      props: {
        content:
          '<p><code class="comment-next-spoiler"><img class="comment-next-image" src="https://example.com/ending.png" alt="结局"></code></p>',
        enableImageLightbox: true,
      },
    });
    flushSync();

    const spoiler = document.querySelector<HTMLElement>(
      'code.comment-next-spoiler'
    );
    const img = spoiler?.querySelector<HTMLImageElement>('img');
    expect(spoiler?.dataset.spoilerRevealed).toBe('false');
    expect(img).not.toBeNull();

    // First click reveals the spoiler without immediately popping the lightbox.
    img?.click();
    flushSync();
    expect(spoiler?.dataset.spoilerRevealed).toBe('true');
    expect(document.querySelector('dialog')).toBeNull();
  });

  it('hides the spoiler creation tool when basic.enableSpoiler is false', () => {
    mounted = mount(CommentNextFooter, {
      target: document.body,
      props: {
        enableSpoiler: false,
        showInsertTools: true,
      },
    });
    flushSync();

    expect(
      document.querySelector('[data-comment-next-tool="spoiler"]')
    ).toBeNull();
  });
});
