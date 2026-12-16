<script lang="ts">
import type { Snippet } from 'svelte';
import { onMount, tick } from 'svelte';
import CommentNextAiPanel from './CommentNextAiPanel.svelte';
import CommentNextEmotePanel from './CommentNextEmotePanel.svelte';
import CommentNextEmotePreview from './CommentNextEmotePreview.svelte';
import CommentNextIcon from './CommentNextIcon.svelte';
import CommentNextMentionOption from './CommentNextMentionOption.svelte';
import CommentNextTooltip from './CommentNextTooltip.svelte';
import type { CommentNextAiMode } from './services/ai';
import { useWidgetSettings } from './services/widget-context';
import type { CommentNextEmoteItem, CommentNextEmotePack } from './types/emote';
import { COMMENT_NEXT_MODAL_OPEN_EVENT } from './utils/overlays';
import { anchoredPanelStyle, openTopLayer } from './utils/top-layer';

type CommentNextComposerVariant = 'comment' | 'reply';
type CommentNextEmotePreviewState = {
  item: CommentNextEmoteItem;
  packName: string;
  style: string;
};

const {
  commandMenuOpen = false,
  loggedIn = false,
  allowAnonymous = true,
  enablePrivate = true,
  privateComment = false,
  enableTimeCapsule = false,
  timeCapsule = false,
  notificationConfigurable = false,
  allowNotification = true,
  onNotificationChange = () => {},
  submitting = false,
  submitDisabled = false,
  submitReady = false,
  submitLabel = '发布评论',
  loginLabel = '登录后评论',
  aiLabel = 'AI 评论',
  aiAssistantName = '评论助手',
  aiAssistantMentionName = '',
  aiAssistantAvatar = '',
  aiMode = 'generate',
  aiLoading = false,
  variant = 'comment',
  compact = false,
  showAi = true,
  showMention = false,
  aiHasContent = false,
  aiHasSubject = false,
  aiHasReplyTarget = false,
  showInsertTools = true,
  showSubmitArea = true,
  enableSpoiler = true,
  spoilerActive = false,
  drawingEnabled = false,
  imageUploadEnabled = false,
  imageUploading = false,
  imageAccept = 'image/*',
  emotePacks = [],
  emotePageSize,
  identity,
  onToggleCommandMenu = () => {},
  onCloseCommandMenu = () => {},
  onCommandModeSelect = () => {},
  onMentionAssistant = () => {},
  onEmoteSelect = () => {},
  onImageUpload = () => {},
  onOpenDrawing = () => {},
  onToggleSpoiler = () => {},
  onLogin = () => {},
  onPrivateChange = () => {},
  onTimeCapsuleChange = () => {},
}: {
  commandMenuOpen?: boolean;
  loggedIn?: boolean;
  allowAnonymous?: boolean;
  enablePrivate?: boolean;
  privateComment?: boolean;
  enableTimeCapsule?: boolean;
  timeCapsule?: boolean;
  notificationConfigurable?: boolean;
  allowNotification?: boolean;
  onNotificationChange?: (value: boolean) => void;
  submitting?: boolean;
  submitDisabled?: boolean;
  submitReady?: boolean;
  submitLabel?: string;
  loginLabel?: string;
  aiLabel?: string;
  aiAssistantName?: string;
  aiAssistantMentionName?: string;
  aiAssistantAvatar?: string;
  aiMode?: CommentNextAiMode;
  aiLoading?: boolean;
  variant?: CommentNextComposerVariant;
  compact?: boolean;
  showAi?: boolean;
  showMention?: boolean;
  aiHasContent?: boolean;
  aiHasSubject?: boolean;
  aiHasReplyTarget?: boolean;
  showInsertTools?: boolean;
  showSubmitArea?: boolean;
  enableSpoiler?: boolean;
  spoilerActive?: boolean;
  drawingEnabled?: boolean;
  imageUploadEnabled?: boolean;
  imageUploading?: boolean;
  imageAccept?: string;
  emotePacks?: CommentNextEmotePack[];
  emotePageSize?: number;
  identity?: Snippet;
  onToggleCommandMenu?: () => void;
  onCloseCommandMenu?: () => void;
  onCommandModeSelect?: (mode: CommentNextAiMode, tags: string[]) => void;
  onMentionAssistant?: () => void;
  onEmoteSelect?: (item: CommentNextEmoteItem) => void;
  onImageUpload?: (file: File) => Promise<void> | void;
  onOpenDrawing?: () => void;
  onToggleSpoiler?: () => void;
  onLogin?: () => void;
  onPrivateChange?: (checked: boolean) => void;
  onTimeCapsuleChange?: (checked: boolean) => void;
} = $props();

const settings = useWidgetSettings();
const footerId = $props.id();
const NARROW_COMPOSER_WIDTH_PX = 576;
const ULTRA_NARROW_COMPOSER_WIDTH_PX = 316;

const insertTools = [
  { key: 'smile', icon: 'smile', title: '表情', trayLabel: '表情' },
  { key: 'image', icon: 'image', title: '图片', trayLabel: '图片' },
  { key: 'drawing', icon: 'brush', title: '手绘涂鸦', trayLabel: '涂鸦' },
  { key: 'spoiler', icon: 'eyeOff', title: '防剧透', trayLabel: '防剧透' },
  { key: 'at', icon: 'at', title: '@ 提及', trayLabel: '@' },
];

// biome-ignore lint/style/useConst: Svelte assigns this through bind:this.
let footerElement = $state<HTMLDivElement | undefined>();
// biome-ignore lint/style/useConst: Svelte assigns this through bind:this.
let aiButtonElement = $state<HTMLButtonElement | undefined>();
// biome-ignore lint/style/useConst: Svelte assigns this through bind:this.
let moreButtonElement = $state<HTMLButtonElement | undefined>();
// biome-ignore lint/style/useConst: Svelte assigns this through bind:this.
let moreTrayElement = $state<HTMLDivElement | undefined>();
// biome-ignore lint/style/useConst: Svelte assigns this through bind:this.
let imageInputElement = $state<HTMLInputElement | undefined>();
let composerWidth = $state(0);
let moreTrayOpen = $state(false);
let lastMoreTriggerPointer = false;
let emotePanelOpen = $state(false);
let mentionPanelOpen = $state(false);
let mentionPanelStyle = $state('');
let selectedEmoteId = $state('');
let emotePanelStyle = $state('');
// biome-ignore lint/style/useConst: Updated by the preview callback in the template.
let emotePreview = $state<CommentNextEmotePreviewState | undefined>();
let aiPanelStyle = $state('');
let aiPanelHeight = $state(340);

