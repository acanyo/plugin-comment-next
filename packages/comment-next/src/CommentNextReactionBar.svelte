<script lang="ts">
import CommentNextIcon from './CommentNextIcon.svelte';
import type { CommentNextReactionConfig } from './services/config';
import {
  type CommentNextReactionItem,
  type CommentNextReactionSummary,
  fetchReactionSummary,
  toggleReaction,
} from './services/reactions';
import { resolveConfiguredReactionItems } from './utils/reactions';

const {
  baseUrl = '',
  group = '',
  kind = '',
  version = 'v1alpha1',
  name = '',
  loggedIn = false,
  config,
}: {
  baseUrl?: string;
  group?: string;
  kind?: string;
  version?: string;
  name?: string;
  loggedIn?: boolean;
  config?: CommentNextReactionConfig;
} = $props();

let summary = $state<CommentNextReactionSummary | undefined>();
let loading = $state(false);
let failed = $state(false);
let togglingReaction = $state('');
let previousKey = $state('');

const configuredItems = $derived(
  resolveConfiguredReactionItems(
    config?.subjectItems?.length ? config.subjectItems : config?.items
  )
);
const enabled = $derived(
  Boolean(
    config?.enabled && config.subjectEnabled !== false && group && kind && name
  )
);
const allowAnonymous = $derived(config?.allowAnonymous !== false);
const canReact = $derived(summary?.canReact ?? (loggedIn || allowAnonymous));
const prompt = $derived(
  summary?.prompt || config?.subjectPrompt || '你认为这篇文章怎么样？'
);
const items = $derived(
  summary?.items?.length ? summary.items : configuredItems
);
const targetKey = $derived(`${baseUrl}|${group}|${kind}|${version}|${name}`);

$effect(() => {
  if (!enabled || previousKey === targetKey) {
    return;
  }

  previousKey = targetKey;
  void loadSummary();
});

async function loadSummary() {
  loading = true;
  failed = false;

  try {
    summary = await fetchReactionSummary({
      baseUrl,
      targetType: 'SUBJECT',
      group,
      kind,
      version,
      name,
    });
  } catch (error) {
    failed = true;
    console.warn('Failed to load reactions', error);
  } finally {
    loading = false;
  }
}

async function handleReaction(item: CommentNextReactionItem) {
  if (!canReact || togglingReaction) {
    return;
  }

  const previousSummary = summary;
  togglingReaction = item.name;
  applyOptimisticReaction(item.name);

  try {
    summary = await toggleReaction({
      baseUrl,
      targetType: 'SUBJECT',
      group,
      kind,
      version,
      name,
      reaction: item.name,
    });
  } catch (error) {
    summary = previousSummary;
    console.warn('Failed to toggle reaction', error);
  } finally {
    togglingReaction = '';
  }
}

function applyOptimisticReaction(reaction: string) {
  const sourceSummary =
    summary ??
    ({
      targetType: 'SUBJECT',
      targetKey,
      prompt,
      enabled: true,
      allowAnonymous,
      items,
    } satisfies CommentNextReactionSummary);

  const selectedReaction = sourceSummary.items.find(
    (item) => item.selected
  )?.name;

  summary = {
    ...sourceSummary,
    items: sourceSummary.items.map((item) => {
      const selected =
        selectedReaction === reaction ? false : item.name === reaction;
      const selectedDelta =
        item.name === reaction && selectedReaction !== reaction
          ? 1
          : item.name === selectedReaction
            ? -1
            : 0;
      return {
        ...item,
        selected,
        count: Math.max(0, item.count + selectedDelta),
      };
    }),
  };
}
</script>

