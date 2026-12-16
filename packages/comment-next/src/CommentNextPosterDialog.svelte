<script lang="ts">
import { onDestroy, onMount } from 'svelte';
import CommentNextIcon from './CommentNextIcon.svelte';
import type { CommentNextComment } from './types/comment';
import { isolateTypingShortcuts } from './utils/isolate-typing-shortcuts';
import {
  renderSharePosterPng,
  type SharePosterTheme,
} from './utils/share-poster';

const {
  entry,
  parentName,
  replyToName = '',
  onClose,
}: {
  entry: CommentNextComment;
  parentName?: string;
  replyToName?: string;
  onClose: () => void;
} = $props();

let dialog: HTMLDialogElement;
let theme = $state<SharePosterTheme>(resolveInitialPosterTheme());
let loading = $state(true);
let errorMessage = $state('');
let previewUrl = $state('');
let filename = $state('comment-poster.png');
let degradedImages = $state(false);
let generationId = 0;

onMount(() => {
  const element = dialog;
  if (typeof element.showModal === 'function') element.showModal();
  else element.open = true;
  void generatePoster();
  return () => {
    if (!element.open) return;
    if (typeof element.close === 'function') element.close();
    else element.open = false;
  };
});

onDestroy(() => {
  revokePreview();
});

function resolveInitialPosterTheme(): SharePosterTheme {
  if (typeof window === 'undefined') return 'paper';
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches
    ? 'night'
    : 'paper';
}

function revokePreview() {
  if (previewUrl) {
    URL.revokeObjectURL(previewUrl);
    previewUrl = '';
  }
}

async function generatePoster(nextTheme = theme) {
  const currentGeneration = ++generationId;
  loading = true;
  errorMessage = '';
  degradedImages = false;

  try {
    const result = await renderSharePosterPng({
      entry,
      parentName,
      replyToName,
      theme: nextTheme,
    });
    if (currentGeneration !== generationId) {
      return;
    }
    revokePreview();
    previewUrl = URL.createObjectURL(result.blob);
    filename = result.filename;
    degradedImages = result.degradedImages;
  } catch (cause) {
    if (currentGeneration !== generationId) {
      return;
    }
    errorMessage =
      cause instanceof Error && cause.message
        ? cause.message
        : '生成分享海报失败，请稍后重试。';
  } finally {
    if (currentGeneration === generationId) {
      loading = false;
    }
  }
}

function switchTheme(nextTheme: SharePosterTheme) {
  if (theme === nextTheme || loading) return;
  theme = nextTheme;
  void generatePoster(nextTheme);
}

function handleCancel(event: Event) {
  event.preventDefault();
  onClose();
}

function handleBackdrop(event: MouseEvent) {
  if (event.target === dialog) {
    onClose();
  }
}
</script>

<dialog
  bind:this={dialog}
  use:isolateTypingShortcuts
  class="comment-next-poster-dialog"
  aria-labelledby="comment-next-poster-title"
  oncancel={handleCancel}
  onclick={handleBackdrop}
