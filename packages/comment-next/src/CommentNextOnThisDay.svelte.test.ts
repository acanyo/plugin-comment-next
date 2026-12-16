// @vitest-environment jsdom

import { flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import './CommentWidget.svelte';
import CommentNextOnThisDay from './CommentNextOnThisDay.svelte';
import CommentNextRoot from './CommentNextRoot.svelte';
import {
  type CommentNextReaderMemoriesResponse,
  ON_THIS_DAY_DISMISS_STORAGE_KEY,
} from './services/reader-memories';

let mounted: ReturnType<typeof mount> | undefined;

const sampleMemories: CommentNextReaderMemoriesResponse = {
  enabled: true,
  readerKey: 'rk_alice',
  today: '2026-12-15',
  items: [
    {
      id: 'mem-2025',
      type: 'comment',
      year: 2025,
      yearsAgo: 1,
      daysAgo: 365,
      excerpt: '去年雪夜写下的一句感悟 <b>纯文本</b>',
      articleTitle: '二零二五冬记',
      url: '/archives/winter-2025#comment-2025',
    },
    {
      id: 'mem-2023',
      type: 'reply',
      year: 2023,
      yearsAgo: 3,
      daysAgo: 1096,
      excerpt: '三年前的深夜回复',
      articleTitle: '旧日时光',
      url: 'javascript:alert(1)',
    },
  ],
};

afterEach(async () => {
  if (mounted) {
    await unmount(mounted);
    mounted = undefined;
  }
  document.body.replaceChildren();
  localStorage.clear();
  sessionStorage.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('CommentNextOnThisDay', () => {
  it('renders plain text, switches multiple memories, rejects unsafe URLs, and dismisses for readerKey + today only', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json(sampleMemories))
    );
    const onWriteToday = vi.fn();

    mounted = mount(CommentNextOnThisDay, {
      target: document.body,
      props: {
        baseUrl: 'https://example.com',
        loggedIn: true,
        enabled: true,
        accountKey: 'alice',
        onWriteToday,
      },
    });

    await vi.waitFor(() => {
      expect(
        document.querySelector('.comment-next-on-this-day')
      ).not.toBeNull();
    });

    const card = document.querySelector('.comment-next-on-this-day')!;
    expect(card.textContent).toContain('去年的今天');
    expect(card.textContent).toContain('已过去 365 天');
    // HTML tags in excerpt must be rendered strictly as plain text, not parsed as DOM elements
    expect(card.textContent).toContain('<b>纯文本</b>');
    expect(card.querySelector('b')).toBeNull();

    const firstLink = card.querySelector<HTMLAnchorElement>(
      '.comment-next-otd-link'
    );
    expect(firstLink?.getAttribute('href')).toBe(
      '/archives/winter-2025#comment-2025'
    );
    expect(card.textContent).toContain('1 / 2');

    // Switch to the second memory (3 years ago, unsafe javascript: URL)
    const nextBtn = card.querySelector<HTMLButtonElement>(
      'button[aria-label="下一条回忆"]'
    )!;
    nextBtn.click();
    flushSync();

    expect(card.textContent).toContain('3 年前的今天');
    expect(card.textContent).toContain('已过去 1096 天');
    expect(card.textContent).toContain('三年前的深夜回复');
    expect(card.textContent).toContain('2 / 2');
    // Unsafe URL must NOT render an anchor tag
    expect(card.querySelector('.comment-next-otd-link')).toBeNull();
    expect(card.textContent).toContain('旧日时光');

    // Trigger "写下今天的自己"
    const writeBtn = card.querySelector<HTMLButtonElement>(
      '.comment-next-otd-write-btn'
    )!;
    writeBtn.click();
    expect(onWriteToday).toHaveBeenCalledOnce();

    // Dismiss for today -> hides card and stores only readerKey -> today
    const dismissBtn = card.querySelector<HTMLButtonElement>(
      '.comment-next-otd-dismiss'
    )!;
    dismissBtn.click();
    flushSync();

    expect(document.querySelector('.comment-next-on-this-day')).toBeNull();
    const rawStored = localStorage.getItem(ON_THIS_DAY_DISMISS_STORAGE_KEY);
    expect(rawStored).toBe(JSON.stringify({ rk_alice: '2026-12-15' }));
    expect(rawStored).not.toContain('去年雪夜');
  });

  it('does not fetch or render when guest, disabled, empty, or request fails', async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 500 }));
    vi.stubGlobal('fetch', fetchMock);

    mounted = mount(CommentNextOnThisDay, {
      target: document.body,
      props: {
        loggedIn: false,
        enabled: true,
      },
    });
    flushSync();
    await tick();

    expect(fetchMock).not.toHaveBeenCalled();
    expect(document.querySelector('.comment-next-on-this-day')).toBeNull();

    await unmount(mounted);
    mounted = mount(CommentNextOnThisDay, {
      target: document.body,
      props: {
        loggedIn: true,
        enabled: false,
      },
    });
    flushSync();
    await tick();

    expect(fetchMock).not.toHaveBeenCalled();
    expect(document.querySelector('.comment-next-on-this-day')).toBeNull();

    await unmount(mounted);
    mounted = mount(CommentNextOnThisDay, {
      target: document.body,
      props: {
        loggedIn: true,
        enabled: true,
      },
    });
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
    await tick();
    expect(document.querySelector('.comment-next-on-this-day')).toBeNull();
  });

  it('prevents stale responses from leaking across account switches or after unmount', async () => {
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
        return Promise.resolve(
          Response.json({
            enabled: true,
            readerKey: 'rk_bob',
            today: '2026-12-15',
            items: [
              {
                id: 'mem-bob',
                type: 'comment',
                year: 2024,
                yearsAgo: 2,
                daysAgo: 730,
                excerpt: 'Bob 的回忆',
                articleTitle: 'Bob 文章',
                url: '/posts/bob#c-1',
              },
            ],
          })
        );
      })
    );

    const props = $state({
      loggedIn: true,
      enabled: true,
      accountKey: 'alice',
    });

    mounted = mount(CommentNextOnThisDay, {
      target: document.body,
      props,
    });

    await vi.waitFor(() => expect(callCount).toBe(1));

    // Switch account before first request finishes
    props.accountKey = 'bob';
    flushSync();

    await vi.waitFor(() => {
      expect(document.body.textContent).toContain('Bob 的回忆');
    });

    // Late resolution from alice must NOT overwrite bob's memory
    resolveFirst(Response.json(sampleMemories));
    await tick();
    expect(document.body.textContent).toContain('Bob 的回忆');
    expect(document.body.textContent).not.toContain('去年雪夜');

    // Sign out immediately clears memory card
    props.loggedIn = false;
    flushSync();
    expect(document.querySelector('.comment-next-on-this-day')).toBeNull();
  });

  it('integrates inside CommentNextRoot & comment-widget without duplicating, and focuses main editor without overwriting draft or submitting', async () => {
    let commentPostCalls = 0;
    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const url =
          typeof input === 'string'
            ? input
            : input instanceof URL
              ? input.href
              : input.url;
        if (url.includes('/apis/api.commentnext.xhhao.com/v1alpha1/config')) {
          return Response.json({
            basic: {
              enableOnThisDay: true,
              enableReaderAchievements: false,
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
              spec: { displayName: 'Alice' },
            },
          });
        }
        if (url.includes('/reader-memories')) {
          return Response.json(sampleMemories);
        }
        if (
          url.includes('/apis/api.halo.run/v1alpha1/comments') &&
          init?.method === 'POST'
        ) {
          commentPostCalls += 1;
        }
        return Response.json({
          items: [],
          total: 0,
          page: 1,
          size: 20,
          totalPages: 1,
        });
      }
    );
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        disconnect() {}
      }
    );

    // 1. Verify inside CommentNextRoot
    mounted = mount(CommentNextRoot, {
      target: document.body,
      props: {
        group: 'content.halo.run',
        kind: 'Post',
        version: 'v1alpha1',
        name: 'post-otd',
        showComments: true,
      },
    });

    const expandPreview = async (root: Document | ShadowRoot) => {
      const trigger = await vi.waitFor(() => {
        const buttons = root.querySelectorAll<HTMLButtonElement>(
          '.comment-next-otd-compact-trigger'
        );
        expect(buttons).toHaveLength(1);
        return buttons[0];
      });
      expect(trigger.getAttribute('aria-expanded')).toBe('false');
      expect(trigger.textContent).toContain(sampleMemories.items[0].excerpt);
      expect(trigger.querySelector('b')).toBeNull();
      expect(root.querySelector('.comment-next-on-this-day')).toBeNull();
      trigger.click();
      flushSync();
      expect(trigger.getAttribute('aria-expanded')).toBe('true');
    };
    await expandPreview(document);
    await vi.waitFor(() => {
      expect(
        document.querySelectorAll('.comment-next-on-this-day')
      ).toHaveLength(1);
    });

    const editor = document.querySelector<HTMLElement>(
      '[contenteditable="true"]'
    )!;
    editor.textContent = '我写到一半的草稿';
    editor.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();

    const writeBtn = document.querySelector<HTMLButtonElement>(
      '.comment-next-otd-write-btn'
    )!;
    writeBtn.click();
    flushSync();

    expect(document.activeElement).toBe(editor);
    expect(editor.textContent).toBe('我写到一半的草稿');
    expect(commentPostCalls).toBe(0);
    expect(document.querySelector('.comment-next-on-this-day')).toBeNull();

    await unmount(mounted);
    mounted = undefined;

    // 2. Verify normal <comment-widget> renders exactly one card (not duplicated)
    const widgetEl = document.createElement('comment-widget');
    widgetEl.setAttribute('group', 'content.halo.run');
    widgetEl.setAttribute('kind', 'Post');
    widgetEl.setAttribute('name', 'post-otd-widget');
    document.body.append(widgetEl);
    await vi.waitFor(() => expect(widgetEl.shadowRoot).not.toBeNull());
    await expandPreview(widgetEl.shadowRoot!);

    await vi.waitFor(() => {
      expect(
        widgetEl.shadowRoot?.querySelectorAll('.comment-next-on-this-day')
      ).toHaveLength(1);
    });
  });
});
