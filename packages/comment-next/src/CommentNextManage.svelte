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
import {
  useCommentManager,
  useWidgetSettings,
} from './services/widget-context';
import type { CommentNextComment } from './types/comment';
import { sanitizeCommentSubmitHtml } from './utils/html';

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
const settings = useWidgetSettings();
// biome-ignore lint/style/useConst: Svelte assigns this through bind:this.
let panel = $state<HTMLDivElement>();
// biome-ignore lint/style/useConst: Svelte assigns this through bind:this.
let editor = $state<CommentNextEditor>();
let busy = $state(false);
let busyAction = $state<
  'edit' | 'save' | 'approval' | 'hidden' | 'pin' | 'delete' | undefined
>();
let editing = $state(false);
let error = $state('');
let content = $state('');
let baseline = $state('');
let version = 0;
let raw = '';
const path = $derived(`${resource}/${encodeURIComponent(entry.id)}`);

$effect(() => {
  if (!open) {
    editing = false;
    error = '';
  }
});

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

{#if allowed() && open}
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
            placeholder="编辑评论内容…"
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
        </div>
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
      </div>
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
    .comment-next-manage-editor-card {
      transition: none;
    }

    .comment-next-manage-spin {
      animation: none;
    }
  }
</style>
