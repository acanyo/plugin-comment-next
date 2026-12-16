<script lang="ts">
import { onDestroy } from 'svelte';
import CommentNextActionMenu from './CommentNextActionMenu.svelte';
import CommentNextIcon from './CommentNextIcon.svelte';
import CommentNextPosterDialog from './CommentNextPosterDialog.svelte';
import CommentNextReportButton from './CommentNextReportButton.svelte';
import type { CommentNextReportConfig } from './services/config';
import type { CommentNextReportTargetType } from './services/reports';
import {
  useCommentManager,
  useCommentModerator,
  useThreadNarrow,
  useThreadWidth,
  useWidgetSettings,
} from './services/widget-context';
import type { CommentNextComment } from './types/comment';
import {
  getCommentAnchorHref,
  nativeCommentLink,
} from './utils/comment-anchor';
import { notifyCommentNextModalOpen } from './utils/overlays';
import { canShareCommentPoster } from './utils/share-poster';

let {
  entry,
  targetType,
  baseUrl,
  loggedIn,
  demoData,
  reportConfig,
  parentName,
  parentComment,
  replyToName,
  manageOpen = $bindable(false),
}: {
  entry: CommentNextComment;
  targetType: CommentNextReportTargetType;
  baseUrl: string;
  loggedIn: boolean;
  demoData: boolean;
  reportConfig?: CommentNextReportConfig;
  parentName?: string;
  parentComment?: CommentNextComment;
  replyToName?: string;
  manageOpen?: boolean;
} = $props();

const settings = useWidgetSettings();
const canManage = useCommentManager();
const canModerate = useCommentModerator();
const threadNarrow = useThreadNarrow();
const threadWidth = useThreadWidth();
const reply = $derived(targetType === 'REPLY');
const kind = $derived(reply ? '回复' : '评论');
const narrow = $derived(threadNarrow());
const measured = $derived(threadWidth() > 0);
const href = $derived(
  entry.permalink ||
    (!reply
      ? nativeCommentLink(entry.id)
      : parentName
        ? nativeCommentLink(parentName, entry.id)
        : getCommentAnchorHref('reply', entry.id))
);
const canShare = $derived(
  canShareCommentPoster({
    enabled: settings()?.basic?.enableSharePoster !== false,
    entry,
    parentComment,
  })
);
const showManage = $derived(canManage() || canModerate());
let posterOpen = $state(false);
let linkCopied = $state(false);
let linkCopyTimer: number | undefined;
// biome-ignore lint/style/useConst: Svelte assigns this through bind:this.
let reportButton = $state<{ open: () => void } | undefined>();
let report = $state({
  enabled: false,
  disabled: false,
  title: '',
  label: '举报',
});

onDestroy(() => {
  if (linkCopyTimer !== undefined) window.clearTimeout(linkCopyTimer);
});

async function handleAnchorClick(event: MouseEvent) {
  if (
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey ||
    event.button !== 0 ||
    typeof window === 'undefined' ||
    !navigator.clipboard?.writeText
  ) {
    return;
  }

  const url = new URL(href, location.href);
  if (!['https:', 'http:'].includes(url.protocol)) return;
  const samePage =
    url.origin === location.origin && url.pathname === location.pathname;
  event.preventDefault();
  try {
    if (samePage) history.replaceState(history.state, '', url);
    await navigator.clipboard.writeText(url.href);
    linkCopied = true;
    if (linkCopyTimer !== undefined) window.clearTimeout(linkCopyTimer);
    linkCopyTimer = window.setTimeout(() => {
      linkCopied = false;
      linkCopyTimer = undefined;
    }, 1800);
  } catch {
    if (samePage) window.location.hash = url.hash;
  }
}
</script>

