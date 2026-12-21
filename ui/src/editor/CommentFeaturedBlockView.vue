<script lang="ts" setup>
import '@xhhao/comment-next';
import '@xhhao/comment-next/comment-next.css';
import { type NodeViewProps, NodeViewWrapper } from '@halo-dev/richtext-editor';
import { computed } from 'vue';
import CommentRankingColorFields from './CommentRankingColorFields.vue';
import {
  type CommentFeaturedBlockAttrs,
  type CommentFeaturedMode,
  DEFAULT_COMMENT_FEATURED_ATTRS,
  normalizeFeaturedColor,
  normalizeFeaturedLimit,
  normalizeFeaturedMode,
  normalizeFeaturedTarget,
} from './comment-featured-config';

const props = defineProps<NodeViewProps>();

const modeOptions: Array<{ value: CommentFeaturedMode; label: string }> = [
  { value: 'wall', label: '邮戳便签' },
  { value: 'showcase', label: '来信卡叠' },
  { value: 'editorial', label: '书刊边注' },
];

const targetOptions = [
  { value: 'all', label: '评论和回复' },
  { value: 'comment', label: '仅主评论' },
  { value: 'reply', label: '仅回复' },
];

const attrs = computed<CommentFeaturedBlockAttrs>(() => {
  const value = props.node.attrs;
  return {
    mode: normalizeFeaturedMode(value.mode),
    limit: normalizeFeaturedLimit(value.limit),
    target: normalizeFeaturedTarget(value.target),
    title: String(value.title || DEFAULT_COMMENT_FEATURED_ATTRS.title),
    subtitle: String(value.subtitle ?? DEFAULT_COMMENT_FEATURED_ATTRS.subtitle),
    moreUrl: String(value.moreUrl ?? ''),
    moreText: String(value.moreText || DEFAULT_COMMENT_FEATURED_ATTRS.moreText),
    actionUrl: String(value.actionUrl ?? ''),
    actionText: String(
      value.actionText || DEFAULT_COMMENT_FEATURED_ATTRS.actionText
    ),
    autoplay: value.autoplay !== false,
    showHeader: value.showHeader !== false,
    showPagination: value.showPagination !== false,
    accentColor: normalizeFeaturedColor(
      value.accentColor,
      DEFAULT_COMMENT_FEATURED_ATTRS.accentColor
    ),
    surfaceColor: normalizeFeaturedColor(value.surfaceColor, ''),
    textColor: normalizeFeaturedColor(value.textColor, ''),
  };
});

function setMode(mode: CommentFeaturedMode) {
  props.updateAttributes({ mode });
}

function updateText(
  key:
    | 'title'
    | 'subtitle'
    | 'moreUrl'
    | 'moreText'
    | 'actionUrl'
    | 'actionText',
  event: Event
) {
  const value = (event.target as HTMLInputElement).value.trim();
  const requiredKeys = ['title', 'moreText', 'actionText'];
  props.updateAttributes({
    [key]: requiredKeys.includes(key)
      ? value || DEFAULT_COMMENT_FEATURED_ATTRS[key]
      : value,
  });
}

function updateTarget(event: Event) {
  props.updateAttributes({
    target: normalizeFeaturedTarget((event.target as HTMLSelectElement).value),
  });
}

function updateLimit(event: Event) {
  props.updateAttributes({
    limit: normalizeFeaturedLimit((event.target as HTMLInputElement).value),
  });
}

function updateToggle(
  key: 'showHeader' | 'showPagination' | 'autoplay',
  event: Event
) {
  props.updateAttributes({
    [key]: (event.target as HTMLInputElement).checked,
  });
}
</script>

