<script lang="ts">
import { tick } from 'svelte';
// biome-ignore lint/style/useImportType: Used as a Svelte component in the template.
import CommentNextEditor from './CommentNextEditor.svelte';
import CommentNextIcon from './CommentNextIcon.svelte';
import {
  contentSafetyMessage,
  readProblemDetail,
  resolveApiUrl,
} from './services/api';
import { updateCommentModeration } from './services/moderation';
import {
  useCommentManager,
  useCommentModerator,
  useWidgetSettings,
} from './services/widget-context';
import type { CommentNextComment } from './types/comment';
import { sanitizeCommentSubmitHtml } from './utils/html';
import {
  normalizeStampLabel,
  playStampSound,
  readStampSoundEnabled,
  resolveStampOptions,
  writeStampSoundEnabled,
} from './utils/stamp';

// biome-ignore lint/style/useConst: Svelte updates open through bind:open.
let {
  baseUrl,
  entry,
  resource,
  open = $bindable(false),
}: {
  baseUrl: string;
  entry: CommentNextComment;
  resource: 'comments' | 'replies';
  open?: boolean;
} = $props();

const allowed = useCommentManager();
const canModerate = useCommentModerator();
const settings = useWidgetSettings();
// biome-ignore lint/style/useConst: Svelte assigns this through bind:this.
let panel = $state<HTMLDivElement>();
// biome-ignore lint/style/useConst: Svelte assigns this through bind:this.
let editor = $state<CommentNextEditor>();
let busy = $state(false);
let busyAction = $state<
  | 'edit'
  | 'save'
  | 'approval'
  | 'hidden'
  | 'pin'
  | 'delete'
  | 'stamp'
  | undefined
>();
let busyStampLabel = $state('');
let editing = $state(false);
let stamping = $state(false);
let soundEnabled = $state(readStampSoundEnabled());
let failedStampImages = $state<Record<string, boolean>>({});
let spoilerActive = $state(false);
let error = $state('');
let content = $state('');
let baseline = $state('');
let version = 0;
let raw = '';
const path = $derived(`${resource}/${encodeURIComponent(entry.id)}`);
const currentStamp = $derived(normalizeStampLabel(entry.stamp));
const stampOptions = $derived(
  resolveStampOptions(settings()?.reaction?.customStamps, baseUrl)
);
const canShowPanel = $derived(allowed() || canModerate());
const spoilerEnabled = $derived(settings()?.basic?.enableSpoiler !== false);

$effect(() => {
  if (!open) {
    editing = false;
    stamping = false;
    error = '';
  }
});

function toggleStampSound() {
  soundEnabled = !soundEnabled;
  writeStampSoundEnabled(soundEnabled);
}

function handleStampImageError(url: string) {
  failedStampImages = { ...failedStampImages, [url]: true };
}

function handleStampPanelKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && open && stamping && !busy) {
    event.preventDefault();
    event.stopPropagation();
    stamping = false;
    error = '';
  }
}

async function applyStamp(nextStamp: string) {
  if (busy || !canModerate()) return;
  const normalized = normalizeStampLabel(nextStamp);
  if (normalized === currentStamp) {
    stamping = false;
    return;
  }

  busy = true;
  busyAction = 'stamp';
  busyStampLabel = normalized || '__clear__';
  error = '';
  try {
    const state = await updateCommentModeration({
      baseUrl,
      resource,
      name: entry.id,
      payload: { stamp: normalized },
    });
    const appliedStamp = normalizeStampLabel(state.stamp ?? normalized);
    if (appliedStamp && soundEnabled) {
      playStampSound();
    }
    stamping = false;
    open = false;
    panel?.dispatchEvent(
      new CustomEvent('comment-next-managed', {
        bubbles: true,
        composed: true,
        detail: {
          stampedId: appliedStamp ? entry.id : '',
          stampedValue: appliedStamp,
        },
      })
    );
  } catch (cause) {
    error =
      cause instanceof Error && cause.message
        ? cause.message
        : '更新印章状态失败，请重试。';
  } finally {
    busy = false;
    busyAction = undefined;
    busyStampLabel = '';
  }
}