{#if enabled}
  <section
    class="comment-next-reaction-bar"
    aria-label={prompt || '文章表情回应'}
    data-loading={loading}
  >
    <div class="comment-next-reaction-prompt" title={prompt}>{prompt}</div>
    <div class="comment-next-reaction-items">
      {#each items as item (item.name)}
        <button
          class:comment-next-reaction-item-selected={item.selected}
          class:comment-next-reaction-item-toggling={togglingReaction === item.name}
          type="button"
          disabled={!canReact || Boolean(togglingReaction)}
          title={!canReact ? '请登录后回应' : item.label}
          aria-pressed={item.selected}
          aria-label={`${item.label}，${item.count} 个回应`}
          onclick={() => handleReaction(item)}
        >
          <span
            class="comment-next-reaction-count"
            class:comment-next-reaction-count-empty={item.count === 0 && !item.selected}
          >{item.count}</span>
          <span class="comment-next-reaction-emoji" aria-hidden="true">
            {#if item.type === 'IMAGE'}
              <img src={item.value} alt="" loading="lazy" />
            {:else}
              {item.value}
            {/if}
          </span>
          <span class="comment-next-reaction-label">{item.label}</span>
        </button>
      {/each}
      {#if loading && !items.length}
        <span class="comment-next-reaction-loading">
          <CommentNextIcon name="loader" size={15} />
        </span>
      {/if}
    </div>
  </section>
{/if}

<style>
  .comment-next-reaction-bar {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 1rem;
    width: 100%;
    min-width: 0;
  }

  .comment-next-reaction-prompt {
    flex: 0 1 auto;
    min-width: 6rem;
    max-width: 25%;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
    font-size: 0.875rem;
    font-weight: 600;
    color: var(--comment-next-text-color, #172033);
  }

  .comment-next-reaction-items {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    min-width: 0;
    padding-block: 0.125rem;
    overflow-x: auto;
    scrollbar-width: thin;
    -webkit-overflow-scrolling: touch;
  }

  .comment-next-reaction-items button {
    display: inline-flex;
    flex: none;
    align-items: center;
    justify-content: center;
    gap: 0.3125rem;
    min-height: 2.25rem;
    min-width: 2.5rem;
    box-sizing: border-box;
    padding: 0 0.6875rem;
    border: 1px solid var(--comment-next-border-subtle-color, #e3e9f0);
    border-radius: 9999px;
    background: transparent;
    color: var(--comment-next-muted-color, #6b7687);
    font: inherit;
    cursor: pointer;
    transition: color 160ms, background-color 160ms, border-color 160ms;
  }

  .comment-next-reaction-items button:hover:not(:disabled),
  .comment-next-reaction-items .comment-next-reaction-item-selected {
    border-color: color-mix(in srgb, var(--comment-next-primary-color, #3b82f6) 36%, transparent);
    background: var(--comment-next-pill-active-bg-color, rgb(239 246 255));
    color: var(--comment-next-primary-color, #3b82f6);
  }

  .comment-next-reaction-items button:focus-visible {
    outline: 2px solid var(--comment-next-focus-border-color, #2563eb);
    outline-offset: -2px;
  }

  .comment-next-reaction-items button:active:not(:disabled) {
    transform: translateY(1px);
  }

  .comment-next-reaction-items button:disabled {
    cursor: not-allowed;
    opacity: 0.6;
  }

  .comment-next-reaction-count {
    order: 1;
    font-variant-numeric: tabular-nums;
    font-size: 0.75rem;
    font-weight: 560;
    line-height: 1;
    opacity: 0.88;
  }

  .comment-next-reaction-count-empty {
    opacity: 0.52;
  }

  .comment-next-reaction-emoji {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 1.125rem;
    height: 1.125rem;
    line-height: 1;
    font-size: 1.0625rem;
    transition: transform 160ms ease;
  }

  .comment-next-reaction-emoji img {
    width: 100%;
    height: 100%;
    border-radius: 0.25rem;
    object-fit: contain;
  }

  .comment-next-reaction-label {
    max-width: 6em;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    font-size: 0.8125rem;
    font-weight: 550;
    line-height: 1.4;
  }

  .comment-next-reaction-loading {
    --at-apply: inline-flex h-10 items-center justify-center text-[var(--comment-next-muted-color,#6b7687)] animate-spin;
  }

  @container comment-next-thread (width > 576px) {
    .comment-next-reaction-items {
      flex-shrink: 0;
      max-width: calc(100% - 7rem);
    }

    .comment-next-reaction-items button:hover:not(:disabled) .comment-next-reaction-emoji {
      transform: translateY(-1px) scale(1.12);
    }
  }

  @container comment-next-thread (max-width: 46rem) {
    .comment-next-reaction-label {
      display: none;
    }

    .comment-next-reaction-items {
      gap: 0.375rem;
    }

    .comment-next-reaction-items button {
      gap: 0.25rem;
      padding-inline: 0.5625rem;
    }
  }

  @container comment-next-thread (max-width: 576px) {
    .comment-next-reaction-prompt,
    .comment-next-reaction-items::-webkit-scrollbar {
      display: none;
    }

    .comment-next-reaction-items {
      scrollbar-width: none;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .comment-next-reaction-items button,
    .comment-next-reaction-emoji {
      --at-apply: transition-none;
    }

    .comment-next-reaction-loading {
      --at-apply: animate-none;
    }
  }
</style>
