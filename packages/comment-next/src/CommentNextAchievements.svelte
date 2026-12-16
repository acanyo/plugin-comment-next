<script lang="ts">
import { onDestroy, untrack } from 'svelte';
import CommentNextBadge from './CommentNextBadge.svelte';
import CommentNextIcon from './CommentNextIcon.svelte';
import {
  type CommentNextReaderAchievementItem,
  type CommentNextReaderAchievementsResponse,
  calculateAchievementPercent,
  fetchReaderAchievements,
  formatAchievementProgress,
  ReaderAchievementsError,
  reconcileAchievementBaseline,
  resolveAchievementVisual,
} from './services/reader-achievements';
import { useThreadNarrow } from './services/widget-context';
import { renderAchievementSharePng } from './utils/achievement-card';
import { isolateTypingShortcuts } from './utils/isolate-typing-shortcuts';
import { notifyCommentNextModalOpen } from './utils/overlays';
import type { SharePosterTheme } from './utils/share-poster';

const {
  baseUrl = '',
  loggedIn = false,
  enabled = true,
  accountKey = '',
  compact,
  onVisibleChange = () => {},
}: {
  baseUrl?: string;
  loggedIn?: boolean;
  enabled?: boolean;
  accountKey?: string;
  compact?: boolean;
  onVisibleChange?: (visible: boolean) => void;
} = $props();

const threadNarrow = useThreadNarrow();
const resolvedCompact = $derived(compact ?? threadNarrow());

let data = $state<CommentNextReaderAchievementsResponse | undefined>();
let loading = $state(false);
let errorMessage = $state('');
let hiddenByServer = $state(false);
let panelOpen = $state(false);
let newlyUnlocked = $state<CommentNextReaderAchievementItem[]>([]);

// Share PNG sub-view state (only for unlocked achievements)
let sharingItem = $state<CommentNextReaderAchievementItem | undefined>();
let shareTheme = $state<SharePosterTheme>(resolveInitialShareTheme());
let shareLoading = $state(false);
let shareError = $state('');
let sharePreviewUrl = $state('');
let shareFilename = $state('reader-achievement.png');

// biome-ignore lint/style/useConst: Svelte assigns this through bind:this.
let dialogRef = $state<HTMLDialogElement | undefined>();

let requestId = 0;
let shareGenerationId = 0;
let activeController: AbortController | undefined;

const activeScope = $derived(loggedIn && enabled);
const showEntry = $derived(activeScope && !hiddenByServer);
const items = $derived(data?.items ?? []);
const badges = $derived(data?.badges ?? []);
const totalCount = $derived(items.length);
const unlockedCount = $derived(items.filter((item) => item.unlocked).length);
const overallPercent = $derived(
  totalCount > 0 ? Math.round((unlockedCount / totalCount) * 100) : 0
);
const leadNewAchievement = $derived(newlyUnlocked[0]);
const leadNewVisual = $derived(
  leadNewAchievement
    ? resolveAchievementVisual(leadNewAchievement.id)
    : undefined
);

$effect(() => {
  const shouldLoad = activeScope;
  const currentBaseUrl = baseUrl;
  const currentAccountKey = accountKey;

  return untrack(() => {
    abortActiveRequest();
    resetState();

    if (!shouldLoad || currentAccountKey === undefined) {
      return;
    }

    void loadAchievements(currentBaseUrl);

    const handleCreated = () => {
      if (!activeScope || hiddenByServer) return;
      void loadAchievements(currentBaseUrl);
    };

    window.addEventListener('halo:comment:created', handleCreated);
    window.addEventListener('halo:comment-reply:created', handleCreated);

    return () => {
      window.removeEventListener('halo:comment:created', handleCreated);
      window.removeEventListener('halo:comment-reply:created', handleCreated);
      abortActiveRequest();
    };
  });
});

$effect(() => {
  const dialog = dialogRef;
  if (!dialog) return;

  if (panelOpen) {
    if (!dialog.open) {
      if (typeof dialog.showModal === 'function') {
        dialog.showModal();
      } else {
        dialog.open = true;
      }
    }
  } else if (dialog.open) {
    if (typeof dialog.close === 'function') {
      dialog.close();
    } else {
      dialog.open = false;
    }
  }
});

$effect(() => {
  onVisibleChange(showEntry);
});

onDestroy(() => {
  onVisibleChange(false);
  abortActiveRequest();
  revokeSharePreview();
  if (dialogRef?.open) {
    if (typeof dialogRef.close === 'function') {
      dialogRef.close();
    } else {
      dialogRef.open = false;
    }
  }
});

function resolveInitialShareTheme(): SharePosterTheme {
  if (typeof window === 'undefined') return 'paper';
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches
    ? 'night'
    : 'paper';
}

function abortActiveRequest() {
  if (activeController) {
    activeController.abort();
    activeController = undefined;
  }
}

function revokeSharePreview() {
  if (sharePreviewUrl) {
    URL.revokeObjectURL(sharePreviewUrl);
    sharePreviewUrl = '';
  }
}

function resetShareState() {
  shareGenerationId += 1;
  sharingItem = undefined;
  shareLoading = false;
  shareError = '';
  revokeSharePreview();
}

