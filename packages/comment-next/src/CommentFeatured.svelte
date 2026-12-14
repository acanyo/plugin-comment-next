<svelte:options
  customElement={{
    tag: 'comment-featured',
    props: {
      baseUrl: { reflect: true, type: 'String', attribute: 'base-url' },
      mode: { reflect: true, type: 'String', attribute: 'mode' },
      layout: { reflect: true, type: 'String', attribute: 'layout' },
      heading: { reflect: true, type: 'String', attribute: 'heading' },
      eyebrow: { reflect: true, type: 'String', attribute: 'eyebrow' },
      title: { reflect: true, type: 'String', attribute: 'title' },
      subtitle: { reflect: true, type: 'String', attribute: 'subtitle' },
      limit: { reflect: true, type: 'Number', attribute: 'limit' },
      target: { reflect: true, type: 'String', attribute: 'target' },
      moreUrl: { reflect: true, type: 'String', attribute: 'more-url' },
      moreText: { reflect: true, type: 'String', attribute: 'more-text' },
      actionUrl: { reflect: true, type: 'String', attribute: 'action-url' },
      actionText: { reflect: true, type: 'String', attribute: 'action-text' },
      autoplay: { reflect: true, type: 'String', attribute: 'autoplay' },
      showHeader: { reflect: true, type: 'String', attribute: 'show-header' },
      showPagination: { reflect: true, type: 'String', attribute: 'show-pagination' },
      accentColor: { reflect: true, type: 'String', attribute: 'accent-color' },
      surfaceColor: { reflect: true, type: 'String', attribute: 'surface-color' },
      textColor: { reflect: true, type: 'String', attribute: 'text-color' },
      demoData: { reflect: true, type: 'Boolean', attribute: 'demo-data' },
    },
  }}
/>

<script lang="ts">
import CommentNextAvatar from './CommentNextAvatar.svelte';
import CommentNextBadge from './CommentNextBadge.svelte';
import CommentNextContent from './CommentNextContent.svelte';
import CommentNextIcon from './CommentNextIcon.svelte';
import {
  classifyFeaturedContent,
  featuredAvatarSeed,
  featuredColorStyle,
  featuredCommentLink,
  featuredDateLabel,
  featuredDisplayName,
  featuredPlainExcerpt,
  featuredPostmarkParts,
  featuredSourceLabel,
  formatStampNumber,
  safeFeaturedUrl,
} from './featured/presentation';
import { createFeaturedState } from './featured/state.svelte';
import {
  type CommentFeaturedLayout,
  type CommentFeaturedMode,
  type CommentFeaturedTarget,
  normalizeCommentFeaturedLayout,
  normalizeCommentFeaturedLimit,
  normalizeCommentFeaturedMode,
  normalizeCommentFeaturedTarget,
} from './types/featured';
import { formatCommentDate, formatRelativeTime } from './utils/date';

const AUTOPLAY_INTERVAL_MS = 6500;

const {
  baseUrl = '',
  mode,
  layout,
  heading = '',
  eyebrow = '',
  title = '精选评论',
  subtitle = '把认真读过文字的人留下的回响，像明信片一样收在桌上',
  limit = 10,
  target = 'all',
  moreUrl = '',
  moreText = '全部精选',
  actionUrl = '',
  actionText = '去留言',
  autoplay = true,
  showHeader = true,
  showPagination = true,
  accentColor = '',
  surfaceColor = '',
  textColor = '',
  demoData = false,
}: {
  baseUrl?: string;
  mode?: CommentFeaturedMode;
  layout?: CommentFeaturedLayout;
  heading?: string;
  eyebrow?: string;
  title?: string;
  subtitle?: string;
  limit?: number;
  target?: CommentFeaturedTarget;
  moreUrl?: string;
  moreText?: string;
  actionUrl?: string;
  actionText?: string;
  autoplay?: boolean | string;
  showHeader?: boolean | string;
  showPagination?: boolean | string;
  accentColor?: string;
  surfaceColor?: string;
  textColor?: string;
  demoData?: boolean;
} = $props();

// biome-ignore lint/style/useConst: Svelte assigns this through bind:this.
let sectionElement = $state<HTMLElement>();
let currentPage = $state(1);
let activeIndex = $state(0);
let hovered = $state(false);
let userPaused = $state(false);

const resolvedMode = $derived(normalizeCommentFeaturedMode(mode, layout));
const effectiveMode = $derived(
  resolvedMode === 'carousel' ? 'showcase' : resolvedMode
);
const resolvedLayout = $derived(normalizeCommentFeaturedLayout(layout));
const resolvedLimit = $derived(normalizeCommentFeaturedLimit(limit, 10));
const resolvedTarget = $derived(normalizeCommentFeaturedTarget(target));
// Guard against native HTMLElement.prototype.title ("") overwriting default title prop.
const resolvedTitle = $derived((heading || title || '').trim() || '精选评论');
const resolvedSubtitle = $derived((subtitle ?? '').trim());
const isHeaderVisible = $derived(
  showHeader !== false && showHeader !== 'false'
);
const isPaginationVisible = $derived(
  showPagination !== false && showPagination !== 'false'
);
const isAutoplayEnabled = $derived(
  autoplay !== false && autoplay !== 'false' && !userPaused
);
const safeMoreUrl = $derived(safeFeaturedUrl(moreUrl));
const safeActionUrl = $derived(safeFeaturedUrl(actionUrl));
const componentStyle = $derived(
  featuredColorStyle(accentColor, surfaceColor, textColor)
);
const hasCustomSurface = $derived(Boolean(surfaceColor?.trim()));

const featured = createFeaturedState(() => ({
  baseUrl,
  page: effectiveMode === 'showcase' ? 1 : currentPage,
  size: resolvedLimit,
  target: resolvedTarget,
  demoData: Boolean(demoData),
}));

const items = $derived(featured.items);
const deckItems = $derived(items.slice(0, 10));

$effect(() => {
  baseUrl;
  resolvedLimit;
  resolvedTarget;
  effectiveMode;
  demoData;
  currentPage = 1;
  activeIndex = 0;
});

$effect(() => {
  if (activeIndex >= deckItems.length && deckItems.length > 0) {
    activeIndex = 0;
  }
});

$effect(() => {
  if (
    effectiveMode !== 'showcase' ||
    !isAutoplayEnabled ||
    hovered ||
    deckItems.length <= 1 ||
    typeof window === 'undefined'
  ) {
    return;
  }

  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
    return;
  }

  const timer = window.setInterval(() => {
    selectDeckItem(activeIndex + 1);
  }, AUTOPLAY_INTERVAL_MS);

  return () => window.clearInterval(timer);
});

function selectDeckItem(index: number) {
  if (!deckItems.length) return;
  activeIndex =
    ((index % deckItems.length) + deckItems.length) % deckItems.length;
}

function shuffleDeckItem() {
  if (deckItems.length <= 1) return;
  let next = activeIndex;
  while (next === activeIndex) {
    next = Math.floor(Math.random() * deckItems.length);
  }
  activeIndex = next;
}

function deckPosition(index: number): number {
  const total = deckItems.length;
  if (!total) return 3;
  return Math.min((index - activeIndex + total) % total, 3);
}

function selectPage(nextPage: number) {
  const clamped = Math.min(Math.max(nextPage, 1), featured.totalPages);
  if (clamped === currentPage || featured.loading) {
    return;
  }
  currentPage = clamped;
  requestAnimationFrame(() => {
    sectionElement?.scrollIntoView?.({ block: 'start', behavior: 'smooth' });
  });
}

