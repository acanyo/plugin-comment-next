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
    --at-apply: mx-auto flex w-full max-w-[34rem] flex-col items-center gap-2.5 px-2 pb-0 pt-1 text-center;
    box-sizing: border-box;
    max-width: min(34rem, 100%);
    min-width: 0;
  }

  .comment-next-reaction-prompt {
    --at-apply: text-[0.9375rem] text-[var(--comment-next-text-color,#172033)] font-[780] leading-6;
    max-width: 100%;
    overflow-wrap: anywhere;
  }

  .comment-next-reaction-items {
    --at-apply: flex w-full max-w-full items-end gap-3 overflow-x-auto px-5 pb-1;
    box-sizing: border-box;
    min-width: 0;
    scrollbar-width: none;
    -webkit-overflow-scrolling: touch;
  }

  .comment-next-reaction-items::-webkit-scrollbar {
    display: none;
  }

  .comment-next-reaction-items > :first-child {
    margin-inline-start: auto;
  }

  .comment-next-reaction-items > :last-child {
    margin-inline-end: auto;
  }

  .comment-next-reaction-items button {
    --at-apply: relative inline-flex min-h-[3.25rem] min-w-[2.75rem] cursor-pointer flex-col items-center justify-end gap-0.5 border-0 rounded-lg bg-transparent px-1.5 pb-1 pt-2.5 font-inherit text-[var(--comment-next-muted-color,#6b7687)] transition-[color,transform,background-color] duration-160 ease-in-out;
    box-sizing: border-box;
    flex: 0 0 auto;
  }

  .comment-next-reaction-items button:hover:not(:disabled),
  .comment-next-reaction-items .comment-next-reaction-item-selected {
    --at-apply: bg-[var(--comment-next-reaction-hover-bg-color,rgb(239_246_255_/_0.68))] text-[var(--comment-next-primary-color,rgb(59,130,246))];
  }

  .comment-next-reaction-items button:hover:not(:disabled) .comment-next-reaction-emoji,
  .comment-next-reaction-items .comment-next-reaction-item-selected .comment-next-reaction-emoji {
    --at-apply: -translate-y-1 scale-110;
  }

  .comment-next-reaction-items button:focus-visible {
    outline: 2px solid var(--comment-next-focus-border-color, #2563eb);
    outline-offset: -2px;
  }

  .comment-next-reaction-items button:active:not(:disabled) {
    --at-apply: translate-y-px;
  }

  .comment-next-reaction-items button:disabled {
    --at-apply: cursor-not-allowed opacity-60;
  }

  .comment-next-reaction-count {
    --at-apply: absolute left-[calc(50%+0.45rem)] top-0.5 min-w-[1rem] rounded-full bg-[var(--comment-next-primary-color,rgb(59,130,246))] px-1 text-[0.6rem] leading-[1rem] shadow-sm;
    color: var(--comment-next-composer-on-accent, #fff);
    font-weight: 700;
    font-variant-numeric: tabular-nums;
  }

  .comment-next-reaction-count-empty {
    background: var(--comment-next-pill-bg-color, #eef2f6);
    color: var(--comment-next-muted-color, #6b7687);
    box-shadow: none;
  }

  .comment-next-reaction-emoji {
    --at-apply: flex h-8 w-8 items-center justify-center text-[1.85rem] leading-none transition-[transform] duration-160 ease-in-out;
  }

  .comment-next-reaction-emoji img {
    --at-apply: h-8 w-8 rounded-md object-contain;
  }

  .comment-next-reaction-label {
    --at-apply: text-[0.68rem] font-[650] leading-4;
    max-width: 5em;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  .comment-next-reaction-loading {
    --at-apply: inline-flex h-10 items-center justify-center text-[var(--comment-next-muted-color,#6b7687)] animate-spin;
  }

  @container comment-next-thread (max-width: 576px) {
    .comment-next-reaction-bar {
      max-width: 100%;
      padding: 0;
    }

    .comment-next-reaction-prompt,
    .comment-next-reaction-label {
      display: none;
    }

    .comment-next-reaction-items {
      gap: 0.375rem;
      padding: 0.125rem 0;
    }

    .comment-next-reaction-items button {
      flex-direction: row;
      justify-content: center;
      gap: 0.25rem;
      min-height: 2.25rem;
      min-width: 2.5rem;
      padding: 0 0.5625rem;
      border: 1px solid var(--comment-next-border-subtle-color, #e3e9f0);
      border-radius: 9999px;
    }

    .comment-next-reaction-items button:hover:not(:disabled),
    .comment-next-reaction-items .comment-next-reaction-item-selected {
      border-color: color-mix(in srgb, var(--comment-next-primary-color, #3b82f6) 36%, transparent);
      background: var(--comment-next-pill-active-bg-color, rgb(239 246 255));
    }

    .comment-next-reaction-count {
      position: static;
      order: 1;
      min-width: 0;
      padding: 0;
      background: transparent;
      color: inherit;
      box-shadow: none;
      font-size: 0.75rem;
      font-weight: 560;
      line-height: 1;
      opacity: 0.88;
    }

    .comment-next-reaction-count-empty {
      opacity: 0.52;
    }

    .comment-next-reaction-emoji {
      width: 1.125rem;
      height: 1.125rem;
      font-size: 1.0625rem;
    }

    .comment-next-reaction-emoji img {
      width: 100%;
      height: 100%;
      border-radius: 0.25rem;
    }

    .comment-next-reaction-items button:hover:not(:disabled) .comment-next-reaction-emoji,
    .comment-next-reaction-items .comment-next-reaction-item-selected .comment-next-reaction-emoji {
      transform: none;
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
