<script lang="ts">
import { onMount, untrack } from 'svelte';
import CommentNextAchievements from './CommentNextAchievements.svelte';
import CommentNextBaseComposer from './CommentNextBaseComposer.svelte';
import CommentNextBox from './CommentNextBox.svelte';
import CommentNextCommentList from './CommentNextCommentList.svelte';
import CommentNextOnThisDay from './CommentNextOnThisDay.svelte';
import CommentNextReactionBar from './CommentNextReactionBar.svelte';
import CommentNextSnippetTrigger from './CommentNextSnippetTrigger.svelte';
import {
  normalizeCommentNextEmotePacks,
  normalizeLottieDefaults,
} from './emotes/normalize';
import {
  type CommentNextGlobalInfo,
  type CommentNextPluginConfig,
  fetchGlobalInfo,
  fetchPluginConfig,
} from './services/config';
import type { CurrentUser } from './services/current-user';
import { fetchEmotePacks } from './services/emotes';
import {
  ensureInteractionPlusRuntime,
  shouldLoadInteractionPlusRuntime,
} from './services/interaction-plus';
import {
  NARROW_THREAD_BREAKPOINT_PX,
  provideCommentManager,
  provideCommentModerator,
  provideThreadNarrow,
  provideThreadWidth,
  provideWidgetSettings,
} from './services/widget-context';
import {
  type CommentNextStyle,
  resolveCommentStyle,
} from './theme/comment-style';
import type {
  CommentNextCreatedEventDetail,
  CommentNextReplyTarget,
} from './types/composer';
import type {
  CommentNextEmotePack,
  CommentNextRawEmotePacks,
} from './types/emote';
import type { CommentNextSnippetAnchor } from './types/snippet';
import { parseCommentAnchor } from './utils/comment-anchor';
import {
  sanitizeCommentSubmitHtml,
  sanitizeConsoleCommentHtml,
} from './utils/html';
import { ensureLottieRuntimeLoaded } from './utils/lottie-content-adapter';

// biome-ignore lint/style/useConst: Svelte updates replyTarget through bind:replyTarget.
let {
  baseUrl = '',
  group = '',
  kind = '',
  version = 'v1alpha1',
  name = '',
  loggedIn = false,
  allowAnonymous = true,
  showCaptcha = false,
  enablePrivate = false,
  loading = false,
  submitting = false,
  commandMenuOpen = false,
  inlineSuggestion = false,
  selectionTools = false,
  initialContent = '',
  placeholder = '写下你的评论...',
  editorOnly = false,
  allowImages = true,
  showAccountFields = true,
  showFooter = true,
  showSubmitArea = true,
  showComments = true,
  replyTarget = $bindable<CommentNextReplyTarget | undefined>(),
  demoData = false,
  previewStyle,
  pageSize = 20,
  replySize = 10,
  withReplies = true,
  onEditorChange = () => {},
  onCreated = () => {},
}: {
  baseUrl?: string;
  group?: string;
  kind?: string;
  version?: string;
  name?: string;
  loggedIn?: boolean;
  allowAnonymous?: boolean;
  showCaptcha?: boolean;
  enablePrivate?: boolean;
  loading?: boolean;
  submitting?: boolean;
  commandMenuOpen?: boolean;
  inlineSuggestion?: boolean;
  selectionTools?: boolean;
  initialContent?: string;
  placeholder?: string;
  editorOnly?: boolean;
  allowImages?: boolean;
  showAccountFields?: boolean;
  showFooter?: boolean;
  showSubmitArea?: boolean;
  showComments?: boolean;
  replyTarget?: CommentNextReplyTarget;
  demoData?: boolean;
  previewStyle?: CommentNextStyle;
  pageSize?: number;
  replySize?: number;
  withReplies?: boolean;
  onEditorChange?: (html: string) => void;
  onCreated?: (detail: CommentNextCreatedEventDetail) => void;
} = $props();