function pauseOnHover(node: HTMLElement) {
  const onEnter = () => {
    hovered = true;
  };
  const onLeave = () => {
    hovered = false;
  };
  node.addEventListener('pointerenter', onEnter);
  node.addEventListener('focusin', onEnter);
  node.addEventListener('pointerleave', onLeave);
  node.addEventListener('focusout', onLeave);
  return {
    destroy() {
      node.removeEventListener('pointerenter', onEnter);
      node.removeEventListener('focusin', onEnter);
      node.removeEventListener('pointerleave', onLeave);
      node.removeEventListener('focusout', onLeave);
    },
  };
}
</script>

<section
  bind:this={sectionElement}
  use:pauseOnHover
  class="featured-root"
  class:featured-root--framed={hasCustomSurface}
  data-mode={effectiveMode}
  data-layout={resolvedLayout}
  aria-label={resolvedTitle}
  aria-busy={featured.loading}
  style={componentStyle || undefined}
>
  {#if effectiveMode === 'showcase'}
    <!-- Interactive Stacked Letter Deck -->
    {#if featured.loading}
      <div class="deck-shell deck-shell--loading" aria-live="polite">
        <div class="postcard postcard--skeleton" aria-hidden="true">
          <div class="skeleton-lines">
            <span class="skeleton skeleton--line"></span>
            <span class="skeleton skeleton--line"></span>
            <span class="skeleton skeleton--short"></span>
          </div>
        </div>
      </div>
    {:else if featured.error}
      <div class="featured-state featured-state--error" role="alert">
        <p>{featured.error}</p>
        <button class="featured-retry-btn" type="button" onclick={() => featured.reload()}>
          <CommentNextIcon name="refresh" size={14} />
          <span>重新加载</span>
        </button>
      </div>
    {:else if deckItems.length === 0}
      <div class="featured-state">
        <span class="featured-state__stamp" aria-hidden="true">POST</span>
        <p class="featured-state__title">暂时还没有精选评论</p>
        <p class="featured-state__hint">在后台评论管理中将精彩评论设为「精选」后，这里会自动收录展示。</p>
      </div>
    {:else}
      <div class="deck-shell" class:deck-shell--single={deckItems.length === 1}>
        <div class="deck-stage" aria-live="polite">
          {#each deckItems as item, index (`deck:${item.targetType}:${item.id}`)}
            {@const pos = deckPosition(index)}
            {@const displayName = featuredDisplayName(item)}
            {@const website = safeFeaturedUrl(item.author.website)}
            {@const commentHref = featuredCommentLink(item)}
            {@const sourceLabel = featuredSourceLabel(item)}
            {@const primaryTime = item.creationTime || item.featuredAt}
            {@const postmark = featuredPostmarkParts(primaryTime)}
            {@const tone = classifyFeaturedContent(item.content)}
            {@const visibleBadges = (item.author.badges ?? []).slice(0, 1)}
            <article
              class="deck-card"
              class:deck-card--pinned={item.top}
              data-pos={pos}
              aria-hidden={pos !== 0}
            >
              <header class="postcard__slip">
                <div class="postcard__slip-left">
                  <span class="deck-card__counter">
                    {formatStampNumber(index)} / {formatStampNumber(deckItems.length - 1)}
                  </span>
                  {#if item.top}
                    <span class="postcard__pin-seal">置顶</span>
                  {/if}
                  {#if item.upvotes > 0}
                    <span class="featured-upvotes" aria-label={`获赞 ${item.upvotes}`}>
                      <CommentNextIcon name="heartFill" size={11} />
                      {item.upvotes}
                    </span>
                  {/if}
                </div>
                <div class="postmark" aria-hidden="true">
                  <span class="postmark__ring">
                    <strong>{postmark.monthDay}</strong>
                    {#if postmark.year}<span>{postmark.year}</span>{/if}
                  </span>
                  <svg class="postmark__waves" width="22" height="16" viewBox="0 0 24 16" fill="none" stroke="currentColor" stroke-width="1.2">
                    <path d="M1 3c3-2 6 2 9 0s6 2 9 0" />
                    <path d="M1 8c3-2 6 2 9 0s6 2 9 0" />
                    <path d="M1 13c3-2 6 2 9 0s6 2 9 0" />
                  </svg>
                </div>
              </header>

              <div
                class="postcard__body"
                class:postcard__body--short={tone === 'short'}
                class:postcard__body--media={tone === 'media'}
              >
                {#if tone === 'media'}
                  <figure class="postcard__polaroid">
                    <div class="postcard__polaroid-frame">
                      <CommentNextContent content={item.content} enableImageLightbox={true} />
                    </div>
                    <figcaption>{postmark.year ? `${postmark.year}·${postmark.monthDay}` : '读者的留影'}</figcaption>
                  </figure>
                {:else}
                  <CommentNextContent content={item.content} enableImageLightbox={true} />
                {/if}
              </div>

              <footer class="postcard__foot">
                <div class="postcard__author">
                  <div class="postcard__avatar">
                    {#if website}
                      <a
                        href={website}
                        target="_blank"
                        rel="noopener noreferrer nofollow ugc"
                        aria-label={displayName}
                        tabindex={pos === 0 ? 0 : -1}
                      >
                        <CommentNextAvatar
                          seed={featuredAvatarSeed(item)}
                          src={item.author.avatar}
                          alt={displayName}
                          size={30}
                        />
                      </a>
                    {:else}
                      <CommentNextAvatar
                        seed={featuredAvatarSeed(item)}
                        src={item.author.avatar}
                        alt={displayName}
                        size={30}
                      />
                    {/if}
                  </div>
                  <div class="postcard__identity">
                    {#if website}
                      <a
                        class="postcard__name"
                        href={website}
                        target="_blank"
                        rel="noopener noreferrer nofollow ugc"
                        tabindex={pos === 0 ? 0 : -1}
                      >
                        {displayName}
                      </a>
                    {:else}
                      <span class="postcard__name">{displayName}</span>
                    {/if}
                    {#each visibleBadges as badge (badge.id)}
                      <CommentNextBadge {badge} />
                    {/each}
                  </div>
                </div>

                {#if commentHref}
                  <a
                    class="postcard__origin"
                    href={commentHref}
                    title={sourceLabel || '查看原评论'}
                    tabindex={pos === 0 ? 0 : -1}
                    aria-label={sourceLabel ? `查看发表在《${sourceLabel}》的原评论` : '查看原评论'}
                  >
                    <span class="postcard__origin-text">{sourceLabel || '查看原评论'}</span>
                    <svg class="featured-arrow" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                      <path d="M7 17L17 7M9 7h8v8" />
                    </svg>
                  </a>
                {:else if sourceLabel}
                  <span class="postcard__origin postcard__origin--static" title={sourceLabel}>
                    <span class="postcard__origin-text">{sourceLabel}</span>
                  </span>
                {/if}
              </footer>

              {#if pos !== 0}
                <button
                  class="deck-card__hit"
                  type="button"
                  aria-label={`翻到 ${displayName} 的精选评论`}
                  onclick={() => selectDeckItem(index)}
                ></button>
              {/if}
            </article>
          {/each}
        </div>

        <aside class="deck-rail">
          {#if isHeaderVisible}
            <header class="deck-rail__head">
              {#if eyebrow.trim()}
                <span class="featured-eyebrow">{eyebrow.trim()}</span>
              {/if}
              <div class="deck-rail__title-row">
                <h2>{resolvedTitle}</h2>
                {#if featured.total > 0}
                  <span class="stamp-count">NO.{formatStampNumber(featured.total - 1)}</span>
                {/if}
              </div>
              {#if resolvedSubtitle}
                <p>{resolvedSubtitle}</p>
              {/if}
            </header>
          {/if}

          {#if deckItems.length > 1}
            <div class="deck-list" role="tablist" aria-label="精选来信目录">
              {#each deckItems.slice(0, 6) as item, index (`rail:${item.targetType}:${item.id}`)}
                {@const name = featuredDisplayName(item)}
                {@const primaryTime = item.creationTime || item.featuredAt}
                {@const postmark = featuredPostmarkParts(primaryTime)}
                <button
                  class="deck-list__item"
                  type="button"
                  role="tab"
                  aria-selected={index === activeIndex}
                  onclick={() => selectDeckItem(index)}
                >
                  <span class="deck-list__avatar">
                    <CommentNextAvatar
                      seed={featuredAvatarSeed(item)}
                      src={item.author.avatar}
                      alt={name}
                      size={26}
                    />
                  </span>
                  <span class="deck-list__text">
                    <strong>{name}</strong>
                    <span>{featuredPlainExcerpt(item.content, 24)}</span>
                  </span>
                  <time class="deck-list__date" datetime={primaryTime || undefined}>
                    {postmark.monthDay}
                  </time>
                </button>
              {/each}
            </div>

            <div class="deck-actions">
              <button
                class="deck-btn deck-btn--primary"
                type="button"
                onclick={() => selectDeckItem(activeIndex + 1)}
              >
                下一封 →
              </button>
              <button
                class="deck-btn"
                type="button"
                onclick={shuffleDeckItem}
              >
                随机翻阅 ↻
              </button>
              {#if autoplay !== false && autoplay !== 'false'}
                <button
                  class="deck-btn deck-btn--icon"
                  type="button"
                  aria-pressed={isAutoplayEnabled}
                  aria-label={isAutoplayEnabled ? '暂停自动翻阅' : '开启自动翻阅'}
                  title={isAutoplayEnabled ? '暂停自动翻阅' : '开启自动翻阅'}
                  onclick={() => { userPaused = !userPaused; }}
                >
                  {#if isAutoplayEnabled}
                    <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                      <rect x="6" y="5" width="4" height="14" rx="1"></rect>
                      <rect x="14" y="5" width="4" height="14" rx="1"></rect>
                    </svg>
                  {:else}
                    <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                      <polygon points="7,5 19,12 7,19"></polygon>
                    </svg>
                  {/if}
                </button>
              {/if}
            </div>
          {/if}

          {#if (safeMoreUrl && moreText) || (safeActionUrl && actionText)}
            <div class="deck-links">
              {#if safeMoreUrl && moreText}
                <a class="editorial-link" href={safeMoreUrl}>{moreText} ↗</a>
              {/if}
              {#if safeActionUrl && actionText}
                <a class="editorial-link" href={safeActionUrl}>{actionText} →</a>
              {/if}
            </div>
          {/if}
        </aside>
      </div>
    {/if}
  {:else if effectiveMode === 'editorial'}
    <!-- Literary Marginalia Ledger -->
    <div class="editorial-shell">
      {#if isHeaderVisible}
        <header class="editorial-masthead">
          <div class="editorial-masthead__left">
            {#if eyebrow.trim()}
              <span class="featured-eyebrow">{eyebrow.trim()}</span>
            {/if}
            <h2>{resolvedTitle}</h2>
          </div>
          <div class="editorial-masthead__right">
            {#if !featured.loading && !featured.error && featured.total > 0}
              <span class="editorial-masthead__count">
                收录 {formatStampNumber(featured.total - 1)} 则读者摘录
              </span>
            {/if}
            {#if safeActionUrl && actionText}
              <a class="editorial-link" href={safeActionUrl}>{actionText} →</a>
            {/if}
          </div>
        </header>
      {/if}

      {#if featured.loading}
        <div class="editorial-loading" aria-live="polite">
          <span class="skeleton skeleton--line"></span>
          <span class="skeleton skeleton--short"></span>
        </div>
      {:else if featured.error}
        <div class="featured-state featured-state--error" role="alert">
          <p>{featured.error}</p>
          <button class="featured-retry-btn" type="button" onclick={() => featured.reload()}>
            <CommentNextIcon name="refresh" size={14} />
            <span>重新加载</span>
          </button>
        </div>
      {:else if items.length === 0}
        <div class="featured-state">
          <span class="featured-state__stamp" aria-hidden="true">NOTE</span>
          <p class="featured-state__title">暂时还没有精选评论</p>
          <p class="featured-state__hint">在后台评论管理中将精彩评论设为「精选」后，这里会自动收录展示。</p>
        </div>
      {:else}
        {@const heroItem = items[0]!}
        {@const heroName = featuredDisplayName(heroItem)}
        {@const heroWebsite = safeFeaturedUrl(heroItem.author.website)}
        {@const heroHref = featuredCommentLink(heroItem)}
        {@const heroSource = featuredSourceLabel(heroItem)}
        {@const heroTime = heroItem.creationTime || heroItem.featuredAt}
        {@const heroBadges = (heroItem.author.badges ?? []).slice(0, 1)}
        <article class="editorial-hero">
          <div class="editorial-hero__rail">
            <span class="editorial-hero__num">{formatStampNumber((featured.page - 1) * resolvedLimit)}</span>
            <span class="editorial-hero__tag">{heroItem.top ? '置顶摘录' : '头条摘录'}</span>
            {#if heroTime}
              <time datetime={heroTime} title={formatCommentDate(heroTime)}>
                {featuredDateLabel(heroTime)}
              </time>
            {/if}
          </div>
          <div class="editorial-hero__main">
            <div class="editorial-hero__quote">
              <CommentNextContent content={heroItem.content} enableImageLightbox={true} />
            </div>
            <footer class="editorial-hero__attr">
              <CommentNextAvatar
                seed={featuredAvatarSeed(heroItem)}
                src={heroItem.author.avatar}
                alt={heroName}
                size={26}
              />
              {#if heroWebsite}
                <a class="postcard__name" href={heroWebsite} target="_blank" rel="noopener noreferrer nofollow ugc">{heroName}</a>
              {:else}
                <strong class="postcard__name">{heroName}</strong>
              {/if}
              {#each heroBadges as badge (badge.id)}
                <CommentNextBadge {badge} />
              {/each}
              {#if heroHref}
                <span class="editorial-hero__dash" aria-hidden="true">——</span>
                <a class="postcard__origin" href={heroHref}>
                  <span class="postcard__origin-text">{heroSource ? `摘自《${heroSource}》` : '查看原评论'}</span>
                  <svg class="featured-arrow" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M7 17L17 7M9 7h8v8" />
                  </svg>
                </a>
              {:else if heroSource}
                <span class="editorial-hero__dash" aria-hidden="true">——</span>
                <span class="postcard__origin postcard__origin--static">摘自《{heroSource}》</span>
              {/if}
            </footer>
          </div>
        </article>

        {#if items.length > 1}
          <ol class="editorial-list">
            {#each items.slice(1) as item (`ed:${item.targetType}:${item.id}`)}
              {@const displayName = featuredDisplayName(item)}
              {@const website = safeFeaturedUrl(item.author.website)}
              {@const commentHref = featuredCommentLink(item)}
              {@const sourceLabel = featuredSourceLabel(item)}
              {@const primaryTime = item.creationTime || item.featuredAt}
              {@const postmark = featuredPostmarkParts(primaryTime)}
              {@const visibleBadges = (item.author.badges ?? []).slice(0, 1)}
              <li class="editorial-row">
                <div class="editorial-row__who">
                  <CommentNextAvatar
                    seed={featuredAvatarSeed(item)}
                    src={item.author.avatar}
                    alt={displayName}
                    size={28}
                  />
                  <div class="editorial-row__who-meta">
                    {#if website}
                      <a class="postcard__name" href={website} target="_blank" rel="noopener noreferrer nofollow ugc">{displayName}</a>
                    {:else}
                      <strong class="postcard__name">{displayName}</strong>
                    {/if}
                    {#if primaryTime}
                      <time datetime={primaryTime} title={formatCommentDate(primaryTime)}>
                        {postmark.monthDay}
                      </time>
                    {/if}
                  </div>
                </div>

                <div class="editorial-row__body">
                  <CommentNextContent content={item.content} enableImageLightbox={true} />
                  {#if visibleBadges.length || item.upvotes > 0}
                    <div class="editorial-row__sub">
                      {#each visibleBadges as badge (badge.id)}
                        <CommentNextBadge {badge} />
                      {/each}
                      {#if item.upvotes > 0}
                        <span class="featured-upvotes" aria-label={`获赞 ${item.upvotes}`}>
                          <CommentNextIcon name="heartFill" size={11} />
                          {item.upvotes}
                        </span>
                      {/if}
                    </div>
                  {/if}
                </div>

                {#if commentHref}
                  <a class="editorial-row__link" href={commentHref} title={sourceLabel || '查看原评论'}>
                    <span class="postcard__origin-text">{sourceLabel || '原评论'}</span>
                    <svg class="featured-arrow" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                      <path d="M7 17L17 7M9 7h8v8" />
                    </svg>
                  </a>
                {:else if sourceLabel}
                  <span class="editorial-row__link editorial-row__link--static" title={sourceLabel}>
                    <span class="postcard__origin-text">{sourceLabel}</span>
                  </span>
                {/if}
              </li>
            {/each}
          </ol>
        {/if}

        {#if isPaginationVisible && featured.totalPages > 1}
          <nav class="featured-pagination" aria-label={`精选评论分页，共 ${featured.total} 条`}>
            <button
              class="featured-page-btn"
              type="button"
              disabled={!featured.hasPrevious}
              onclick={() => selectPage(currentPage - 1)}
            >
              <CommentNextIcon name="chevronLeft" size={14} />
              <span>上一页</span>
            </button>
            <span class="featured-page-info">{featured.page} / {featured.totalPages}</span>
            <button
              class="featured-page-btn"
              type="button"
              disabled={!featured.hasNext}
              onclick={() => selectPage(currentPage + 1)}
            >
              <span>下一页</span>
              <CommentNextIcon name="chevronRight" size={14} />
            </button>
          </nav>
        {/if}
      {/if}
    </div>
  {:else}
    <!-- Flagship Default: Postcard Desk v2 (邮戳便签墙 · 真瀑布流 + 邮戳印记 + 拍立得贴纸装裱) -->
    <div class="desk-shell">
      {#if isHeaderVisible}
        <header class="desk-header">
          <div class="desk-header__main">
            {#if eyebrow.trim()}
              <span class="featured-eyebrow">{eyebrow.trim()}</span>
            {/if}
            <div class="desk-header__title-row">
              <h2>{resolvedTitle}</h2>
              {#if !featured.loading && !featured.error && featured.total > 0}
                <span class="stamp-count" aria-label={`共 ${featured.total} 条精选评论`}>
                  NO.{formatStampNumber(featured.total - 1)}
                </span>
              {/if}
            </div>
            {#if resolvedSubtitle}
              <p class="desk-header__subtitle">{resolvedSubtitle}</p>
            {/if}
          </div>

          {#if (safeMoreUrl && moreText) || (safeActionUrl && actionText)}
            <div class="desk-header__links">
              {#if safeMoreUrl && moreText}
                <a class="editorial-link" href={safeMoreUrl}>{moreText} ↗</a>
              {/if}
              {#if safeActionUrl && actionText}
                <a class="editorial-link" href={safeActionUrl}>{actionText} →</a>
              {/if}
            </div>
          {/if}
        </header>
      {/if}

      {#if featured.loading}
        <div class="desk-masonry" aria-live="polite">
          {#each Array.from({ length: Math.min(resolvedLimit, 2) }) as _, index (index)}
            <div class="postcard postcard--skeleton" aria-hidden="true">
              <div class="skeleton-lines">
                <span class="skeleton skeleton--line"></span>
                <span class="skeleton skeleton--line"></span>
                <span class="skeleton skeleton--short"></span>
              </div>
            </div>
          {/each}
        </div>
      {:else if featured.error}
        <div class="featured-state featured-state--error" role="alert">
          <p>{featured.error}</p>
          <button class="featured-retry-btn" type="button" onclick={() => featured.reload()}>
            <CommentNextIcon name="refresh" size={14} />
            <span>重新加载</span>
          </button>
        </div>
      {:else if items.length === 0}
        <div class="featured-state">
          <span class="featured-state__stamp" aria-hidden="true">POST</span>
          <p class="featured-state__title">暂时还没有精选评论</p>
          <p class="featured-state__hint">在后台评论管理中将精彩评论设为「精选」后，这里会自动收录展示。</p>
        </div>
      {:else}
        <div
          class="desk-masonry"
          class:desk-masonry--single={items.length === 1}
        >
          {#each items as item, index (`desk:${item.targetType}:${item.id}`)}
            {@const displayName = featuredDisplayName(item)}
            {@const website = safeFeaturedUrl(item.author.website)}
            {@const commentHref = featuredCommentLink(item)}
            {@const sourceLabel = featuredSourceLabel(item)}
            {@const primaryTime = item.creationTime || item.featuredAt}
            {@const postmark = featuredPostmarkParts(primaryTime)}
            {@const tone = classifyFeaturedContent(item.content)}
            {@const visibleBadges = (item.author.badges ?? []).slice(0, 1)}
            {@const globalIndex = (featured.page - 1) * resolvedLimit + index}
            <article
              class="postcard"
              class:postcard--pinned={item.top}
              data-tilt={index % 4}
            >
              <header class="postcard__slip">
                <div class="postcard__slip-left">
                  <span class="postcard__index">#{formatStampNumber(globalIndex)}</span>
                  {#if item.top}
                    <span class="postcard__pin-seal">置顶</span>
                  {/if}
                  {#if item.upvotes > 0}
                    <span class="featured-upvotes" aria-label={`获赞 ${item.upvotes}`}>
                      <CommentNextIcon name="heartFill" size={11} />
                      {item.upvotes}
                    </span>
                  {/if}
                </div>

                {#if primaryTime}
                  <time
                    class="postmark"
                    datetime={primaryTime}
                    title={formatCommentDate(primaryTime)}
                  >
                    <span class="postmark__ring">
                      <strong>{postmark.monthDay}</strong>
                      {#if postmark.year}<span>{postmark.year}</span>{/if}
                    </span>
                    <svg class="postmark__waves" width="20" height="14" viewBox="0 0 24 16" fill="none" stroke="currentColor" stroke-width="1.25" aria-hidden="true">
                      <path d="M1 3c3-2 6 2 9 0s6 2 9 0" />
                      <path d="M1 8c3-2 6 2 9 0s6 2 9 0" />
                      <path d="M1 13c3-2 6 2 9 0s6 2 9 0" />
                    </svg>
                  </time>
                {/if}
              </header>

              <div
                class="postcard__body"
                class:postcard__body--short={tone === 'short'}
                class:postcard__body--media={tone === 'media'}
              >
                {#if tone === 'media'}
                  <figure class="postcard__polaroid">
                    <div class="postcard__polaroid-frame">
                      <CommentNextContent content={item.content} enableImageLightbox={true} />
                    </div>
                    <figcaption>
                      {postmark.year ? `${postmark.year}·${postmark.monthDay}` : '读者的留影'}
                    </figcaption>
                  </figure>
                {:else}
                  <CommentNextContent content={item.content} enableImageLightbox={true} />
                {/if}
              </div>

              <footer class="postcard__foot">
                <div class="postcard__author">
                  <div class="postcard__avatar">
                    {#if website}
                      <a
                        href={website}
                        target="_blank"
                        rel="noopener noreferrer nofollow ugc"
                        aria-label={displayName}
                      >
                        <CommentNextAvatar
                          seed={featuredAvatarSeed(item)}
                          src={item.author.avatar}
                          alt={displayName}
                          size={30}
                        />
                      </a>
                    {:else}
                      <CommentNextAvatar
                        seed={featuredAvatarSeed(item)}
                        src={item.author.avatar}
                        alt={displayName}
                        size={30}
                      />
                    {/if}
                  </div>
                  <div class="postcard__identity">
                    {#if website}
                      <a
                        class="postcard__name"
                        href={website}
                        target="_blank"
                        rel="noopener noreferrer nofollow ugc"
                      >
                        {displayName}
                      </a>
                    {:else}
                      <span class="postcard__name">{displayName}</span>
                    {/if}
                    {#each visibleBadges as badge (badge.id)}
                      <CommentNextBadge {badge} />
                    {/each}
                  </div>
                </div>

                {#if commentHref}
                  <a
                    class="postcard__origin"
                    href={commentHref}
                    title={sourceLabel || '查看原评论'}
                    aria-label={sourceLabel ? `查看发表在《${sourceLabel}》的原评论` : '查看原评论'}
                  >
                    <span class="postcard__origin-text">{sourceLabel || '查看原评论'}</span>
                    <svg class="featured-arrow" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                      <path d="M7 17L17 7M9 7h8v8" />
                    </svg>
                  </a>
                {:else if sourceLabel}
                  <span class="postcard__origin postcard__origin--static" title={sourceLabel}>
                    <span class="postcard__origin-text">{sourceLabel}</span>
                  </span>
                {/if}
              </footer>
            </article>
          {/each}
        </div>

        {#if isPaginationVisible && featured.totalPages > 1}
          <nav class="featured-pagination" aria-label={`精选评论分页，共 ${featured.total} 条`}>
            <button
              class="featured-page-btn"
              type="button"
              disabled={!featured.hasPrevious}
              onclick={() => selectPage(currentPage - 1)}
            >
              <CommentNextIcon name="chevronLeft" size={14} />
              <span>上一页</span>
            </button>
            <span class="featured-page-info">{featured.page} / {featured.totalPages}</span>
            <button
              class="featured-page-btn"
              type="button"
              disabled={!featured.hasNext}
              onclick={() => selectPage(currentPage + 1)}
            >
              <span>下一页</span>
              <CommentNextIcon name="chevronRight" size={14} />
            </button>
          </nav>
        {/if}
      {/if}
    </div>
  {/if}
</section>

<style>
  :host {
    display: block;
    width: 100%;
    min-width: 0;
    max-width: 100%;
    container-type: inline-size;
  }

  .featured-root {
    --featured-accent: var(
      --comment-featured-accent-color,
      var(--comment-next-primary-color, var(--halo-cw-primary-1-color, #2f5170))
    );
    --featured-warm: light-dark(#b96238, #e08d63);
    --featured-surface: var(
      --comment-featured-surface-color,
      var(--comment-next-surface-bg-color, #ffffff)
    );
    --featured-text: var(
      --comment-featured-text-color,
      var(--comment-next-text-color, #171f2c)
    );
    --featured-muted: var(
      --comment-featured-muted-color,
      var(--comment-next-muted-color, #5f6b7c)
    );
    --featured-subtle: #8893a4;
    --featured-line: var(
      --comment-featured-line-color,
      var(--comment-next-border-subtle-color, #e6e2da)
    );
    --featured-line-strong: #d3cec4;
    --featured-paper: #fdfcf9;
    --featured-paper-hover: #ffffff;
    --featured-accent-soft: rgb(47 81 112 / 0.08);
    --featured-accent-border: rgb(47 81 112 / 0.25);
    --featured-warm-soft: rgb(185 98 56 / 0.12);
    --featured-warm-border: rgb(185 98 56 / 0.36);
    --featured-heart: var(--ranking-heart, #e25b73);
    --featured-serif: "Songti SC", "Noto Serif SC", "Source Han Serif SC", Georgia, serif;
    --featured-sans: var(--comment-next-font-family, ui-sans-serif, system-ui, -apple-system, sans-serif);
    --featured-mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;

    box-sizing: border-box;
    width: 100%;
    min-width: 0;
    max-width: 100%;
    padding: 0.25rem 0;
    color: var(--featured-text);
    font-family: var(--featured-sans);
    -webkit-font-smoothing: antialiased;
  }

  .featured-root--framed {
    padding: clamp(1.15rem, 3cqi, 1.85rem);
    border: 1px solid var(--featured-line);
    border-radius: var(--comment-next-radius-lg, 1rem);
    background: var(--featured-surface);
  }

  .featured-root,
  .featured-root :global(*) {
    box-sizing: border-box;
  }

  .featured-eyebrow {
    display: block;
    margin-bottom: 0.3rem;
    color: var(--featured-warm);
    font-family: var(--featured-mono);
    font-size: 0.7rem;
    font-weight: 700;
    letter-spacing: 0.14em;
    line-height: 1.2;
    text-transform: uppercase;
  }

  .stamp-count {
    display: inline-flex;
    align-items: center;
    padding: 0.16rem 0.52rem;
    border: 1.5px dashed var(--featured-warm-border);
    border-radius: 0.28rem;
    color: var(--featured-warm);
    font-family: var(--featured-mono);
    font-size: 0.7rem;
    font-weight: 700;
    letter-spacing: 0.04em;
    line-height: 1.2;
    transform: rotate(-2.2deg);
    user-select: none;
  }

  .editorial-link {
    display: inline-flex;
    align-items: center;
    gap: 0.22rem;
    color: var(--featured-text);
    font-size: 0.82rem;
    font-weight: 650;
    text-decoration: none;
    border-bottom: 1.5px solid var(--featured-line-strong);
    padding-bottom: 0.12rem;
    transition: color 150ms ease, border-color 150ms ease;
  }

  .editorial-link:hover {
    color: var(--featured-warm);
    border-color: var(--featured-warm);
  }

  .featured-arrow {
    flex: none;
    transition: transform 150ms ease;
  }

  a:hover > .featured-arrow {
    transform: translate(1.5px, -1.5px);
  }

  .featured-upvotes {
    display: inline-flex;
    flex: none;
    align-items: center;
    gap: 0.22rem;
    color: var(--featured-subtle);
    font-family: var(--featured-mono);
    font-size: 0.7rem;
    font-weight: 650;
    font-variant-numeric: tabular-nums;
  }

  .featured-upvotes :global(svg) {
    color: var(--featured-heart);
  }

  /* =========================================================
     MODE 1 (DEFAULT): POSTCARD DESK v2 (邮戳便签墙)
     ========================================================= */
  .desk-header {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    justify-content: space-between;
    gap: 0.85rem 1.25rem;
    margin-bottom: clamp(1.25rem, 2.8cqi, 1.75rem);
  }

  .desk-header__main {
    min-width: 0;
  }

  .desk-header__title-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.65rem;
  }

  .desk-header h2,
  .deck-rail__head h2,
  .editorial-masthead h2 {
    margin: 0;
    color: var(--featured-text);
    font-family: var(--featured-serif);
    font-size: clamp(1.38rem, 3.1cqi, 1.72rem);
    font-weight: 700;
    letter-spacing: -0.015em;
    line-height: 1.22;
  }

  .desk-header__subtitle {
    margin: 0.45rem 0 0;
    color: var(--featured-muted);
    font-size: 0.85rem;
    line-height: 1.6;
  }

  .desk-header__links {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.9rem;
  }

  .desk-masonry {
    column-count: 1;
    column-gap: 1.15rem;
    padding: 0.4rem 0.15rem 0.25rem;
  }

  .desk-masonry--single {
    max-width: 36rem;
    margin-inline: auto;
  }

  .postcard {
    position: relative;
    break-inside: avoid;
    page-break-inside: avoid;
    display: flex;
    flex-direction: column;
    margin-bottom: 1.15rem;
    padding: 1.05rem 1.25rem 1rem;
    border: 1px solid var(--featured-line);
    border-radius: 0.45rem;
    background:
      radial-gradient(circle at 100% 0%, var(--featured-warm-soft), transparent 46%),
      var(--featured-paper);
    box-shadow:
      0 1px 2px rgb(15 23 42 / 0.04),
      0 8px 22px -16px rgb(15 23 42 / 0.16);
    transition:
      transform 240ms cubic-bezier(0.22, 1, 0.36, 1),
      box-shadow 220ms ease,
      border-color 180ms ease,
      background-color 180ms ease;
  }

  .postcard[data-tilt='0'] { transform: rotate(-0.48deg); }
  .postcard[data-tilt='1'] { transform: rotate(0.42deg); }
  .postcard[data-tilt='2'] { transform: rotate(-0.28deg); }
  .postcard[data-tilt='3'] { transform: rotate(0.5deg); }

  .postcard:hover {
    z-index: 2;
    transform: rotate(0deg) translateY(-3px);
    border-color: var(--featured-warm-border);
    background: var(--featured-paper-hover);
    box-shadow:
      0 4px 12px -6px rgb(15 23 42 / 0.08),
      0 18px 34px -20px rgb(15 23 42 / 0.24);
  }

  /* Translucent washi masking tape strip on pinned comments */
  .postcard--pinned::before,
  .deck-card--pinned::before {
    content: "";
    position: absolute;
    top: -0.45rem;
    left: 1.65rem;
    width: 3.1rem;
    height: 0.92rem;
    background: var(--featured-warm-soft);
    border-left: 1px dotted var(--featured-warm-border);
    border-right: 1px dotted var(--featured-warm-border);
    box-shadow: 0 1px 3px rgb(15 23 42 / 0.06);
    transform: rotate(-3deg);
    pointer-events: none;
  }

  /* Top postal slip header: prevents postmark from EVER overlapping text */
  .postcard__slip {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    margin-bottom: 0.75rem;
  }

  .postcard__slip-left {
    display: inline-flex;
    align-items: center;
    gap: 0.45rem;
    min-width: 0;
  }

  .postcard__index {
    color: var(--featured-subtle);
    font-family: var(--featured-mono);
    font-size: 0.7rem;
    font-weight: 600;
    letter-spacing: 0.03em;
  }

  .postcard__pin-seal {
    padding: 0.08rem 0.38rem;
    border: 1px solid var(--featured-warm-border);
    border-radius: 0.22rem;
    color: var(--featured-warm);
    font-size: 0.64rem;
    font-weight: 700;
    line-height: 1.3;
  }

  /* Authentic minimalist postal cancellation mark */
  .postmark {
    display: inline-flex;
    align-items: center;
    gap: 0.15rem;
    color: var(--featured-subtle);
    font-family: var(--featured-mono);
    line-height: 1;
    opacity: 0.82;
    user-select: none;
  }

  .postmark__ring {
    display: inline-flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    width: 2.75rem;
    height: 2.75rem;
    border-radius: 999px;
    border: 1px dashed var(--featured-line-strong);
    box-shadow: inset 0 0 0 2px transparent, inset 0 0 0 3px var(--featured-line);
    transform: rotate(9deg);
    gap: 0.12rem;
  }

  .postmark__ring strong {
    color: var(--featured-muted);
    font-size: 0.62rem;
    font-weight: 700;
    letter-spacing: 0.02em;
  }

  .postmark__ring span {
    font-size: 0.52rem;
    letter-spacing: 0.05em;
  }

  .postmark__waves {
    margin-left: -0.2rem;
    opacity: 0.55;
  }

  .postcard__body {
    flex: 1 1 auto;
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .postcard__body :global(.comment-next-comment-content) {
    margin-top: 0;
    color: var(--featured-text);
    font-size: 0.93rem;
    line-height: 1.82;
  }

  .postcard__body :global(.comment-next-comment-content p:first-child) {
    margin-top: 0;
  }

  .postcard__body :global(.comment-next-comment-content p:last-child) {
    margin-bottom: 0;
  }

  /* Expressive serif pull-quote scale for short one-liners */
  .postcard__body--short {
    padding: 0.25rem 0 0.35rem;
  }

  .postcard__body--short :global(.comment-next-comment-content) {
    font-family: var(--featured-serif);
    font-size: 1.12rem;
    line-height: 1.68;
    letter-spacing: 0.01em;
  }

  /* Tactile Polaroid print mat for sticker / image-only comments */
  .postcard__body--media {
    display: flex;
    justify-content: flex-start;
    padding: 0.15rem 0 0.2rem;
  }

  .postcard__polaroid {
    display: inline-flex;
    flex-direction: column;
    gap: 0.42rem;
    margin: 0;
    padding: 0.5rem 0.5rem 0.62rem;
    border: 1px solid var(--featured-line);
    border-radius: 0.28rem;
    background: var(--featured-surface);
    box-shadow: 0 6px 16px -10px rgb(15 23 42 / 0.24);
    transform: rotate(-1.2deg);
    transition: transform 200ms ease;
  }

  .postcard:hover .postcard__polaroid {
    transform: rotate(0deg);
  }

  .postcard__polaroid-frame {
    line-height: 0;
  }

  .postcard__polaroid-frame :global(img) {
    max-width: 9.5rem;
    max-height: 9.5rem;
    border-radius: 0.2rem;
  }

  .postcard__polaroid figcaption {
    color: var(--featured-subtle);
    font-family: var(--featured-mono);
    font-size: 0.64rem;
    letter-spacing: 0.05em;
    text-align: center;
  }

  /* Perforated tear-off footer */
  .postcard__foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.65rem;
    min-width: 0;
    margin-top: 1rem;
    padding-top: 0.8rem;
    border-top: 1px dashed var(--featured-line-strong);
  }

  .postcard__author {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    min-width: 0;
    flex: 1 1 auto;
  }

  .postcard__avatar {
    flex: none;
    line-height: 0;
  }

  .postcard__avatar a {
    display: inline-flex;
    border-radius: 999px;
    text-decoration: none;
  }

  .postcard__identity {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.32rem;
    min-width: 0;
  }

  .postcard__name {
    max-width: 100%;
    overflow: hidden;
    color: var(--featured-text);
    font-size: 0.82rem;
    font-weight: 700;
    line-height: 1.25;
    text-decoration: none;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  a.postcard__name:hover {
    color: var(--featured-warm);
  }

  /* Quiet borderless editorial source link — zero pill soup! */
  .postcard__origin {
    display: inline-flex;
    align-items: center;
    gap: 0.18rem;
    flex: 0 1 auto;
    min-width: 0;
    max-width: 44%;
    color: var(--featured-subtle);
    font-size: 0.74rem;
    font-weight: 560;
    line-height: 1.3;
    text-decoration: none;
    transition: color 150ms ease;
  }

  a.postcard__origin:hover {
    color: var(--featured-warm);
  }

  .postcard__origin-text {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  /* =========================================================
     MODE 2: INTERACTIVE LETTER DECK (来信卡叠)
     ========================================================= */
  .deck-shell {
    display: grid;
    grid-template-columns: minmax(0, 1.35fr) minmax(15rem, 0.85fr);
    gap: clamp(1.25rem, 3cqi, 2rem);
    align-items: center;
    padding: clamp(1.15rem, 3cqi, 1.85rem);
    border: 1px solid var(--featured-line);
    border-radius: 1.15rem;
    background:
      radial-gradient(circle at 20% 15%, var(--featured-accent-soft), transparent 55%),
      var(--featured-surface);
  }

  .deck-shell--single {
    grid-template-columns: minmax(0, 1fr);
  }

  .deck-stage {
    position: relative;
    min-height: 19.5rem;
    padding: 0.85rem 1.25rem 1.5rem 0.15rem;
  }

  .deck-card {
    position: absolute;
    inset: 0.55rem 1.25rem 1.35rem 0;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    padding: 1.25rem 1.35rem 1.1rem;
    border: 1px solid var(--featured-line-strong);
    border-radius: 0.85rem;
    background: var(--featured-paper);
    box-shadow: 0 16px 34px -22px rgb(15 23 42 / 0.28);
    transition:
      transform 340ms cubic-bezier(0.22, 1, 0.36, 1),
      opacity 260ms ease,
      background-color 240ms ease;
  }

  .deck-card[data-pos='0'] {
    z-index: 4;
    transform: translate3d(0, 0, 0) rotate(0deg) scale(1);
    opacity: 1;
  }

  .deck-card[data-pos='1'] {
    z-index: 3;
    transform: translate3d(0.85rem, 0.65rem, 0) rotate(1.6deg) scale(0.965);
    opacity: 0.72;
  }

  .deck-card[data-pos='2'] {
    z-index: 2;
    transform: translate3d(1.6rem, 1.25rem, 0) rotate(3.1deg) scale(0.93);
    opacity: 0.4;
  }

  .deck-card[data-pos='3'] {
    z-index: 1;
    transform: translate3d(2rem, 1.6rem, 0) rotate(4deg) scale(0.9);
    opacity: 0;
    pointer-events: none;
  }

  .deck-card__counter {
    display: inline-flex;
    padding: 0.15rem 0.5rem;
    border-radius: 999px;
    background: var(--featured-accent-soft);
    color: var(--featured-accent);
    font-family: var(--featured-mono);
    font-size: 0.68rem;
    font-weight: 700;
  }

  .deck-card__hit {
    position: absolute;
    inset: 0;
    border: 0;
    border-radius: inherit;
    background: transparent;
    cursor: pointer;
  }

  .deck-rail {
    display: flex;
    flex-direction: column;
    gap: 1rem;
    min-width: 0;
  }

  .deck-rail__title-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.55rem;
  }

  .deck-rail__head p {
    margin: 0.4rem 0 0;
    color: var(--featured-muted);
    font-size: 0.8rem;
    line-height: 1.55;
  }

  .deck-list {
    display: flex;
    flex-direction: column;
    gap: 0.2rem;
  }

  .deck-list__item {
    display: flex;
    align-items: center;
    gap: 0.55rem;
    width: 100%;
    padding: 0.45rem 0.55rem;
    border: 1px solid transparent;
    border-radius: 0.55rem;
    background: transparent;
    color: var(--featured-muted);
    font: inherit;
    text-align: left;
    cursor: pointer;
    transition: background-color 140ms ease, border-color 140ms ease, color 140ms ease;
  }

  .deck-list__item:hover {
    background: var(--featured-accent-soft);
    color: var(--featured-text);
  }

  .deck-list__item[aria-selected='true'] {
    border-color: var(--featured-accent-border);
    background: var(--featured-accent-soft);
    color: var(--featured-text);
  }

  .deck-list__avatar {
    flex: none;
    line-height: 0;
  }

  .deck-list__text {
    display: flex;
    flex-direction: column;
    min-width: 0;
    flex: 1 1 auto;
  }

  .deck-list__text strong {
    overflow: hidden;
    font-size: 0.78rem;
    font-weight: 700;
    line-height: 1.25;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .deck-list__text span {
    overflow: hidden;
    color: var(--featured-subtle);
    font-size: 0.72rem;
    line-height: 1.3;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .deck-list__date {
    flex: none;
    color: var(--featured-subtle);
    font-family: var(--featured-mono);
    font-size: 0.66rem;
  }

  .deck-actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.45rem;
  }

  .deck-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-height: 2.1rem;
    padding: 0 0.85rem;
    border: 1px solid var(--featured-line-strong);
    border-radius: 0.55rem;
    background: var(--featured-surface);
    color: var(--featured-text);
    font: inherit;
    font-size: 0.78rem;
    font-weight: 650;
    cursor: pointer;
    transition: border-color 140ms ease, color 140ms ease, transform 120ms ease;
  }

  .deck-btn:hover {
    border-color: var(--featured-accent);
    color: var(--featured-accent);
  }

  .deck-btn:active {
    transform: scale(0.97);
  }

  .deck-btn--primary {
    border-color: var(--featured-text);
    background: var(--featured-text);
    color: var(--featured-surface);
  }

  .deck-btn--primary:hover {
    opacity: 0.9;
    color: var(--featured-surface);
  }

  .deck-btn--icon {
    width: 2.1rem;
    padding: 0;
  }

  .deck-links {
    display: flex;
    flex-wrap: wrap;
    gap: 0.9rem;
  }

  /* =========================================================
     MODE 3: EDITORIAL MARGINALIA (书刊边注索引)
     ========================================================= */
  .editorial-shell {
    border-top: 2px solid var(--featured-text);
    border-bottom: 1px solid var(--featured-line-strong);
    padding: 1.35rem clamp(0.25rem, 1.5cqi, 0.75rem);
  }

  .editorial-masthead {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    gap: 0.5rem 1rem;
    padding-bottom: 1rem;
    border-bottom: 1px solid var(--featured-line);
  }

  .editorial-masthead__right {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.85rem;
  }

  .editorial-masthead__count {
    color: var(--featured-subtle);
    font-family: var(--featured-mono);
    font-size: 0.74rem;
  }

  .editorial-hero {
    display: grid;
    grid-template-columns: 6.5rem minmax(0, 1fr);
    gap: 1.25rem;
    padding: 1.5rem 0;
    border-bottom: 1px solid var(--featured-line);
  }

  .editorial-hero__rail {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
    color: var(--featured-subtle);
    font-size: 0.74rem;
  }

  .editorial-hero__num {
    color: var(--featured-accent);
    font-family: var(--featured-serif);
    font-size: 2.2rem;
    font-weight: 700;
    line-height: 0.9;
    letter-spacing: -0.04em;
  }

  .editorial-hero__rail time {
    font-family: var(--featured-mono);
    font-size: 0.68rem;
  }

  .editorial-hero__quote :global(.comment-next-comment-content) {
    margin-top: 0;
    color: var(--featured-text);
    font-family: var(--featured-serif);
    font-size: clamp(1.08rem, 2.3cqi, 1.32rem);
    line-height: 1.75;
  }

  .editorial-hero__attr {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem 0.65rem;
    margin-top: 0.9rem;
  }

  .editorial-hero__dash {
    color: var(--featured-subtle);
    font-size: 0.75rem;
  }

  .editorial-list {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .editorial-row {
    position: relative;
    display: grid;
    grid-template-columns: 7.25rem minmax(0, 1fr) auto;
    align-items: start;
    gap: 0.85rem 1.25rem;
    padding: 1.15rem 0;
    border-bottom: 1px solid var(--featured-line);
  }

  .editorial-row:last-child {
    border-bottom: 0;
  }

  .editorial-row::before {
    content: "";
    position: absolute;
    left: -0.65rem;
    top: 1.15rem;
    bottom: 1.15rem;
    width: 2px;
    border-radius: 2px;
    background: var(--featured-accent);
    opacity: 0;
    transform: scaleY(0.4);
    transition: opacity 160ms ease, transform 180ms ease;
  }

  .editorial-row:hover::before {
    opacity: 1;
    transform: scaleY(1);
  }

  .editorial-row__who {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    min-width: 0;
  }

  .editorial-row__who-meta {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  .editorial-row__who-meta time {
    color: var(--featured-subtle);
    font-family: var(--featured-mono);
    font-size: 0.68rem;
  }

  .editorial-row__body {
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .editorial-row__body :global(.comment-next-comment-content) {
    margin-top: 0;
    color: var(--featured-text);
    font-size: 0.92rem;
    line-height: 1.78;
  }

  .editorial-row__sub {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.45rem;
    margin-top: 0.45rem;
  }

  .editorial-row__link {
    display: inline-flex;
    align-items: center;
    gap: 0.2rem;
    max-width: 10.5rem;
    padding: 0.2rem 0.45rem;
    border-radius: 0.35rem;
    color: var(--featured-subtle);
    font-size: 0.74rem;
    font-weight: 600;
    text-decoration: none;
    transition: color 140ms ease, background-color 140ms ease;
  }

  .editorial-row:hover a.editorial-row__link {
    background: var(--featured-accent-soft);
    color: var(--featured-accent);
  }

  /* =========================================================
     SHARED PAGINATION, STATES & SKELETON
     ========================================================= */
  .featured-pagination {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 0.65rem;
    margin-top: 1.25rem;
  }

  .featured-page-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.22rem;
    min-height: 2rem;
    padding: 0 0.85rem;
    border: 1px solid var(--featured-line-strong);
    border-radius: 999px;
    background: var(--featured-paper);
    color: var(--featured-text);
    font: inherit;
    font-size: 0.78rem;
    font-weight: 600;
    cursor: pointer;
    transition: border-color 140ms ease, color 140ms ease;
  }

  .featured-page-btn:hover:not(:disabled) {
    border-color: var(--featured-warm);
    color: var(--featured-warm);
  }

  .featured-page-btn:disabled {
    opacity: 0.42;
    cursor: not-allowed;
  }

  .featured-page-info {
    min-width: 3.5rem;
    color: var(--featured-muted);
    font-family: var(--featured-mono);
    font-size: 0.76rem;
    text-align: center;
  }

  .featured-state {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 0.45rem;
    padding: 2.6rem 1.25rem;
    border: 1px dashed var(--featured-line-strong);
    border-radius: 0.65rem;
    background: var(--featured-paper);
    color: var(--featured-muted);
    text-align: center;
  }

  .featured-state p {
    margin: 0;
  }

  .featured-state__stamp {
    padding: 0.2rem 0.6rem;
    border: 1.5px dashed var(--featured-warm-border);
    border-radius: 0.3rem;
    color: var(--featured-warm);
    font-family: var(--featured-mono);
    font-size: 0.7rem;
    font-weight: 700;
    letter-spacing: 0.12em;
    transform: rotate(-4deg);
    margin-bottom: 0.25rem;
  }

  .featured-state__title {
    color: var(--featured-text);
    font-size: 0.9rem;
    font-weight: 700;
  }

  .featured-state__hint {
    max-width: 24rem;
    font-size: 0.78rem;
    line-height: 1.55;
  }

  .featured-state--error {
    color: var(--comment-next-error-color, #dc2626);
  }

  .featured-retry-btn {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    margin-top: 0.35rem;
    min-height: 2rem;
    padding: 0 0.85rem;
    border: 1px solid var(--featured-line-strong);
    border-radius: 999px;
    background: var(--featured-surface);
    color: var(--featured-text);
    font: inherit;
    font-size: 0.78rem;
    font-weight: 600;
    cursor: pointer;
  }

  .postcard--skeleton {
    transform: none !important;
    pointer-events: none;
  }

  .skeleton-lines,
  .editorial-loading {
    display: grid;
    gap: 0.55rem;
    width: 100%;
    padding: 1rem 0;
  }

  .skeleton {
    display: block;
    height: 0.85rem;
    border-radius: 0.3rem;
    background: var(--featured-line);
    animation: comment-featured-pulse 1.5s ease-in-out infinite;
  }

  .skeleton--line { width: 100%; }
  .skeleton--short { width: 60%; }

  .editorial-link:focus-visible,
  .postcard__name:focus-visible,
  .postcard__origin:focus-visible,
  .deck-list__item:focus-visible,
  .deck-btn:focus-visible,
  .deck-card__hit:focus-visible,
  .editorial-row__link:focus-visible,
  .featured-page-btn:focus-visible,
  .featured-retry-btn:focus-visible {
    outline: 2px solid var(--featured-accent);
    outline-offset: 2px;
  }

  @keyframes comment-featured-pulse {
    0%, 100% { opacity: 0.75; }
    50% { opacity: 0.35; }
  }

  @supports (color: color-mix(in srgb, black, white)) {
    .featured-root {
      --featured-muted: color-mix(in srgb, var(--featured-text) 62%, var(--featured-surface));
      --featured-subtle: color-mix(in srgb, var(--featured-text) 46%, var(--featured-surface));
      --featured-line: color-mix(in srgb, var(--featured-text) 10%, var(--featured-surface));
      --featured-line-strong: color-mix(in srgb, var(--featured-text) 18%, var(--featured-surface));
      --featured-paper: color-mix(in srgb, var(--featured-warm) 2.6%, var(--featured-surface));
      --featured-paper-hover: color-mix(in srgb, var(--featured-warm) 1%, var(--featured-surface));
      --featured-accent-soft: color-mix(in srgb, var(--featured-accent) 9%, var(--featured-surface));
      --featured-accent-border: color-mix(in srgb, var(--featured-accent) 28%, var(--featured-surface));
      --featured-warm-soft: color-mix(in srgb, var(--featured-warm) 11%, transparent);
      --featured-warm-border: color-mix(in srgb, var(--featured-warm) 36%, transparent);
    }
  }

  @container (min-width: 38rem) {
    .desk-masonry:not(.desk-masonry--single) {
      column-count: 2;
    }
  }

  @container (max-width: 44rem) {
    .deck-shell {
      grid-template-columns: minmax(0, 1fr);
    }

    .deck-stage {
      min-height: 18rem;
    }
  }

  @container (max-width: 34rem) {
    .desk-header {
      align-items: flex-start;
      flex-direction: column;
    }

    .postcard[data-tilt] {
      transform: none;
    }

    .editorial-hero,
    .editorial-row {
      grid-template-columns: minmax(0, 1fr);
      gap: 0.55rem;
    }

    .editorial-row::before {
      display: none;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .postcard,
    .postcard__polaroid,
    .deck-card,
    .deck-btn,
    .featured-arrow,
    .editorial-row::before,
    .skeleton {
      animation: none;
      transition: none;
      transform: none;
    }
  }
</style>
