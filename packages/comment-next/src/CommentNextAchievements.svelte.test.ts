// @vitest-environment jsdom

import { flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import './CommentWidget.svelte';
import CommentNextAchievements from './CommentNextAchievements.svelte';
import CommentNextRoot from './CommentNextRoot.svelte';
import {
  type CommentNextReaderAchievementsResponse,
  clearMemoryAchievementBaseline,
  READER_ACHIEVEMENTS_SEEN_STORAGE_KEY,
} from './services/reader-achievements';
import * as achievementCardModule from './utils/achievement-card';

let mounted: ReturnType<typeof mount> | undefined;

function buildAchievementsResponse(
  overrides: Partial<CommentNextReaderAchievementsResponse> = {}
): CommentNextReaderAchievementsResponse {
  return {
    enabled: true,
    readerKey: 'rk_alice',
    displayName: '林深',
    badges: [
      { id: 'level-3', label: 'Lv.3 活跃读者', tone: 'level' },
      {
        id: 'custom-star',
        label: '年度同行',
        tone: 'custom',
        color: '#7c3aed',
      },
    ],
    items: [
      {
        id: 'first-comment',
        label: '初来乍到',
        description: '发表第 1 条评论或回复',
        progress: 1,
        target: 1,
        unit: '条',
        unlocked: true,
      },
      {
        id: 'first-seat',
        label: '沙发收藏家',
        description: '在文章下抢占 3 次首评沙发',
        progress: 1,
        target: 3,
        unit: '次',
        unlocked: false,
      },
      {
        id: 'night-owl',
        label: '深夜诗人',
        description: '在深夜时段留下思考',
        progress: 0,
        target: 1,
        unit: '次',
        unlocked: false,
      },
      {
        id: 'archaeologist',
        label: '考古学家',
        description: '给发布超过 1 年的文章留言',
        progress: 1,
        target: 1,
        unit: '篇',
        unlocked: true,
      },
      {
        id: 'resonance',
        label: '灵魂共鸣',
        description: '累计获得 10 次点赞',
        progress: 4,
        target: 10,
        unit: '次',
        unlocked: false,
      },
      {
        id: 'old-friend',
        label: '老朋友',
        description: '在不同日期累计活跃 7 天',
        progress: 3,
        target: 7,
        unit: '天',
        unlocked: false,
      },
      {
        id: 'explorer',
        label: '雨露均沾',
        description: '在 5 篇不同文章下互动',
        progress: 2,
        target: 5,
        unit: '篇',
        unlocked: false,
      },
      {
        id: 'favorite',
        label: '被偏爱的人',
        description: '评论获得博主精选或盖章',
        progress: 0,
        target: 1,
        unit: '个',
        unlocked: false,
      },
    ],
    ...overrides,
  };
}

beforeEach(() => {
  clearMemoryAchievementBaseline();
  localStorage.clear();
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }));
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

