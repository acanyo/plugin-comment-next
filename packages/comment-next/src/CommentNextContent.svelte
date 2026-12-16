<script lang="ts">
import CommentNextImageLightbox from './CommentNextImageLightbox.svelte';
import type { CommentNextEmoteConfig } from './services/config';
import { highlightAssistantMentionHtml } from './utils/assistant-mention-html';
import { sanitizeCommentHtml, sanitizeConsoleCommentHtml } from './utils/html';
import {
  type CommentNextLightboxImage,
  imageLightboxContent,
} from './utils/image-lightbox';
import { ensureLottieRuntimeLoaded } from './utils/lottie-content-adapter';
import { upgradeLottieImages } from './utils/lottie-html';
import { notifyCommentNextModalOpen } from './utils/overlays';
import { spoilerContent } from './utils/spoiler';

const {
  content = '',
  allowImages = true,
  aiMentionName = '',
  enableImageLightbox = true,
  allowedLottieHosts = [],
}: {
  content?: string;
  allowImages?: boolean;
  aiMentionName?: string;
  enableImageLightbox?: boolean;
  allowedLottieHosts?: CommentNextEmoteConfig['allowedHosts'];
} = $props();

let lightboxImage = $state<CommentNextLightboxImage | undefined>();
// biome-ignore lint/style/useConst: Svelte assigns the element through bind:this.
let contentElement = $state<HTMLDivElement | undefined>();

const safeContent = $derived(
  highlightAssistantMentionHtml(
    allowImages
      ? sanitizeCommentHtml(content, allowedLottieHosts)
      : sanitizeConsoleCommentHtml(content, allowedLottieHosts),
    aiMentionName
  )
);

$effect(() => {
  const content = safeContent;
  const hosts = allowedLottieHosts;

  if (content.includes('<halo-lottie')) {
    ensureLottieRuntimeLoaded();
  }

  // Some consumers (notably the Console extension point) set the custom
  // element properties after the initial render. Scan the rendered DOM once
  // more so a stored Halo-safe Lottie <img> cannot remain unconverted.
  if (!contentElement || !content.includes('<img')) {
    return;
  }

  if (upgradeLottieImages(contentElement, hosts)) {
    ensureLottieRuntimeLoaded();
  }
});

function openLightbox(image: CommentNextLightboxImage) {
  notifyCommentNextModalOpen('image-lightbox');
  lightboxImage = image;
}
</script>

<div
  bind:this={contentElement}
  use:spoilerContent={{ content: safeContent }}
  use:imageLightboxContent={{
    enabled: enableImageLightbox && allowImages,
    content: safeContent,
    onOpen: openLightbox,
  }}
  class="comment-next-comment-content break-words text-[0.9375rem] text-[var(--comment-next-comment-content-color,var(--comment-next-text-color,#172033))] leading-[1.72]"
>
  {@html safeContent}
</div>

