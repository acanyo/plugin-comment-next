<script lang="ts">
import type { Snippet } from 'svelte';
import { tick } from 'svelte';
import CommentNextIcon from './CommentNextIcon.svelte';
import { COMMENT_NEXT_MODAL_OPEN_EVENT } from './utils/overlays';
import { openTopLayer } from './utils/top-layer';

const {
  label = '更多操作',
  compact = false,
  children,
}: {
  label?: string;
  compact?: boolean;
  children: Snippet<[() => void]>;
} = $props();

const menuId = $props.id();

let open = $state(false);
let menuStyle = $state('');
// biome-ignore lint/style/useConst: Svelte assigns this through bind:this.
let triggerElement = $state<HTMLButtonElement | undefined>();
// biome-ignore lint/style/useConst: Svelte assigns this through bind:this.
let menuElement = $state<HTMLDivElement | undefined>();

function getActiveElement(): Element | null {
  const root = (menuElement ?? triggerElement)?.getRootNode();
  if (root && 'activeElement' in root) {
    return (root as Document | ShadowRoot).activeElement;
  }
  return typeof document !== 'undefined' ? document.activeElement : null;
}

function getEnabledMenuItems(): HTMLElement[] {
  return Array.from(
    menuElement?.querySelectorAll<HTMLElement>(
      '[role="menuitem"]:not([disabled]):not([aria-disabled="true"])'
    ) ?? []
  );
}

function focusMenuItem(position: 'first' | 'last') {
  const items = getEnabledMenuItems();
  if (!items.length) return;
  const target = position === 'last' ? items[items.length - 1] : items[0];
  target?.focus({ preventScroll: true });
}

function close(restoreFocus = false) {
  if (!open) return;
  open = false;
  if (restoreFocus) {
    triggerElement?.focus({ preventScroll: true });
  }
}

async function openMenu(focusTarget?: 'first' | 'last') {
  open = true;
  await updatePosition();
  if (!open || !focusTarget) return;
  focusMenuItem(focusTarget);
}

function handleTriggerClick(event: MouseEvent) {
  if (open) {
    close(false);
    return;
  }
  void openMenu(event.detail === 0 ? 'first' : undefined);
}

function handleTriggerKeydown(event: KeyboardEvent) {
  if (event.key === 'ArrowDown') {
    event.preventDefault();
    if (!open) {
      void openMenu('first');
    } else {
      focusMenuItem('first');
    }
    return;
  }

  if (event.key === 'ArrowUp') {
    event.preventDefault();
    if (!open) {
      void openMenu('last');
    } else {
      focusMenuItem('last');
    }
    return;
  }

  if (event.key === 'Escape' && open) {
    event.preventDefault();
    event.stopPropagation();
    close(true);
  }
}

async function updatePosition() {
  if (typeof window === 'undefined') return;
  await tick();
  const trigger = triggerElement;
  const menu = menuElement;
  if (!trigger?.isConnected || !menu?.isConnected) return;

  const anchor = trigger.getBoundingClientRect();
  const padding = 12;
  const gap = 6;
  const measuredRect = menu.getBoundingClientRect();
  const width = Math.min(
    Math.max(measuredRect.width || 152, 148),
    Math.max(120, window.innerWidth - padding * 2)
  );
  const height = Math.max(measuredRect.height || 132, 48);

  const alignedRightLeft = anchor.right - width;
  const maxLeft = Math.max(padding, window.innerWidth - width - padding);
  const left = Math.min(Math.max(padding, alignedRightLeft), maxLeft);

  const below = anchor.bottom + gap;
  const above = anchor.top - gap - height;
  const maxTop = Math.max(padding, window.innerHeight - height - padding);
  const top =
    below <= maxTop ? below : Math.max(padding, Math.min(above, maxTop));

  menuStyle = `left:${Math.round(left)}px;top:${Math.round(top)}px;min-width:${Math.round(width)}px;max-width:calc(100vw - ${padding * 2}px)`;
}

function handleMenuKeydown(event: KeyboardEvent) {
  if (!open) return;

  if (event.key === 'Escape') {
    event.preventDefault();
    event.stopPropagation();
    close(true);
    return;
  }

  if (event.key === 'Tab') {
    triggerElement?.focus({ preventScroll: true });
    close(false);
    return;
  }

  if (
    event.key === 'ArrowDown' ||
    event.key === 'ArrowUp' ||
    event.key === 'Home' ||
    event.key === 'End'
  ) {
    const items = getEnabledMenuItems();
    if (!items.length) return;
    event.preventDefault();
    const active = getActiveElement();
    const currentIndex =
      active instanceof HTMLElement ? items.indexOf(active) : -1;
    let nextIndex = 0;
    if (event.key === 'ArrowDown') {
      nextIndex = currentIndex < 0 ? 0 : (currentIndex + 1) % items.length;
    } else if (event.key === 'ArrowUp') {
      nextIndex =
        currentIndex < 0
          ? items.length - 1
          : (currentIndex - 1 + items.length) % items.length;
    } else if (event.key === 'End') {
      nextIndex = items.length - 1;
    }
    items[nextIndex]?.focus({ preventScroll: true });
  }
}

function handleWrapFocusOut(event: FocusEvent) {
  if (!open) return;
  const nextTarget = event.relatedTarget as Node | null;
  if (
    nextTarget &&
    ((triggerElement && triggerElement.contains(nextTarget)) ||
      (menuElement && menuElement.contains(nextTarget)))
  ) {
    return;
  }

  if (nextTarget) {
    close(false);
    return;
  }

  queueMicrotask(() => {
    if (!open) return;
    const active = getActiveElement();
    if (
      active &&
      ((triggerElement && triggerElement.contains(active)) ||
        (menuElement && menuElement.contains(active)))
    ) {
      return;
    }
    close(false);
  });
}