async function run(
  action: 'edit' | 'save' | 'approval' | 'hidden' | 'pin' | 'delete'
) {
  if (busy || !allowed()) return;
  if (
    action === 'delete' &&
    !window.confirm(`删除这条${resource === 'comments' ? '评论' : '回复'}？`)
  ) {
    return;
  }
  busy = true;
  busyAction = action;
  error = '';
  const url = resolveApiUrl(baseUrl, `/apis/content.halo.run/v1alpha1/${path}`);
  try {
    if (action === 'edit') {
      const response = await fetch(url, {
        credentials: 'include',
        cache: 'no-store',
      });
      if (!response.ok) throw Error();
      const item = await response.json();
      version = item.metadata.version;
      raw = item.spec.raw ?? '';
      content = sanitizeCommentSubmitHtml(
        item.spec.content ?? '',
        settings()?.emote?.allowedHosts
      );
      baseline = content;
      editing = true;
      await tick();
      editor?.setHtml(content);
      editor?.focus();
      return;
    }
    let response: Response;
    if (action === 'save') {
      // Preserve the snippet anchor stored outside the rendered content.
      const prefix =
        raw.match(/^<!--comment-next-snippet:[\s\S]*?-->/)?.[0] ?? '';
      response = await fetch(
        resolveApiUrl(
          baseUrl,
          `/apis/api.console.halo.run/v1alpha1/${path}/content`
        ),
        {
          method: 'PUT',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ content, raw: prefix + content, version }),
        }
      );
    } else if (action === 'delete') {
      response = await fetch(url, { method: 'DELETE', credentials: 'include' });
    } else {
      const key =
        action === 'approval'
          ? 'approved'
          : action === 'pin'
            ? 'top'
            : 'hidden';
      const value =
        action === 'approval'
          ? entry.approved === false
          : action === 'pin'
            ? !entry.top
            : !entry.private;
      const patch: { op: string; path: string; value: unknown }[] = [
        { op: 'add', path: `/spec/${key}`, value },
      ];
      if (action === 'approval') {
        patch.push({
          op: 'add',
          path: '/spec/approvedTime',
          value: value ? new Date().toISOString() : null,
        });
      }
      response = await fetch(url, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json-patch+json' },
        body: JSON.stringify(patch),
      });
    }
    if (!response.ok) {
      if (action === 'save') {
        const message = contentSafetyMessage(
          response.status,
          await readProblemDetail(response)
        );
        if (message) throw Error(message);
      }
      throw Error(
        response.status === 409
          ? '内容已更新，请复制草稿后重新打开编辑。'
          : '操作失败，请检查权限后重试。'
      );
    }
    editing = false;
    open = false;
    panel?.dispatchEvent(
      new CustomEvent('comment-next-managed', { bubbles: true, composed: true })
    );
  } catch (cause) {
    error =
      cause instanceof Error && cause.message
        ? cause.message
        : '操作失败，请重试。';
  } finally {
    busy = false;
    busyAction = undefined;
  }
}
</script>

<svelte:window onkeydown={handleStampPanelKeydown} />

