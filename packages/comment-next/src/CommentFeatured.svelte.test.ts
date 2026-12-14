import { mount, tick, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CommentFeatured from './CommentFeatured.svelte';

let component: ReturnType<typeof mount> | undefined;
const fetchMock =
  vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(async () => {
  if (component) {
    await unmount(component);
  }
  component = undefined;
  vi.unstubAllGlobals();
});

describe('CommentFeatured', () => {
  it('renders interactive letter deck mode with rail switching and action links', async () => {
    fetchMock.mockResolvedValueOnce(
      Response.json({
        page: 1,
        size: 10,
        total: 2,
        totalPages: 1,
        hasNext: false,
        hasPrevious: false,
        items: [
          {
            targetType: 'comment',
            subjectTitle: 'Halo 插件开发实践',
            subjectUrl: '/archives/halo-plugin',
            commentUrl: '/archives/halo-plugin#halo-comment=c-1',
            featuredAt: '2026-12-13T08:00:00Z',
            top: true,
            metadata: { name: 'c-1' },
            spec: {
              content:
                '<p>第一条走心评论内容，长度超过短评阈值以展示完整排版</p>',
              creationTime: '2026-12-12T08:00:00Z',
            },
            owner: { displayName: '瓦匠' },
            stats: { upvote: 12 },
          },
          {
            targetType: 'reply',
            parentName: 'c-1',
            subjectTitle: '关于本站',
            commentUrl: '/about#halo-comment=c-1&reply=r-2',
            metadata: { name: 'r-2' },
            spec: {
              content: '<p>第二条精选回复内容</p>',
              creationTime: '2026-12-11T08:00:00Z',
            },
            owner: { displayName: '青栀' },
            stats: { upvote: 5 },
          },
        ],
      })
    );

    component = mount(CommentFeatured, {
      target: document.body,
      props: {
        mode: 'showcase',
        title: '',
        autoplay: false,
        moreUrl: '/featured',
        moreText: '全部精选',
        actionUrl: '/board',
        actionText: '去留言',
      },
    });

    await vi.waitFor(() => {
      expect(
        document.body.querySelector('.deck-card[data-pos="0"]')?.textContent
      ).toContain('第一条走心评论内容');
    });

    // Empty title (as from native HTMLElement.prototype.title) falls back to 精选评论
    expect(document.body.querySelector('h2')?.textContent).toBe('精选评论');

    const [requestUrl] = fetchMock.mock.calls[0]!;
    const parsedUrl = new URL(String(requestUrl), 'http://localhost');
    expect(parsedUrl.searchParams.get('publicOnly')).toBe('true');

    const activeLink = document.body.querySelector<HTMLAnchorElement>(
      '.deck-card[data-pos="0"] a.postcard__origin'
    );
    expect(activeLink?.getAttribute('href')).toBe(
      '/archives/halo-plugin#halo-comment=c-1'
    );

    // Switch via deck rail
    const railButtons =
      document.body.querySelectorAll<HTMLButtonElement>('.deck-list__item');
    expect(railButtons.length).toBe(2);
    railButtons[1]?.click();
    await tick();

    expect(
      document.body.querySelector('.deck-card[data-pos="0"]')?.textContent
    ).toContain('第二条精选回复内容');
    expect(
      document.body
        .querySelector<HTMLAnchorElement>(
          '.deck-card[data-pos="0"] a.postcard__origin'
        )
        ?.getAttribute('href')
    ).toBe('/about#halo-comment=c-1&reply=r-2');

    const moreLink = Array.from(
      document.body.querySelectorAll<HTMLAnchorElement>('a.editorial-link')
    ).find((link) => link.textContent?.includes('全部精选'));
    expect(moreLink?.getAttribute('href')).toBe('/featured');
  });

  it('defaults to postcard desk wall mode with polaroid media, short quote, pagination, and url sanitization', async () => {
    fetchMock.mockResolvedValueOnce(
      Response.json({
        page: 1,
        size: 6,
        total: 3,
        totalPages: 2,
        hasNext: true,
        hasPrevious: false,
        items: [
          {
            targetType: 'comment',
            subjectTitle: '文章一',
            commentUrl: '/posts/1#halo-comment=c-1',
            metadata: { name: 'c-1' },
            spec: {
              content: '<p>你好啊 我是 handsome</p>',
              creationTime: '2026-12-12T08:00:00Z',
            },
            owner: {
              displayName: '青栀',
              avatar: 'https://example.com/avatar.png',
            },
            stats: { upvote: 9 },
          },
          {
            targetType: 'comment',
            subjectTitle: '文章一',
            commentUrl: '/posts/1#halo-comment=c-2',
            metadata: { name: 'c-2' },
            spec: {
              content:
                '<p><img src="https://example.com/sticker.png" alt="贴纸" /></p>',
              creationTime: '2026-12-11T08:00:00Z',
            },
            owner: { displayName: 'Administrator' },
            stats: { upvote: 0 },
          },
        ],
      })
    );

    component = mount(CommentFeatured, {
      target: document.body,
      props: {
        limit: 6,
        title: '',
      },
    });

    await vi.waitFor(() => {
      expect(document.body.textContent).toContain('你好啊 我是 handsome');
    });
    expect(document.body.querySelector('h2')?.textContent).toBe('精选评论');
    expect(
      document.body.querySelector('.postcard__body--short')
    ).not.toBeNull();
    expect(document.body.querySelector('.postcard__polaroid')).not.toBeNull();
    expect(document.body.querySelector('img[alt="青栀"]')).not.toBeNull();

    fetchMock.mockResolvedValueOnce(
      Response.json({
        page: 2,
        size: 6,
        total: 3,
        totalPages: 2,
        hasNext: false,
        hasPrevious: true,
        items: [
          {
            targetType: 'comment',
            commentUrl: 'javascript:alert(1)',
            subjectUrl: 'javascript:alert(2)',
            metadata: { name: 'c-3' },
            spec: { content: '<p>评论墙第二页</p>' },
            owner: { displayName: '访客' },
          },
        ],
      })
    );

    const nextButton = Array.from(
      document.body.querySelectorAll<HTMLButtonElement>('button')
    ).find((button) => button.textContent?.includes('下一页'));
    nextButton?.click();

    await vi.waitFor(() => {
      expect(document.body.textContent).toContain('评论墙第二页');
    });
    expect(document.body.querySelector('a.postcard__origin')).toBeNull();
  });

  it('renders editorial marginalia mode and supports retry on error', async () => {
    fetchMock.mockResolvedValueOnce(new Response('error', { status: 500 }));

    component = mount(CommentFeatured, {
      target: document.body,
      props: { mode: 'editorial' },
    });

    await vi.waitFor(() => {
      expect(document.body.textContent).toContain('精选评论加载失败');
    });

    fetchMock.mockResolvedValueOnce(
      Response.json({
        page: 1,
        size: 10,
        total: 1,
        totalPages: 1,
        hasNext: false,
        hasPrevious: false,
        items: [
          {
            targetType: 'comment',
            subjectTitle: 'Hello Halo',
            commentUrl: '/archives/hello-halo#halo-comment=c-ok',
            metadata: { name: 'c-ok' },
            spec: { content: '<p>书刊边注重试成功</p>' },
            owner: { displayName: '读者' },
          },
        ],
      })
    );

    document.body
      .querySelector<HTMLButtonElement>('button.featured-retry-btn')
      ?.click();

    await vi.waitFor(() => {
      expect(
        document.body.querySelector('.editorial-hero')?.textContent
      ).toContain('书刊边注重试成功');
    });
  });
});
