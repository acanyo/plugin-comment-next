<script lang="ts">
import CommentNextTooltip from './CommentNextTooltip.svelte';
import type { CommentNextCustomStamp } from './services/config';
import { resolveCommentStampVisual } from './utils/stamp';

const {
  stamp = '',
  customStamps = [],
  baseUrl = '',
  compact = false,
  animate = false,
}: {
  stamp?: string;
  customStamps?: readonly CommentNextCustomStamp[];
  baseUrl?: string;
  compact?: boolean;
  animate?: boolean;
} = $props();

const resolved = $derived(
  resolveCommentStampVisual(stamp, customStamps, baseUrl)
);
let failedImageUrl = $state('');
const showImage = $derived(
  Boolean(resolved?.image && failedImageUrl !== resolved.image)
);

function handleImageError() {
  if (resolved?.image) {
    failedImageUrl = resolved.image;
  }
}
</script>

{#if resolved}
  <CommentNextTooltip text={`博主翻牌：${resolved.label}`} align="end">
    <span
      class="comment-next-stamp"
      class:comment-next-stamp-compact={compact}
      class:comment-next-stamp-image-mode={showImage}
      class:comment-next-stamp-animate={animate}
      role="img"
      aria-label={`博主翻牌印章：${resolved.label}`}
      data-stamp-label={resolved.label}
    >
      {#if showImage && resolved.image}
        <img
          class="comment-next-stamp-image"
          src={resolved.image}
          alt={resolved.label}
          loading="lazy"
          decoding="async"
          referrerpolicy="no-referrer"
          onerror={handleImageError}
        />
      {:else}
        <span class="comment-next-stamp-seal">
          <span class="comment-next-stamp-text">{resolved.label}</span>
        </span>
      {/if}
    </span>
  </CommentNextTooltip>
{/if}

<style>
  .comment-next-stamp {
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    max-width: 100%;
    vertical-align: middle;
    user-select: none;
    transform: rotate(-2.5deg);
    transform-origin: center center;
  }

  .comment-next-stamp-seal {
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    max-width: min(11rem, 100%);
    padding: 0.1875rem 0.5rem;
    border: 1.5px solid var(--comment-next-stamp-border-color, rgb(184 50 44 / 0.54));
    border-radius: 0.3125rem;
    background: var(--comment-next-stamp-bg-color, rgb(184 50 44 / 0.055));
    color: var(--comment-next-stamp-color, #b8322c);
    box-shadow: inset 0 0 0 1px var(--comment-next-stamp-ring-color, rgb(184 50 44 / 0.22));
    font-size: 0.75rem;
    font-weight: 720;
    letter-spacing: 0.07em;
    line-height: 1.25;
  }

  .comment-next-stamp-compact .comment-next-stamp-seal {
    padding: 0.125rem 0.4375rem;
    border-width: 1.25px;
    border-radius: 0.25rem;
    font-size: 0.6875rem;
    letter-spacing: 0.05em;
  }

  .comment-next-stamp-text {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .comment-next-stamp-image-mode {
    padding: 0;
  }

  .comment-next-stamp-image {
    display: block;
    width: auto;
    max-width: 6.25rem;
    height: 1.9375rem;
    object-fit: contain;
    filter: drop-shadow(0 1px 2px rgb(15 23 42 / 0.1));
  }

  .comment-next-stamp-compact .comment-next-stamp-image {
    max-width: 5.25rem;
    height: 1.5625rem;
  }

  .comment-next-stamp-animate {
    animation: comment-next-stamp-press 380ms cubic-bezier(0.22, 1, 0.36, 1) both;
  }

  .comment-next-stamp-animate::after {
    content: '';
    position: absolute;
    inset: -0.25rem;
    border: 1.5px solid var(--comment-next-stamp-border-color, rgb(184 50 44 / 0.5));
    border-radius: 0.5rem;
    pointer-events: none;
    opacity: 0;
    animation: comment-next-stamp-ripple 440ms ease-out 70ms both;
  }

  @keyframes comment-next-stamp-press {
    0% {
      opacity: 0;
      transform: scale(1.62) rotate(-13deg) translateY(-0.35rem);
    }
    58% {
      opacity: 1;
      transform: scale(0.94) rotate(-1.5deg) translateY(0.05rem);
    }
    82% {
      transform: scale(1.03) rotate(-3deg) translateY(0);
    }
    100% {
      opacity: 1;
      transform: scale(1) rotate(-2.5deg) translateY(0);
    }
  }

  @keyframes comment-next-stamp-ripple {
    0% {
      opacity: 0.55;
      transform: scale(0.92);
    }
    100% {
      opacity: 0;
      transform: scale(1.28);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .comment-next-stamp-animate {
      animation: none;
    }

    .comment-next-stamp-animate::after {
      animation: none;
      display: none;
    }
  }
</style>
