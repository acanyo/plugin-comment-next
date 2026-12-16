// @vitest-environment jsdom

import { flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import './CommentWidget.svelte';
import CommentNextBaseComposer from './CommentNextBaseComposer.svelte';
import CommentNextRoot from './CommentNextRoot.svelte';
import { clearMemoryAchievementBaseline } from './services/reader-achievements';
import type { CommentNextEmotePack } from './types/emote';

let mounted: ReturnType<typeof mount> | undefined;

type ResizeCallback = (
  entries: Array<{ target: Element; contentRect: { width: number } }>
) => void;

function stubContainerWidth(initialWidth: number) {
  let currentWidth = initialWidth;
  const observers: Array<{ target: Element; callback: ResizeCallback }> = [];

  vi.stubGlobal(
    'ResizeObserver',
    class {
      private callback: ResizeCallback;
      constructor(callback: ResizeCallback) {
        this.callback = callback;
      }
      observe(target: Element) {
        observers.push({ target, callback: this.callback });
        this.callback([{ target, contentRect: { width: currentWidth } }]);
      }
      disconnect() {}
    }
  );

  return {
    setWidth(nextWidth: number) {
      currentWidth = nextWidth;
      for (const item of observers) {
        item.callback([
          { target: item.target, contentRect: { width: nextWidth } },
        ]);
      }
      flushSync();
    },
  };
}

const sampleEmotePacks: CommentNextEmotePack[] = [
  {
    id: 'pack-1',
    name: '默认',
    provider: 'OWO',
    type: 'emoticon',
    items: [
      {
        id: 'smile-1',
        label: '微笑',
        type: 'emoticon',
        value: '😊',
      },
    ],
  },
];

beforeEach(() => {
  clearMemoryAchievementBaseline();
  localStorage.clear();
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }));
  HTMLElement.prototype.scrollIntoView = vi.fn();
  HTMLDialogElement.prototype.showModal = vi.fn(function (
    this: HTMLDialogElement
  ) {
    this.open = true;
  });
  HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) {
    this.open = false;
  });
});