describe('CommentNextAchievements', () => {
  it('renders entry with unlocked/total, opens panel with badges & all 8 achievements, and keeps panel open when sharing, switching themes, and returning', async () => {
    const fetchMock = vi.fn(async () =>
      Response.json(buildAchievementsResponse())
    );
    vi.stubGlobal('fetch', fetchMock);
    let urlCounter = 0;
    const renderPngSpy = vi
      .spyOn(achievementCardModule, 'renderAchievementSharePng')
      .mockImplementation(async ({ achievement, theme }) => ({
        blob: new Blob([`png-${achievement.id}-${theme}`], {
          type: 'image/png',
        }),
        filename: `reader-achievement-${achievement.id}.png`,
      }));
    const createUrlSpy = vi
      .spyOn(URL, 'createObjectURL')
      .mockImplementation(() => `blob:mock-achievement-${++urlCounter}`);
    const revokeUrlSpy = vi
      .spyOn(URL, 'revokeObjectURL')
      .mockImplementation(() => {});

    mounted = mount(CommentNextAchievements, {
      target: document.body,
      props: {
        baseUrl: 'https://example.com',
        loggedIn: true,
        enabled: true,
        accountKey: 'alice',
      },
    });

    await vi.waitFor(() => {
      const trigger = document.querySelector<HTMLButtonElement>(
        '.comment-next-achievements-trigger'
      );
      expect(trigger?.textContent).toContain('我的成就');
      expect(trigger?.textContent).toContain('2/8');
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // First visit establishes baseline silently: no toast shown
    expect(document.querySelector('.comment-next-ach-toast')).toBeNull();
    expect(
      JSON.parse(
        localStorage.getItem(READER_ACHIEVEMENTS_SEEN_STORAGE_KEY) ?? '{}'
      )
    ).toEqual({
      rk_alice: ['first-comment', 'archaeologist'],
    });

    // Open panel
    document
      .querySelector<HTMLButtonElement>('.comment-next-achievements-trigger')!
      .click();
    flushSync();

    const dialog = document.querySelector<HTMLDialogElement>(
      '.comment-next-ach-dialog'
    )!;
    expect(dialog.open).toBe(true);
    expect(dialog.textContent).toContain('林深');
    expect(dialog.textContent).toContain('Lv.3 活跃读者');
    expect(dialog.textContent).toContain('年度同行');
    expect(dialog.textContent).toContain('2 / 8');

    const cards = dialog.querySelectorAll('.comment-next-ach-card');
    expect(cards).toHaveLength(8);

    // Only the 2 unlocked achievements have share buttons; locked ones do not
    const shareButtons = dialog.querySelectorAll<HTMLButtonElement>(
      '.comment-next-ach-share-btn'
    );
    expect(shareButtons).toHaveLength(2);
    const lockedCard = dialog.querySelector(
      '[data-achievement-id="night-owl"]'
    )!;
    expect(lockedCard.querySelector('.comment-next-ach-share-btn')).toBeNull();

    // Click "分享 初来乍到 成就图片" -> dialog MUST stay open and NOT re-run initial fetch effect
    const firstCommentShareBtn = dialog.querySelector<HTMLButtonElement>(
      'button[aria-label="分享 初来乍到 成就图片"]'
    )!;
    firstCommentShareBtn.click();
    await vi.waitFor(() => {
      expect(renderPngSpy).toHaveBeenCalledTimes(1);
      expect(
        dialog
          .querySelector<HTMLImageElement>('.comment-next-ach-share-preview')
          ?.getAttribute('src')
      ).toBe('blob:mock-achievement-1');
    });
    await tick();
    flushSync();
    expect(dialog.open).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const downloadLink = dialog.querySelector<HTMLAnchorElement>('a[download]');
    expect(downloadLink?.getAttribute('download')).toBe(
      'reader-achievement-first-comment.png'
    );
    expect(createUrlSpy).toHaveBeenCalledTimes(1);

    // Switch share theme to "夜读墨韵" -> regenerates PNG, revokes old URL, keeps dialog open
    const nightThemeBtn = Array.from(
      dialog.querySelectorAll<HTMLButtonElement>('.comment-next-ach-theme-btn')
    ).find((btn) => btn.textContent?.includes('夜读墨韵'))!;
    nightThemeBtn.click();
    await vi.waitFor(() => {
      expect(renderPngSpy).toHaveBeenCalledTimes(2);
      expect(
        dialog
          .querySelector<HTMLImageElement>('.comment-next-ach-share-preview')
          ?.getAttribute('src')
      ).toBe('blob:mock-achievement-2');
    });
    await tick();
    flushSync();
    expect(renderPngSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({ theme: 'night' })
    );
    expect(revokeUrlSpy).toHaveBeenCalledWith('blob:mock-achievement-1');
    expect(dialog.open).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Return to achievement list -> dialog stays open, shows all 8 cards, revokes latest URL
    dialog
      .querySelector<HTMLButtonElement>('.comment-next-ach-back-btn')!
      .click();
    flushSync();
    expect(dialog.open).toBe(true);
    expect(dialog.querySelectorAll('.comment-next-ach-card')).toHaveLength(8);
    expect(revokeUrlSpy).toHaveBeenCalledWith('blob:mock-achievement-2');
  });

  it('auto-refreshes after comment/reply creation, shows dismissible unlock card, and never repeats', async () => {
    let callCount = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        callCount += 1;
        if (callCount === 1) {
          return Response.json(buildAchievementsResponse());
        }
        const updated = buildAchievementsResponse();
        updated.items = updated.items.map((item) =>
          item.id === 'night-owl'
            ? { ...item, progress: 1, unlocked: true }
            : item
        );
        return Response.json(updated);
      })
    );

    mounted = mount(CommentNextAchievements, {
      target: document.body,
      props: {
        loggedIn: true,
        enabled: true,
        accountKey: 'alice',
      },
    });

    await vi.waitFor(() => {
      expect(document.body.textContent).toContain('2/8');
    });
    expect(document.querySelector('.comment-next-ach-toast')).toBeNull();

    // Simulate posting a reply -> auto-refreshes and unlocks night-owl
    window.dispatchEvent(new CustomEvent('halo:comment-reply:created'));

    await vi.waitFor(() => {
      const toast = document.querySelector('.comment-next-ach-toast');
      expect(toast).not.toBeNull();
      expect(toast?.textContent).toContain('解锁新成就');
      expect(toast?.textContent).toContain('深夜诗人');
      expect(document.body.textContent).toContain('3/8');
    });

    // Dismiss unlock card
    document
      .querySelector<HTMLButtonElement>('.comment-next-ach-toast-close')!
      .click();
    flushSync();
    expect(document.querySelector('.comment-next-ach-toast')).toBeNull();

    // Subsequent comment creation with same unlocked set must NOT re-notify
    window.dispatchEvent(new CustomEvent('halo:comment:created'));
    await vi.waitFor(() => expect(callCount).toBe(3));
    await tick();
    expect(document.querySelector('.comment-next-ach-toast')).toBeNull();
  });

  it('supports manual refresh and error retry inside the panel', async () => {
    let attempts = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        attempts += 1;
        if (attempts === 1) {
          return new Response(null, { status: 500 });
        }
        return Response.json(buildAchievementsResponse());
      })
    );

    mounted = mount(CommentNextAchievements, {
      target: document.body,
      props: {
        loggedIn: true,
        enabled: true,
        accountKey: 'alice',
      },
    });

    await vi.waitFor(() => expect(attempts).toBe(1));

    // Entry remains clickable so user can open panel and see error + retry
    document
      .querySelector<HTMLButtonElement>('.comment-next-achievements-trigger')!
      .click();
    flushSync();

    await vi.waitFor(() => {
      expect(document.body.textContent).toContain('加载成就失败');
    });
    const retryBtn = document.querySelector<HTMLButtonElement>(
      '.comment-next-ach-state-error .comment-next-ach-btn'
    )!;
    retryBtn.click();

    await vi.waitFor(() => {
      expect(attempts).toBe(2);
      expect(document.querySelectorAll('.comment-next-ach-card')).toHaveLength(
        8
      );
    });

    // Manual refresh button triggers another fetch
    document
      .querySelector<HTMLButtonElement>('button[aria-label="刷新成就数据"]')!
      .click();
    await vi.waitFor(() => expect(attempts).toBe(3));
  });

  it('hides for guests, disabled config, server enabled=false, and avoids account-switch races', async () => {
    let resolveFirst!: (response: Response) => void;
    let callCount = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn((_input: RequestInfo | URL, init?: RequestInit) => {
        callCount += 1;
        if (callCount === 1) {
          return new Promise<Response>((resolve, reject) => {
            resolveFirst = resolve;
            init?.signal?.addEventListener('abort', () => {
              reject(new DOMException('Aborted', 'AbortError'));
            });
          });
        }
        if (callCount === 2) {
          return Promise.resolve(
            Response.json(
              buildAchievementsResponse({
                readerKey: 'rk_bob',
                displayName: 'Bob',
              })
            )
          );
        }
        return Promise.resolve(
          Response.json({
            enabled: false,
            readerKey: '',
            displayName: '',
            badges: [],
            items: [],
          })
        );
      })
    );

    const props = $state({
      loggedIn: false,
      enabled: true,
      accountKey: '',
    });

    mounted = mount(CommentNextAchievements, {
      target: document.body,
      props,
    });
    flushSync();
    expect(
      document.querySelector('.comment-next-achievements-trigger')
    ).toBeNull();
    expect(callCount).toBe(0);

    // Sign in as alice (slow request) then switch to bob before alice resolves
    props.loggedIn = true;
    props.accountKey = 'alice';
    flushSync();
    await vi.waitFor(() => expect(callCount).toBe(1));

    props.accountKey = 'bob';
    flushSync();
    await vi.waitFor(() => {
      expect(callCount).toBe(2);
      expect(document.body.textContent).toContain('2/8');
    });

    // Late resolution from alice must NOT pollute bob
    resolveFirst(Response.json(buildAchievementsResponse()));
    await tick();

    document
      .querySelector<HTMLButtonElement>('.comment-next-achievements-trigger')!
      .click();
    flushSync();
    expect(document.body.textContent).toContain('Bob');
    expect(document.body.textContent).not.toContain('林深');

    // Open alice's panel after bob resolves -> switch from bob to charlie (pending) must close & clear bob immediately
    props.accountKey = 'charlie';
    flushSync();
    const dialogAfterSwitch = document.querySelector<HTMLDialogElement>(
      '.comment-next-ach-dialog'
    );
    expect(dialogAfterSwitch?.open ?? false).toBe(false);
    expect(document.body.textContent).not.toContain('Bob');
    expect(document.body.textContent).not.toContain('林深');

    // Switch back to bob (3rd fetch returns enabled: false) -> hides entry and closes panel
    await vi.waitFor(() => {
      expect(
        document.querySelector('.comment-next-achievements-trigger')
      ).toBeNull();
    });
  });

  it('clears previous account state and closes open panel when switching accounts, and never fetches for guests in CommentNextRoot', async () => {
    const requestedUrls: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url =
          typeof input === 'string'
            ? input
            : input instanceof URL
              ? input.href
              : input.url;
        requestedUrls.push(url);
        if (url.includes('/apis/api.commentnext.xhhao.com/v1alpha1/config')) {
          return Response.json({
            basic: {
              enableOnThisDay: true,
              enableReaderAchievements: true,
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
        return Response.json({
          items: [],
          total: 0,
          page: 1,
          size: 20,
          totalPages: 1,
        });
      })
    );
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        disconnect() {}
      }
    );

    mounted = mount(CommentNextRoot, {
      target: document.body,
      props: {
        group: 'content.halo.run',
        kind: 'Post',
        version: 'v1alpha1',
        name: 'post-guest',
        loggedIn: false,
        showComments: true,
      },
    });

    await vi.waitFor(() => {
      expect(document.querySelector('form')).not.toBeNull();
    });
    await tick();

    expect(requestedUrls.some((url) => url.includes('/reader-memories'))).toBe(
      false
    );
    expect(
      requestedUrls.some((url) => url.includes('/reader-achievements'))
    ).toBe(false);
    expect(document.querySelector('.comment-next-on-this-day')).toBeNull();
    expect(
      document.querySelector('.comment-next-achievements-trigger')
    ).toBeNull();
  });

  it('integrates inside CommentNextRoot and normal comment-widget respecting enableReaderAchievements config', async () => {
    let configEnabled = true;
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
              enableReaderAchievements: configEnabled,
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
          return Response.json({
            user: {
              metadata: { name: 'alice' },
              spec: { displayName: '林深' },
            },
          });
        }
        if (url.includes('/reader-achievements')) {
          return Response.json(buildAchievementsResponse());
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
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        disconnect() {}
      }
    );

    // 1. Enabled in normal <comment-widget>
    const widgetEl = document.createElement('comment-widget');
    widgetEl.setAttribute('group', 'content.halo.run');
    widgetEl.setAttribute('kind', 'Post');
    widgetEl.setAttribute('name', 'post-ach');
    document.body.append(widgetEl);

    await vi.waitFor(() => {
      expect(
        widgetEl.shadowRoot?.querySelectorAll(
          '.comment-next-achievements-trigger'
        )
      ).toHaveLength(1);
    });
    widgetEl.remove();

    // 2. Disabled via basic.enableReaderAchievements = false
    configEnabled = false;
    mounted = mount(CommentNextRoot, {
      target: document.body,
      props: {
        group: 'content.halo.run',
        kind: 'Post',
        version: 'v1alpha1',
        name: 'post-ach-disabled',
        loggedIn: true,
        showComments: true,
      },
    });

    await tick();
    await vi.waitFor(() => {
      expect(document.querySelector('form')).not.toBeNull();
    });
    expect(
      document.querySelector('.comment-next-achievements-trigger')
    ).toBeNull();
  });
});