{#if lightboxImage}
  <CommentNextImageLightbox
    src={lightboxImage.src}
    alt={lightboxImage.alt}
    onClose={() => (lightboxImage = undefined)}
  />
{/if}

<style>
  .comment-next-comment-content :global(p) {
    --at-apply: m-0;
  }

  .comment-next-comment-content {
    min-width: 0;
    max-width: 100%;
    overflow-wrap: anywhere;
    word-break: break-word;
    white-space: pre-wrap;
  }

  .comment-next-comment-content :global(*) {
    max-width: 100%;
  }

  .comment-next-comment-content :global(a),
  .comment-next-comment-content :global(code),
  .comment-next-comment-content :global(span) {
    overflow-wrap: anywhere;
    word-break: break-word;
  }

  .comment-next-comment-content :global(p + p),
  .comment-next-comment-content :global(ul),
  .comment-next-comment-content :global(ol),
  .comment-next-comment-content :global(blockquote),
  .comment-next-comment-content :global(pre) {
    --at-apply: mt-2.5;
  }

  .comment-next-comment-content :global(a) {
    --at-apply: text-[var(--comment-next-link-color,rgb(59,130,246))] font-[620] decoration-[var(--comment-next-link-underline-color,rgb(59_130_246_/_0.35))] underline-offset-[0.18em];
  }

  .comment-next-comment-content :global(blockquote) {
    --at-apply: mx-0 py-1 pl-3.5 pr-0 border-l-3 border-l-solid [border-left-color:var(--comment-next-border-subtle-color,#dfe5ec)] text-[var(--comment-next-muted-color,#6b7687)];
  }

  .comment-next-comment-content :global(code:not(.comment-next-spoiler)) {
    --at-apply: rounded px-[0.28rem] py-[0.08rem] bg-[var(--comment-next-inline-code-bg-color,#eef2f4)] text-[0.88em] text-[var(--comment-next-text-color,#172033)] font-mono;
    white-space: break-spaces;
  }

  .comment-next-comment-content :global(code.comment-next-spoiler) {
    position: relative;
    display: inline;
    padding: 0.08rem 0.34rem;
    border-radius: 0.3125rem;
    background: var(--comment-next-spoiler-mask-bg-color, #2c3444);
    color: transparent;
    font-family: inherit;
    font-size: inherit;
    white-space: inherit;
    cursor: pointer;
    user-select: none;
    box-decoration-break: clone;
    -webkit-box-decoration-break: clone;
    transition: background-color 180ms ease, color 180ms ease, border-color 180ms ease;
  }

  .comment-next-comment-content :global(code.comment-next-spoiler:has(img)) {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.25rem;
    overflow: hidden;
    vertical-align: middle;
    padding: 0.25rem;
  }

  .comment-next-comment-content :global(code.comment-next-spoiler:not([data-spoiler-revealed='true']):hover) {
    background: var(--comment-next-spoiler-mask-hover-bg-color, #3b4559);
  }

  .comment-next-comment-content :global(code.comment-next-spoiler:focus-visible) {
    outline: 2px solid var(--comment-next-primary-color, #2563eb);
    outline-offset: 2px;
  }

  .comment-next-comment-content :global(code.comment-next-spoiler:not([data-spoiler-revealed='true']) *) {
    color: transparent;
    text-decoration: none;
    pointer-events: none;
  }

  .comment-next-comment-content :global(code.comment-next-spoiler:not([data-spoiler-revealed='true']) img) {
    filter: blur(18px) brightness(0.45);
    opacity: 0.72;
    transform: scale(1.04);
    transition: filter 200ms ease, opacity 200ms ease, transform 200ms ease;
  }

  .comment-next-comment-content :global(code.comment-next-spoiler[data-spoiler-revealed='true']) {
    background: var(--comment-next-spoiler-revealed-bg-color, rgb(100 116 139 / 0.1));
    color: inherit;
    user-select: text;
    border-bottom: 1px dashed var(--comment-next-spoiler-revealed-border-color, rgb(100 116 139 / 0.34));
  }

  .comment-next-comment-content :global(code.comment-next-spoiler[data-spoiler-revealed='true'] img) {
    filter: none;
    opacity: 1;
    transform: none;
    transition: filter 200ms ease, opacity 200ms ease, transform 200ms ease;
  }

  @media (prefers-reduced-motion: reduce) {
    .comment-next-comment-content :global(code.comment-next-spoiler),
    .comment-next-comment-content :global(code.comment-next-spoiler img) {
      transition: none;
    }
  }

  .comment-next-comment-content :global(pre) {
    --at-apply: overflow-x-auto rounded-lg bg-[var(--comment-next-code-bg-color,#111827)] p-3 text-[#f9fafb];
    max-width: 100%;
    white-space: pre;
    word-break: normal;
  }

  .comment-next-comment-content :global(pre code) {
    --at-apply: bg-transparent p-0 text-inherit;
    white-space: pre;
    word-break: normal;
  }

  .comment-next-comment-content :global(.comment-next-emote-image) {
    --at-apply: mx-0.5 inline-block max-h-18 max-w-36 align-middle object-contain;
  }

  .comment-next-comment-content :global(.comment-next-image) {
    --at-apply: my-2 block max-w-full rounded-[0.625rem] border border-solid [border-color:var(--comment-next-border-subtle-color,#dfe5ec)] object-contain transition-[border-color,box-shadow] duration-140 ease-in-out;
    max-height: 20rem;
    background: var(--comment-next-surface-subtle-bg-color, rgb(15 23 42 / 0.02));
  }

  .comment-next-comment-content :global(.comment-next-image:hover) {
    border-color: color-mix(in srgb, var(--comment-next-primary-color, #2563eb) 32%, var(--comment-next-border-subtle-color, #dfe5ec));
    box-shadow: 0 4px 14px rgb(15 23 42 / 0.08);
  }

  .comment-next-comment-content :global(halo-lottie) {
    --at-apply: mx-0.5 inline-flex align-middle;
    max-width: 100%;
  }

  .comment-next-comment-content :global(.comment-next-lightbox-trigger) {
    cursor: zoom-in;
  }

  .comment-next-comment-content :global(.comment-next-lightbox-trigger:focus-visible) {
    outline: 2px solid var(--comment-next-primary-color, rgb(59, 130, 246));
    outline-offset: 3px;
  }

  .comment-next-comment-content :global(.comment-next-ai-mention) {
    --at-apply: mx-0.5 inline-flex translate-y-[-0.04em] items-center rounded-md border border-solid [border-color:var(--comment-next-ai-border-color,rgb(191_219_254))] bg-[var(--comment-next-ai-bg-color,rgb(239_246_255))] px-1.5 py-0.5 text-[0.88em] text-[var(--comment-next-ai-color,rgb(59,130,246))] font-[760] leading-none;
  }
</style>