function resetState() {
  requestId += 1;
  data = undefined;
  loading = false;
  errorMessage = '';
  hiddenByServer = false;
  newlyUnlocked = [];
  panelOpen = false;
  resetShareState();
}

async function loadAchievements(targetBaseUrl = baseUrl) {
  if (!activeScope) return;

  abortActiveRequest();
  const controller = new AbortController();
  activeController = controller;
  const currentRequest = ++requestId;

  loading = true;
  errorMessage = '';

  try {
    const result = await fetchReaderAchievements(
      targetBaseUrl,
      controller.signal
    );

    if (controller.signal.aborted || currentRequest !== requestId) {
      return;
    }

    if (!result.enabled) {
      hiddenByServer = true;
      data = undefined;
      newlyUnlocked = [];
      panelOpen = false;
      resetShareState();
      return;
    }

    hiddenByServer = false;
    data = result;

    if (result.readerKey) {
      const reconciled = reconcileAchievementBaseline(
        result.readerKey,
        result.items
      );
      if (reconciled.newlyUnlocked.length > 0) {
        const existingIds = new Set(newlyUnlocked.map((entry) => entry.id));
        const additions = reconciled.newlyUnlocked.filter(
          (entry) => !existingIds.has(entry.id)
        );
        if (additions.length > 0) {
          newlyUnlocked = [...additions, ...newlyUnlocked];
        }
      }
    }
  } catch (cause) {
    if (controller.signal.aborted || currentRequest !== requestId) {
      return;
    }

    if (cause instanceof ReaderAchievementsError && cause.unauthorized) {
      hiddenByServer = true;
      data = undefined;
      newlyUnlocked = [];
      panelOpen = false;
      resetShareState();
      return;
    }

    errorMessage =
      cause instanceof Error && cause.message
        ? cause.message
        : '成就加载失败，请稍后重试。';
  } finally {
    if (activeController === controller) {
      activeController = undefined;
    }
    if (currentRequest === requestId) {
      loading = false;
    }
  }
}

function openPanel() {
  if (!showEntry) return;
  notifyCommentNextModalOpen('achievements');
  panelOpen = true;
  newlyUnlocked = [];
  if (!data && !loading && !errorMessage) {
    void loadAchievements(baseUrl);
  }
}

function closePanel() {
  panelOpen = false;
  resetShareState();
}

function handleRefresh() {
  if (loading) return;
  void loadAchievements(baseUrl);
}

function dismissUnlockCard() {
  newlyUnlocked = [];
}

function handleDialogCancel(event: Event) {
  event.preventDefault();
  if (sharingItem) {
    resetShareState();
    return;
  }
  closePanel();
}

function handleDialogBackdrop(event: MouseEvent) {
  if (event.target === dialogRef) {
    closePanel();
  }
}

function openShareCard(item: CommentNextReaderAchievementItem) {
  if (!item.unlocked) return;
  sharingItem = item;
  void generateShareCard(item, shareTheme);
}

async function generateShareCard(
  item: CommentNextReaderAchievementItem,
  theme: SharePosterTheme
) {
  if (!item.unlocked) return;
  const currentGeneration = ++shareGenerationId;
  shareLoading = true;
  shareError = '';

  try {
    const result = await renderAchievementSharePng({
      achievement: item,
      displayName: data?.displayName,
      theme,
      unlockedCount,
      totalCount,
    });
    if (currentGeneration !== shareGenerationId) {
      return;
    }
    revokeSharePreview();
    sharePreviewUrl = URL.createObjectURL(result.blob);
    shareFilename = result.filename;
  } catch (cause) {
    if (currentGeneration !== shareGenerationId) {
      return;
    }
    shareError =
      cause instanceof Error && cause.message
        ? cause.message
        : '生成成就分享图失败，请稍后重试。';
  } finally {
    if (currentGeneration === shareGenerationId) {
      shareLoading = false;
    }
  }
}

function switchShareTheme(nextTheme: SharePosterTheme) {
  if (!sharingItem || shareTheme === nextTheme || shareLoading) return;
  shareTheme = nextTheme;
  void generateShareCard(sharingItem, nextTheme);
}

function accentStyleFor(id: string): string {
  const visual = resolveAchievementVisual(id);
  return `--comment-next-ach-light: ${visual.accentLight}; --comment-next-ach-dark: ${visual.accentDark};`;
}
</script>