{#snippet permalink(close?: () => void)}
  <a
    class:comment-next-entry-link={!close}
    class:comment-next-comment-anchor={!close && !reply}
    class:comment-next-reply-anchor={!close && reply}
    class:comment-next-link-copied={linkCopied}
    role={close ? 'menuitem' : undefined}
    {href}
    aria-label={linkCopied ? `已复制${kind}链接` : `复制并定位到此${kind}`}
    title={linkCopied ? '已复制链接' : `复制${kind}链接`}
    onclick={(event) => {
      void handleAnchorClick(event);
      close?.();
    }}
  >
    <CommentNextIcon name={linkCopied ? 'check' : 'link'} size={15} />
    {#if close}
      <span>{linkCopied ? '已复制链接' : '复制链接'}</span>
    {/if}
  </a>
{/snippet}

{#snippet secondaryActions(close?: () => void)}
  {#if canShare}
    <button
      type="button"
      role={close ? 'menuitem' : undefined}
      aria-label={reply ? '生成回复分享海报' : '生成分享海报'}
      onclick={() => {
        close?.();
        notifyCommentNextModalOpen('share-poster');
        posterOpen = true;
      }}
    >
      <CommentNextIcon name="share" size={15} />
      <span>分享海报</span>
    </button>
  {/if}
  {#if close && report.enabled}
    <button
      type="button"
      role="menuitem"
      disabled={report.disabled}
      title={report.title}
      onclick={() => {
        close();
        reportButton?.open();
      }}
    >
      <CommentNextIcon name="circleAlert" size={15} />
      <span>{report.label === '举报' ? `举报${kind}` : report.label}</span>
    </button>
  {/if}
  {#if showManage}
    <button
      type="button"
      role={close ? 'menuitem' : undefined}
      aria-expanded={manageOpen}
      onclick={() => {
        close?.();
        manageOpen = !manageOpen;
      }}
    >
      <CommentNextIcon name="sliders" size={15} />
      <span>{manageOpen ? '收起管理' : `管理${kind}`}</span>
    </button>
  {/if}
{/snippet}

<div class="comment-next-entry-tools">
  {#if !narrow}
    {@render permalink()}
  {/if}
  <CommentNextReportButton
    bind:this={reportButton}
    hideTrigger={measured}
    {baseUrl}
    {targetType}
    name={entry.id}
    {loggedIn}
    config={reportConfig}
    {demoData}
    compact={reply}
    onStateChange={(next) => {
      report = next;
    }}
  />
  {#if !measured}
    <!-- Keep actions inline when the host cannot measure the thread. -->
    {@render secondaryActions()}
  {:else if narrow || canShare || report.enabled || showManage}
    {#key narrow}
      <CommentNextActionMenu compact={reply}>
        {#snippet children(close)}
          {#if narrow}
            {@render permalink(close)}
          {/if}
          {@render secondaryActions(close)}
        {/snippet}
      </CommentNextActionMenu>
    {/key}
  {/if}
</div>

{#if posterOpen && canShare}
  <CommentNextPosterDialog
    {entry}
    {parentName}
    {replyToName}
    onClose={() => (posterOpen = false)}
  />
{/if}

<style>
  .comment-next-entry-tools {
    display: inline-flex;
    align-items: center;
    margin-inline-start: auto;
    flex-shrink: 0;
  }

  .comment-next-entry-link,
  .comment-next-entry-tools > button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 2rem;
    min-height: 2rem;
    border: 0;
    padding: 0;
    border-radius: 0.5rem;
    background: transparent;
    font: inherit;
    font-size: 0.75rem;
    color: var(--comment-next-muted-color, #6b7687);
    cursor: pointer;
  }

  .comment-next-entry-link:hover,
  .comment-next-entry-tools > button:hover,
  .comment-next-entry-link.comment-next-link-copied {
    background: var(--comment-next-control-hover-bg-color, #eef2f4);
    color: var(--comment-next-primary-color, #2563eb);
  }

  .comment-next-entry-link:focus-visible,
  .comment-next-entry-tools > button:focus-visible {
    outline: 2px solid var(--comment-next-focus-border-color, #2563eb);
    outline-offset: 1px;
  }
</style>