const narrowToolbar = $derived(
  composerWidth > 0 && composerWidth <= NARROW_COMPOSER_WIDTH_PX
);
const ultraNarrowToolbar = $derived(
  composerWidth > 0 && composerWidth <= ULTRA_NARROW_COMPOSER_WIDTH_PX
);
const hasEmotePacks = $derived(emotePacks.some((pack) => pack.items.length));
const visibleInsertTools = $derived(
  insertTools.filter((tool) => {
    if (tool.key === 'smile') {
      return (
        settings()?.editor?.enableEmoji !== false &&
        showInsertTools &&
        hasEmotePacks
      );
    }

    if (tool.key === 'at') {
      return showMention;
    }

    if (tool.key === 'image') {
      return showInsertTools && (imageUploadEnabled || imageUploading);
    }

    if (tool.key === 'drawing') {
      return showInsertTools && drawingEnabled;
    }

    if (tool.key === 'spoiler') {
      return showInsertTools && enableSpoiler;
    }

    return true;
  })
);
const primaryInsertTools = $derived(
  narrowToolbar
    ? visibleInsertTools.filter((tool) =>
        ultraNarrowToolbar
          ? tool.key === 'smile'
          : tool.key === 'smile' || tool.key === 'image'
      )
    : visibleInsertTools
);
const secondaryInsertTools = $derived(
  narrowToolbar
    ? visibleInsertTools.filter((tool) =>
        ultraNarrowToolbar
          ? tool.key !== 'smile'
          : tool.key !== 'smile' && tool.key !== 'image'
      )
    : []
);
const canToggleTimeCapsule = $derived(
  enableTimeCapsule && variant === 'comment' && (loggedIn || allowAnonymous)
);
const canTogglePrivate = $derived(
  enablePrivate && (loggedIn || allowAnonymous)
);
const hasPublishingOptions = $derived(
  showSubmitArea &&
    Boolean(
      notificationConfigurable || canToggleTimeCapsule || canTogglePrivate
    )
);
const hasSecondaryTools = $derived(
  narrowToolbar &&
    (secondaryInsertTools.length > 0 || showAi || hasPublishingOptions)
);
const hasActiveSecondaryState = $derived(
  Boolean(
    privateComment ||
      timeCapsule ||
      spoilerActive ||
      (notificationConfigurable && !allowNotification)
  )
);
const showActiveStateBar = $derived(
  narrowToolbar &&
    !moreTrayOpen &&
    Boolean(
      privateComment ||
        (notificationConfigurable && !allowNotification) ||
        spoilerActive
    )
);
const hasVisibleInsertTools = $derived(visibleInsertTools.length > 0);
const hasTools = $derived(
  hasVisibleInsertTools || showAi || (narrowToolbar && hasPublishingOptions)
);
onMount(() => {
  const updateWidth = (width: number) => {
    const normalized = Number.isFinite(width) && width > 0 ? width : 0;
    if (normalized !== composerWidth) {
      composerWidth = normalized;
    }
  };

  const handleViewportChange = () => {
    if (emotePanelOpen) {
      void updateEmotePanelPosition();
    }

    if (commandMenuOpen) {
      void updateAiPanelPosition();
    }
    if (mentionPanelOpen) void updateMentionPickerPosition();
  };

  const handlePointerDown = (event: PointerEvent) => {
    const path = event.composedPath();

    if (footerElement && path.includes(footerElement)) {
      return;
    }

    moreTrayOpen = false;
    mentionPanelOpen = false;
    if (emotePanelOpen) {
      emotePanelOpen = false;
    }
    if (
      commandMenuOpen &&
      !path.some(
        (node) =>
          node instanceof Element &&
          node.classList.contains('comment-next-ai-panel-layer')
      )
    ) {
      onCloseCommandMenu();
    }
  };

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      const hadMoreTray = moreTrayOpen;
      moreTrayOpen = false;
      emotePanelOpen = false;
      mentionPanelOpen = false;
      onCloseCommandMenu();
      if (hadMoreTray) {
        moreButtonElement?.focus({ preventScroll: true });
      }
    }
  };
  const handleModalOpen = () => {
    moreTrayOpen = false;
    emotePanelOpen = false;
    mentionPanelOpen = false;
    onCloseCommandMenu();
  };

  const composer = footerElement?.closest('form') ?? footerElement;
  if (composer) {
    updateWidth(composer.getBoundingClientRect().width);
  }
  const observer =
    composer && typeof ResizeObserver === 'function'
      ? new ResizeObserver((entries) => {
          const entry = entries[0];
          const width =
            entry?.contentRect?.width || composer.getBoundingClientRect().width;
          updateWidth(width);
          handleViewportChange();
        })
      : undefined;
  if (composer) observer?.observe(composer);
  document.addEventListener('pointerdown', handlePointerDown, true);
  document.addEventListener('keydown', handleKeyDown);
  window.addEventListener(COMMENT_NEXT_MODAL_OPEN_EVENT, handleModalOpen);
  window.addEventListener('resize', handleViewportChange);
  window.addEventListener('scroll', handleViewportChange, true);

  return () => {
    observer?.disconnect();
    document.removeEventListener('pointerdown', handlePointerDown, true);
    document.removeEventListener('keydown', handleKeyDown);
    window.removeEventListener(COMMENT_NEXT_MODAL_OPEN_EVENT, handleModalOpen);
    window.removeEventListener('resize', handleViewportChange);
    window.removeEventListener('scroll', handleViewportChange, true);
  };
});

$effect(() => {
  if (!narrowToolbar || !hasSecondaryTools) {
    moreTrayOpen = false;
  }
});

$effect(() => {
  if (!hasEmotePacks) {
    emotePanelOpen = false;
  }

  if (emotePanelOpen) {
    void updateEmotePanelPosition();
    return;
  }

  emotePanelStyle = '';
});

$effect(() => {
  if (commandMenuOpen) {
    void updateAiPanelPosition(aiPanelHeight);
    return;
  }

  aiPanelStyle = '';
});

async function handleToggleMoreTray(event: MouseEvent) {
  const openedByPointer = lastMoreTriggerPointer || event.detail > 0;
  lastMoreTriggerPointer = false;
  if (!hasSecondaryTools) return;
  emotePanelOpen = false;
  mentionPanelOpen = false;
  if (commandMenuOpen) {
    onCloseCommandMenu();
  }
  const nextOpen = !moreTrayOpen;
  moreTrayOpen = nextOpen;
  if (nextOpen && !openedByPointer) {
    await tick();
    if (!moreTrayOpen || !moreTrayElement) return;
    const firstFocusable = moreTrayElement.querySelector<HTMLElement>(
      'button:not(:disabled), input:not(:disabled)'
    );
    firstFocusable?.focus({ preventScroll: true });
  }
}

function handleQuickActionClick() {
  moreTrayOpen = false;
  emotePanelOpen = false;
  mentionPanelOpen = false;
  aiPanelHeight = 340;
  void updateAiPanelPosition();
  onToggleCommandMenu();
}