afterEach(async () => {
  if (mounted) {
    await unmount(mounted);
    mounted = undefined;
  }
  document.body.replaceChildren();
  localStorage.clear();
  sessionStorage.clear();
  clearMemoryAchievementBaseline();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Mobile & narrow container layout optimizations', () => {
  it('collapses OnThisDay into a single-row disclosure paired with Achievements on narrow containers and hides the dock when both are empty', async () => {
    const controller = stubContainerWidth(343);

    let memoriesEnabled = true;
    let achievementsEnabled = true;

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url =
          typeof input === 'string'
            ? input
            : input instanceof URL
              ? input.href
              : input.url;
        if (url.includes('/apis/api.commentnext.xhhao.com/v1alpha1/config')) {
          return Response.json({
            basic: {
              enableOnThisDay: memoriesEnabled,
              enableReaderAchievements: achievementsEnabled,
            },
            reaction: { enabled: true, subjectEnabled: true },
          });
        }
        if (url.includes('/actuator/globalinfo')) {
          return Response.json({ allowAnonymousComments: true });
        }
        if (url.includes('/emotes')) {
          return Response.json({});
        }
        if (url.includes('/users/-/permissions')) {
          return Response.json({ uiPermissions: [] });
        }
        if (url.includes('/users/-')) {
          return Response.json({
            user: {
              metadata: { name: 'alice' },
              spec: { displayName: '林深' },
            },
          });
        }
        if (url.includes('/reader-memories')) {
          return Response.json({
            enabled: memoriesEnabled,
            readerKey: 'rk_alice',
            today: '2026-12-15',
            items: memoriesEnabled
              ? [
                  {
                    id: 'm1',
                    type: 'comment',
                    year: 2025,
                    yearsAgo: 1,
                    daysAgo: 365,
                    excerpt: '去年的冬日记录',
                    articleTitle: '冬日手记',
                    url: '/posts/winter#c1',
                  },
                ]
              : [],
          });
        }
        if (url.includes('/reader-achievements')) {
          return Response.json({
            enabled: achievementsEnabled,
            readerKey: 'rk_alice',
            displayName: '林深',
            badges: [],
            items: [
              {
                id: 'first-comment',
                label: '初来乍到',
                description: '发表第 1 条评论',
                progress: 1,
                target: 1,
                unit: '条',
                unlocked: true,
              },
            ],
          });
        }
        return Response.json({
          items: [],
          total: 0,
          page: 1,
          size: 20,
          totalPages: 1,
        });
      })
    );

    mounted = mount(CommentNextRoot, {
      target: document.body,
      props: {
        group: 'content.halo.run',
        kind: 'Post',
        version: 'v1alpha1',
        name: 'post-mobile-1',
        showComments: true,
      },
    });

    await vi.waitFor(() => {
      expect(
        document.querySelector('.comment-next-reader-dock-compact')
      ).not.toBeNull();
      expect(
        document.querySelector('.comment-next-otd-compact-trigger')
      ).not.toBeNull();
      expect(
        document.querySelector('.comment-next-achievements-trigger-compact')
      ).not.toBeNull();
    });

    // Collapsed by default on narrow container
    const otdTrigger = document.querySelector<HTMLButtonElement>(
      '.comment-next-otd-compact-trigger'
    );
    expect(otdTrigger?.getAttribute('aria-expanded')).toBe('false');
    expect(document.querySelector('.comment-next-on-this-day')).toBeNull();

    expect(otdTrigger?.textContent).not.toContain('去年的冬日记录');
    controller.setWidth(577);
    expect(otdTrigger?.textContent).toContain('去年的冬日记录');
    expect(otdTrigger?.getAttribute('aria-expanded')).toBe('false');
    controller.setWidth(576);
    expect(otdTrigger?.textContent).not.toContain('去年的冬日记录');

    // Expand OnThisDay details, write today preserves draft & focuses editor
    const editor = document.querySelector<HTMLElement>(
      '[contenteditable="true"]'
    );
    expect(editor).not.toBeNull();
    if (editor) {
      editor.textContent = '已有草稿';
      editor.dispatchEvent(new Event('input', { bubbles: true }));
    }

    otdTrigger?.click();
    flushSync();
    expect(otdTrigger?.getAttribute('aria-expanded')).toBe('true');
    expect(document.body.textContent).toContain('去年的冬日记录');

    const writeBtn = document.querySelector<HTMLButtonElement>(
      '.comment-next-otd-write-btn'
    );
    writeBtn?.click();
    flushSync();
    expect(document.activeElement).toBe(editor);
    expect(editor?.textContent).toBe('已有草稿');
    expect(otdTrigger?.getAttribute('aria-expanded')).toBe('false');

    // Dismiss OnThisDay -> only achievements stays active
    otdTrigger?.click();
    flushSync();
    document
      .querySelector<HTMLButtonElement>('.comment-next-otd-dismiss')
      ?.click();
    flushSync();
    expect(
      document.querySelector('.comment-next-otd-compact-trigger')
    ).toBeNull();
    expect(
      document.querySelector('.comment-next-reader-dock-empty')
    ).toBeNull();

    // When both features have no visible entries, dock gets empty class (no empty row)
    await unmount(mounted);
    memoriesEnabled = false;
    achievementsEnabled = false;
    mounted = mount(CommentNextRoot, {
      target: document.body,
      props: {
        group: 'content.halo.run',
        kind: 'Post',
        version: 'v1alpha1',
        name: 'post-mobile-empty',
        showComments: true,
      },
    });
    await vi.waitFor(() => {
      expect(document.querySelector('form')).not.toBeNull();
    });
    await tick();
    expect(
      document.querySelector('.comment-next-otd-compact-trigger')
    ).toBeNull();
    expect(
      document.querySelector('.comment-next-achievements-trigger')
    ).toBeNull();
  });

  it('uses a single-line composer toolbar with expandable tray (zero duplicated controls), preserves selection, moves image on ultra-narrow, and keeps active option feedback visible', async () => {
    const controller = stubContainerWidth(343);
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json({
          user: { metadata: { name: 'alice' }, spec: { displayName: '林深' } },
        })
      )
    );

    const onOpenDrawing = vi.fn();

    mounted = mount(CommentNextBaseComposer, {
      target: document.body,
      props: {
        loggedIn: true,
        enablePrivate: true,
        allowImages: true,
        emotePacks: sampleEmotePacks,
        uploadConfig: {
          enabled: true,
          authenticatedProvider: 'HALO_ATTACHMENT',
        },
        aiConfig: {
          enabled: true,
          showWritingButton: true,
          mentionAutoReplyEnabled: true,
          foundationAvailable: true,
          assistantName: '评论助手',
        },
        variant: 'comment',
      },
    });

    await vi.waitFor(() => {
      expect(
        document.querySelector('.comment-next-footer-narrow')
      ).not.toBeNull();
    });

    // Primary row at 343px: smile + image + more (+), NO duplicate secondary controls in DOM while closed
    expect(
      document.querySelectorAll('[data-comment-next-tool="smile"]')
    ).toHaveLength(1);
    expect(
      document.querySelectorAll('[data-comment-next-tool="image"]')
    ).toHaveLength(1);
    const moreBtn = document.querySelector<HTMLButtonElement>(
      '[data-comment-next-tool="more"]'
    );
    expect(moreBtn).not.toBeNull();
    expect(
      document.querySelector('[data-comment-next-tool="spoiler"]')
    ).toBeNull();
    expect(document.querySelector('input[name="hidden"]')).toBeNull();

    // Pointerdown + click on '+' preserves editor focus/selection (does NOT steal focus)
    const editor = document.querySelector<HTMLElement>(
      '[contenteditable="true"]'
    );
    editor?.focus();
    expect(document.activeElement).toBe(editor);

    const pointerDownEvent = new Event('pointerdown', {
      bubbles: true,
      cancelable: true,
    });
    moreBtn?.dispatchEvent(pointerDownEvent);
    expect(pointerDownEvent.defaultPrevented).toBe(true);
    moreBtn?.dispatchEvent(
      new MouseEvent('click', { bubbles: true, detail: 1 })
    );
    flushSync();
    await tick();
    expect(document.activeElement).toBe(editor);

    // Close tray, then open via keyboard (Enter/Space -> detail: 0, no pointerdown)
    // Focus MUST move into the first enabled tool/option inside the tray, and Esc returns focus to '+'
    moreBtn?.focus();
    moreBtn?.dispatchEvent(
      new MouseEvent('click', { bubbles: true, detail: 1 })
    );
    flushSync();
    expect(document.querySelector('.comment-next-more-tray')).toBeNull();

    moreBtn?.dispatchEvent(
      new MouseEvent('click', { bubbles: true, detail: 0 })
    );
    flushSync();
    await tick();

    const tray = document.querySelector('.comment-next-more-tray');
    expect(tray).not.toBeNull();
    expect(tray?.contains(document.activeElement)).toBe(true);
    expect(tray?.textContent).toContain('防剧透');
    expect(tray?.textContent).toContain('涂鸦');
    expect(tray?.textContent).toContain('@评论助手');
    expect(tray?.textContent).toContain('AI 评论');
    expect(tray?.textContent).toContain('私密评论');
    expect(document.querySelectorAll('input[name="hidden"]')).toHaveLength(1);

    // Pointerdown on spoiler inside tray also preserves selection
    const spoilerBtn = tray?.querySelector<HTMLButtonElement>(
      '[data-comment-next-tool="spoiler"]'
    );
    const spoilerPointerDown = new Event('pointerdown', {
      bubbles: true,
      cancelable: true,
    });
    spoilerBtn?.dispatchEvent(spoilerPointerDown);
    expect(spoilerPointerDown.defaultPrevented).toBe(true);

    // Toggle private comment on, then close tray with Escape -> restores focus to '+' and keeps active chip visible!
    const privateInput = tray?.querySelector<HTMLInputElement>(
      'input[name="hidden"]'
    );
    privateInput?.click();
    flushSync();

    document.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })
    );
    flushSync();
    expect(document.querySelector('.comment-next-more-tray')).toBeNull();
    expect(document.activeElement).toBe(moreBtn);
    expect(
      document.querySelector('.comment-next-active-state-chip-private')
        ?.textContent
    ).toContain('私密评论');

    // Ultra-narrow (300px) moves image into the expandable tray without duplicating
    controller.setWidth(300);
    expect(
      document.querySelectorAll('[data-comment-next-tool="image"]')
    ).toHaveLength(0);
    moreBtn?.click();
    flushSync();
    expect(
      document.querySelectorAll('[data-comment-next-tool="image"]')
    ).toHaveLength(1);

    // Opening AI from tray closes tray while keeping AI panel open
    const aiTrayBtn = document.querySelector<HTMLButtonElement>(
      '.comment-next-tray-tool-ai'
    );
    aiTrayBtn?.click();
    flushSync();
    expect(document.querySelector('.comment-next-more-tray')).toBeNull();
    expect(
      document.querySelector('.comment-next-ai-panel-layer')
    ).not.toBeNull();

    // Expanding back to desktop width (>= 577px) restores inline full desktop controls
    controller.setWidth(760);
    expect(document.querySelector('.comment-next-footer-narrow')).toBeNull();
    expect(
      document.querySelector('[data-comment-next-tool="more"]')
    ).toBeNull();
    expect(document.querySelectorAll('input[name="hidden"]')).toHaveLength(1);
    expect(onOpenDrawing).not.toHaveBeenCalled();
  });

  it('keeps comment & reply actions on one line with a top-layer More menu on narrow containers without unmounting Report, Poster, or Manage', async () => {
    const controller = stubContainerWidth(343);

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url =
          typeof input === 'string'
            ? input
            : input instanceof URL
              ? input.href
              : input.url;
        if (url.includes('/apis/api.commentnext.xhhao.com/v1alpha1/config')) {
          return Response.json({
            basic: {
              enableOnThisDay: false,
              enableReaderAchievements: false,
              enableSharePoster: true,
            },
            report: {
              enabled: true,
              allowAnonymous: true,
              commentEnabled: true,
              replyEnabled: true,
            },
          });
        }
        if (url.includes('/actuator/globalinfo')) {
          return Response.json({ allowAnonymousComments: true });
        }
        if (url.includes('/emotes')) {
          return Response.json({});
        }
        if (url.includes('/users/-/permissions')) {
          return Response.json({
            uiPermissions: ['system:comments:manage'],
          });
        }
        if (url.includes('/users/-')) {
          return Response.json({
            user: {
              metadata: { name: 'admin' },
              spec: { displayName: '站长' },
            },
          });
        }
        if (url.includes('/comments')) {
          return Response.json({
            page: 1,
            size: 20,
            total: 1,
            totalPages: 1,
            hasNext: false,
            hasPrevious: false,
            items: [
              {
                metadata: {
                  name: 'comment-1',
                  creationTimestamp: '2026-12-15T08:00:00Z',
                },
                spec: {
                  content: '<p>主评论正文</p>',
                  approved: true,
                  creationTime: '2026-12-15T08:00:00Z',
                },
                permalink: '/posts/demo#comment-1',
                owner: {
                  name: 'reader-1',
                  displayName: '超长昵称读者测试名称不溢出',
                },
                stats: { upvote: 12, reply: 1 },
                replies: {
                  page: 1,
                  size: 10,
                  total: 1,
                  totalPages: 1,
                  hasNext: false,
                  hasPrevious: false,
                  items: [
                    {
                      metadata: {
                        name: 'reply-1',
                        creationTimestamp: '2026-12-15T08:10:00Z',
                      },
                      spec: {
                        content: '<p>嵌套回复正文</p>',
                        approved: true,
                        creationTime: '2026-12-15T08:10:00Z',
                      },
                      owner: {
                        name: 'reader-2',
                        displayName: '回复者',
                      },
                      stats: { upvote: 3 },
                    },
                  ],
                },
              },
            ],
          });
        }
        return Response.json({});
      })
    );

    mounted = mount(CommentNextRoot, {
      target: document.body,
      props: {
        group: 'content.halo.run',
        kind: 'Post',
        version: 'v1alpha1',
        name: 'post-mobile-comments',
        loggedIn: true,
        showComments: true,
      },
    });

    await vi.waitFor(() => {
      expect(
        document.querySelector('.comment-next-comment-actions-narrow')
      ).not.toBeNull();
      expect(
        document.querySelector('.comment-next-reply-actions-narrow')
      ).not.toBeNull();
    });

    // Secondary triggers are collapsed into '...' menus (not rendered inline)
    expect(document.querySelector('.comment-next-comment-anchor')).toBeNull();
    expect(document.querySelector('.comment-next-reply-anchor')).toBeNull();

    const moreTriggers = document.querySelectorAll<HTMLButtonElement>(
      '.comment-next-more-trigger'
    );
    expect(moreTriggers).toHaveLength(2);

    // 1. Open comment's More menu -> real <a> link + Poster + Report + Manage
    moreTriggers[0].click();
    flushSync();

    const menu = document.querySelector<HTMLElement>('[role="menu"]');
    expect(menu).not.toBeNull();
    const realLink =
      menu?.querySelector<HTMLAnchorElement>('a[role="menuitem"]');
    expect(realLink?.getAttribute('href')).toBe('/posts/demo#comment-1');
    expect(menu?.textContent).toContain('复制链接');
    expect(menu?.textContent).toContain('分享海报');
    expect(menu?.textContent).toContain('举报评论');
    expect(menu?.textContent).toContain('管理评论');

    // Escape closes menu and restores focus to trigger
    document.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })
    );
    flushSync();
    expect(document.querySelector('[role="menu"]')).toBeNull();
    expect(document.activeElement).toBe(moreTriggers[0]);

    // 2. Click Report inside More menu -> menu closes, Report dialog stays mounted & open!
    moreTriggers[0].click();
    flushSync();
    const reportMenuItem = Array.from(
      document.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')
    ).find((el) => el.textContent?.includes('举报评论'));
    reportMenuItem?.click();
    flushSync();

    expect(document.querySelector('[role="menu"]')).toBeNull();
    const reportDialog = document.querySelector<HTMLDialogElement>(
      '.comment-next-report-dialog-shell'
    );
    expect(reportDialog?.open).toBe(true);
    // Close report dialog before checking Poster & Manage
    document.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })
    );
    flushSync();

    // 3. Click Poster inside reply's More menu -> menu closes, Poster dialog stays mounted & open!
    moreTriggers[1].click();
    flushSync();
    const replyPosterItem = Array.from(
      document.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')
    ).find((el) => el.textContent?.includes('分享海报'));
    replyPosterItem?.click();
    flushSync();

    expect(document.querySelector('[role="menu"]')).toBeNull();
    const posterDialog = document.querySelector<HTMLDialogElement>(
      '.comment-next-poster-dialog'
    );
    expect(posterDialog?.open).toBe(true);
    posterDialog
      ?.querySelector<HTMLButtonElement>('.comment-next-poster-close')
      ?.click();
    flushSync();

    // 4. Click Manage inside comment's More menu -> menu closes, Manage panel stays mounted & open!
    moreTriggers[0].click();
    flushSync();
    const manageMenuItem = Array.from(
      document.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')
    ).find((el) => el.textContent?.includes('管理评论'));
    manageMenuItem?.click();
    flushSync();

    expect(document.querySelector('[role="menu"]')).toBeNull();
    expect(document.querySelector('.comment-next-manage')).not.toBeNull();

    // A wide thread moves the link out of the menu without duplicating it.
    controller.setWidth(820);
    const desktopLink = document.querySelector<HTMLAnchorElement>(
      '.comment-next-comment-anchor'
    );
    expect(desktopLink?.getAttribute('href')).toBe('/posts/demo#comment-1');
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    desktopLink?.click();
    await tick();
    expect(writeText).toHaveBeenCalledWith(
      new URL('/posts/demo#comment-1', location.href).href
    );
    expect(desktopLink?.getAttribute('aria-label')).toBe('已复制评论链接');
    expect(document.querySelector('.comment-next-reply-anchor')).not.toBeNull();
    expect(document.querySelector('.comment-next-manage')).not.toBeNull();
    document
      .querySelector<HTMLButtonElement>('.comment-next-more-trigger')
      ?.click();
    flushSync();
    const desktopMenu = document.querySelector('[role="menu"]');
    expect(desktopMenu?.querySelector('a')).toBeNull();
    expect(desktopMenu?.textContent).toContain('分享海报');
    expect(desktopMenu?.textContent).toContain('收起管理');
    controller.setWidth(576);
    expect(document.querySelector('.comment-next-comment-anchor')).toBeNull();
    expect(document.querySelector('[role="menu"]')).toBeNull();
  });

  it('trims reaction preview icons on ultra-narrow 320px nested replies (273px container) while preserving total counts including large counts', async () => {
    const controller = stubContainerWidth(273);
    let replyTotalMode: 'normal' | 'large' = 'normal';

    const makeReactionSummary = (counts: number[]) => ({
      targetType: 'REPLY',
      targetKey: 'reply-1',
      enabled: true,
      allowAnonymous: true,
      canReact: true,
      items: [
        {
          name: 'like',
          type: 'EMOJI',
          value: '👍',
          label: '点赞',
          count: counts[0],
          selected: true,
        },
        {
          name: 'dislike',
          type: 'EMOJI',
          value: '👎',
          label: '踩',
          count: counts[1],
          selected: false,
        },
        {
          name: 'happy',
          type: 'EMOJI',
          value: '😄',
          label: '开心',
          count: counts[2],
          selected: false,
        },
        {
          name: 'celebrate',
          type: 'EMOJI',
          value: '🎉',
          label: '庆祝',
          count: counts[3],
          selected: false,
        },
        {
          name: 'love',
          type: 'EMOJI',
          value: '💗',
          label: '喜欢',
          count: counts[4],
          selected: false,
        },
        {
          name: 'confused',
          type: 'EMOJI',
          value: '😳',
          label: '困惑',
          count: counts[5],
          selected: false,
        },
      ],
    });

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url =
          typeof input === 'string'
            ? input
            : input instanceof URL
              ? input.href
              : input.url;
        if (url.includes('/apis/api.commentnext.xhhao.com/v1alpha1/config')) {
          return Response.json({
            basic: {
              enableOnThisDay: false,
              enableReaderAchievements: false,
            },
            reaction: {
              enabled: true,
              allowAnonymous: true,
              subjectEnabled: false,
              commentEnabled: true,
              replyEnabled: true,
            },
          });
        }
        if (url.includes('/actuator/globalinfo')) {
          return Response.json({ allowAnonymousComments: true });
        }
        if (url.includes('/emotes')) {
          return Response.json({});
        }
        if (url.includes('/users/-/permissions')) {
          return Response.json({ uiPermissions: [] });
        }
        if (url.includes('/users/-')) {
          return new Response(null, { status: 401 });
        }
        if (url.includes('/target-reactions')) {
          const isReply = url.includes('REPLY');
          const counts =
            isReply && replyTotalMode === 'large'
              ? [600, 300, 200, 80, 34, 20]
              : [6, 5, 4, 3, 2, 1];
          return Response.json(makeReactionSummary(counts));
        }
        if (url.includes('/comments')) {
          return Response.json({
            page: 1,
            size: 20,
            total: 1,
            totalPages: 1,
            hasNext: false,
            hasPrevious: false,
            items: [
              {
                metadata: { name: 'comment-react' },
                spec: { content: '<p>带表情主评论</p>', approved: true },
                owner: { displayName: '主评论者' },
                stats: { reply: 1 },
                replies: {
                  page: 1,
                  size: 10,
                  total: 1,
                  totalPages: 1,
                  hasNext: false,
                  hasPrevious: false,
                  items: [
                    {
                      metadata: { name: 'reply-react' },
                      spec: {
                        content: '<p>满 6 表情嵌套回复</p>',
                        approved: true,
                      },
                      owner: { displayName: '回复者' },
                    },
                  ],
                },
              },
            ],
          });
        }
        return Response.json({});
      })
    );

    mounted = mount(CommentNextRoot, {
      target: document.body,
      props: {
        group: 'content.halo.run',
        kind: 'Post',
        version: 'v1alpha1',
        name: 'post-ultra-narrow-reactions',
        showComments: true,
      },
    });

    await vi.waitFor(() => {
      const replyReaction = document.querySelector(
        '.comment-next-reply-actions-narrow .comment-next-target-reaction-button'
      );
      expect(replyReaction?.textContent).toContain('21');
    });

    const commentReactionBtn = document.querySelector(
      '.comment-next-comment-actions-narrow .comment-next-target-reaction-button'
    );
    const replyReactionBtn = document.querySelector(
      '.comment-next-reply-actions-narrow .comment-next-target-reaction-button'
    );

    // At 273px container (320px viewport): nested reply trims to 1 preview icon + '+5' + '21'
    expect(
      replyReactionBtn?.querySelectorAll(
        '.comment-next-target-reaction-summary-icon'
      )
    ).toHaveLength(1);
    expect(
      replyReactionBtn?.querySelector(
        '.comment-next-target-reaction-summary-more'
      )?.textContent
    ).toBe('+5');
    expect(
      replyReactionBtn?.querySelector('.comment-next-target-reaction-count')
        ?.textContent
    ).toBe('21');
    expect(replyReactionBtn?.getAttribute('aria-label')).toBe(
      '查看或更改表情回应，共 21 个'
    );

    // Main comment at 273px trims to 2 preview icons + '+4' + '21'
    expect(
      commentReactionBtn?.querySelectorAll(
        '.comment-next-target-reaction-summary-icon'
      )
    ).toHaveLength(2);

    // Desktop width (760px) restores full 3 preview icons
    controller.setWidth(760);
    expect(
      document.querySelectorAll(
        '.comment-next-reply-actions .comment-next-target-reaction-summary-icon'
      )
    ).toHaveLength(3);

    // Large count (1234) on 273px nested reply hides the '+5' chip while keeping 1 icon and full '1234'
    await unmount(mounted);
    replyTotalMode = 'large';
    controller.setWidth(273);
    mounted = mount(CommentNextRoot, {
      target: document.body,
      props: {
        group: 'content.halo.run',
        kind: 'Post',
        version: 'v1alpha1',
        name: 'post-ultra-narrow-large-count',
        showComments: true,
      },
    });

    await vi.waitFor(() => {
      const btn = document.querySelector(
        '.comment-next-reply-actions-narrow .comment-next-target-reaction-button'
      );
      expect(btn?.textContent).toContain('1234');
    });

    const largeBtn = document.querySelector(
      '.comment-next-reply-actions-narrow .comment-next-target-reaction-button'
    );
    expect(
      largeBtn?.querySelectorAll('.comment-next-target-reaction-summary-icon')
    ).toHaveLength(1);
    expect(
      largeBtn?.querySelector('.comment-next-target-reaction-summary-more')
    ).toBeNull();
    expect(
      largeBtn?.querySelector('.comment-next-target-reaction-count')
        ?.textContent
    ).toBe('1234');
  });

  it('supports ShadowRoot keyboard ArrowDown/ArrowUp/Tab/Esc navigation in comment-widget ActionMenu and mounts global listeners only while open', async () => {
    stubContainerWidth(343);

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url =
          typeof input === 'string'
            ? input
            : input instanceof URL
              ? input.href
              : input.url;
        if (url.includes('/apis/api.commentnext.xhhao.com/v1alpha1/config')) {
          return Response.json({
            basic: {
              enableOnThisDay: false,
              enableReaderAchievements: false,
              enableSharePoster: true,
            },
            report: {
              enabled: true,
              allowAnonymous: true,
              commentEnabled: true,
              replyEnabled: true,
            },
          });
        }
        if (url.includes('/actuator/globalinfo')) {
          return Response.json({ allowAnonymousComments: true });
        }
        if (url.includes('/emotes')) {
          return Response.json({});
        }
        if (url.includes('/users/-/permissions')) {
          return Response.json({ uiPermissions: ['system:comments:manage'] });
        }
        if (url.includes('/users/-')) {
          return Response.json({
            user: {
              metadata: { name: 'admin' },
              spec: { displayName: '站长' },
            },
          });
        }
        if (url.includes('/comments')) {
          return Response.json({
            page: 1,
            size: 20,
            total: 2,
            totalPages: 1,
            hasNext: false,
            hasPrevious: false,
            items: [
              {
                metadata: { name: 'shadow-c1' },
                spec: { content: '<p>Shadow 评论 1</p>', approved: true },
                permalink: '/posts/shadow#c1',
                owner: { displayName: '读者一' },
                stats: { upvote: 2, reply: 0 },
              },
              {
                metadata: { name: 'shadow-c2' },
                spec: { content: '<p>Shadow 评论 2</p>', approved: true },
                permalink: '/posts/shadow#c2',
                owner: { displayName: '读者二' },
                stats: { upvote: 1, reply: 0 },
              },
            ],
          });
        }
        return Response.json({});
      })
    );

    const addDocListenerSpy = vi.spyOn(document, 'addEventListener');
    const removeDocListenerSpy = vi.spyOn(document, 'removeEventListener');

    const widgetEl = document.createElement('comment-widget');
    widgetEl.setAttribute('group', 'content.halo.run');
    widgetEl.setAttribute('kind', 'Post');
    widgetEl.setAttribute('name', 'post-shadow-menu');
    document.body.append(widgetEl);

    await vi.waitFor(() => {
      expect(
        widgetEl.shadowRoot?.querySelectorAll('.comment-next-more-trigger')
      ).toHaveLength(2);
    });

    const shadow = widgetEl.shadowRoot;
    expect(shadow).not.toBeNull();
    const triggers = shadow?.querySelectorAll<HTMLButtonElement>(
      '.comment-next-more-trigger'
    );
    const trigger = triggers?.[0];
    expect(trigger).toBeTruthy();

    // Record baseline listener counts BEFORE opening any menu (menus mount 0 idle listeners)
    const pointerAddsBefore = addDocListenerSpy.mock.calls.filter(
      ([type]) => type === 'pointerdown'
    ).length;
    const keydownAddsBefore = addDocListenerSpy.mock.calls.filter(
      ([type]) => type === 'keydown'
    ).length;

    // 1. Focus trigger and press ArrowDown -> must preventDefault (no page scroll), open menu, and focus 1st item inside ShadowRoot
    trigger?.focus();
    const triggerArrowDown = new KeyboardEvent('keydown', {
      key: 'ArrowDown',
      bubbles: true,
      cancelable: true,
    });
    trigger?.dispatchEvent(triggerArrowDown);
    expect(triggerArrowDown.defaultPrevented).toBe(true);

    await vi.waitFor(() => {
      expect(shadow?.querySelector('[role="menu"]')).not.toBeNull();
    });
    await tick();

    // Opening 1 menu attaches exactly 1 pointerdown + 1 keydown listener on document
    expect(
      addDocListenerSpy.mock.calls.filter(([type]) => type === 'pointerdown')
        .length
    ).toBe(pointerAddsBefore + 1);
    expect(
      addDocListenerSpy.mock.calls.filter(([type]) => type === 'keydown').length
    ).toBe(keydownAddsBefore + 1);

    const menu = shadow?.querySelector<HTMLElement>('[role="menu"]');
    const menuItems = Array.from(
      menu?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []
    );
    expect(menuItems.length).toBeGreaterThanOrEqual(4);
    expect(shadow?.activeElement).toBe(menuItems[0]);

    // 2. Press ArrowDown twice inside ShadowRoot -> must advance through items (NOT stay stuck on item 0)
    const down1 = new KeyboardEvent('keydown', {
      key: 'ArrowDown',
      bubbles: true,
      cancelable: true,
    });
    menuItems[0].dispatchEvent(down1);
    expect(down1.defaultPrevented).toBe(true);
    expect(shadow?.activeElement).toBe(menuItems[1]);

    const down2 = new KeyboardEvent('keydown', {
      key: 'ArrowDown',
      bubbles: true,
      cancelable: true,
    });
    menuItems[1].dispatchEvent(down2);
    expect(down2.defaultPrevented).toBe(true);
    expect(shadow?.activeElement).toBe(menuItems[2]);

    // ArrowUp moves back
    menuItems[2].dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'ArrowUp',
        bubbles: true,
        cancelable: true,
      })
    );
    expect(shadow?.activeElement).toBe(menuItems[1]);

    // 3. Escape closes menu, restores focus to trigger, and cleans up global listeners
    const pointerRemovesBefore = removeDocListenerSpy.mock.calls.filter(
      ([type]) => type === 'pointerdown'
    ).length;
    menuItems[1].dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Escape',
        bubbles: true,
        cancelable: true,
      })
    );
    flushSync();
    expect(shadow?.querySelector('[role="menu"]')).toBeNull();
    expect(shadow?.activeElement).toBe(trigger);
    expect(
      removeDocListenerSpy.mock.calls.filter(([type]) => type === 'pointerdown')
        .length
    ).toBe(pointerRemovesBefore + 1);

    // 4. Click open -> ArrowDown on trigger moves to item 0 -> Tab closes menu cleanly
    trigger?.dispatchEvent(
      new MouseEvent('click', { bubbles: true, detail: 1 })
    );
    flushSync();
    await tick();
    expect(shadow?.querySelector('[role="menu"]')).not.toBeNull();

    const arrowWhileOpen = new KeyboardEvent('keydown', {
      key: 'ArrowDown',
      bubbles: true,
      cancelable: true,
    });
    trigger?.dispatchEvent(arrowWhileOpen);
    expect(arrowWhileOpen.defaultPrevented).toBe(true);
    const reopenedItems = Array.from(
      shadow?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []
    );
    expect(shadow?.activeElement).toBe(reopenedItems[0]);

    reopenedItems[0].dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Tab', bubbles: true })
    );
    flushSync();
    expect(shadow?.querySelector('[role="menu"]')).toBeNull();

    widgetEl.remove();
  });
});