type CommentNextComposerRef = {
  focus: () => void;
  reset: () => void;
};

let pluginConfig = $state<CommentNextPluginConfig | undefined>();
provideWidgetSettings(() => pluginConfig);
let canManage = $state(false);
provideCommentManager(() => canManage);
let canModerate = $state(false);
provideCommentModerator(() => canModerate);
$effect(() => {
  canManage = false;
  canModerate = false;
  if (demoData || editorOnly || !showComments) return;
  const controller = new AbortController();
  fetch(
    baseUrl.replace(/\/$/, '') +
      '/apis/api.console.halo.run/v1alpha1/users/-/permissions',
    {
      credentials: 'include',
      cache: 'no-store',
      signal: controller.signal,
    }
  )
    .then(async (response) => {
      if (!response.ok) return;
      const { uiPermissions } = await response.json();
      if (!controller.signal.aborted && Array.isArray(uiPermissions)) {
        canManage =
          uiPermissions.includes('*') ||
          uiPermissions.includes('system:comments:manage');
        canModerate =
          uiPermissions.includes('*') ||
          uiPermissions.includes('plugin:comment-next:comments:moderate');
      }
    })
    .catch(() => {});
  return () => controller.abort();
});
let globalInfo = $state<CommentNextGlobalInfo | undefined>();
let currentUser = $state<CurrentUser | undefined>();
let rawEmotePacks = $state<CommentNextRawEmotePacks>({});
// biome-ignore lint/style/useConst: Svelte assigns this through bind:this.
let editorComposerRef = $state<CommentNextComposerRef | undefined>();
let configLoaded = $state(false);
let configFailed = $state(false);
let globalInfoLoaded = $state(false);
let globalInfoFailed = $state(false);
// biome-ignore lint/style/useConst: Svelte assigns the element through bind:this.
let rootElement = $state<HTMLDivElement>();
let threadWidth = $state(0);
const threadNarrow = $derived(
  threadWidth > 0 && threadWidth <= NARROW_THREAD_BREAKPOINT_PX
);
provideThreadNarrow(() => threadNarrow);
provideThreadWidth(() => threadWidth);
let onThisDayVisible = $state(false);
let achievementsVisible = $state(false);
let commentsActivated = $state(false);
// biome-ignore lint/style/useConst: Svelte assigns this through bind:this.
let boxRef = $state<
  | (CommentNextComposerRef & {
      quoteSnippet: (anchor: CommentNextSnippetAnchor) => boolean;
      replyTo: (target: CommentNextReplyTarget) => boolean;
      cancelReply: () => boolean;
    })
  | undefined
>();

const pluginConfigReady = $derived(demoData || configLoaded || configFailed);
const globalInfoReady = $derived(
  demoData || globalInfoLoaded || globalInfoFailed
);
const configReady = $derived(pluginConfigReady && globalInfoReady);
const appearance = $derived(
  resolveCommentStyle(demoData ? previewStyle : pluginConfig?.appearance)
);
const renderComments = $derived(
  showComments && configReady && (demoData || commentsActivated)
);
const basicConfig = $derived(pluginConfig?.basic);
const securityConfig = $derived(pluginConfig?.security);
const aiConfig = $derived(pluginConfig?.ai);
const uploadConfig = $derived(pluginConfig?.upload);
const reactionConfig = $derived(pluginConfig?.reaction);
const reportConfig = $derived(pluginConfig?.report);
const editorConfig = $derived(pluginConfig?.editor);
const badgeConfig = $derived(pluginConfig?.badge);
const emoteConfig = $derived(pluginConfig?.emote);
const avatarConfig = $derived(pluginConfig?.avatar);
const resolvedAllowAnonymous = $derived(
  globalInfo?.allowAnonymousComments ?? allowAnonymous
);
const resolvedShowCaptcha = $derived(
  securityConfig?.captcha?.anonymousCommentCaptcha ?? showCaptcha
);
const resolvedCaptchaType = $derived(
  securityConfig?.captcha?.type ?? 'ALPHANUMERIC'
);
const resolvedEnablePrivate = $derived(
  basicConfig?.enablePrivateComment ?? enablePrivate
);
const resolvedShowCommenterDevice = $derived(
  basicConfig?.showCommenterDevice ?? true
);
const resolvedEnableImageLightbox = $derived(
  basicConfig?.enableImageLightbox ?? true
);
const resolvedLoggedIn = $derived(Boolean(currentUser) || loggedIn);
const readerAccountKey = $derived(currentUser?.name ?? '');
const showOnThisDay = $derived(
  !editorOnly &&
    !demoData &&
    showComments &&
    configReady &&
    !configFailed &&
    resolvedLoggedIn &&
    basicConfig?.enableOnThisDay !== false
);
const showReaderAchievements = $derived(
  !editorOnly &&
    !demoData &&
    showComments &&
    configReady &&
    !configFailed &&
    resolvedLoggedIn &&
    basicConfig?.enableReaderAchievements !== false
);
const hasVisibleReaderDock = $derived(
  (showOnThisDay && onThisDayVisible) ||
    (showReaderAchievements && achievementsVisible)
);

