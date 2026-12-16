<script lang="ts">
import { onDestroy, untrack } from 'svelte';
import CommentNextIcon from './CommentNextIcon.svelte';
import {
  type CommentNextReaderMemoriesResponse,
  dismissMemoryForToday,
  fetchReaderMemories,
  formatMemoryYearsAgoLabel,
  isMemoryDismissedToday,
} from './services/reader-memories';
import { useThreadNarrow } from './services/widget-context';

const {
  baseUrl = '',
  loggedIn = false,
  enabled = true,
  accountKey = '',
  compact,
  onVisibleChange = () => {},
  onWriteToday = () => {},
}: {
  baseUrl?: string;
  loggedIn?: boolean;
  enabled?: boolean;
  accountKey?: string;
  compact?: boolean;
  onVisibleChange?: (visible: boolean) => void;
  onWriteToday?: () => void;
} = $props();

const threadNarrow = useThreadNarrow();
const resolvedCompact = $derived(compact ?? threadNarrow());

let response = $state<CommentNextReaderMemoriesResponse | undefined>();
let activeIndex = $state(0);
let dismissedSignature = $state('');
let expanded = $state(false);
let requestId = 0;

$effect(() => {
  const shouldLoad = loggedIn && enabled;
  const currentBaseUrl = baseUrl;
  // Track accountKey so switching signed-in accounts clears stale data and reloads.
  const currentAccountKey = accountKey;

  return untrack(() => {
    const currentRequest = ++requestId;

    // Clear immediately when switching accounts, signing out, or disabling so stale memories never leak.
    response = undefined;
    activeIndex = 0;
    dismissedSignature = '';
    expanded = false;

    if (!shouldLoad || currentAccountKey === undefined) {
      return;
    }

    const controller = new AbortController();

    fetchReaderMemories(currentBaseUrl, controller.signal)
      .then((data) => {
        if (controller.signal.aborted || currentRequest !== requestId) {
          return;
        }
        if (!data || !data.enabled || data.items.length === 0) {
          response = undefined;
          return;
        }
        if (isMemoryDismissedToday(data.readerKey, data.today)) {
          dismissedSignature = `${data.readerKey}::${data.today}`;
          response = undefined;
          return;
        }
        response = data;
        activeIndex = 0;
      })
      .catch(() => {
        if (!controller.signal.aborted && currentRequest === requestId) {
          response = undefined;
        }
      });

    return () => {
      controller.abort();
    };
  });
});

const items = $derived(response?.items ?? []);
const currentSignature = $derived(
  response ? `${response.readerKey}::${response.today}` : ''
);
const visible = $derived(
  Boolean(
    loggedIn &&
      enabled &&
      response?.enabled &&
      items.length > 0 &&
      dismissedSignature !== currentSignature
  )
);
const safeIndex = $derived(
  items.length > 0 ? Math.min(Math.max(activeIndex, 0), items.length - 1) : 0
);
const currentItem = $derived(items[safeIndex]);
const yearsAgoLabel = $derived(
  currentItem ? formatMemoryYearsAgoLabel(currentItem.yearsAgo) : ''
);
const itemTypeLabel = $derived(currentItem?.type === 'reply' ? '回复' : '评论');
const compactPanelId = $props.id();

$effect(() => {
  onVisibleChange(visible);
});

onDestroy(() => {
  onVisibleChange(false);
});

function toggleCompactExpanded() {
  expanded = !expanded;
}

function showPrevious() {
  if (items.length <= 1) return;
  activeIndex = (safeIndex - 1 + items.length) % items.length;
}

function showNext() {
  if (items.length <= 1) return;
  activeIndex = (safeIndex + 1) % items.length;
}

function handleDismissToday() {
  if (!response) return;
  dismissMemoryForToday(response.readerKey, response.today);
  dismissedSignature = `${response.readerKey}::${response.today}`;
  expanded = false;
}

function handleWriteToday() {
  if (resolvedCompact) {
    expanded = false;
  }
  onWriteToday();
}
</script>