function handleInsertToolClick(key: string) {
  if (commandMenuOpen) {
    onCloseCommandMenu();
  }

  if (key === 'at') {
    moreTrayOpen = false;
    emotePanelOpen = false;
    mentionPanelOpen = !mentionPanelOpen;
    if (mentionPanelOpen) void updateMentionPickerPosition();
    return;
  }

  mentionPanelOpen = false;

  if (key === 'smile') {
    if (!hasEmotePacks) {
      return;
    }

    moreTrayOpen = false;
    emotePanelOpen = !emotePanelOpen;

    return;
  }

  if (key === 'image') {
    if (!imageUploadEnabled || imageUploading) {
      return;
    }

    moreTrayOpen = false;
    emotePanelOpen = false;
    imageInputElement?.click();
    return;
  }

  if (key === 'drawing') {
    if (!drawingEnabled || imageUploading) {
      return;
    }

    moreTrayOpen = false;
    emotePanelOpen = false;
    onOpenDrawing();
    return;
  }

  if (key === 'spoiler') {
    moreTrayOpen = false;
    emotePanelOpen = false;
    onToggleSpoiler();
  }
}

function handleEmoteSelect(item: CommentNextEmoteItem) {
  selectedEmoteId = item.id;
  onEmoteSelect(item);
  emotePanelOpen = false;
}

function handleCommandModeSelect(mode: CommentNextAiMode, tags: string[]) {
  onCloseCommandMenu();
  onCommandModeSelect(mode, tags);
}

function handleImageFileChange(event: Event) {
  const input = event.currentTarget as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';

  if (file) {
    void onImageUpload(file);
  }
}

function isInsertToolDisabled(key: string): boolean {
  if (submitting || aiLoading) {
    return true;
  }

  if (key === 'smile') {
    return !hasEmotePacks;
  }

  if (key === 'image') {
    return !imageUploadEnabled || imageUploading;
  }

  if (key === 'drawing') {
    return !drawingEnabled || imageUploading;
  }

  return false;
}

async function updateEmotePanelPosition() {
  if (typeof window === 'undefined' || !footerElement) {
    return;
  }

  await tick();

  const footer = footerElement;

  if (!footer?.isConnected) {
    return;
  }

  const trigger = footer.querySelector<HTMLButtonElement>(
    '[data-comment-next-tool="smile"]'
  );

  if (!trigger) {
    return;
  }

  const rect = trigger.getBoundingClientRect();
  const viewportPadding = 16;
  const gap = 8;
  const preferredPanelHeight = 360;
  const minimumUsefulPanelHeight = 280;
  const panelWidth = Math.min(480, window.innerWidth - viewportPadding * 2);
  const availableAbove = rect.top - viewportPadding - gap;
  const availableBelow =
    window.innerHeight - rect.bottom - viewportPadding - gap;
  const shouldPreferAbove = variant === 'reply' || compact || !showSubmitArea;
  const openBelow =
    !shouldPreferAbove &&
    availableAbove < minimumUsefulPanelHeight &&
    availableBelow > availableAbove;
  const availableAboveHeight = shouldPreferAbove
    ? Math.max(minimumUsefulPanelHeight, availableAbove)
    : availableAbove;
  const availableHeight = Math.max(
    180,
    openBelow ? availableBelow : availableAboveHeight
  );
  const panelHeight = Math.min(
    preferredPanelHeight,
    window.innerHeight - viewportPadding * 2,
    availableHeight
  );
  const maxLeft = window.innerWidth - panelWidth - viewportPadding;
  const left = Math.min(Math.max(viewportPadding, rect.left), maxLeft);
  const anchorTop = openBelow
    ? rect.bottom + gap
    : rect.top - gap - panelHeight;
  const top = Math.min(
    anchorTop,
    window.innerHeight - panelHeight - viewportPadding
  );

  emotePanelStyle = [
    `--comment-next-emote-fixed-left:${Math.max(viewportPadding, left)}px`,
    `--comment-next-emote-fixed-top:${Math.max(viewportPadding, top)}px`,
    `--comment-next-emote-fixed-width:${panelWidth}px`,
    `--comment-next-emote-fixed-height:${panelHeight}px`,
    `--comment-next-emote-fixed-max-height:${panelHeight}px`,
  ].join(';');
}

async function updateMentionPickerPosition() {
  await tick();
  const anchor =
    footerElement?.querySelector('[data-comment-next-tool="at"]') ??
    moreButtonElement ??
    footerElement;
  if (!anchor) return;
  mentionPanelStyle = anchoredPanelStyle(
    anchor.getBoundingClientRect(),
    344,
    84
  );
}

async function updateAiPanelPosition(height = aiPanelHeight) {
  if (typeof window === 'undefined') {
    return;
  }

  await tick();

  const trigger =
    (aiButtonElement?.isConnected ? aiButtonElement : undefined) ??
    (moreButtonElement?.isConnected ? moreButtonElement : undefined) ??
    footerElement;

  if (!trigger?.isConnected) {
    return;
  }

  const rect = trigger.getBoundingClientRect();
  const viewportPadding = 16;
  const gap = 8;
  const panelWidth = Math.min(400, window.innerWidth - viewportPadding * 2);
  const availableAbove = rect.top - viewportPadding - gap;
  const availableBelow =
    window.innerHeight - rect.bottom - viewportPadding - gap;
  const openBelow = availableBelow >= 280 || availableBelow >= availableAbove;
  const maxHeight = Math.max(220, openBelow ? availableBelow : availableAbove);
  const panelHeight = Math.min(height, maxHeight);
  const maxLeft = window.innerWidth - panelWidth - viewportPadding;
  const left = Math.min(Math.max(viewportPadding, rect.left), maxLeft);
  const top = openBelow ? rect.bottom + gap : rect.top - gap - panelHeight;

  aiPanelStyle = [
    `--comment-next-ai-panel-left:${Math.max(viewportPadding, left)}px`,
    `--comment-next-ai-panel-top:${Math.max(viewportPadding, top)}px`,
    `--comment-next-ai-panel-bottom:auto`,
    `--comment-next-ai-panel-max-height:${maxHeight}px`,
  ].join(';');
}
</script>