$effect(() => {
  if (!showOnThisDay) {
    onThisDayVisible = false;
  }
});

$effect(() => {
  if (!showReaderAchievements) {
    achievementsVisible = false;
  }
});

$effect(() => {
  const element = rootElement;
  return untrack(() => {
    if (!element || typeof ResizeObserver !== 'function') {
      threadWidth = 0;
      return;
    }

    const updateWidth = (width: number) => {
      const normalized = Number.isFinite(width) && width > 0 ? width : 0;
      if (normalized !== threadWidth) {
        threadWidth = normalized;
      }
    };

    const initialWidth = element.getBoundingClientRect().width;
    if (initialWidth > 0) {
      updateWidth(initialWidth);
    }
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const width =
        entry.contentRect?.width || element.getBoundingClientRect().width;
      updateWidth(width);
    });
    observer.observe(element);

    return () => {
      observer.disconnect();
    };
  });
});
const resolvedPlaceholder = $derived(
  editorConfig?.placeholder?.trim() || placeholder
);
const resolvedLottieDefaultPaused = $derived(
  emoteConfig?.defaultPaused ?? true
);
const resolvedEmotePacks = $derived(
  applyLottiePlaybackDefaults(
    demoData
      ? normalizeCommentNextEmotePacks(undefined)
      : normalizeCommentNextEmotePacks(rawEmotePacks),
    resolvedLottieDefaultPaused
  )
);
const resolvedWithReplies = $derived(basicConfig?.withReplies ?? withReplies);
const resolvedPageSize = $derived(
  resolvePositiveNumber(basicConfig?.size, pageSize)
);
const resolvedReplySize = $derived(
  resolvePositiveNumber(
    resolvedWithReplies
      ? basicConfig?.withReplySize || basicConfig?.replySize
      : basicConfig?.replySize,
    replySize
  )
);

$effect(() => {
  const element = rootElement;
  if (!element || !showComments || demoData || commentsActivated) return;

  const hasCommentLink = () =>
    parseCommentAnchor(location.hash) ||
    location.hash === '#halo-comment' ||
    new URL(location.href).searchParams.has('comment-page');
  const openLinkedComment = () => {
    if (hasCommentLink()) commentsActivated = true;
  };
  if (typeof IntersectionObserver === 'undefined' || hasCommentLink()) {
    commentsActivated = true;
    return;
  }

  const observer = new IntersectionObserver(
    (entries) => {
      if (entries.some((entry) => entry.isIntersecting))
        commentsActivated = true;
    },
    { rootMargin: '320px 0px' }
  );

  observer.observe(element);
  window.addEventListener('hashchange', openLinkedComment);
  return () => {
    observer.disconnect();
    window.removeEventListener('hashchange', openLinkedComment);
  };
});