{#if canShowPanel && open}
  <div
    bind:this={panel}
    class="comment-next-manage"
    class:comment-next-manage-editing={editing}
    role="region"
    aria-label={resource === 'comments' ? '评论管理' : '回复管理'}
  >
    {#if editing}
      <div class="comment-next-manage-editor-card">
        <div class="comment-next-manage-editor-canvas">
          <CommentNextEditor
            bind:this={editor}
            readOnly={busy}
            aiMentionEnabled={false}
            enableSpoiler={spoilerEnabled}
            placeholder="编辑评论内容…"
            onSpoilerStateChange={(active) => (spoilerActive = active)}
            onSpoilerFeedback={(message) => (error = message)}
            onChange={(html) =>
              (content = sanitizeCommentSubmitHtml(
                html,
                settings()?.emote?.allowedHosts
              ))}
          />
        </div>
        <div class="comment-next-manage-editor-bar">
          <span class="comment-next-manage-editor-hint">
            <CommentNextIcon name="pencil" size={13} />
            编辑{resource === 'comments' ? '评论' : '回复'}
          </span>
          <div class="comment-next-manage-editor-actions">
            {#if spoilerEnabled}
              <button
                class="comment-next-manage-btn"
                class:comment-next-manage-btn-accent={spoilerActive}
                type="button"
                disabled={busy}
                aria-pressed={spoilerActive}
                title={spoilerActive ? '取消剧透标记' : '将选中内容设为防剧透'}
                onpointerdown={(event) => event.preventDefault()}
                onclick={() => {
                  error = '';
                  const result = editor?.toggleSpoiler();
                  if (result && !result.changed && result.message) {
                    error = result.message;
                  }
                }}
              >
                <CommentNextIcon name="eyeOff" size={13} />
                <span>防剧透</span>
              </button>
            {/if}
            <button
              class="comment-next-manage-btn"
              type="button"
              disabled={busy}
              onclick={() => {
                editing = false;
                error = '';
              }}
            >
              取消
            </button>
            <button
              class="comment-next-manage-btn comment-next-manage-btn-primary"
              type="button"
              disabled={busy || !content.trim() || content === baseline}
              onclick={() => run('save')}
            >
              {#if busyAction === 'save'}
                <span class="comment-next-manage-spin">
                  <CommentNextIcon name="loader" size={13} />
                </span>
              {:else}
                <CommentNextIcon name="check" size={13} />
              {/if}
              <span>保存</span>
            </button>
          </div>
        </div>
      </div>
    {:else}
      <div class="comment-next-manage-bar">
        <div class="comment-next-manage-group">
          {#if allowed()}
            <button
              class="comment-next-manage-btn"
              type="button"
              disabled={busy}
              onclick={() => run('edit')}
            >
              <span class:comment-next-manage-spin={busyAction === 'edit'}>
                <CommentNextIcon name={busyAction === 'edit' ? 'loader' : 'pencil'} size={13} />
              </span>
              <span>编辑</span>
            </button>
            <button
              class="comment-next-manage-btn"
              class:comment-next-manage-btn-accent={entry.approved === false}
              type="button"
              disabled={busy}
              onclick={() => run('approval')}
            >
              <span class:comment-next-manage-spin={busyAction === 'approval'}>
                <CommentNextIcon
                  name={busyAction === 'approval' ? 'loader' : entry.approved === false ? 'check' : 'x'}
                  size={13}
                />
              </span>
              <span>{entry.approved === false ? '通过审核' : '撤销审核'}</span>
            </button>
            <button
              class="comment-next-manage-btn"
              type="button"
              disabled={busy}
              onclick={() => run('hidden')}
            >
              <span class:comment-next-manage-spin={busyAction === 'hidden'}>
                <CommentNextIcon
                  name={busyAction === 'hidden' ? 'loader' : entry.private ? 'unlock' : 'lock'}
                  size={13}
                />
              </span>
              <span>{entry.private ? '设为公开' : '设为私密'}</span>
            </button>
            {#if resource === 'comments'}
              <button
                class="comment-next-manage-btn"
                class:comment-next-manage-btn-accent={entry.top}
                type="button"
                disabled={busy}
                onclick={() => run('pin')}
              >
                <span class:comment-next-manage-spin={busyAction === 'pin'}>
                  <CommentNextIcon name={busyAction === 'pin' ? 'loader' : 'pin'} size={13} />
                </span>
                <span>{entry.top ? '取消置顶' : '置顶'}</span>
              </button>
            {/if}
          {/if}
          {#if canModerate()}
            <button
              class="comment-next-manage-btn"
              class:comment-next-manage-btn-stamp={Boolean(currentStamp) || stamping}
              type="button"
              disabled={busy}
              aria-expanded={stamping}
              onclick={() => {
                stamping = !stamping;
                error = '';
              }}
            >
              <span class:comment-next-manage-spin={busyAction === 'stamp'}>
                <CommentNextIcon name={busyAction === 'stamp' ? 'loader' : 'stamp'} size={13} />
              </span>
              <span>{currentStamp ? `印章 · ${currentStamp}` : '翻牌印章'}</span>
            </button>
          {/if}
        </div>
        {#if allowed()}
          <button
            class="comment-next-manage-btn comment-next-manage-btn-danger"
            type="button"
            disabled={busy}
            onclick={() => run('delete')}
          >
            <span class:comment-next-manage-spin={busyAction === 'delete'}>
              <CommentNextIcon name={busyAction === 'delete' ? 'loader' : 'trash'} size={13} />
            </span>
            <span>删除</span>
          </button>
        {/if}
      </div>

      {#if canModerate() && stamping}
        <div
          class="comment-next-manage-stamp-panel"
          role="group"
          aria-label="选择博主翻牌印章"
        >
          <div class="comment-next-manage-stamp-head">
            <span class="comment-next-manage-stamp-title">
              <CommentNextIcon name="stamp" size={13} />
              <span>{currentStamp ? `当前印章：${currentStamp}` : '选择一枚翻牌印章'}</span>
            </span>
            <div class="comment-next-manage-stamp-tools">
              <button
                class="comment-next-manage-stamp-sound"
                type="button"
                aria-pressed={soundEnabled}
                aria-label={soundEnabled ? '关闭盖章音效' : '开启盖章音效'}
                title={soundEnabled ? '盖章音效已开启' : '盖章音效已关闭'}
                onclick={toggleStampSound}
              >
                <CommentNextIcon name={soundEnabled ? 'volume2' : 'volumeX'} size={13} />
                <span>{soundEnabled ? '音效开' : '静音'}</span>
              </button>
              {#if currentStamp}
                <button
                  class="comment-next-manage-btn comment-next-manage-btn-danger"
                  type="button"
                  disabled={busy}
                  onclick={() => applyStamp('')}
                >
                  {#if busyStampLabel === '__clear__'}
                    <span class="comment-next-manage-spin">
                      <CommentNextIcon name="loader" size={12} />
                    </span>
                  {/if}
                  <span>撤回印章</span>
                </button>
              {/if}
            </div>
          </div>

          <div class="comment-next-manage-stamp-grid">
            {#each stampOptions as option (option.label)}
              {@const selected = currentStamp === option.label}
              {@const showOptionImage = Boolean(option.image && !failedStampImages[option.image])}
              <button
                class="comment-next-manage-stamp-option"
                class:comment-next-manage-stamp-option-selected={selected}
                type="button"
                disabled={busy}
                aria-pressed={selected}
                onclick={() => applyStamp(option.label)}
              >
                {#if showOptionImage && option.image}
                  <img
                    class="comment-next-manage-stamp-thumb"
                    src={option.image}
                    alt={option.label}
                    loading="lazy"
                    decoding="async"
                    referrerpolicy="no-referrer"
                    onerror={() => handleStampImageError(option.image!)}
                  />
                {/if}
                <span class="comment-next-manage-stamp-label">{option.label}</span>
                {#if busyStampLabel === option.label}
                  <span class="comment-next-manage-spin">
                    <CommentNextIcon name="loader" size={12} />
                  </span>
                {:else if selected}
                  <CommentNextIcon name="check" size={12} />
                {/if}
              </button>
            {/each}
          </div>
        </div>
      {/if}
    {/if}

    {#if error}
      <p class="comment-next-manage-error" role="alert">
        <CommentNextIcon name="circleAlert" size={14} />
        <span>{error}</span>
      </p>
    {/if}
  </div>
{/if}

<style>
  .comment-next-manage {
    margin-block-start: 0.4375rem;
    box-sizing: border-box;
    max-width: 100%;
    min-width: 0;
  }

  .comment-next-manage-bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.375rem;
    padding: 0.3125rem 0.4375rem;
    border: 1px solid var(--comment-next-border-subtle-color, #e3e9f0);
    border-radius: 0.625rem;
    background: color-mix(
      in srgb,
      var(--comment-next-bg-color, #ffffff) 96%,
      var(--comment-next-text-color, #172033)
    );
  }

  .comment-next-manage-group {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.25rem;
    min-width: 0;
  }

  .comment-next-manage-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.3125rem;
    min-height: 1.75rem;
    padding: 0 0.5625rem;
    border: 1px solid transparent;
    border-radius: 0.4375rem;
    background: transparent;
    color: var(--comment-next-muted-color, #5c6677);
    font: inherit;
    font-size: 0.75rem;
    font-weight: 600;
    line-height: 1.2;
    white-space: nowrap;
    cursor: pointer;
    user-select: none;
    transition: background-color 140ms ease, border-color 140ms ease, color 140ms ease, transform 120ms ease;
  }

  .comment-next-manage-btn:hover:not(:disabled) {
    background: var(--comment-next-control-hover-bg-color, #eef2f4);
    color: var(--comment-next-text-color, #172033);
  }

  .comment-next-manage-btn:active:not(:disabled) {
    transform: scale(0.975);
  }

  .comment-next-manage-btn:focus-visible {
    outline: 2px solid var(--comment-next-focus-border-color, var(--comment-next-primary-color, #2563eb));
    outline-offset: 1px;
  }

  .comment-next-manage-btn:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  .comment-next-manage-btn-accent {
    color: var(--comment-next-primary-color, #2563eb);
  }

  .comment-next-manage-btn-accent:hover:not(:disabled) {
    background: color-mix(in srgb, var(--comment-next-primary-color, #2563eb) 10%, transparent);
    color: var(--comment-next-primary-color, #2563eb);
  }

  .comment-next-manage-btn-stamp {
    color: var(--comment-next-stamp-color, #b8322c);
  }

  .comment-next-manage-btn-stamp:hover:not(:disabled) {
    background: var(--comment-next-stamp-bg-color, rgb(184 50 44 / 0.08));
    color: var(--comment-next-stamp-color, #b8322c);
  }

  .comment-next-manage-stamp-panel {
    margin-block-start: 0.375rem;
    padding: 0.5625rem 0.625rem;
    border: 1px solid var(--comment-next-border-subtle-color, #e3e9f0);
    border-radius: 0.625rem;
    background: var(--comment-next-bg-color, #ffffff);
  }

  .comment-next-manage-stamp-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.375rem;
    margin-block-end: 0.5rem;
  }

  .comment-next-manage-stamp-title {
    display: inline-flex;
    align-items: center;
    gap: 0.3125rem;
    color: var(--comment-next-muted-color, #5c6677);
    font-size: 0.75rem;
    font-weight: 600;
  }

  .comment-next-manage-stamp-tools {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.25rem;
  }

  .comment-next-manage-stamp-sound {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
    min-height: 1.625rem;
    padding: 0 0.4375rem;
    border: 1px solid var(--comment-next-border-subtle-color, #e3e9f0);
    border-radius: 0.375rem;
    background: transparent;
    color: var(--comment-next-muted-color, #5c6677);
    font: inherit;
    font-size: 0.7rem;
    font-weight: 600;
    cursor: pointer;
    transition: background-color 140ms ease, color 140ms ease, border-color 140ms ease;
  }

  .comment-next-manage-stamp-sound:hover {
    background: var(--comment-next-control-hover-bg-color, #eef2f4);
    color: var(--comment-next-text-color, #172033);
  }

  .comment-next-manage-stamp-sound:focus-visible,
  .comment-next-manage-stamp-option:focus-visible {
    outline: 2px solid var(--comment-next-focus-border-color, var(--comment-next-primary-color, #2563eb));
    outline-offset: 1px;
  }

  .comment-next-manage-stamp-grid {
    display: flex;
    flex-wrap: wrap;
    gap: 0.375rem;
  }

  .comment-next-manage-stamp-option {
    display: inline-flex;
    align-items: center;
    gap: 0.3125rem;
    max-width: 100%;
    min-height: 1.875rem;
    padding: 0.1875rem 0.5625rem;
    border: 1px solid var(--comment-next-border-subtle-color, #e3e9f0);
    border-radius: 0.4375rem;
    background: transparent;
    color: var(--comment-next-text-color, #172033);
    font: inherit;
    font-size: 0.75rem;
    font-weight: 620;
    cursor: pointer;
    transition: border-color 140ms ease, background-color 140ms ease, color 140ms ease;
  }

  .comment-next-manage-stamp-option:hover:not(:disabled) {
    border-color: var(--comment-next-stamp-border-color, rgb(184 50 44 / 0.54));
    background: var(--comment-next-stamp-bg-color, rgb(184 50 44 / 0.06));
    color: var(--comment-next-stamp-color, #b8322c);
  }

  .comment-next-manage-stamp-option-selected {
    border-color: var(--comment-next-stamp-border-color, rgb(184 50 44 / 0.65));
    background: var(--comment-next-stamp-bg-color, rgb(184 50 44 / 0.08));
    color: var(--comment-next-stamp-color, #b8322c);
  }

  .comment-next-manage-stamp-option:disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }

  .comment-next-manage-stamp-thumb {
    display: block;
    width: auto;
    max-width: 2.5rem;
    height: 1.125rem;
    object-fit: contain;
  }

  .comment-next-manage-stamp-label {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .comment-next-manage-btn-danger {
    color: color-mix(in srgb, var(--comment-next-danger-color, #dc2626) 82%, var(--comment-next-muted-color, #5c6677));
  }

  .comment-next-manage-btn-danger:hover:not(:disabled) {
    background: color-mix(in srgb, var(--comment-next-danger-color, #dc2626) 10%, transparent);
    color: var(--comment-next-danger-color, #dc2626);
  }

  .comment-next-manage-btn-primary {
    border-color: transparent;
    background: var(--comment-next-primary-color, #2563eb);
    color: #ffffff;
  }

  .comment-next-manage-btn-primary:hover:not(:disabled) {
    background: var(--comment-next-primary-hover-color, #1d4ed8);
    color: #ffffff;
  }

  .comment-next-manage-editor-card {
    overflow: hidden;
    border: 1px solid var(--comment-next-border-color, #d5dde7);
    border-radius: 0.75rem;
    background: var(--comment-next-bg-color, #ffffff);
    box-shadow: 0 2px 10px -4px rgb(15 23 42 / 0.08);
    transition: border-color 160ms ease, box-shadow 160ms ease;
  }

  .comment-next-manage-editor-card:focus-within {
    border-color: var(--comment-next-focus-border-color, var(--comment-next-primary-color, #2563eb));
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--comment-next-primary-color, #2563eb) 10%, transparent);
  }

  .comment-next-manage-editor-canvas {
    --comment-next-composer-default-height: 4.75rem;
    --comment-next-composer-gutter: 0.75rem;
    --comment-next-composer-writing-inset: 0.75rem;
  }

  .comment-next-manage-editor-bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    padding: 0.375rem 0.625rem;
    border-block-start: 1px solid var(--comment-next-border-subtle-color, #e3e9f0);
    background: color-mix(
      in srgb,
      var(--comment-next-bg-color, #ffffff) 96%,
      var(--comment-next-text-color, #172033)
    );
  }

  .comment-next-manage-editor-hint {
    display: inline-flex;
    align-items: center;
    gap: 0.3125rem;
    color: var(--comment-next-muted-color, #667085);
    font-size: 0.75rem;
    font-weight: 560;
  }

  .comment-next-manage-editor-actions {
    display: inline-flex;
    align-items: center;
    gap: 0.375rem;
    margin-inline-start: auto;
  }

  .comment-next-manage-error {
    display: flex;
    align-items: center;
    gap: 0.375rem;
    margin: 0.375rem 0 0;
    padding: 0.4375rem 0.625rem;
    border: 1px solid color-mix(in srgb, var(--comment-next-danger-color, #dc2626) 24%, transparent);
    border-radius: 0.5rem;
    background: var(--comment-next-danger-bg-color, #fef2f2);
    color: var(--comment-next-danger-color, #dc2626);
    font-size: 0.75rem;
    line-height: 1.4;
  }

  .comment-next-manage-spin {
    display: inline-flex;
    animation: comment-next-manage-rotate 900ms linear infinite;
  }

  @keyframes comment-next-manage-rotate {
    to {
      transform: rotate(360deg);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .comment-next-manage-btn,
    .comment-next-manage-editor-card,
    .comment-next-manage-stamp-sound,
    .comment-next-manage-stamp-option {
      transition: none;
    }

    .comment-next-manage-spin {
      animation: none;
    }
  }
</style>