>
  <div class="comment-next-poster-surface">
    <header class="comment-next-poster-header">
      <div class="comment-next-poster-heading">
        <CommentNextIcon name="share" size={16} />
        <h3 id="comment-next-poster-title">分享评论海报</h3>
      </div>

      <div class="comment-next-poster-header-actions">
        <div class="comment-next-poster-theme-switch" role="group" aria-label="海报配色">
          <button
            class="comment-next-poster-theme-btn"
            class:comment-next-poster-theme-btn-active={theme === 'paper'}
            type="button"
            aria-pressed={theme === 'paper'}
            disabled={loading}
            onclick={() => switchTheme('paper')}
          >
            宣纸暖白
          </button>
          <button
            class="comment-next-poster-theme-btn"
            class:comment-next-poster-theme-btn-active={theme === 'night'}
            type="button"
            aria-pressed={theme === 'night'}
            disabled={loading}
            onclick={() => switchTheme('night')}
          >
            夜读墨韵
          </button>
        </div>

        <button
          class="comment-next-poster-close"
          type="button"
          aria-label="关闭分享海报"
          onclick={onClose}
        >
          <CommentNextIcon name="x" size={16} />
        </button>
      </div>
    </header>

    <div class="comment-next-poster-stage" aria-live="polite">
      {#if loading}
        <div class="comment-next-poster-loading">
          <span class="comment-next-poster-spin">
            <CommentNextIcon name="loader" size={20} />
          </span>
          <span>正在本地生成高清海报…</span>
        </div>
      {:else if errorMessage}
        <div class="comment-next-poster-error" role="alert">
          <CommentNextIcon name="circleAlert" size={18} />
          <p>{errorMessage}</p>
          <button
            class="comment-next-poster-btn"
            type="button"
            onclick={() => generatePoster(theme)}
          >
            <CommentNextIcon name="refresh" size={14} />
            <span>重试</span>
          </button>
        </div>
      {:else if previewUrl}
        <img
          class="comment-next-poster-preview"
          src={previewUrl}
          alt={`${entry.author.displayName} 的评论分享海报`}
        />
      {/if}
    </div>

    {#if degradedImages && !loading && !errorMessage}
      <p class="comment-next-poster-note">
        部分跨域头像或配图已自动降级为本地绘制，扫码可访问原评论查看完整内容。
      </p>
    {/if}

    <footer class="comment-next-poster-footer">
      <span class="comment-next-poster-privacy">
        纯浏览器本地生成，不向外部服务发送数据
      </span>
      <div class="comment-next-poster-actions">
        <button class="comment-next-poster-btn" type="button" onclick={onClose}>
          关闭
        </button>
        {#if previewUrl && !loading && !errorMessage}
          <a
            class="comment-next-poster-btn comment-next-poster-btn-primary"
            href={previewUrl}
            download={filename}
          >
            <CommentNextIcon name="download" size={14} />
            <span>保存 PNG</span>
          </a>
        {/if}
      </div>
    </footer>
  </div>
</dialog>

<style>
  .comment-next-poster-dialog {
    margin: auto;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--comment-next-text-color, #172033);
    width: min(94vw, 31rem);
    max-width: min(94vw, 31rem);
    max-height: 92dvh;
    overflow: visible;
    font-family: var(--comment-next-font-family, inherit);
  }

  .comment-next-poster-dialog::backdrop {
    background: var(--comment-next-modal-backdrop-color, rgb(2 6 23 / 0.68));
    backdrop-filter: blur(4px);
  }

  .comment-next-poster-surface {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
    box-sizing: border-box;
    max-height: 92dvh;
    overflow-y: auto;
    padding: 0.875rem 1rem;
    border: 1px solid var(--comment-next-border-subtle-color, #e3e9f0);
    border-radius: 1rem;
    background: var(--comment-next-modal-bg-color, #ffffff);
    box-shadow: 0 22px 54px rgb(15 23 42 / 0.24);
  }

  .comment-next-poster-header {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
  }

  .comment-next-poster-heading {
    display: inline-flex;
    align-items: center;
    gap: 0.4375rem;
  }

  .comment-next-poster-heading h3 {
    margin: 0;
    font-size: 0.9375rem;
    font-weight: 700;
  }

  .comment-next-poster-header-actions {
    display: inline-flex;
    align-items: center;
    gap: 0.375rem;
    margin-inline-start: auto;
  }

  .comment-next-poster-theme-switch {
    display: inline-flex;
    align-items: center;
    padding: 0.125rem;
    border: 1px solid var(--comment-next-border-subtle-color, #e3e9f0);
    border-radius: 0.5rem;
    background: var(--comment-next-pill-bg-color, #f3f5f8);
  }

  .comment-next-poster-theme-btn {
    padding: 0.25rem 0.5625rem;
    border: 0;
    border-radius: 0.375rem;
    background: transparent;
    color: var(--comment-next-muted-color, #6b7687);
    font: inherit;
    font-size: 0.75rem;
    font-weight: 600;
    cursor: pointer;
    transition: background-color 140ms ease, color 140ms ease;
  }

  .comment-next-poster-theme-btn-active {
    background: var(--comment-next-modal-bg-color, #ffffff);
    color: var(--comment-next-text-color, #172033);
    box-shadow: 0 1px 2px rgb(15 23 42 / 0.08);
  }

  .comment-next-poster-close {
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
  }

  .comment-next-poster-close:hover {
    background: var(--comment-next-control-hover-bg-color, #eef2f4);
    color: var(--comment-next-text-color, #172033);
  }

  .comment-next-poster-stage {
    display: flex;
    min-height: 18rem;
    align-items: center;
    justify-content: center;
    overflow: hidden;
    border: 1px solid var(--comment-next-border-subtle-color, #e3e9f0);
    border-radius: 0.75rem;
    background: color-mix(
      in srgb,
      var(--comment-next-modal-bg-color, #ffffff) 94%,
      var(--comment-next-text-color, #172033)
    );
    padding: 0.5rem;
  }

  .comment-next-poster-preview {
    display: block;
    width: 100%;
    max-height: 60dvh;
    object-fit: contain;
    border-radius: 0.5rem;
  }

  .comment-next-poster-loading,
  .comment-next-poster-error {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.625rem;
    padding: 2rem 1rem;
    color: var(--comment-next-muted-color, #6b7687);
    font-size: 0.8125rem;
    text-align: center;
  }

  .comment-next-poster-error {
    color: var(--comment-next-error-color, #dc2626);
  }

  .comment-next-poster-error p {
    margin: 0;
  }

  .comment-next-poster-note {
    margin: 0;
    color: var(--comment-next-muted-color, #6b7687);
    font-size: 0.75rem;
    line-height: 1.5;
  }

  .comment-next-poster-footer {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
  }

  .comment-next-poster-privacy {
    color: var(--comment-next-muted-color, #6b7687);
    font-size: 0.75rem;
  }

  .comment-next-poster-actions {
    display: inline-flex;
    align-items: center;
    gap: 0.4375rem;
    margin-inline-start: auto;
  }

  .comment-next-poster-btn {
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
    text-decoration: none;
    cursor: pointer;
    transition: background-color 140ms ease, opacity 140ms ease;
  }

  .comment-next-poster-btn:hover {
    background: var(--comment-next-control-hover-bg-color, #eef2f4);
  }

  .comment-next-poster-btn-primary {
    border-color: transparent;
    background: var(--comment-next-primary-color, #2563eb);
    color: var(--comment-next-composer-on-accent, #ffffff);
  }

  .comment-next-poster-btn-primary:hover {
    background: var(--comment-next-primary-hover-color, #1d4ed8);
  }

  .comment-next-poster-theme-btn:focus-visible,
  .comment-next-poster-close:focus-visible,
  .comment-next-poster-btn:focus-visible {
    outline: 2px solid var(--comment-next-focus-border-color, var(--comment-next-primary-color, #2563eb));
    outline-offset: 2px;
  }

  .comment-next-poster-spin {
    display: inline-flex;
    animation: comment-next-poster-rotate 900ms linear infinite;
  }

  @keyframes comment-next-poster-rotate {
    to {
      transform: rotate(360deg);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .comment-next-poster-theme-btn,
    .comment-next-poster-btn {
      transition: none;
    }

    .comment-next-poster-spin {
      animation: none;
    }
  }
</style>