onMount(() => {
  if (demoData) {
    configLoaded = true;
    globalInfoLoaded = true;
    return;
  }

  let cancelled = false;

  if (editorOnly) {
    globalInfoLoaded = true;

    fetchPluginConfig(baseUrl)
      .then((config) => {
        if (!cancelled) {
          pluginConfig = config;
          configLoaded = true;
        }
      })
      .catch((error) => {
        console.error(error);
        if (!cancelled) {
          configFailed = true;
        }
      });

    fetchEmotePacks(baseUrl)
      .then((emotes) => {
        if (!cancelled) {
          ensureLottieRuntimeForEmotes(emotes);
          rawEmotePacks = emotes;
        }
      })
      .catch((error) => {
        console.error(error);
        if (!cancelled) {
          rawEmotePacks = {};
        }
      });

    return () => {
      cancelled = true;
    };
  }

  fetchPluginConfig(baseUrl)
    .then((config) => {
      if (!cancelled) {
        pluginConfig = config;
        configLoaded = true;
        if (shouldLoadInteractionPlusRuntime(config.interactionPlus)) {
          ensureInteractionPlusRuntime(config.interactionPlus?.runtimeScript);
        }
      }
    })
    .catch((error) => {
      console.error(error);
      if (!cancelled) {
        configFailed = true;
      }
    });

  fetchGlobalInfo(baseUrl)
    .then((info) => {
      if (!cancelled) {
        globalInfo = info;
        globalInfoLoaded = true;
      }
    })
    .catch((error) => {
      console.error(error);
      if (!cancelled) {
        globalInfoFailed = true;
      }
    });

  fetchEmotePacks(baseUrl)
    .then((emotes) => {
      if (!cancelled) {
        ensureLottieRuntimeForEmotes(emotes);
        rawEmotePacks = emotes;
      }
    })
    .catch((error) => {
      console.error(error);
      if (!cancelled) {
        rawEmotePacks = {};
      }
    });

  return () => {
    cancelled = true;
  };
});

function ensureLottieRuntimeForEmotes(emotes: unknown): void {
  if (!containsLottiePack(emotes)) {
    return;
  }

  ensureLottieRuntimeLoaded();
}

function containsLottiePack(value: unknown): boolean {
  if (!value || typeof value !== 'object') {
    return false;
  }

  const record = value as Record<string, unknown>;
  const packs = Array.isArray(record.packs)
    ? record.packs
    : Object.values(record);

  return packs.some((pack) => {
    if (!pack || typeof pack !== 'object') {
      return false;
    }

    const candidate = pack as { provider?: unknown; type?: unknown };
    return candidate.provider === 'LOTTIE' || candidate.type === 'lottie';
  });
}

function applyLottiePlaybackDefaults(
  packs: CommentNextEmotePack[],
  defaultPaused: boolean
): CommentNextEmotePack[] {
  return packs.map((pack) => {
    if (pack.provider !== 'LOTTIE') {
      return pack;
    }

    return {
      ...pack,
      items: pack.items.map((item) => ({
        ...item,
        defaults: {
          ...normalizeLottieDefaults(item.defaults),
          autoplay: !defaultPaused,
          hoverPlay: defaultPaused,
        },
      })),
    };
  });
}

function resolvePositiveNumber(
  value: number | undefined,
  fallback: number
): number {
  const normalizedValue = Number(value);

  if (!Number.isFinite(normalizedValue) || normalizedValue <= 0) {
    return fallback;
  }

  return normalizedValue;
}

function handleEditorChange(html: string) {
  onEditorChange(
    allowImages
      ? sanitizeCommentSubmitHtml(html, emoteConfig?.allowedHosts)
      : sanitizeConsoleCommentHtml(html, emoteConfig?.allowedHosts)
  );
}

function handleCreated(detail: CommentNextCreatedEventDetail) {
  if (showComments) commentsActivated = true;
  onCreated(detail);
}