{#snippet unlockToast(compactRow: boolean)}
  {#if leadNewAchievement && leadNewVisual}
    <div
      class="comment-next-ach-toast"
      class:comment-next-ach-toast-compact={compactRow}
      role="status"
      aria-live="polite"
      style={accentStyleFor(leadNewAchievement.id)}
    >
      <span class="comment-next-ach-toast-badge" aria-hidden="true">
        <CommentNextIcon name={leadNewVisual.icon} size={18} />
      </span>
      <div class="comment-next-ach-toast-body">
        <div class="comment-next-ach-toast-title">
          <span class="comment-next-ach-toast-kicker">解锁新成就</span>
          <strong>{leadNewAchievement.label}</strong>
          {#if newlyUnlocked.length > 1}
            <span class="comment-next-ach-toast-more">
              等 {newlyUnlocked.length} 项
            </span>
          {/if}
        </div>
        {#if leadNewAchievement.description}
          <p class="comment-next-ach-toast-desc">
            {leadNewAchievement.description}
          </p>
        {/if}
      </div>
      <div class="comment-next-ach-toast-actions">
        <button
          class="comment-next-ach-toast-view"
          type="button"
          onclick={openPanel}
        >
          查看
        </button>
        <button
          class="comment-next-ach-toast-close"
          type="button"
          aria-label="关闭成就解锁提示"
          onclick={dismissUnlockCard}
        >
          <CommentNextIcon name="x" size={14} />
        </button>
      </div>
    </div>
  {/if}
{/snippet}

{#if showEntry}
  {#if resolvedCompact}
    <button
      class="comment-next-achievements-trigger comment-next-achievements-trigger-compact"
      type="button"
      aria-label={totalCount > 0 ? `我的成就，已解锁 ${unlockedCount} / ${totalCount}` : '我的成就'}
      aria-haspopup="dialog"
      aria-expanded={panelOpen}
      onclick={openPanel}
    >
      <span class="comment-next-achievements-trigger-icon" aria-hidden="true">
        <CommentNextIcon name="trophy" size={15} />
      </span>
      <span class="comment-next-ach-label-full">我的成就</span>
      <span class="comment-next-ach-label-short" aria-hidden="true">成就</span>
      {#if totalCount > 0}
        <span class="comment-next-achievements-count-inline">
          {unlockedCount}/{totalCount}
        </span>
      {/if}
    </button>

    {@render unlockToast(true)}
  {:else}
    <div class="comment-next-achievements-shell">
      <div class="comment-next-achievements-bar">
        <button
          class="comment-next-achievements-trigger"
          type="button"
          aria-haspopup="dialog"
          aria-expanded={panelOpen}
          onclick={openPanel}
        >
          <span class="comment-next-achievements-trigger-icon" aria-hidden="true">
            <CommentNextIcon name="trophy" size={14} />
          </span>
          <span>我的成就</span>
          {#if totalCount > 0}
            <span class="comment-next-achievements-count">
              {unlockedCount}/{totalCount}
            </span>
          {/if}
        </button>
      </div>

      {@render unlockToast(false)}
    </div>
  {/if}

  <dialog
    bind:this={dialogRef}
    use:isolateTypingShortcuts
    class="comment-next-ach-dialog"
    aria-labelledby="comment-next-ach-dialog-title"
    oncancel={handleDialogCancel}
    onclick={handleDialogBackdrop}
  >
    <div class="comment-next-ach-surface">
      <header class="comment-next-ach-header">
        <div class="comment-next-ach-heading">
          {#if sharingItem}
            <button
              class="comment-next-ach-back-btn"
              type="button"
              onclick={resetShareState}
            >
              <CommentNextIcon name="chevronLeft" size={15} />
              <span>返回成就</span>
            </button>
          {:else}
            <span class="comment-next-ach-heading-icon" aria-hidden="true">
              <CommentNextIcon name="trophy" size={16} />
            </span>
          {/if}
          <h3 id="comment-next-ach-dialog-title">
            {sharingItem ? `分享成就 · ${sharingItem.label}` : '我的成就'}
          </h3>
        </div>

        <div class="comment-next-ach-header-actions">
          {#if sharingItem}
            <div class="comment-next-ach-theme-switch" role="group" aria-label="分享图配色">
              <button
                class="comment-next-ach-theme-btn"
                class:comment-next-ach-theme-btn-active={shareTheme === 'paper'}
                type="button"
                aria-pressed={shareTheme === 'paper'}
                disabled={shareLoading}
                onclick={() => switchShareTheme('paper')}
              >
                宣纸暖白
              </button>
              <button
                class="comment-next-ach-theme-btn"
                class:comment-next-ach-theme-btn-active={shareTheme === 'night'}
                type="button"
                aria-pressed={shareTheme === 'night'}
                disabled={shareLoading}
                onclick={() => switchShareTheme('night')}
              >
                夜读墨韵
              </button>
            </div>
          {:else}
            <button
              class="comment-next-ach-action-btn"
              type="button"
              disabled={loading}
              aria-label="刷新成就数据"
              onclick={handleRefresh}
            >
              <span class:comment-next-ach-spin={loading} aria-hidden="true">
                <CommentNextIcon name="refresh" size={14} />
              </span>
              <span>刷新</span>
            </button>
          {/if}

          <button
            class="comment-next-ach-close-btn"
            type="button"
            aria-label="关闭成就面板"
            onclick={closePanel}
          >
            <CommentNextIcon name="x" size={16} />
          </button>
        </div>
      </header>

      {#if sharingItem}
        <div class="comment-next-ach-share-stage" aria-live="polite">
          {#if shareLoading}
            <div class="comment-next-ach-state">
              <span class="comment-next-ach-spin" aria-hidden="true">
                <CommentNextIcon name="loader" size={20} />
              </span>
              <span>正在本地绘制成就卡片…</span>
            </div>
          {:else if shareError}
            <div class="comment-next-ach-state comment-next-ach-state-error" role="alert">
              <CommentNextIcon name="circleAlert" size={18} />
              <p>{shareError}</p>
              <button
                class="comment-next-ach-btn"
                type="button"
                onclick={() => sharingItem && generateShareCard(sharingItem, shareTheme)}
              >
                <CommentNextIcon name="refresh" size={14} />
                <span>重试</span>
              </button>
            </div>
          {:else if sharePreviewUrl}
            <img
              class="comment-next-ach-share-preview"
              src={sharePreviewUrl}
              alt={`${sharingItem.label} 成就分享图片`}
            />
          {/if}
        </div>

        <footer class="comment-next-ach-share-footer">
          <span class="comment-next-ach-privacy">
            纯浏览器本地生成，不联网，不含隐私字段
          </span>
          <div class="comment-next-ach-share-actions">
            <button class="comment-next-ach-btn" type="button" onclick={resetShareState}>
              返回
            </button>
            {#if sharePreviewUrl && !shareLoading && !shareError}
              <a
                class="comment-next-ach-btn comment-next-ach-btn-primary"
                href={sharePreviewUrl}
                download={shareFilename}
              >
                <CommentNextIcon name="download" size={14} />
                <span>保存 PNG</span>
              </a>
            {/if}
          </div>
        </footer>
      {:else}
        <div class="comment-next-ach-content">
          {#if loading && !data}
            <div class="comment-next-ach-state" aria-live="polite">
              <span class="comment-next-ach-spin" aria-hidden="true">
                <CommentNextIcon name="loader" size={20} />
              </span>
              <span>正在加载我的成就…</span>
            </div>
          {:else if errorMessage && !data}
            <div class="comment-next-ach-state comment-next-ach-state-error" role="alert">
              <CommentNextIcon name="circleAlert" size={18} />
              <p>{errorMessage}</p>
              <button
                class="comment-next-ach-btn"
                type="button"
                onclick={handleRefresh}
              >
                <CommentNextIcon name="refresh" size={14} />
                <span>重试</span>
              </button>
            </div>
          {:else if data}
            {#if errorMessage}
              <div class="comment-next-ach-inline-error" role="alert">
                <span>{errorMessage}</span>
                <button
                  class="comment-next-ach-inline-retry"
                  type="button"
                  onclick={handleRefresh}
                >
                  重试
                </button>
              </div>
            {/if}

            <section class="comment-next-ach-summary" aria-label="成就总览">
              <div class="comment-next-ach-summary-top">
                <div class="comment-next-ach-reader">
                  <span class="comment-next-ach-reader-name">
                    {data.displayName || '当前读者'}
                  </span>
                  {#if badges.length > 0}
                    <div class="comment-next-ach-badges" aria-label="现有等级与徽章">
                      {#each badges as badge (badge.id)}
                        <CommentNextBadge {badge} />
                      {/each}
                    </div>
                  {/if}
                </div>

                <div class="comment-next-ach-stat">
                  <span class="comment-next-ach-stat-value">
                    {unlockedCount} / {totalCount}
                  </span>
                  <span class="comment-next-ach-stat-label">已解锁</span>
                </div>
              </div>

              <div
                class="comment-next-ach-overall-track"
                role="progressbar"
                aria-label="总体成就解锁进度"
                aria-valuemin={0}
                aria-valuemax={Math.max(totalCount, 1)}
                aria-valuenow={unlockedCount}
              >
                <div
                  class="comment-next-ach-overall-fill"
                  style={`width: ${overallPercent}%`}
                ></div>
              </div>
            </section>

            {#if items.length > 0}
              <ul class="comment-next-ach-grid">
                {#each items as item (item.id)}
                  {@const visual = resolveAchievementVisual(item.id)}
                  {@const percent = calculateAchievementPercent(
                    item.progress,
                    item.target,
                    item.unlocked
                  )}
                  <li
                    class="comment-next-ach-card"
                    class:comment-next-ach-card-unlocked={item.unlocked}
                    class:comment-next-ach-card-locked={!item.unlocked}
                    data-achievement-id={item.id}
                    style={accentStyleFor(item.id)}
                  >
                    <div class="comment-next-ach-card-top">
                      <span class="comment-next-ach-card-icon" aria-hidden="true">
                        <CommentNextIcon name={visual.icon} size={18} />
                      </span>
                      <div class="comment-next-ach-card-title-wrap">
                        <div class="comment-next-ach-card-title-row">
                          <span class="comment-next-ach-card-title">{item.label}</span>
                          <span
                            class="comment-next-ach-status"
                            class:comment-next-ach-status-unlocked={item.unlocked}
                          >
                            {item.unlocked ? '已解锁' : '未解锁'}
                          </span>
                        </div>
                        {#if item.description}
                          <p class="comment-next-ach-card-desc">{item.description}</p>
                        {/if}
                      </div>
                    </div>

                    <div class="comment-next-ach-card-foot">
                      <div class="comment-next-ach-progress-wrap">
                        <div
                          class="comment-next-ach-progress-track"
                          role="progressbar"
                          aria-label={`${item.label} 进度`}
                          aria-valuemin={0}
                          aria-valuemax={item.target}
                          aria-valuenow={item.unlocked ? item.target : Math.min(item.progress, item.target)}
                        >
                          <div
                            class="comment-next-ach-progress-fill"
                            style={`width: ${percent}%`}
                          ></div>
                        </div>
                        <span class="comment-next-ach-progress-text">
                          {formatAchievementProgress(item)}
                        </span>
                      </div>

                      {#if item.unlocked}
                        <button
                          class="comment-next-ach-share-btn"
                          type="button"
                          aria-label={`分享 ${item.label} 成就图片`}
                          onclick={() => openShareCard(item)}
                        >
                          <CommentNextIcon name="share" size={12} />
                          <span>分享图片</span>
                        </button>
                      {/if}
                    </div>
                  </li>
                {/each}
              </ul>
            {:else}
              <div class="comment-next-ach-state">
                <span>暂无可展示的成就记录</span>
              </div>
            {/if}
          {/if}
        </div>
      {/if}
    </div>
  </dialog>
{/if}

<style>
  .comment-next-achievements-shell {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    width: 100%;
    font-family: var(--comment-next-font-family, inherit);
  }

  .comment-next-achievements-bar {
    display: flex;
    align-items: center;
    justify-content: flex-end;
  }

  .comment-next-achievements-trigger {
    display: inline-flex;
    align-items: center;
    gap: 0.375rem;
    height: 1.875rem;
    padding: 0 0.6875rem;
    border: 1px solid var(--comment-next-border-subtle-color, #dfe5ec);
    border-radius: 9999px;
    background: var(--comment-next-bg-color, transparent);
    color: var(--comment-next-muted-color, #6b7687);
    font: inherit;
    font-size: 0.75rem;
    font-weight: 600;
    cursor: pointer;
    transition: background-color 140ms ease, border-color 140ms ease, color 140ms ease;
  }

  .comment-next-achievements-trigger:hover {
    background: var(--comment-next-control-hover-bg-color, #eef2f4);
    border-color: var(--comment-next-border-color, #cbd5e1);
    color: var(--comment-next-text-color, #172033);
  }

  .comment-next-achievements-trigger-icon {
    display: inline-flex;
    color: var(--comment-next-primary-color, #2563eb);
  }

  .comment-next-achievements-count {
    padding: 0.0625rem 0.375rem;
    border-radius: 9999px;
    background: var(--comment-next-pill-bg-color, #f3f5f8);
    color: var(--comment-next-text-color, #172033);
    font-size: 0.6875rem;
    font-weight: 650;
    font-variant-numeric: tabular-nums;
  }

  .comment-next-achievements-trigger-compact {
    grid-column: 2;
    grid-row: 1;
    justify-self: end;
    height: auto;
    min-height: 2.25rem;
    gap: 0.3125rem;
    padding: 0 0.5rem;
    margin-inline-end: -0.25rem;
    border: 0;
    border-radius: 0.5rem;
    background: transparent;
    font-size: 0.8125rem;
    font-weight: 560;
    line-height: 1;
    white-space: nowrap;
  }

  .comment-next-achievements-count-inline {
    font-size: 0.75rem;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    opacity: 0.78;
  }

  .comment-next-ach-label-short {
    display: none;
  }

  .comment-next-ach-toast-compact {
    grid-column: 1 / -1;
    grid-row: 3;
  }

  @container comment-next-thread (max-width: 22.5rem) {
    .comment-next-achievements-trigger-compact .comment-next-ach-label-full {
      display: none;
    }

    .comment-next-achievements-trigger-compact .comment-next-ach-label-short {
      display: inline;
    }
  }

  .comment-next-ach-toast {
    --comment-next-ach-accent: var(--comment-next-ach-light, #2563eb);
    display: flex;
    align-items: center;
    gap: 0.6875rem;
    padding: 0.6875rem 0.8125rem;
    border: 1px solid color-mix(in srgb, var(--comment-next-ach-accent) 32%, transparent);
    border-radius: var(--comment-next-radius-lg, 0.875rem);
    background: color-mix(
      in srgb,
      var(--comment-next-ach-accent) 8%,
      var(--comment-next-bg-color, #ffffff)
    );
    color: var(--comment-next-text-color, #172033);
    animation: comment-next-ach-rise 260ms cubic-bezier(0.2, 0.8, 0.2, 1) both;
  }

  @supports (color: light-dark(white, black)) {
    .comment-next-ach-toast,
    .comment-next-ach-card {
      --comment-next-ach-accent: light-dark(
        var(--comment-next-ach-light, #2563eb),
        var(--comment-next-ach-dark, #60a5fa)
      );
    }
  }

  .comment-next-ach-toast-badge {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 2.25rem;
    height: 2.25rem;
    border-radius: 0.75rem;
    background: color-mix(in srgb, var(--comment-next-ach-accent) 14%, transparent);
    color: var(--comment-next-ach-accent);
    flex-shrink: 0;
  }

  .comment-next-ach-toast-body {
    flex: 1 1 auto;
    min-width: 0;
  }

  .comment-next-ach-toast-title {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.375rem;
    font-size: 0.8125rem;
    line-height: 1.4;
  }

  .comment-next-ach-toast-kicker {
    padding: 0.0625rem 0.375rem;
    border-radius: 0.3125rem;
    background: color-mix(in srgb, var(--comment-next-ach-accent) 14%, transparent);
    color: var(--comment-next-ach-accent);
    font-size: 0.6875rem;
    font-weight: 700;
  }

  .comment-next-ach-toast-more {
    font-size: 0.75rem;
    color: var(--comment-next-muted-color, #6b7687);
  }

  .comment-next-ach-toast-desc {
    margin: 0.125rem 0 0;
    font-size: 0.75rem;
    color: var(--comment-next-muted-color, #6b7687);
    line-height: 1.45;
  }

  .comment-next-ach-toast-actions {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
    flex-shrink: 0;
  }

  .comment-next-ach-toast-view {
    height: 1.75rem;
    padding: 0 0.625rem;
    border: 1px solid color-mix(in srgb, var(--comment-next-ach-accent) 35%, transparent);
    border-radius: 9999px;
    background: var(--comment-next-bg-color, transparent);
    color: var(--comment-next-ach-accent);
    font: inherit;
    font-size: 0.75rem;
    font-weight: 620;
    cursor: pointer;
    transition: background-color 140ms ease;
  }

  .comment-next-ach-toast-view:hover {
    background: color-mix(in srgb, var(--comment-next-ach-accent) 12%, transparent);
  }

  .comment-next-ach-toast-close {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 1.75rem;
    height: 1.75rem;
    border: 0;
    border-radius: 0.5rem;
    background: transparent;
    color: var(--comment-next-muted-color, #6b7687);
    cursor: pointer;
  }

  .comment-next-ach-toast-close:hover {
    background: var(--comment-next-control-hover-bg-color, #eef2f4);
    color: var(--comment-next-text-color, #172033);
  }

  .comment-next-ach-dialog {
    margin: auto;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--comment-next-text-color, #172033);
    width: min(94vw, 40rem);
    max-width: min(94vw, 40rem);
    max-height: 90dvh;
    overflow: visible;
    font-family: var(--comment-next-font-family, inherit);
  }

  .comment-next-ach-dialog::backdrop {
    background: var(--comment-next-modal-backdrop-color, rgb(2 6 23 / 0.68));
    backdrop-filter: blur(4px);
  }

  .comment-next-ach-surface {
    display: flex;
    flex-direction: column;
    gap: 0.875rem;
    box-sizing: border-box;
    max-height: 90dvh;
    overflow: hidden;
    padding: 0.9375rem 1.0625rem;
    border: 1px solid var(--comment-next-border-subtle-color, #e3e9f0);
    border-radius: 1rem;
    background: var(--comment-next-modal-bg-color, #ffffff);
    box-shadow: 0 22px 54px rgb(15 23 42 / 0.24);
  }

  .comment-next-ach-header {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    flex-shrink: 0;
  }

  .comment-next-ach-heading {
    display: inline-flex;
    align-items: center;
    gap: 0.4375rem;
    min-width: 0;
  }

  .comment-next-ach-heading-icon {
    display: inline-flex;
    color: var(--comment-next-primary-color, #2563eb);
  }

  .comment-next-ach-heading h3 {
    margin: 0;
    font-size: 0.9375rem;
    font-weight: 700;
    line-height: 1.3;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .comment-next-ach-back-btn {
    display: inline-flex;
    align-items: center;
    gap: 0.1875rem;
    height: 1.875rem;
    padding: 0 0.5rem 0 0.3125rem;
    border: 1px solid var(--comment-next-border-subtle-color, #dfe5ec);
    border-radius: 0.5rem;
    background: transparent;
    color: var(--comment-next-text-color, #172033);
    font: inherit;
    font-size: 0.75rem;
    font-weight: 600;
    cursor: pointer;
  }

  .comment-next-ach-back-btn:hover {
    background: var(--comment-next-control-hover-bg-color, #eef2f4);
  }

  .comment-next-ach-header-actions {
    display: inline-flex;
    align-items: center;
    gap: 0.375rem;
    margin-inline-start: auto;
  }

  .comment-next-ach-action-btn {
    display: inline-flex;
    align-items: center;
    gap: 0.3125rem;
    height: 1.875rem;
    padding: 0 0.625rem;
    border: 1px solid var(--comment-next-border-subtle-color, #dfe5ec);
    border-radius: 0.5rem;
    background: transparent;
    color: var(--comment-next-muted-color, #6b7687);
    font: inherit;
    font-size: 0.75rem;
    font-weight: 600;
    cursor: pointer;
    transition: background-color 140ms ease, color 140ms ease;
  }

  .comment-next-ach-action-btn:hover:not(:disabled) {
    background: var(--comment-next-control-hover-bg-color, #eef2f4);
    color: var(--comment-next-text-color, #172033);
  }

  .comment-next-ach-action-btn:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }

  .comment-next-ach-close-btn {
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

  .comment-next-ach-close-btn:hover {
    background: var(--comment-next-control-hover-bg-color, #eef2f4);
    color: var(--comment-next-text-color, #172033);
  }

  .comment-next-ach-content {
    display: flex;
    flex-direction: column;
    gap: 0.875rem;
    overflow-y: auto;
    padding-inline-end: 0.125rem;
  }

  .comment-next-ach-summary {
    display: flex;
    flex-direction: column;
    gap: 0.625rem;
    padding: 0.8125rem 0.9375rem;
    border: 1px solid var(--comment-next-border-subtle-color, #e3e9f0);
    border-radius: 0.875rem;
    background: color-mix(
      in srgb,
      var(--comment-next-modal-bg-color, #ffffff) 95%,
      var(--comment-next-text-color, #172033)
    );
  }

  .comment-next-ach-summary-top {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.625rem;
  }

  .comment-next-ach-reader {
    display: flex;
    flex-direction: column;
    gap: 0.375rem;
    min-width: 0;
  }

  .comment-next-ach-reader-name {
    font-size: 0.9375rem;
    font-weight: 700;
    color: var(--comment-next-text-color, #172033);
  }

  .comment-next-ach-badges {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.3125rem;
  }

  .comment-next-ach-stat {
    display: inline-flex;
    align-items: baseline;
    gap: 0.3125rem;
    margin-inline-start: auto;
  }

  .comment-next-ach-stat-value {
    font-size: 1.0625rem;
    font-weight: 750;
    font-variant-numeric: tabular-nums;
    color: var(--comment-next-primary-color, #2563eb);
  }

  .comment-next-ach-stat-label {
    font-size: 0.75rem;
    color: var(--comment-next-muted-color, #6b7687);
  }

  .comment-next-ach-overall-track {
    width: 100%;
    height: 0.375rem;
    border-radius: 9999px;
    background: var(--comment-next-pill-bg-color, #e9eef5);
    overflow: hidden;
  }

  .comment-next-ach-overall-fill {
    height: 100%;
    border-radius: 9999px;
    background: var(--comment-next-primary-color, #2563eb);
    transition: width 240ms ease;
  }

  .comment-next-ach-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.6875rem;
    list-style: none;
    margin: 0;
    padding: 0;
  }

  .comment-next-ach-card {
    --comment-next-ach-accent: var(--comment-next-ach-light, #2563eb);
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: 0.6875rem;
    padding: 0.75rem 0.8125rem;
    border: 1px solid var(--comment-next-border-subtle-color, #e3e9f0);
    border-radius: 0.8125rem;
    background: var(--comment-next-modal-bg-color, #ffffff);
    transition: border-color 140ms ease;
  }

  .comment-next-ach-card-unlocked {
    border-color: color-mix(in srgb, var(--comment-next-ach-accent) 34%, transparent);
    background: color-mix(
      in srgb,
      var(--comment-next-ach-accent) 5%,
      var(--comment-next-modal-bg-color, #ffffff)
    );
  }

  .comment-next-ach-card-locked {
    opacity: 0.84;
  }

  .comment-next-ach-card-top {
    display: flex;
    align-items: flex-start;
    gap: 0.625rem;
  }

  .comment-next-ach-card-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 2.25rem;
    height: 2.25rem;
    border-radius: 0.6875rem;
    flex-shrink: 0;
    background: color-mix(in srgb, var(--comment-next-ach-accent) 13%, transparent);
    color: var(--comment-next-ach-accent);
  }

  .comment-next-ach-card-locked .comment-next-ach-card-icon {
    background: var(--comment-next-pill-bg-color, #f1f5f9);
    color: var(--comment-next-muted-color, #6b7687);
  }

  .comment-next-ach-card-title-wrap {
    flex: 1 1 auto;
    min-width: 0;
  }

  .comment-next-ach-card-title-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.375rem;
  }

  .comment-next-ach-card-title {
    font-size: 0.875rem;
    font-weight: 700;
    color: var(--comment-next-text-color, #172033);
    line-height: 1.35;
  }

  .comment-next-ach-status {
    padding: 0.0625rem 0.375rem;
    border-radius: 9999px;
    background: var(--comment-next-pill-bg-color, #f1f5f9);
    color: var(--comment-next-muted-color, #6b7687);
    font-size: 0.6875rem;
    font-weight: 600;
    flex-shrink: 0;
  }

  .comment-next-ach-status-unlocked {
    background: color-mix(in srgb, var(--comment-next-ach-accent) 14%, transparent);
    color: var(--comment-next-ach-accent);
  }

  .comment-next-ach-card-desc {
    margin: 0.25rem 0 0;
    font-size: 0.75rem;
    line-height: 1.45;
    color: var(--comment-next-muted-color, #6b7687);
  }

  .comment-next-ach-card-foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
  }

  .comment-next-ach-progress-wrap {
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    gap: 0.25rem;
    min-width: 0;
  }

  .comment-next-ach-progress-track {
    width: 100%;
    height: 0.3125rem;
    border-radius: 9999px;
    background: var(--comment-next-pill-bg-color, #e9eef5);
    overflow: hidden;
  }

  .comment-next-ach-progress-fill {
    height: 100%;
    border-radius: 9999px;
    background: var(--comment-next-ach-accent);
    transition: width 220ms ease;
  }

  .comment-next-ach-card-locked .comment-next-ach-progress-fill {
    background: color-mix(in srgb, var(--comment-next-ach-accent) 60%, var(--comment-next-muted-color, #94a3b8));
  }

  .comment-next-ach-progress-text {
    font-size: 0.6875rem;
    font-variant-numeric: tabular-nums;
    color: var(--comment-next-muted-color, #6b7687);
  }

  .comment-next-ach-share-btn {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
    height: 1.6875rem;
    padding: 0 0.5625rem;
    border: 1px solid color-mix(in srgb, var(--comment-next-ach-accent) 34%, transparent);
    border-radius: 9999px;
    background: transparent;
    color: var(--comment-next-ach-accent);
    font: inherit;
    font-size: 0.6875rem;
    font-weight: 620;
    cursor: pointer;
    flex-shrink: 0;
    transition: background-color 140ms ease;
  }

  .comment-next-ach-share-btn:hover {
    background: color-mix(in srgb, var(--comment-next-ach-accent) 12%, transparent);
  }

  .comment-next-ach-inline-error {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    padding: 0.5rem 0.75rem;
    border: 1px solid var(--comment-next-error-border-color, rgb(254 202 202));
    border-radius: 0.625rem;
    background: var(--comment-next-error-bg-color, rgb(254 242 242));
    color: var(--comment-next-error-color, #dc2626);
    font-size: 0.75rem;
  }

  .comment-next-ach-inline-retry {
    border: 0;
    background: transparent;
    color: inherit;
    font: inherit;
    font-weight: 700;
    text-decoration: underline;
    cursor: pointer;
  }

  .comment-next-ach-theme-switch {
    display: inline-flex;
    align-items: center;
    padding: 0.125rem;
    border: 1px solid var(--comment-next-border-subtle-color, #e3e9f0);
    border-radius: 0.5rem;
    background: var(--comment-next-pill-bg-color, #f3f5f8);
  }

  .comment-next-ach-theme-btn {
    padding: 0.25rem 0.5625rem;
    border: 0;
    border-radius: 0.375rem;
    background: transparent;
    color: var(--comment-next-muted-color, #6b7687);
    font: inherit;
    font-size: 0.75rem;
    font-weight: 600;
    cursor: pointer;
  }

  .comment-next-ach-theme-btn-active {
    background: var(--comment-next-modal-bg-color, #ffffff);
    color: var(--comment-next-text-color, #172033);
    box-shadow: 0 1px 2px rgb(15 23 42 / 0.08);
  }

  .comment-next-ach-share-stage {
    display: flex;
    min-height: 15rem;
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

  .comment-next-ach-share-preview {
    display: block;
    width: 100%;
    max-height: 55dvh;
    object-fit: contain;
    border-radius: 0.5rem;
  }

  .comment-next-ach-share-footer {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
  }

  .comment-next-ach-privacy {
    font-size: 0.75rem;
    color: var(--comment-next-muted-color, #6b7687);
  }

  .comment-next-ach-share-actions {
    display: inline-flex;
    align-items: center;
    gap: 0.4375rem;
    margin-inline-start: auto;
  }

  .comment-next-ach-state {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 0.625rem;
    padding: 2rem 1rem;
    color: var(--comment-next-muted-color, #6b7687);
    font-size: 0.8125rem;
    text-align: center;
  }

  .comment-next-ach-state-error {
    color: var(--comment-next-error-color, #dc2626);
  }

  .comment-next-ach-state p {
    margin: 0;
  }

  .comment-next-ach-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.3125rem;
    min-height: 2rem;
    padding: 0 0.8125rem;
    border: 1px solid var(--comment-next-border-subtle-color, #dfe5ec);
    border-radius: 0.5625rem;
    background: transparent;
    color: var(--comment-next-text-color, #172033);
    font: inherit;
    font-size: 0.8125rem;
    font-weight: 600;
    text-decoration: none;
    cursor: pointer;
    transition: background-color 140ms ease;
  }

  .comment-next-ach-btn:hover {
    background: var(--comment-next-control-hover-bg-color, #eef2f4);
  }

  .comment-next-ach-btn-primary {
    border-color: transparent;
    background: var(--comment-next-primary-color, #2563eb);
    color: var(--comment-next-composer-on-accent, #ffffff);
  }

  .comment-next-ach-btn-primary:hover {
    background: var(--comment-next-primary-hover-color, #1d4ed8);
  }

  .comment-next-ach-spin {
    display: inline-flex;
    animation: comment-next-ach-rotate 900ms linear infinite;
  }

  .comment-next-achievements-trigger:focus-visible,
  .comment-next-ach-toast-view:focus-visible,
  .comment-next-ach-toast-close:focus-visible,
  .comment-next-ach-back-btn:focus-visible,
  .comment-next-ach-action-btn:focus-visible,
  .comment-next-ach-close-btn:focus-visible,
  .comment-next-ach-share-btn:focus-visible,
  .comment-next-ach-theme-btn:focus-visible,
  .comment-next-ach-btn:focus-visible {
    outline: 2px solid var(--comment-next-focus-border-color, var(--comment-next-primary-color, #2563eb));
    outline-offset: 2px;
  }

  @keyframes comment-next-ach-rise {
    from {
      opacity: 0;
      transform: translateY(6px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }

  @keyframes comment-next-ach-rotate {
    to {
      transform: rotate(360deg);
    }
  }

  @media (max-width: 540px) {
    .comment-next-ach-dialog {
      width: min(96vw, 40rem);
      max-width: min(96vw, 40rem);
    }

    .comment-next-ach-surface {
      padding: 0.8125rem;
    }

    .comment-next-ach-grid {
      grid-template-columns: minmax(0, 1fr);
    }

    .comment-next-ach-toast {
      flex-wrap: wrap;
    }

    .comment-next-ach-toast-actions {
      margin-inline-start: auto;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .comment-next-achievements-trigger,
    .comment-next-ach-toast-view,
    .comment-next-ach-action-btn,
    .comment-next-ach-overall-fill,
    .comment-next-ach-card,
    .comment-next-ach-progress-fill,
    .comment-next-ach-share-btn,
    .comment-next-ach-btn {
      transition: none;
    }

    .comment-next-ach-toast,
    .comment-next-ach-spin {
      animation: none;
    }
  }
</style>
