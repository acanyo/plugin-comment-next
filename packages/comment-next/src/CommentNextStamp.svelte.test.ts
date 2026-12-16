// @vitest-environment jsdom

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import CommentNextStamp from './CommentNextStamp.svelte';

let instance: ReturnType<typeof mount> | undefined;

afterEach(async () => {
  if (instance) {
    await unmount(instance);
    instance = undefined;
  }
  document.body.innerHTML = '';
});

describe('CommentNextStamp', () => {
  it('renders a text seal with animate and compact classes', () => {
    instance = mount(CommentNextStamp, {
      target: document.body,
      props: {
        stamp: '朕已阅',
        compact: true,
        animate: true,
      },
    });
    flushSync();

    const stamp = document.querySelector('.comment-next-stamp');
    expect(stamp?.getAttribute('aria-label')).toBe('博主翻牌印章：朕已阅');
    expect(stamp?.classList.contains('comment-next-stamp-compact')).toBe(true);
    expect(stamp?.classList.contains('comment-next-stamp-animate')).toBe(true);
    expect(stamp?.textContent?.trim()).toBe('朕已阅');
  });

  it('renders matched custom image and falls back to text seal when image loading fails', () => {
    instance = mount(CommentNextStamp, {
      target: document.body,
      props: {
        stamp: '神评认证',
        customStamps: [
          { label: '神评认证', image: 'https://cdn.example.com/god.png' },
        ],
      },
    });
    flushSync();

    const img = document.querySelector<HTMLImageElement>(
      '.comment-next-stamp-image'
    );
    expect(img).not.toBeNull();
    expect(img?.src).toBe('https://cdn.example.com/god.png');
    expect(img?.getAttribute('referrerpolicy')).toBe('no-referrer');

    img?.dispatchEvent(new Event('error'));
    flushSync();

    expect(document.querySelector('.comment-next-stamp-image')).toBeNull();
    expect(
      document.querySelector('.comment-next-stamp-seal')?.textContent?.trim()
    ).toBe('神评认证');
  });
});