$effect(() => {
  if (
    !open ||
    typeof document === 'undefined' ||
    typeof window === 'undefined'
  ) {
    return;
  }

  const handlePointerDown = (event: PointerEvent) => {
    const path = event.composedPath();
    if (
      (triggerElement && path.includes(triggerElement)) ||
      (menuElement && path.includes(menuElement))
    ) {
      return;
    }
    close(false);
  };

  const handleGlobalKeydown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      close(true);
    }
  };

  const handleViewportChange = () => {
    void updatePosition();
  };

  const handleModalOpen = () => {
    close(false);
  };

  document.addEventListener('pointerdown', handlePointerDown, true);
  document.addEventListener('keydown', handleGlobalKeydown);
  window.addEventListener(COMMENT_NEXT_MODAL_OPEN_EVENT, handleModalOpen);
  window.addEventListener('resize', handleViewportChange);
  window.addEventListener('scroll', handleViewportChange, true);

  return () => {
    document.removeEventListener('pointerdown', handlePointerDown, true);
    document.removeEventListener('keydown', handleGlobalKeydown);
    window.removeEventListener(COMMENT_NEXT_MODAL_OPEN_EVENT, handleModalOpen);
    window.removeEventListener('resize', handleViewportChange);
    window.removeEventListener('scroll', handleViewportChange, true);
  };
});
</script>

<div class="comment-next-action-menu-wrap" onfocusout={handleWrapFocusOut}>
  <button
    bind:this={triggerElement}
    class="comment-next-more-trigger"
    class:comment-next-more-trigger-compact={compact}
    class:comment-next-more-trigger-open={open}
    type="button"
    aria-label={label}
    title={label}
    aria-haspopup="menu"
    aria-expanded={open}
    aria-controls={open ? `${menuId}-menu` : undefined}
    onclick={handleTriggerClick}
    onkeydown={handleTriggerKeydown}
  >
    <CommentNextIcon name="moreHorizontal" size={16} />
  </button>

  {#if open}
    <div
      id={`${menuId}-menu`}
      bind:this={menuElement}
      use:openTopLayer
      class="comment-next-action-menu"
      role="menu"
      tabindex="-1"
      aria-label={label}
      style={menuStyle}
      onkeydown={handleMenuKeydown}
    >
      {@render children(() => close(false))}
    </div>
  {/if}
</div>

<style>
  .comment-next-action-menu-wrap {
    position: relative;
    display: inline-flex;
    align-items: center;
    flex-shrink: 0;
  }

  .comment-next-more-trigger {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 2.25rem;
    min-height: 2.25rem;
    padding: 0;
    border: 0;
    border-radius: 0.5rem;
    background: transparent;
    color: var(--comment-next-muted-color, #6b7687);
    cursor: pointer;
    transition: background-color 140ms ease, color 140ms ease;
  }

  @container comment-next-thread (width > 576px) {
    .comment-next-more-trigger {
      min-width: 2rem;
      min-height: 2rem;
    }
  }

  .comment-next-more-trigger:hover,
  .comment-next-more-trigger-open {
    background: var(--comment-next-control-hover-bg-color, #eef2f4);
    color: var(--comment-next-text-color, #172033);
  }

  .comment-next-more-trigger:focus-visible {
    outline: 2px solid var(--comment-next-focus-border-color, var(--comment-next-primary-color, #2563eb));
    outline-offset: 1px;
  }

  .comment-next-action-menu {
    position: fixed;
    inset: auto;
    z-index: 2147482992;
    margin: 0;
    padding: 0.3125rem;
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    gap: 0.125rem;
    border: 1px solid var(--comment-next-menu-border-color, #d5dde7);
    border-radius: 0.75rem;
    background: var(--comment-next-menu-bg-color, #ffffff);
    color: var(--comment-next-text-color, #172033);
    box-shadow: 0 12px 32px rgb(15 23 42 / 0.16);
    font-family: var(--comment-next-font-family, inherit);
    animation: comment-next-menu-fade 120ms ease-out;
  }

  .comment-next-action-menu :global([role='menuitem']) {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    width: 100%;
    min-height: 2.375rem;
    padding: 0 0.6875rem;
    box-sizing: border-box;
    border: 0;
    border-radius: 0.5rem;
    background: transparent;
    color: var(--comment-next-text-color, #172033);
    font: inherit;
    font-size: 0.8125rem;
    font-weight: 560;
    line-height: 1.2;
    text-align: start;
    text-decoration: none;
    white-space: nowrap;
    cursor: pointer;
    transition: background-color 120ms ease, color 120ms ease;
  }

  .comment-next-action-menu :global([role='menuitem']:hover:not(:disabled)),
  .comment-next-action-menu :global([role='menuitem']:focus-visible) {
    background: var(--comment-next-menu-item-active-bg-color, #eef2f4);
    color: var(--comment-next-primary-color, #2563eb);
    outline: none;
  }

  .comment-next-action-menu :global([role='menuitem']:disabled) {
    opacity: 0.52;
    cursor: not-allowed;
  }

  @keyframes comment-next-menu-fade {
    from {
      opacity: 0;
      transform: translateY(-3px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .comment-next-more-trigger,
    .comment-next-action-menu :global([role='menuitem']) {
      transition: none;
    }

    .comment-next-action-menu {
      animation: none;
    }
  }
</style>
