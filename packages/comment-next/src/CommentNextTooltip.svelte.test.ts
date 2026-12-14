import { mount, tick, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CommentNextTooltip from './CommentNextTooltip.svelte';

let component: ReturnType<typeof mount> | undefined;

afterEach(async () => {
  if (component) {
    await unmount(component);
  }
  component = undefined;
  vi.restoreAllMocks();
});

describe('CommentNextTooltip', () => {
  it('flips start-aligned tooltips to end alignment when near the right viewport edge', async () => {
    Object.defineProperty(window, 'innerWidth', {
      configurable: true,
      value: 375,
    });

    component = mount(CommentNextTooltip, {
      target: document.body,
      props: {
        text: '只有评论者和管理员可见',
        align: 'start',
      },
    });

    const wrapper = document.body.querySelector<HTMLSpanElement>(
      '.comment-next-tooltip'
    );
    expect(wrapper).not.toBeNull();
    expect(wrapper?.classList.contains('comment-next-tooltip-start')).toBe(
      true
    );

    vi.spyOn(
      wrapper as HTMLSpanElement,
      'getBoundingClientRect'
    ).mockReturnValue({
      x: 260,
      y: 120,
      width: 48,
      height: 20,
      top: 120,
      right: 308,
      bottom: 140,
      left: 260,
      toJSON: () => ({}),
    } as DOMRect);

    await tick();
    wrapper?.dispatchEvent(new Event('pointerenter'));
    await tick();

    expect(wrapper?.classList.contains('comment-next-tooltip-end')).toBe(true);
    expect(wrapper?.classList.contains('comment-next-tooltip-start')).toBe(
      false
    );

    wrapper?.dispatchEvent(new Event('pointerleave'));
    await tick();

    expect(wrapper?.classList.contains('comment-next-tooltip-start')).toBe(
      true
    );
    expect(wrapper?.classList.contains('comment-next-tooltip-end')).toBe(false);
  });
});