export function focus() {
  if (editorOnly) {
    editorComposerRef?.focus();
  } else {
    if (showComments) commentsActivated = true;
    boxRef?.focus();
  }
}

export function reset() {
  if (editorOnly) editorComposerRef?.reset();
  else boxRef?.reset();
}

export function replyTo(target: CommentNextReplyTarget): boolean {
  return !editorOnly && (boxRef?.replyTo(target) ?? false);
}

export function cancelReply(): boolean {
  return !editorOnly && (boxRef?.cancelReply() ?? false);
}
</script>

{#if editorOnly}
  <CommentNextBaseComposer
    bind:this={editorComposerRef}
    {initialContent}
    {baseUrl}
    {loggedIn}
    {allowImages}
    {showAccountFields}
    {showFooter}
    {showSubmitArea}
    allowAnonymous={false}
    showCaptcha={false}
    enablePrivate={false}
    loading={loading}
    {submitting}
    {commandMenuOpen}
    {inlineSuggestion}
    {selectionTools}
    placeholder={resolvedPlaceholder}
    {aiConfig}
    {uploadConfig}
    {emoteConfig}
    {avatarConfig}
    emotePacks={resolvedEmotePacks}
    variant="reply"
    compact
    targetReady={true}
    onChange={handleEditorChange}
  />
{:else}
  <div
    bind:this={rootElement}
    class="comment-next-root grid w-full gap-4"
    class:comment-next-root-desktop={threadWidth > NARROW_THREAD_BREAKPOINT_PX}
    class:comment-next-custom-accent={appearance.customAccent}
    data-comment-density={appearance.density}
    data-comment-list-style={appearance.listStyle}
    style={appearance.variables}
  >
    {#if renderComments && reactionConfig?.enabled}
      <CommentNextReactionBar
        {baseUrl}
        {group}
        {kind}
        {version}
        {name}
        {loggedIn}
        config={reactionConfig}
      />
    {/if}

    {#if showOnThisDay || showReaderAchievements}
      <div
        class="comment-next-reader-dock comment-next-reader-dock-compact"
        class:comment-next-reader-dock-empty={!hasVisibleReaderDock}
      >
        {#if showOnThisDay}
          <CommentNextOnThisDay
            {baseUrl}
            loggedIn={resolvedLoggedIn}
            enabled={basicConfig?.enableOnThisDay !== false}
            accountKey={readerAccountKey}
            compact
            onVisibleChange={(next) => {
              onThisDayVisible = next;
            }}
            onWriteToday={() => boxRef?.focus()}
          />
        {/if}

        {#if showReaderAchievements}
          <CommentNextAchievements
            {baseUrl}
            loggedIn={resolvedLoggedIn}
            enabled={basicConfig?.enableReaderAchievements !== false}
            accountKey={readerAccountKey}
            compact
            onVisibleChange={(next) => {
              achievementsVisible = next;
            }}
          />
        {/if}
      </div>
    {/if}

    <CommentNextBox
      bind:this={boxRef}
      {baseUrl}
      {group}
      {kind}
      {version}
      {name}
      {loggedIn}
      allowAnonymous={resolvedAllowAnonymous}
      showCaptcha={resolvedShowCaptcha}
      captchaType={resolvedCaptchaType}
      captchaConfig={securityConfig?.captcha}
      enablePrivate={resolvedEnablePrivate}
      loading={loading || !configReady}
      {submitting}
      {allowImages}
      {showAccountFields}
      {showFooter}
      {showSubmitArea}
      bind:replyTarget
      onCreated={handleCreated}
      onCurrentUserChange={(user) => {
        currentUser = user;
      }}
      {commandMenuOpen}
      {inlineSuggestion}
      {selectionTools}
      placeholder={resolvedPlaceholder}
      {aiConfig}
      {uploadConfig}
      {emoteConfig}
      {avatarConfig}
      emotePacks={resolvedEmotePacks}
    />

    {#if showComments && configReady && !configFailed && basicConfig?.enableSnippetComment !== false && group === 'content.halo.run' && (kind === 'Post' || kind === 'SinglePage') && name}
      <CommentNextSnippetTrigger subject={{baseUrl,group,kind,name,version}} onQuote={(anchor) => boxRef?.quoteSnippet(anchor) ?? false} />
    {/if}

    {#if renderComments}
      {#key JSON.stringify([baseUrl, group, kind, name, version])}
      <CommentNextCommentList
        {baseUrl}
        {group}
        {kind}
        {version}
        {name}
        {loggedIn}
        allowAnonymous={resolvedAllowAnonymous}
        showCaptcha={resolvedShowCaptcha}
        captchaType={resolvedCaptchaType}
        captchaConfig={securityConfig?.captcha}
        {demoData}
        pageSize={resolvedPageSize}
        replySize={resolvedReplySize}
        withReplies={resolvedWithReplies}
        showCommenterDevice={resolvedShowCommenterDevice}
        enableImageLightbox={resolvedEnableImageLightbox}
        {badgeConfig}
        {aiConfig}
        {reactionConfig}
        {reportConfig}
        {uploadConfig}
        {emoteConfig}
        {avatarConfig}
        emotePacks={resolvedEmotePacks}
      />
      {/key}
    {/if}
  </div>
{/if}

<style>
  .comment-next-root {
    --at-apply: grid w-full gap-4;
    grid-template-columns: minmax(0, 1fr);
    container: comment-next-thread / inline-size;
    box-sizing: border-box;
    width: 100%;
    max-width: 100%;
    min-width: 0;
  }

  .comment-next-root > :global(*) {
    box-sizing: border-box;
    min-width: 0;
    max-width: 100%;
  }

  .comment-next-reader-dock {
    display: grid;
    width: 100%;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    gap: 0.375rem 0.5rem;
  }

  .comment-next-reader-dock-empty {
    display: none;
  }

  .comment-next-root.comment-next-root-desktop {
    gap: 0.75rem;
  }

  .comment-next-root[data-comment-density='compact'] {
    --comment-next-style-item-space: 0.75rem;
    --comment-next-style-reply-space: 0.5rem;
  }

  .comment-next-root[data-comment-density='spacious'] {
    --comment-next-style-item-space: 1.5rem;
    --comment-next-style-reply-space: 1rem;
  }

  @supports (color: light-dark(white, black)) {
    .comment-next-custom-accent {
      --comment-next-primary-color: light-dark(
        var(--comment-next-style-light-accent, var(--comment-next-theme-primary)),
        var(--comment-next-style-dark-accent, var(--comment-next-theme-primary))
      );
      --comment-next-primary-hover-color: light-dark(
        var(--comment-next-style-light-accent, var(--comment-next-theme-primary-hover)),
        var(--comment-next-style-dark-accent, var(--comment-next-theme-primary-hover))
      );
      --comment-next-focus-border-color: light-dark(
        var(--comment-next-style-light-accent, var(--comment-next-theme-focus)),
        var(--comment-next-style-dark-accent, var(--comment-next-theme-focus))
      );
      --comment-next-link-color: light-dark(
        var(--comment-next-style-light-accent, var(--comment-next-theme-link)),
        var(--comment-next-style-dark-accent, var(--comment-next-theme-link))
      );
      --comment-next-link-hover-color: light-dark(
        var(--comment-next-style-light-accent, var(--comment-next-theme-link-hover)),
        var(--comment-next-style-dark-accent, var(--comment-next-theme-link-hover))
      );
      --comment-next-pill-active-bg-color: light-dark(
        var(--comment-next-style-light-accent-tint, var(--comment-next-theme-pill-active)),
        var(--comment-next-style-dark-accent-tint, var(--comment-next-theme-pill-active))
      );
    }
  }
</style>