{#snippet publishingOptionControls(inTray: boolean)}
  {#if notificationConfigurable}
    <CommentNextTooltip
      text={allowNotification ? '有新回复时发送通知（点击关闭）' : '已关闭回复通知（点击开启）'}
      align="end"
      disabled={inTray}
    >
      <label
        class="comment-next-notification-option"
        class:comment-next-tray-option={inTray}
      >
        <input
          class="comment-next-notification-input"
          type="checkbox"
          name="allowNotification"
          aria-label="接收回复通知"
          checked={allowNotification}
          disabled={submitting}
          onchange={(event) => onNotificationChange(event.currentTarget.checked)}
        />
        <span
          class="comment-next-notification-chip"
          class:comment-next-tray-chip={inTray}
        >
          <CommentNextIcon name={allowNotification ? 'bell' : 'bellOff'} size={15} />
          <span class="comment-next-notification-label">
            {inTray ? (allowNotification ? '回复通知' : '已关通知') : '通知'}
          </span>
        </span>
      </label>
    </CommentNextTooltip>
  {/if}
  {#if canToggleTimeCapsule}
    <CommentNextTooltip
      text="设定未来时间自动开启，开启前仅本人（登录）和管理员可见"
      align="end"
      disabled={inTray}
    >
      <label
        class="comment-next-capsule-option"
        class:comment-next-tray-option={inTray}
      >
        <input
          class="comment-next-capsule-input"
          type="checkbox"
          name="timeCapsule"
          aria-label="时光胶囊"
          checked={timeCapsule}
          disabled={submitting}
          onchange={(event) => onTimeCapsuleChange(event.currentTarget.checked)}
        />
        <span
          class="comment-next-capsule-chip"
          class:comment-next-tray-chip={inTray}
        >
          <CommentNextIcon name="clock" size={15} />
          <span class="comment-next-capsule-label">
            {inTray ? '时光胶囊' : '胶囊'}
          </span>
        </span>
      </label>
    </CommentNextTooltip>
  {/if}
  {#if canTogglePrivate}
    <CommentNextTooltip
      text={variant === 'reply' ? '私密回复对管理员和已登录的当事人可见' : loggedIn ? '仅自己和管理员可见' : '仅管理员可见'}
      align="end"
      disabled={inTray}
    >
      <label
        class="comment-next-private-option"
        class:comment-next-tray-option={inTray}
      >
        <input
          class="comment-next-private-input"
          type="checkbox"
          name="hidden"
          aria-label="私密评论"
          checked={privateComment}
          disabled={submitting}
          onchange={(event) => onPrivateChange(event.currentTarget.checked)}
        />
        <span
          class="comment-next-private-chip"
          class:comment-next-tray-chip={inTray}
        >
          <CommentNextIcon name={privateComment ? 'lock' : 'unlock'} size={15} />
          <span class="comment-next-private-label">
            {inTray ? (variant === 'reply' ? '私密回复' : '私密评论') : '私密'}
          </span>
        </span>
      </label>
    </CommentNextTooltip>
  {/if}
{/snippet}

{#if identity || hasTools || showSubmitArea}
  <div
    bind:this={footerElement}
    class="comment-next-footer-shell"
    class:comment-next-footer-shell-narrow={narrowToolbar}
  >
    {#if imageUploadEnabled || imageUploading}
      <input
        bind:this={imageInputElement}
        type="file"
        accept={imageAccept}
        hidden
        disabled={submitting || aiLoading}
        onchange={handleImageFileChange}
      />
    {/if}

    {#if emotePanelOpen && hasEmotePacks}
      <CommentNextEmotePanel
        panelStyle={emotePanelStyle}
        packs={emotePacks}
        pageSize={emotePageSize}
        selectedItemId={selectedEmoteId}
        onSelect={handleEmoteSelect}
        onPreviewChange={(entry) => (emotePreview = entry)}
      />
    {/if}

    {#if emotePreview}
      <CommentNextEmotePreview
        item={emotePreview.item}
        packName={emotePreview.packName}
        style={emotePreview.style}
      />
    {/if}

    {#if mentionPanelOpen && showMention}
      <div use:openTopLayer class="comment-next-mention-picker" style={mentionPanelStyle} role="listbox" aria-label="AI 助手候选">
        <CommentNextMentionOption
          mentionName={aiAssistantMentionName || `@${aiAssistantName}`}
          avatar={aiAssistantAvatar}
          onSelect={() => {
            mentionPanelOpen = false;
            onMentionAssistant();
          }}
        />
      </div>
    {/if}

    {#if showAi && commandMenuOpen}
      <CommentNextAiPanel
        activeMode={aiMode}
        loading={aiLoading}
        {variant}
        assistantName={aiAssistantName}
        panelStyle={aiPanelStyle}
        hasContent={aiHasContent}
        hasSubject={aiHasSubject}
        hasReplyTarget={aiHasReplyTarget}
        onHeightChange={(height) => (aiPanelHeight = height)}
        onGenerate={handleCommandModeSelect}
        onClose={() => {
          onCloseCommandMenu();
          (aiButtonElement?.isConnected ? aiButtonElement : moreButtonElement)?.focus({
            preventScroll: true,
          });
        }}
      />
    {/if}

    {#if showActiveStateBar}
      <div class="comment-next-active-states" role="status" aria-live="polite">
        {#if privateComment}
          <button
            class="comment-next-active-state-chip comment-next-active-state-chip-private"
            type="button"
            disabled={submitting}
            aria-label={variant === 'reply' ? '取消私密回复' : '取消私密评论'}
            onclick={() => onPrivateChange(false)}
          >
            <CommentNextIcon name="lock" size={12} />
            <span>{variant === 'reply' ? '私密回复' : '私密评论'}</span>
            <CommentNextIcon name="x" size={12} />
          </button>
        {/if}
        {#if notificationConfigurable && !allowNotification}
          <button
            class="comment-next-active-state-chip"
            type="button"
            disabled={submitting}
            aria-label="恢复接收回复通知"
            onclick={() => onNotificationChange(true)}
          >
            <CommentNextIcon name="bellOff" size={12} />
            <span>已关通知</span>
            <CommentNextIcon name="x" size={12} />
          </button>
        {/if}
        {#if spoilerActive}
          <button
            class="comment-next-active-state-chip"
            type="button"
            disabled={submitting || aiLoading}
            aria-label="取消防剧透标记"
            onpointerdown={(event) => event.preventDefault()}
            onclick={onToggleSpoiler}
          >
            <CommentNextIcon name="eyeOff" size={12} />
            <span>防剧透</span>
            <CommentNextIcon name="x" size={12} />
          </button>
        {/if}
      </div>
    {/if}

    {#if narrowToolbar && moreTrayOpen && hasSecondaryTools}
      <div
        bind:this={moreTrayElement}
        id={`${footerId}-more-tray`}
        class="comment-next-more-tray"
        role="region"
        aria-label="更多写作与发布工具"
      >
        {#if secondaryInsertTools.length > 0 || showAi}
          <div class="comment-next-more-tray-group" role="group" aria-label="扩展工具">
            {#each secondaryInsertTools as tool (tool.key)}
              <button
                class:comment-next-tray-tool-active={(tool.key === 'image' && imageUploading) || (tool.key === 'spoiler' && spoilerActive)}
                class="comment-next-tray-tool"
                type="button"
                data-comment-next-tool={tool.key}
                aria-label={tool.key === 'at' ? `@${aiAssistantName}，邀请助手回复` : tool.key === 'spoiler' ? (spoilerActive ? '取消剧透标记' : '设为防剧透') : tool.title}
                aria-pressed={tool.key === 'spoiler' ? spoilerActive : undefined}
                aria-expanded={tool.key === 'at' ? mentionPanelOpen : undefined}
                aria-haspopup={tool.key === 'at' ? 'listbox' : undefined}
                aria-busy={tool.key === 'image' && imageUploading ? true : undefined}
                disabled={isInsertToolDisabled(tool.key)}
                onpointerdown={(event) => {
                  if (tool.key === 'at' || tool.key === 'spoiler') {
                    event.preventDefault();
                  }
                }}
                onclick={() => handleInsertToolClick(tool.key)}
              >
                <CommentNextIcon name={tool.key === 'image' && imageUploading ? 'loader' : tool.icon} size={15} />
                <span>{tool.key === 'at' ? `@${aiAssistantName}` : tool.trayLabel}</span>
              </button>
            {/each}

            {#if showAi}
              <button
                bind:this={aiButtonElement}
                class:comment-next-tray-tool-active={commandMenuOpen}
                class="comment-next-tray-tool comment-next-tray-tool-ai"
                type="button"
                aria-label={aiLabel}
                aria-haspopup="dialog"
                aria-expanded={commandMenuOpen}
                disabled={submitting || aiLoading}
                onclick={handleQuickActionClick}
              >
                <CommentNextIcon name="sparkle" size={15} />
                <span>{aiLabel}</span>
              </button>
            {/if}
          </div>
        {/if}

        {#if hasPublishingOptions}
          <div class="comment-next-more-tray-group comment-next-more-tray-options" role="group" aria-label="发布选项">
            {@render publishingOptionControls(true)}
          </div>
        {/if}
      </div>
    {/if}

    <div
      class="comment-next-footer comment-next-composer-action-row"
      class:comment-next-footer-narrow={narrowToolbar}
    >
      {#if identity || hasTools}
        <div class="comment-next-footer-left">
          {#if identity}
            <div class="comment-next-footer-identity">{@render identity()}</div>
          {/if}
          {#if hasTools}
            <div class="comment-next-footer-tools">
              {#if primaryInsertTools.length > 0 || hasSecondaryTools}
                <div class="comment-next-insert-tools-region">
                  <div class="comment-next-insert-tools" role="group" aria-label="插入工具栏">
                    {#each primaryInsertTools as tool (tool.key)}
                      <CommentNextTooltip
                        text={tool.key === 'spoiler' ? (spoilerActive ? '取消剧透标记 (Ctrl/⌘+Shift+S)' : '将选中内容设为防剧透 (Ctrl/⌘+Shift+S)') : tool.title}
                        disabled={narrowToolbar || (tool.key === 'at' && mentionPanelOpen)}
                      >
                        <button
                          class:comment-next-tool-button-active={(tool.key === 'smile' && emotePanelOpen) || (tool.key === 'image' && imageUploading) || (tool.key === 'spoiler' && spoilerActive)}
                          class="comment-next-tool-button"
                          type="button"
                          data-comment-next-tool={tool.key}
                          aria-label={tool.key === 'at' ? `@${aiAssistantName}，邀请助手回复` : tool.key === 'spoiler' ? (spoilerActive ? '取消剧透标记' : '设为防剧透') : tool.title}
                          aria-pressed={tool.key === 'spoiler' ? spoilerActive : undefined}
                          aria-expanded={tool.key === 'smile' ? emotePanelOpen : tool.key === 'at' ? mentionPanelOpen : undefined}
                          aria-haspopup={tool.key === 'at' ? 'listbox' : undefined}
                          aria-busy={tool.key === 'image' && imageUploading ? true : undefined}
                          disabled={isInsertToolDisabled(tool.key)}
                          onpointerdown={(event) => {
                            if (tool.key === 'at' || tool.key === 'spoiler') {
                              event.preventDefault();
                            }
                          }}
                          onclick={() => handleInsertToolClick(tool.key)}
                        >
                          <CommentNextIcon name={tool.key === 'image' && imageUploading ? 'loader' : tool.icon} size={17} />
                        </button>
                      </CommentNextTooltip>
                    {/each}

                    {#if hasSecondaryTools}
                      <button
                        bind:this={moreButtonElement}
                        class="comment-next-tool-button comment-next-more-tools-button"
                        class:comment-next-tool-button-active={moreTrayOpen}
                        class:comment-next-more-tools-has-active={hasActiveSecondaryState && !moreTrayOpen}
                        type="button"
                        data-comment-next-tool="more"
                        aria-label={moreTrayOpen ? '收起更多工具' : '更多工具'}
                        aria-expanded={moreTrayOpen}
                        aria-controls={`${footerId}-more-tray`}
                        disabled={submitting || aiLoading}
                        onpointerdown={(event) => {
                          lastMoreTriggerPointer = true;
                          event.preventDefault();
                        }}
                        onclick={handleToggleMoreTray}
                      >
                        <span class="comment-next-more-tools-icon" class:comment-next-more-tools-icon-open={moreTrayOpen}>
                          <CommentNextIcon name="plus" size={17} />
                        </span>
                      </button>
                    {/if}
                  </div>
                </div>
              {/if}

              {#if showAi && !narrowToolbar}
                <div class="comment-next-quick-actions">
                  <button
                    bind:this={aiButtonElement}
                    class:comment-next-quick-button-active={commandMenuOpen}
                    class="comment-next-quick-button"
                    type="button"
                    aria-label={aiLabel}
                    title={aiLabel}
                    aria-haspopup="dialog"
                    aria-expanded={commandMenuOpen}
                    disabled={submitting || aiLoading}
                    onclick={handleQuickActionClick}
                  >
                    <CommentNextIcon name="sparkle" size={16} />
                    <span>{aiLabel}</span>
                  </button>
                </div>
              {/if}
            </div>
          {/if}
        </div>
      {/if}

      {#if showSubmitArea}
        <div class="comment-next-submit-area">
          {#if !narrowToolbar}
            {@render publishingOptionControls(false)}
          {/if}

          <button
            class="comment-next-submit-button"
            class:comment-next-submit-button-ready={submitReady || (!loggedIn && !allowAnonymous)}
            type={!loggedIn && !allowAnonymous ? 'button' : 'submit'}
            title={!loggedIn && !allowAnonymous ? loginLabel : `${submitLabel} (Ctrl/⌘ + Enter)`}
            disabled={submitting || submitDisabled}
            aria-busy={submitting || submitDisabled || undefined}
            onclick={!loggedIn && !allowAnonymous ? onLogin : undefined}
          >
            <span>{!loggedIn && !allowAnonymous ? loginLabel : submitLabel}</span>
            <span class="comment-next-submit-icon" class:comment-next-loading-icon={submitting || submitDisabled}>
              <CommentNextIcon
                name={submitting || submitDisabled ? 'loader' : !loggedIn && !allowAnonymous ? 'login' : 'send'}
                size={14}
              />
            </span>
          </button>
        </div>
      {/if}
    </div>
  </div>
{/if}

<style>
  .comment-next-footer-shell {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  .comment-next-active-states {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.375rem;
    padding: 0 0.625rem 0.5rem;
  }

  .comment-next-active-state-chip {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
    min-height: 1.625rem;
    padding: 0 0.5rem;
    border: 1px solid var(--comment-next-border-subtle-color, #dfe5ec);
    border-radius: 9999px;
    background: var(--comment-next-pill-bg-color, #f3f5f8);
    color: var(--comment-next-text-color, #172033);
    font: inherit;
    font-size: 0.75rem;
    font-weight: 560;
    cursor: pointer;
    transition: background-color 140ms ease, border-color 140ms ease;
  }

  .comment-next-active-state-chip-private {
    border-color: color-mix(in srgb, var(--comment-next-composer-accent) 30%, transparent);
    background: color-mix(in srgb, var(--comment-next-composer-tint) 65%, transparent);
    color: var(--comment-next-composer-action-ink);
  }

  .comment-next-active-state-chip:focus-visible {
    outline: 2px solid var(--comment-next-composer-accent);
    outline-offset: 1px;
  }

  .comment-next-more-tray {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    padding: 0.5625rem 0.625rem;
    border-block-start: 1px solid color-mix(in srgb, var(--comment-next-composer-rule) 82%, transparent);
    background: color-mix(
      in srgb,
      var(--comment-next-composer-rail-bg) 72%,
      var(--comment-next-composer-background)
    );
  }

  .comment-next-more-tray-group {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.375rem;
  }

  .comment-next-more-tray-options {
    padding-block-start: 0.375rem;
    border-block-start: 1px dashed color-mix(in srgb, var(--comment-next-composer-rule) 78%, transparent);
  }

  .comment-next-tray-tool {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.3125rem;
    min-height: 2.25rem;
    padding: 0 0.6875rem;
    border: 1px solid var(--comment-next-border-subtle-color, #e3e9f0);
    border-radius: 0.5625rem;
    background: var(--comment-next-composer-background);
    color: var(--comment-next-text-color, #172033);
    font: inherit;
    font-size: 0.8125rem;
    font-weight: 560;
    line-height: 1;
    cursor: pointer;
    user-select: none;
    transition: background-color 140ms ease, border-color 140ms ease, color 140ms ease;
  }

  .comment-next-tray-tool:hover:not(:disabled) {
    background: var(--comment-next-control-hover-bg-color, #eef2f4);
  }

  .comment-next-tray-tool:disabled {
    opacity: 0.52;
    cursor: not-allowed;
  }

  .comment-next-tray-tool-ai :global(.comment-next-icon) {
    color: var(--comment-next-composer-accent);
  }

  .comment-next-tray-tool-active {
    border-color: color-mix(in srgb, var(--comment-next-composer-accent) 34%, transparent);
    background: color-mix(in srgb, var(--comment-next-composer-tint) 70%, transparent);
    color: var(--comment-next-composer-action-ink);
  }

  .comment-next-tray-tool:focus-visible {
    outline: 2px solid var(--comment-next-composer-accent);
    outline-offset: 2px;
  }

  .comment-next-tray-chip {
    min-height: 2.25rem;
    padding: 0 0.6875rem;
    border: 1px solid var(--comment-next-border-subtle-color, #e3e9f0);
    border-radius: 0.5625rem;
    background: var(--comment-next-composer-background);
  }

  .comment-next-notification-input:checked + .comment-next-tray-chip,
  .comment-next-capsule-input:checked + .comment-next-tray-chip,
  .comment-next-private-input:checked + .comment-next-tray-chip {
    border-color: color-mix(in srgb, var(--comment-next-composer-accent) 34%, transparent);
    background: color-mix(in srgb, var(--comment-next-composer-tint) 68%, transparent);
  }

  .comment-next-more-tools-button {
    position: relative;
  }

  .comment-next-more-tools-icon {
    display: inline-flex;
    transition: transform 160ms ease;
  }

  .comment-next-more-tools-icon-open {
    transform: rotate(45deg);
  }

  .comment-next-more-tools-has-active::after {
    content: '';
    position: absolute;
    top: 0.375rem;
    right: 0.375rem;
    width: 0.375rem;
    height: 0.375rem;
    border-radius: 9999px;
    background: var(--comment-next-composer-accent);
  }

  .comment-next-footer {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.3125rem 0.625rem;
    box-sizing: border-box;
    min-width: 0;
  }

  .comment-next-footer-narrow {
    flex-wrap: nowrap;
    gap: 0.25rem;
  }

  .comment-next-footer-narrow .comment-next-footer-left,
  .comment-next-footer-narrow .comment-next-footer-tools,
  .comment-next-footer-narrow .comment-next-submit-area {
    flex-wrap: nowrap;
    gap: 0.125rem;
  }

  .comment-next-footer-narrow .comment-next-submit-button {
    padding-inline: 0.75rem;
    white-space: nowrap;
  }

  .comment-next-footer-narrow .comment-next-submit-icon {
    display: none;
  }

  .comment-next-footer-left,
  .comment-next-footer-identity,
  .comment-next-footer-tools,
  .comment-next-quick-actions,
  .comment-next-insert-tools,
  .comment-next-submit-area {
    display: flex;
    align-items: center;
    min-width: 0;
  }

  .comment-next-footer-left,
  .comment-next-footer-tools,
  .comment-next-submit-area {
    flex-wrap: wrap;
    max-width: 100%;
  }

  .comment-next-footer-left,
  .comment-next-footer-tools {
    gap: 0.25rem 0.25rem;
  }

  .comment-next-footer-identity {
    position: relative;
  }

  .comment-next-footer-identity:has(+ .comment-next-footer-tools)::after {
    content: '';
    display: block;
    width: 1px;
    height: 1rem;
    margin-inline: 0.25rem 0.125rem;
    background: var(--comment-next-composer-rule);
  }

  .comment-next-submit-area {
    justify-content: flex-end;
    gap: 0.375rem;
    margin-inline-start: auto;
  }

  .comment-next-insert-tools-region,
  .comment-next-quick-actions {
    position: relative;
    min-width: 0;
  }

  .comment-next-mention-picker {
    --at-apply: fixed z-[2147482991] box-border rounded-[0.875rem] border border-solid [border-color:var(--comment-next-menu-border-color,#d5dde7)] bg-[var(--comment-next-menu-bg-color,#ffffff)] p-2 shadow-[0_12px_36px_rgb(15_23_42_/_0.14)];
    inset: auto;
    margin: 0;
  }

  .comment-next-tool-button,
  .comment-next-quick-button,
  .comment-next-notification-chip,
  .comment-next-capsule-chip,
  .comment-next-private-chip,
  .comment-next-submit-button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    box-sizing: border-box;
    min-height: var(--comment-next-composer-control-height);
    gap: 0.375rem;
    padding: 0 0.5625rem;
    border: 1px solid transparent;
    border-radius: var(--comment-next-composer-control-radius);
    background: transparent;
    color: var(--comment-next-muted-color, #667085);
    font: inherit;
    font-size: 0.8125rem;
    font-weight: 560;
    line-height: 1.2;
    cursor: pointer;
    user-select: none;
    transition: background-color 140ms ease, border-color 140ms ease, color 140ms ease, box-shadow 140ms ease, opacity 140ms ease, transform 120ms ease;
  }

  .comment-next-tool-button {
    min-width: var(--comment-next-composer-tool-width, var(--comment-next-composer-control-height));
    padding-inline: 0;
  }

  .comment-next-tool-button:active:not(:disabled),
  .comment-next-quick-button:active:not(:disabled),
  .comment-next-notification-input:not(:disabled) + .comment-next-notification-chip:active,
  .comment-next-capsule-input:not(:disabled) + .comment-next-capsule-chip:active,
  .comment-next-private-input:not(:disabled) + .comment-next-private-chip:active,
  .comment-next-submit-button:active:not(:disabled) {
    transform: scale(0.975);
  }

  .comment-next-tool-button:where(:hover:not(:disabled)),
  .comment-next-notification-input:where(:not(:disabled)) + .comment-next-notification-chip:where(:hover),
  .comment-next-capsule-input:where(:not(:disabled)) + .comment-next-capsule-chip:where(:hover),
  .comment-next-private-input:where(:not(:disabled)) + .comment-next-private-chip:where(:hover) {
    background: var(--comment-next-control-hover-bg-color, #eef2f4);
    color: var(--comment-next-text-color, #172033);
    opacity: 1;
  }

  .comment-next-quick-button {
    min-width: 0;
    max-width: 10rem;
    color: var(--comment-next-muted-color, #667085);
  }

  .comment-next-quick-button :global(.comment-next-icon) {
    color: var(--comment-next-composer-accent);
    opacity: 0.85;
    transition: opacity 140ms ease;
  }

  .comment-next-quick-button:where(:hover:not(:disabled)) {
    background: var(--comment-next-control-hover-bg-color, #eef2f4);
    color: var(--comment-next-text-color, #172033);
  }

  .comment-next-quick-button:where(:hover:not(:disabled)) :global(.comment-next-icon) {
    opacity: 1;
  }

  .comment-next-quick-button span {
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  .comment-next-quick-button-active,
  .comment-next-tool-button-active {
    border-color: color-mix(in srgb, var(--comment-next-composer-accent) 18%, transparent);
    background: color-mix(in srgb, var(--comment-next-composer-tint) 68%, transparent);
    color: var(--comment-next-composer-action-ink);
  }

  .comment-next-notification-input:not(:checked) + .comment-next-notification-chip,
  .comment-next-capsule-input:not(:checked) + .comment-next-capsule-chip,
  .comment-next-private-input:not(:checked) + .comment-next-private-chip {
    opacity: 0.72;
  }

  .comment-next-notification-input:checked + .comment-next-notification-chip,
  .comment-next-capsule-input:checked + .comment-next-capsule-chip,
  .comment-next-private-input:checked + .comment-next-private-chip {
    color: var(--comment-next-text-color, #172033);
  }

  .comment-next-notification-input:checked + .comment-next-notification-chip :global(.comment-next-icon),
  .comment-next-capsule-input:checked + .comment-next-capsule-chip :global(.comment-next-icon),
  .comment-next-private-input:checked + .comment-next-private-chip :global(.comment-next-icon) {
    color: var(--comment-next-composer-accent);
  }

  .comment-next-notification-input,
  .comment-next-capsule-input,
  .comment-next-private-input {
    --at-apply: sr-only;
  }

  .comment-next-notification-option,
  .comment-next-capsule-option,
  .comment-next-private-option {
    display: inline-flex;
  }

  .comment-next-notification-chip,
  .comment-next-capsule-chip,
  .comment-next-private-chip {
    white-space: nowrap;
  }

  .comment-next-submit-button {
    flex: none;
    gap: 0.4375rem;
    max-width: 100%;
    padding-inline: 0.875rem;
    border-color: color-mix(in srgb, var(--comment-next-composer-rule) 95%, transparent);
    background: color-mix(in srgb, var(--comment-next-composer-background) 85%, var(--comment-next-composer-tint));
    color: var(--comment-next-muted-color, #667085);
    font-weight: 600;
  }

  .comment-next-submit-icon {
    display: inline-flex;
    flex: none;
  }

  .comment-next-submit-button:hover:not(:disabled) {
    border-color: color-mix(in srgb, var(--comment-next-composer-accent) 22%, transparent);
    background: var(--comment-next-composer-tint);
    color: var(--comment-next-composer-action-ink);
  }

  .comment-next-submit-button.comment-next-submit-button-ready {
    border-color: transparent;
    background: var(--comment-next-primary-color, var(--comment-next-composer-accent, #2563eb));
    color: var(--comment-next-composer-submit-text, #ffffff);
    box-shadow:
      0 1px 2px color-mix(in srgb, var(--comment-next-primary-color, #2563eb) 28%, transparent),
      inset 0 1px 0 rgb(255 255 255 / 0.16);
  }

  .comment-next-submit-button.comment-next-submit-button-ready:hover:not(:disabled) {
    background: var(--comment-next-primary-hover-color, color-mix(in srgb, var(--comment-next-primary-color, #2563eb) 88%, #000));
    box-shadow:
      0 4px 12px -2px color-mix(in srgb, var(--comment-next-primary-color, #2563eb) 36%, transparent),
      inset 0 1px 0 rgb(255 255 255 / 0.18);
  }

  .comment-next-submit-button:active:not(:disabled) {
    background: var(--comment-next-composer-submit-bg);
    color: var(--comment-next-composer-submit-text, var(--comment-next-composer-on-accent, #fff));
  }

  @supports (color: light-dark(white, black)) {
    .comment-next-submit-button {
      background: light-dark(
        var(--comment-next-style-light-accent, color-mix(in srgb, var(--comment-next-composer-background) 85%, var(--comment-next-composer-tint))),
        var(--comment-next-style-dark-accent, color-mix(in srgb, var(--comment-next-composer-background) 85%, var(--comment-next-composer-tint)))
      );
      color: light-dark(
        var(--comment-next-style-light-ink, var(--comment-next-muted-color, #667085)),
        var(--comment-next-style-dark-ink, var(--comment-next-muted-color, #94a3b8))
      );
    }

    .comment-next-submit-button:hover:not(:disabled) {
      background: light-dark(
        var(--comment-next-style-light-accent, var(--comment-next-composer-tint)),
        var(--comment-next-style-dark-accent, var(--comment-next-composer-tint))
      );
      color: light-dark(
        var(--comment-next-style-light-ink, var(--comment-next-composer-action-ink)),
        var(--comment-next-style-dark-ink, var(--comment-next-composer-action-ink))
      );
    }

    .comment-next-submit-button.comment-next-submit-button-ready {
      background: light-dark(
        var(--comment-next-style-light-accent, var(--comment-next-primary-color, var(--comment-next-composer-accent, #2563eb))),
        var(--comment-next-style-dark-accent, var(--comment-next-primary-color, var(--comment-next-composer-accent, #2563eb)))
      );
      color: light-dark(
        var(--comment-next-style-light-ink, var(--comment-next-composer-submit-text, #ffffff)),
        var(--comment-next-style-dark-ink, var(--comment-next-composer-submit-text, #ffffff))
      );
    }

    .comment-next-submit-button.comment-next-submit-button-ready:hover:not(:disabled) {
      background: light-dark(
        var(--comment-next-style-light-accent, var(--comment-next-primary-hover-color, #1d4ed8)),
        var(--comment-next-style-dark-accent, var(--comment-next-primary-hover-color, #60a5fa))
      );
    }

    .comment-next-submit-button:active:not(:disabled) {
      background: light-dark(
        var(--comment-next-style-light-accent, var(--comment-next-composer-submit-bg)),
        var(--comment-next-style-dark-accent, var(--comment-next-composer-submit-bg))
      );
      color: light-dark(
        var(--comment-next-style-light-ink, var(--comment-next-composer-submit-text, var(--comment-next-composer-on-accent, #fff))),
        var(--comment-next-style-dark-ink, var(--comment-next-composer-submit-text, var(--comment-next-composer-on-accent, #fff)))
      );
    }
  }

  .comment-next-submit-button:focus-visible,
  .comment-next-quick-button:focus-visible,
  .comment-next-tool-button:focus-visible,
  .comment-next-notification-input:focus-visible + .comment-next-notification-chip,
  .comment-next-capsule-input:focus-visible + .comment-next-capsule-chip,
  .comment-next-private-input:focus-visible + .comment-next-private-chip {
    outline: 2px solid var(--comment-next-composer-accent);
    outline-offset: 2px;
  }

  .comment-next-submit-button:disabled,
  .comment-next-quick-button:disabled,
  .comment-next-tool-button:disabled,
  .comment-next-notification-input:disabled + .comment-next-notification-chip,
  .comment-next-capsule-input:disabled + .comment-next-capsule-chip,
  .comment-next-private-input:disabled + .comment-next-private-chip {
    cursor: not-allowed;
    opacity: 0.55;
  }

  .comment-next-tool-button[aria-busy="true"] :global(.comment-next-icon),
  .comment-next-loading-icon {
    --at-apply: animate-spin;
  }

  .comment-next-footer:not(.comment-next-footer-narrow) input:enabled:not(:checked) + span {
    opacity: 1;
  }

  .comment-next-footer:not(.comment-next-footer-narrow) .comment-next-private-input:checked + .comment-next-private-chip,
  .comment-next-footer:not(.comment-next-footer-narrow) .comment-next-capsule-input:checked + .comment-next-capsule-chip {
    color: var(--comment-next-composer-accent);
    background: var(--comment-next-composer-tint);
    border-color: color-mix(in srgb, var(--comment-next-composer-accent) 22%, transparent);
  }

  .comment-next-footer:not(.comment-next-footer-narrow) .comment-next-quick-actions {
    max-width: clamp(4.75rem, 100cqi - 37rem, 10rem);
  }

  @container comment-next-composer (min-width: 45rem) {
    .comment-next-insert-tools-region + .comment-next-quick-actions::before {
      content: '';
      height: 1rem;
      width: 1px;
      margin-inline: 0.25rem;
      background: var(--comment-next-composer-rule);
    }

    .comment-next-insert-tools {
      gap: 0.1875rem;
    }
  }

  @container comment-next-composer (width < 45rem) {
    .comment-next-footer:not(.comment-next-footer-narrow) .comment-next-quick-button,
    .comment-next-footer:not(.comment-next-footer-narrow) .comment-next-notification-chip {
      min-width: var(--comment-next-composer-tool-width, 2rem);
      padding-inline: 0;
    }

    .comment-next-footer:not(.comment-next-footer-narrow) .comment-next-quick-button span,
    .comment-next-footer:not(.comment-next-footer-narrow) .comment-next-notification-label {
      display: none;
    }

    .comment-next-footer:not(.comment-next-footer-narrow) .comment-next-submit-area {
      gap: 0.1875rem;
    }
  }

  @container comment-next-composer (max-width: 28rem) {
    .comment-next-quick-button {
      min-width: var(--comment-next-composer-tool-width, var(--comment-next-composer-control-height));
      padding: 0;
    }

    .comment-next-quick-button span {
      display: none;
    }

    .comment-next-footer {
      column-gap: 0.3125rem;
    }
  }

  @container comment-next-composer (max-width: 24rem) {
    .comment-next-footer,
    .comment-next-submit-area {
      column-gap: 0.1875rem;
    }

    .comment-next-footer-left,
    .comment-next-footer-tools {
      column-gap: 0.125rem;
    }

    .comment-next-submit-button {
      padding-inline: 0.625rem;
    }

    .comment-next-notification-chip:not(.comment-next-tray-chip),
    .comment-next-private-chip:not(.comment-next-tray-chip) {
      min-width: var(--comment-next-composer-tool-width);
      padding-inline: 0;
    }

    .comment-next-footer:not(.comment-next-footer-narrow) .comment-next-notification-label,
    .comment-next-footer:not(.comment-next-footer-narrow) .comment-next-private-label,
    .comment-next-submit-icon {
      display: none;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .comment-next-tool-button,
    .comment-next-quick-button,
    .comment-next-notification-chip,
    .comment-next-capsule-chip,
    .comment-next-private-chip,
    .comment-next-submit-button,
    .comment-next-tray-tool,
    .comment-next-active-state-chip,
    .comment-next-more-tools-icon {
      transition: none;
    }

    .comment-next-tool-button[aria-busy="true"] :global(.comment-next-icon),
    .comment-next-loading-icon {
      animation: none;
    }
  }
</style>
