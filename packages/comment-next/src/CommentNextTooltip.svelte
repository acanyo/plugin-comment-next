<script lang="ts">
import type { Snippet } from 'svelte';

const {
  text = '',
  placement = 'top',
  align = 'center',
  mobileAlign,
  disabled = false,
  children,
}: {
  text?: string;
  placement?: 'top' | 'bottom';
  align?: 'start' | 'center' | 'end';
  mobileAlign?: 'start' | 'center' | 'end';
  disabled?: boolean;
  children?: Snippet;
} = $props();

let resolvedAlign = $state<'start' | 'center' | 'end' | undefined>();

const tooltipText = $derived(text.trim());
const enabled = $derived(Boolean(tooltipText) && !disabled);
const effectiveAlign = $derived(resolvedAlign ?? align);

function updateAlign(node: HTMLElement) {
  if (!enabled || typeof window === 'undefined') {
    resolvedAlign = undefined;
    return;
  }

  const viewportWidth = window.innerWidth;
  if (!viewportWidth) {
    resolvedAlign = undefined;
    return;
  }

  const rect = node.getBoundingClientRect();
  const isMobile = viewportWidth <= 640;
  const preferred = isMobile && mobileAlign ? mobileAlign : align;
  const maxTooltipWidth = Math.min(isMobile ? 192 : 224, viewportWidth - 24);
  const estimatedWidth = Math.min(
    maxTooltipWidth,
    Math.max(72, tooltipText.length * 13 + 20)
  );
  const edgePadding = 12;

  if (preferred === 'start') {
    if (
      rect.left + estimatedWidth > viewportWidth - edgePadding &&
      rect.right >= estimatedWidth + edgePadding
    ) {
      resolvedAlign = 'end';
      return;
    }
  } else if (preferred === 'end') {
    if (
      rect.right - estimatedWidth < edgePadding &&
      viewportWidth - rect.left >= estimatedWidth + edgePadding
    ) {
      resolvedAlign = 'start';
      return;
    }
  } else {
    const center = rect.left + rect.width / 2;
    if (center + estimatedWidth / 2 > viewportWidth - edgePadding) {
      resolvedAlign = 'end';
      return;
    }
    if (center - estimatedWidth / 2 < edgePadding) {
      resolvedAlign = 'start';
      return;
    }
  }

  resolvedAlign = undefined;
}

function resetAlign() {
  resolvedAlign = undefined;
}

function trackTooltipAlign(node: HTMLElement) {
  const handleEnter = () => updateAlign(node);
  node.addEventListener('pointerenter', handleEnter);
  node.addEventListener('focusin', handleEnter);
  node.addEventListener('pointerleave', resetAlign);
  node.addEventListener('focusout', resetAlign);

  return {
    destroy() {
      node.removeEventListener('pointerenter', handleEnter);
      node.removeEventListener('focusin', handleEnter);
      node.removeEventListener('pointerleave', resetAlign);
      node.removeEventListener('focusout', resetAlign);
    },
  };
}
</script>

<span
  use:trackTooltipAlign
  class:comment-next-tooltip-bottom={placement === 'bottom'}
  class:comment-next-tooltip-start={effectiveAlign === 'start'}
  class:comment-next-tooltip-end={effectiveAlign === 'end'}
  class:comment-next-tooltip-mobile-start={!resolvedAlign && mobileAlign === 'start'}
  class:comment-next-tooltip-mobile-center={!resolvedAlign && mobileAlign === 'center'}
  class:comment-next-tooltip-mobile-end={!resolvedAlign && mobileAlign === 'end'}
  class:comment-next-tooltip-disabled={!enabled}
  class="comment-next-tooltip"
  aria-label={enabled ? tooltipText : undefined}
>
  {@render children?.()}
  {#if enabled}
    <span class="comment-next-tooltip-content" role="tooltip">{tooltipText}</span>
  {/if}
</span>

<style>
  .comment-next-tooltip {
    --at-apply: relative inline-flex min-w-0 items-center align-middle;
  }

  .comment-next-tooltip-content {
    --at-apply: pointer-events-none absolute left-1/2 bottom-[calc(100%+0.25rem)] z-30 hidden w-max max-w-56 origin-bottom -translate-x-1/2 rounded-md border border-solid [border-color:var(--comment-next-tooltip-border-color,rgb(226_232_240))] bg-[var(--comment-next-tooltip-bg-color,rgb(255_255_255_/_0.96))] px-2 py-1 text-left text-[0.75rem] text-[var(--comment-next-tooltip-text-color,#172033)] font-[560] leading-[1.45] shadow-[var(--comment-next-tooltip-shadow,0_8px_18px_rgb(15_23_42_/_0.10))] backdrop-blur-md;
    --comment-next-tooltip-x: -50%;
    --comment-next-tooltip-enter-y: 0.25rem;
    max-width: min(14rem, calc(100vw - 1.5rem));
  }

  .comment-next-tooltip-bottom .comment-next-tooltip-content {
    --at-apply: top-[calc(100%+0.25rem)] bottom-auto origin-top;
    --comment-next-tooltip-enter-y: -0.25rem;
  }

  .comment-next-tooltip-start .comment-next-tooltip-content {
    --at-apply: left-0 translate-x-0;
    --comment-next-tooltip-x: 0%;
  }

  .comment-next-tooltip-end .comment-next-tooltip-content {
    --at-apply: right-0 left-auto translate-x-0;
    --comment-next-tooltip-x: 0%;
  }

  .comment-next-tooltip:not(.comment-next-tooltip-disabled):hover .comment-next-tooltip-content,
  .comment-next-tooltip:not(.comment-next-tooltip-disabled):focus-within .comment-next-tooltip-content {
    display: block;
    animation: comment-next-tooltip-in 140ms cubic-bezier(0.16, 1, 0.3, 1);
  }

  @keyframes comment-next-tooltip-in {
    from {
      opacity: 0;
      transform: translate(var(--comment-next-tooltip-x), var(--comment-next-tooltip-enter-y)) scale(0.96);
    }

    to {
      opacity: 1;
      transform: translate(var(--comment-next-tooltip-x), 0) scale(1);
    }
  }

  @media (max-width: 640px) {
    .comment-next-tooltip-content {
      --at-apply: max-w-48 overflow-hidden text-ellipsis;
      max-width: min(12rem, calc(100vw - 1.5rem));
    }

    .comment-next-tooltip-mobile-start .comment-next-tooltip-content {
      --at-apply: left-0 right-auto translate-x-0;
      --comment-next-tooltip-x: 0%;
    }

    .comment-next-tooltip-mobile-center .comment-next-tooltip-content {
      --at-apply: left-1/2 right-auto -translate-x-1/2;
      --comment-next-tooltip-x: -50%;
    }

    .comment-next-tooltip-mobile-end .comment-next-tooltip-content {
      --at-apply: right-0 left-auto translate-x-0;
      --comment-next-tooltip-x: 0%;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .comment-next-tooltip:not(.comment-next-tooltip-disabled):hover .comment-next-tooltip-content,
    .comment-next-tooltip:not(.comment-next-tooltip-disabled):focus-within .comment-next-tooltip-content {
      animation: none;
    }
  }
</style>