<template>
  <node-view-wrapper
    as="div"
    data-comment-next-ui
    :class="['comment-featured-block', { 'comment-featured-block--selected': selected }]"
    contenteditable="false"
  >
    <div class="comment-featured-block__bar" @mousedown.stop>
      <span class="comment-featured-block__label">精选评论 · 页面组件</span>
      <div class="comment-featured-block__modes" role="tablist" aria-label="切换精选评论布局">
        <button
          v-for="option in modeOptions"
          :key="option.value"
          type="button"
          role="tab"
          :aria-selected="attrs.mode === option.value"
          :class="[
            'comment-featured-block__mode-btn',
            { 'comment-featured-block__mode-btn--active': attrs.mode === option.value },
          ]"
          @click="setMode(option.value)"
        >
          {{ option.label }}
        </button>
      </div>
    </div>

    <div class="comment-featured-block__preview">
      <comment-featured
        :mode="attrs.mode"
        :limit="attrs.limit"
        :target="attrs.target"
        :heading="attrs.title"
        :subtitle="attrs.subtitle"
        :more-url="attrs.moreUrl"
        :more-text="attrs.moreText"
        :action-url="attrs.actionUrl"
        :action-text="attrs.actionText"
        :autoplay="String(attrs.autoplay)"
        :show-header="String(attrs.showHeader)"
        :show-pagination="String(attrs.showPagination)"
        :accent-color="attrs.accentColor"
        :surface-color="attrs.surfaceColor"
        :text-color="attrs.textColor"
      ></comment-featured>
    </div>

    <details class="comment-featured-block__settings" @mousedown.stop>
      <summary>显示与配色</summary>
      <div class="comment-featured-block__fields">
        <label class="comment-featured-block__field">
          <span>展示条数</span>
          <input :value="attrs.limit" type="number" min="1" max="50" @change="updateLimit" />
        </label>
        <label class="comment-featured-block__field">
          <span>展示范围</span>
          <select :value="attrs.target" @change="updateTarget">
            <option v-for="option in targetOptions" :key="option.value" :value="option.value">
              {{ option.label }}
            </option>
          </select>
        </label>
        <label class="comment-featured-block__field comment-featured-block__field--wide">
          <span>标题</span>
          <input :value="attrs.title" type="text" maxlength="40" @change="updateText('title', $event)" />
        </label>
        <label class="comment-featured-block__field comment-featured-block__field--wide">
          <span>副标题</span>
          <input :value="attrs.subtitle" type="text" maxlength="100" @change="updateText('subtitle', $event)" />
        </label>
        <label v-if="attrs.mode === 'showcase'" class="comment-featured-block__field">
          <span>更多精选页地址</span>
          <input :value="attrs.moreUrl" type="text" placeholder="可选，例如 /featured" @change="updateText('moreUrl', $event)" />
        </label>
        <label v-if="attrs.mode === 'showcase'" class="comment-featured-block__field">
          <span>更多按钮文案</span>
          <input :value="attrs.moreText" type="text" maxlength="24" @change="updateText('moreText', $event)" />
        </label>
        <label class="comment-featured-block__field">
          <span>互动引导地址</span>
          <input :value="attrs.actionUrl" type="text" placeholder="可选，例如 /guestbook" @change="updateText('actionUrl', $event)" />
        </label>
        <label class="comment-featured-block__field">
          <span>引导按钮文案</span>
          <input :value="attrs.actionText" type="text" maxlength="24" @change="updateText('actionText', $event)" />
        </label>
        <label class="comment-featured-block__toggle">
          <input :checked="attrs.showHeader" type="checkbox" @change="updateToggle('showHeader', $event)" />
          <span>显示标题和副标题</span>
        </label>
        <label v-if="attrs.mode !== 'showcase'" class="comment-featured-block__toggle">
          <input :checked="attrs.showPagination" type="checkbox" @change="updateToggle('showPagination', $event)" />
          <span>超出条数时显示分页</span>
        </label>
        <label v-else class="comment-featured-block__toggle">
          <input :checked="attrs.autoplay" type="checkbox" @change="updateToggle('autoplay', $event)" />
          <span>自动翻阅来信</span>
        </label>
      </div>

      <CommentRankingColorFields :colors="attrs" @change="updateAttributes" />
    </details>
  </node-view-wrapper>
</template>

<style scoped>
@layer halo-plugins.PluginCommentNext {
  .comment-featured-block {
    margin: 0.75rem 0;
    overflow: hidden;
    border: 1px solid var(--ui-color-border);
    border-radius: var(--ui-radius-xl);
    background: var(--ui-color-surface);
  }

  .comment-featured-block--selected {
    border-color: var(--ui-color-border-strong);
    box-shadow: 0 0 0 2px color-mix(in oklab, var(--ui-color-ring) 20%, transparent);
  }

  .comment-featured-block__bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    padding: 0.55rem 0.95rem;
    border-bottom: 1px solid var(--ui-color-border);
    background: var(--ui-color-surface-subtle);
  }

  .comment-featured-block__label {
    color: var(--ui-color-foreground-muted);
    font-size: 0.72rem;
    font-weight: 600;
  }

  .comment-featured-block__modes {
    display: inline-flex;
    align-items: center;
    gap: 0.2rem;
    padding: 0.15rem;
    border-radius: var(--ui-radius-lg);
    background: var(--ui-color-surface-muted);
  }

  .comment-featured-block__mode-btn {
    padding: 0.24rem 0.62rem;
    border: 0;
    border-radius: var(--ui-radius-md);
    background: transparent;
    color: var(--ui-color-foreground-muted);
    font: inherit;
    font-size: 0.72rem;
    font-weight: 600;
    cursor: pointer;
    transition: background-color 140ms ease, color 140ms ease, box-shadow 140ms ease;
  }

  .comment-featured-block__mode-btn:hover {
    color: var(--ui-color-foreground-secondary);
  }

  .comment-featured-block__mode-btn--active {
    background: var(--ui-color-surface);
    color: var(--ui-color-foreground);
    box-shadow: var(--ui-shadow-xs);
  }

  .comment-featured-block__preview {
    padding: 0.65rem;
    background: var(--ui-color-surface-subtle);
  }

  .comment-featured-block__settings {
    padding: 0 1rem;
    border-top: 1px solid var(--ui-color-border);
    background: var(--ui-color-surface-subtle);
    color: var(--ui-color-foreground-secondary);
    font-size: 0.8rem;
  }

  .comment-featured-block__settings summary {
    padding: 0.8rem 0;
    cursor: pointer;
    font-weight: 600;
  }

  .comment-featured-block__fields {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.8rem;
    padding: 0.25rem 0 1rem;
  }

  .comment-featured-block__field {
    display: grid;
    min-width: 0;
    gap: 0.35rem;
  }

  .comment-featured-block__field--wide {
    grid-column: 1 / -1;
  }

  .comment-featured-block__field input,
  .comment-featured-block__field select {
    min-width: 0;
    width: 100%;
    border: 1px solid var(--ui-color-input);
    border-radius: var(--ui-radius-md);
    padding: 0.45rem 0.6rem;
    background: var(--ui-color-surface);
    color: var(--ui-color-foreground);
    font: inherit;
  }

  .comment-featured-block__toggle {
    display: flex;
    grid-column: 1 / -1;
    align-items: center;
    gap: 0.5rem;
  }

  .comment-featured-block__toggle input {
    width: auto;
  }

  input:focus-visible,
  select:focus-visible,
  button:focus-visible,
  summary:focus-visible {
    outline: 2px solid var(--ui-color-ring);
    outline-offset: 2px;
  }
}
</style>