{#snippet memoryCard(compactPanel: boolean)}
  {#if currentItem}
    <aside
      id={compactPanel ? `${compactPanelId}-panel` : undefined}
      class="comment-next-on-this-day"
      class:comment-next-on-this-day-compact={compactPanel}
      aria-label="那年今日"
      data-reader-memory-id={currentItem.id}
    >
      <div class="comment-next-otd-head">
        <div class="comment-next-otd-title-group">
          <span class="comment-next-otd-icon" aria-hidden="true">
            <CommentNextIcon name="history" size={14} />
          </span>
          {#if !compactPanel}
            <span class="comment-next-otd-kicker">那年今日</span>
          {/if}
          <span class="comment-next-otd-when">{yearsAgoLabel}</span>
          {#if currentItem.year > 0}
            <span class="comment-next-otd-meta">{currentItem.year} 年</span>
          {/if}
          {#if currentItem.daysAgo > 0}
            <span class="comment-next-otd-meta">已过去 {currentItem.daysAgo} 天</span>
          {/if}
        </div>

        <div class="comment-next-otd-controls">
          {#if items.length > 1}
            <div class="comment-next-otd-pager" role="group" aria-label="切换回忆条目">
              <button
                class="comment-next-otd-icon-btn"
                type="button"
                aria-label="上一条回忆"
                onclick={showPrevious}
              >
                <CommentNextIcon name="chevronLeft" size={14} />
              </button>
              <span class="comment-next-otd-counter" aria-live="polite">
                {safeIndex + 1} / {items.length}
              </span>
              <button
                class="comment-next-otd-icon-btn"
                type="button"
                aria-label="下一条回忆"
                onclick={showNext}
              >
                <CommentNextIcon name="chevronRight" size={14} />
              </button>
            </div>
          {/if}

          <button
            class="comment-next-otd-dismiss"
            type="button"
            aria-label="今天先收起那年今日"
            onclick={handleDismissToday}
          >
            <span>今日收起</span>
            <CommentNextIcon name="x" size={13} />
          </button>
        </div>
      </div>

      {#if currentItem.excerpt}
        <p class="comment-next-otd-excerpt">
          <span class="comment-next-otd-type">{itemTypeLabel}</span>
          <span>“{currentItem.excerpt}”</span>
        </p>
      {/if}

      <div class="comment-next-otd-foot">
        <div class="comment-next-otd-source">
          {#if currentItem.url}
            <a
              class="comment-next-otd-link"
              href={currentItem.url}
              rel="noopener noreferrer"
            >
              <span class="comment-next-otd-link-text">
                {currentItem.articleTitle || '查看当年原文'}
              </span>
              <CommentNextIcon name="externalLink" size={12} />
            </a>
          {:else if currentItem.articleTitle}
            <span class="comment-next-otd-source-plain">
              {currentItem.articleTitle}
            </span>
          {/if}
        </div>

        <button
          class="comment-next-otd-write-btn"
          type="button"
          onclick={handleWriteToday}
        >
          <CommentNextIcon name="pencil" size={13} />
          <span>写下今天的自己</span>
        </button>
      </div>
    </aside>
  {/if}
{/snippet}

{#if visible && currentItem}
  {#if resolvedCompact}
    <button
      class="comment-next-otd-compact-trigger"
      class:comment-next-otd-compact-trigger-open={expanded}
      type="button"
      aria-expanded={expanded}
      aria-label="那年今日"
      aria-describedby={!threadNarrow() && !expanded ? `${compactPanelId}-preview` : undefined}
      aria-controls={expanded ? `${compactPanelId}-panel` : undefined}
      onclick={toggleCompactExpanded}
    >
      <span class="comment-next-otd-compact-icon" aria-hidden="true">
        <CommentNextIcon name="history" size={15} />
      </span>
      <span class="comment-next-otd-compact-label">那年今日</span>
      {#if !threadNarrow() && !expanded}
        <span id={`${compactPanelId}-preview`} class="comment-next-otd-preview">
          {yearsAgoLabel}{currentItem.excerpt ? ` · ${currentItem.excerpt}` : ''}
        </span>
      {/if}
      <span class="comment-next-otd-compact-chevron" aria-hidden="true">
        <CommentNextIcon name={expanded ? 'chevronUp' : 'chevronDown'} size={14} />
      </span>
    </button>

    {#if expanded}
      {@render memoryCard(true)}
    {/if}
  {:else}
    {@render memoryCard(false)}
  {/if}
{/if}

<style>
  .comment-next-otd-compact-trigger {
    grid-column: 1;
    grid-row: 1;
    justify-self: start;
    min-width: 0;
    display: inline-flex;
    align-items: center;
    gap: 0.3125rem;
    min-height: 2.25rem;
    max-width: 100%;
    padding: 0 0.5rem;
    margin-inline-start: -0.25rem;
    border: 0;
    border-radius: 0.5rem;
    background: transparent;
    color: var(--comment-next-muted-color, #6b7687);
    font: inherit;
    font-size: 0.8125rem;
    font-weight: 560;
    line-height: 1;
    cursor: pointer;
    white-space: nowrap;
    transition: background-color 140ms ease, color 140ms ease;
  }

  .comment-next-otd-compact-trigger:hover,
  .comment-next-otd-compact-trigger-open {
    background: var(--comment-next-control-hover-bg-color, #eef2f4);
    color: var(--comment-next-text-color, #172033);
  }

  .comment-next-otd-compact-icon {
    display: inline-flex;
    color: var(--comment-next-primary-color, #2563eb);
    flex-shrink: 0;
  }

  .comment-next-otd-preview {
    min-width: 0;
    margin-inline: 0.375rem 0.125rem;
    padding-inline-start: 0.6875rem;
    border-inline-start: 1px solid var(--comment-next-border-color, #dfe5ec);
    line-height: 1.4;
    overflow: hidden;
    text-overflow: ellipsis;
    font-weight: 400;
    color: var(--comment-next-muted-color, #6b7687);
  }

  .comment-next-otd-compact-label {
    flex-shrink: 0;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .comment-next-otd-compact-chevron {
    display: inline-flex;
    opacity: 0.72;
    flex-shrink: 0;
  }

  .comment-next-otd-compact-trigger:focus-visible {
    outline: 2px solid var(--comment-next-focus-border-color, var(--comment-next-primary-color, #2563eb));
    outline-offset: 2px;
  }

  .comment-next-on-this-day {
    --comment-next-otd-accent: #b45309;
    --comment-next-otd-bg: rgb(254 249 239 / 0.92);
    --comment-next-otd-border: rgb(217 166 78 / 0.34);
    --comment-next-otd-pill-bg: rgb(180 83 9 / 0.1);
    display: flex;
    flex-direction: column;
    gap: 0.5625rem;
    box-sizing: border-box;
    width: 100%;
    padding: 0.75rem 0.875rem;
    border: 1px solid var(--comment-next-otd-border);
    border-radius: var(--comment-next-radius-lg, 0.875rem);
    background: var(--comment-next-otd-bg);
    color: var(--comment-next-text-color, #172033);
    font-family: var(--comment-next-font-family, inherit);
    line-height: 1.5;
  }

  @supports (color: light-dark(white, black)) {
    .comment-next-on-this-day {
      --comment-next-otd-accent: light-dark(#b45309, #f5b961);
      --comment-next-otd-bg: light-dark(
        rgb(254 249 239 / 0.92),
        rgb(41 33 22 / 0.72)
      );
      --comment-next-otd-border: light-dark(
        rgb(217 166 78 / 0.34),
        rgb(245 185 97 / 0.24)
      );
      --comment-next-otd-pill-bg: light-dark(
        rgb(180 83 9 / 0.1),
        rgb(245 185 97 / 0.14)
      );
    }
  }

  .comment-next-on-this-day.comment-next-on-this-day-compact {
    grid-column: 1 / -1;
    grid-row: 2;
    --comment-next-otd-accent: var(--comment-next-primary-color, #2563eb);
    --comment-next-otd-bg: var(--comment-next-surface-bg-color, var(--comment-next-bg-color, Canvas));
    --comment-next-otd-border: var(--comment-next-border-subtle-color, #e3e9f0);
    --comment-next-otd-pill-bg: var(--comment-next-pill-bg-color, #f3f5f8);
    padding: 0.6875rem 0.75rem;
  }

  .comment-next-otd-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
  }

  .comment-next-otd-title-group {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.375rem;
    min-width: 0;
  }

  .comment-next-otd-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 1.375rem;
    height: 1.375rem;
    border-radius: 9999px;
    background: var(--comment-next-otd-pill-bg);
    color: var(--comment-next-otd-accent);
    flex-shrink: 0;
  }

  .comment-next-otd-kicker {
    font-size: 0.75rem;
    font-weight: 700;
    color: var(--comment-next-otd-accent);
    letter-spacing: 0.02em;
  }

  .comment-next-otd-when {
    font-size: 0.8125rem;
    font-weight: 650;
    color: var(--comment-next-text-color, #172033);
  }

  .comment-next-otd-meta {
    font-size: 0.75rem;
    color: var(--comment-next-muted-color, #6b7687);
  }

  .comment-next-otd-meta::before {
    content: '·';
    margin-inline-end: 0.375rem;
    opacity: 0.65;
  }

  .comment-next-otd-controls {
    display: inline-flex;
    align-items: center;
    gap: 0.375rem;
    margin-inline-start: auto;
    flex-shrink: 0;
  }

  .comment-next-otd-pager {
    display: inline-flex;
    align-items: center;
    gap: 0.125rem;
    padding: 0.0625rem 0.1875rem;
    border: 1px solid var(--comment-next-otd-border);
    border-radius: 9999px;
    background: var(--comment-next-bg-color, transparent);
  }

  .comment-next-otd-icon-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 1.375rem;
    height: 1.375rem;
    padding: 0;
    border: 0;
    border-radius: 9999px;
    background: transparent;
    color: var(--comment-next-muted-color, #6b7687);
    cursor: pointer;
    transition: background-color 140ms ease, color 140ms ease;
  }

  .comment-next-otd-icon-btn:hover {
    background: var(--comment-next-otd-pill-bg);
    color: var(--comment-next-text-color, #172033);
  }

  .comment-next-otd-counter {
    min-width: 2.25rem;
    text-align: center;
    font-size: 0.75rem;
    font-variant-numeric: tabular-nums;
    color: var(--comment-next-muted-color, #6b7687);
  }

  .comment-next-otd-dismiss {
    display: inline-flex;
    align-items: center;
    gap: 0.1875rem;
    height: 1.625rem;
    padding: 0 0.4375rem;
    border: 0;
    border-radius: 0.4375rem;
    background: transparent;
    color: var(--comment-next-muted-color, #6b7687);
    font: inherit;
    font-size: 0.75rem;
    cursor: pointer;
    transition: background-color 140ms ease, color 140ms ease;
  }

  .comment-next-otd-dismiss:hover {
    background: var(--comment-next-otd-pill-bg);
    color: var(--comment-next-text-color, #172033);
  }

  .comment-next-otd-excerpt {
    margin: 0;
    padding-inline-start: 0.625rem;
    border-inline-start: 2px solid var(--comment-next-otd-border);
    font-size: 0.875rem;
    line-height: 1.6;
    color: var(--comment-next-text-color, #172033);
    word-break: break-word;
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 3;
    line-clamp: 3;
    overflow: hidden;
  }

  .comment-next-otd-type {
    display: inline-block;
    margin-inline-end: 0.375rem;
    padding: 0.0625rem 0.375rem;
    border-radius: 0.3125rem;
    background: var(--comment-next-otd-pill-bg);
    color: var(--comment-next-otd-accent);
    font-size: 0.6875rem;
    font-weight: 650;
    vertical-align: 0.0625rem;
  }

  .comment-next-otd-foot {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem 0.75rem;
  }

  .comment-next-otd-source {
    min-width: 0;
    flex: 1 1 10rem;
  }

  .comment-next-otd-link {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
    max-width: 100%;
    color: var(--comment-next-link-color, #2563eb);
    font-size: 0.75rem;
    font-weight: 550;
    text-decoration: none;
    transition: color 140ms ease;
  }

  .comment-next-otd-link:hover {
    color: var(--comment-next-link-hover-color, #1d4ed8);
    text-decoration: underline;
    text-underline-offset: 2px;
  }

  .comment-next-otd-link-text,
  .comment-next-otd-source-plain {
    display: inline-block;
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .comment-next-otd-source-plain {
    color: var(--comment-next-muted-color, #6b7687);
    font-size: 0.75rem;
  }

  .comment-next-otd-write-btn {
    display: inline-flex;
    align-items: center;
    gap: 0.3125rem;
    height: 1.8125rem;
    padding: 0 0.6875rem;
    border: 1px solid var(--comment-next-otd-border);
    border-radius: 9999px;
    background: var(--comment-next-bg-color, transparent);
    color: var(--comment-next-otd-accent);
    font: inherit;
    font-size: 0.75rem;
    font-weight: 620;
    cursor: pointer;
    flex-shrink: 0;
    transition: background-color 140ms ease, border-color 140ms ease;
  }

  .comment-next-otd-write-btn:hover {
    background: var(--comment-next-otd-pill-bg);
    border-color: var(--comment-next-otd-accent);
  }

  .comment-next-otd-icon-btn:focus-visible,
  .comment-next-otd-dismiss:focus-visible,
  .comment-next-otd-link:focus-visible,
  .comment-next-otd-write-btn:focus-visible {
    outline: 2px solid var(--comment-next-focus-border-color, var(--comment-next-primary-color, #2563eb));
    outline-offset: 2px;
  }

  @container comment-next-thread (max-width: 480px) {
    .comment-next-on-this-day {
      padding: 0.6875rem 0.75rem;
    }

    .comment-next-otd-foot {
      align-items: stretch;
    }

    .comment-next-otd-write-btn {
      margin-inline-start: auto;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .comment-next-otd-compact-trigger,
    .comment-next-otd-icon-btn,
    .comment-next-otd-dismiss,
    .comment-next-otd-link,
    .comment-next-otd-write-btn {
      transition: none;
    }
  }
</style>
