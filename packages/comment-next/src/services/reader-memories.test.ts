import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  dismissMemoryForToday,
  fetchReaderMemories,
  formatMemoryYearsAgoLabel,
  isMemoryDismissedToday,
  normalizeReaderMemoriesResponse,
  normalizeSafeMemoryUrl,
  ON_THIS_DAY_DISMISS_STORAGE_KEY,
} from './reader-memories';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('reader-memories service', () => {
  it('fetches reader-memories with include credentials, no-store, reused baseUrl, and no username/email params', async () => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) =>
      Response.json({
        enabled: true,
        readerKey: 'rk_abc',
        today: '2026-12-15',
        items: [
          {
            id: 'mem-1',
            type: 'comment',
            year: 2025,
            yearsAgo: 1,
            daysAgo: 365,
            excerpt: '去年今天在这里写下第一段想法',
            articleTitle: '冬日随笔',
            url: '/archives/winter#comment-1',
          },
        ],
      })
    );
    vi.stubGlobal('fetch', fetchMock);

    const result = await fetchReaderMemories('https://blog.example.com/');

    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(
      'https://blog.example.com/apis/api.commentnext.xhhao.com/v1alpha1/reader-memories'
    );
    expect(url).not.toContain('?');
    expect(init?.credentials).toBe('include');
    expect(init?.cache).toBe('no-store');
    expect(result).toEqual({
      enabled: true,
      readerKey: 'rk_abc',
      today: '2026-12-15',
      items: [
        {
          id: 'mem-1',
          type: 'comment',
          year: 2025,
          yearsAgo: 1,
          daysAgo: 365,
          excerpt: '去年今天在这里写下第一段想法',
          articleTitle: '冬日随笔',
          url: '/archives/winter#comment-1',
        },
      ],
    });
  });

  it('returns undefined on non-ok response without throwing', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(null, { status: 401 }))
    );

    const result = await fetchReaderMemories('');
    expect(result).toBeUndefined();
  });

  it('caps items at 10 and drops unsafe urls while keeping plain text fields', () => {
    const rawItems = Array.from({ length: 12 }, (_, index) => ({
      id: `id-${index + 1}`,
      type: index % 2 === 0 ? 'comment' : 'reply',
      year: 2025 - index,
      yearsAgo: index + 1,
      daysAgo: (index + 1) * 365,
      excerpt: `第 ${index + 1} 条记忆`,
      articleTitle: `文章 ${index + 1}`,
      url:
        index === 0
          ? 'javascript:alert(1)'
          : `https://example.com/p/${index + 1}#comment-${index + 1}`,
    }));

    const normalized = normalizeReaderMemoriesResponse({
      enabled: true,
      readerKey: 'rk_1',
      today: '2026-12-15',
      items: rawItems,
    });

    expect(normalized?.items).toHaveLength(10);
    expect(normalized?.items[0].url).toBe('');
    expect(normalized?.items[1].url).toBe('https://example.com/p/2#comment-2');
  });

  it('validates safe memory urls strictly', () => {
    expect(normalizeSafeMemoryUrl('/posts/hello#comment-1')).toBe(
      '/posts/hello#comment-1'
    );
    expect(normalizeSafeMemoryUrl('https://example.com/a?b=1#c')).toBe(
      'https://example.com/a?b=1#c'
    );
    expect(normalizeSafeMemoryUrl('http://localhost:8090/p/1#c')).toBe(
      'http://localhost:8090/p/1#c'
    );
    expect(normalizeSafeMemoryUrl('#comment-1')).toBe('#comment-1');
    expect(normalizeSafeMemoryUrl('javascript:alert(1)')).toBeUndefined();
    expect(
      normalizeSafeMemoryUrl('data:text/html,<script>1</script>')
    ).toBeUndefined();
    expect(normalizeSafeMemoryUrl('//evil.example.com/phish')).toBeUndefined();
    expect(
      normalizeSafeMemoryUrl('https://user:pass@example.com/a')
    ).toBeUndefined();
    expect(normalizeSafeMemoryUrl('vbscript:msgbox(1)')).toBeUndefined();
  });

  it('formats years ago label accurately', () => {
    expect(formatMemoryYearsAgoLabel(1)).toBe('去年的今天');
    expect(formatMemoryYearsAgoLabel(2)).toBe('2 年前的今天');
    expect(formatMemoryYearsAgoLabel(5)).toBe('5 年前的今天');
  });

  it('isolates dismissal state by readerKey + today and never stores comment text or nicknames', () => {
    const store = new Map<string, string>();
    const mockStorage: Pick<Storage, 'getItem' | 'setItem'> = {
      getItem: (key) => store.get(key) ?? null,
      setItem: (key, value) => {
        store.set(key, value);
      },
    };

    expect(isMemoryDismissedToday('rk_alice', '2026-12-15', mockStorage)).toBe(
      false
    );

    dismissMemoryForToday('rk_alice', '2026-12-15', mockStorage);

    expect(isMemoryDismissedToday('rk_alice', '2026-12-15', mockStorage)).toBe(
      true
    );
    // Next day resets automatically
    expect(isMemoryDismissedToday('rk_alice', '2026-12-16', mockStorage)).toBe(
      false
    );
    // Another account is unaffected
    expect(isMemoryDismissedToday('rk_bob', '2026-12-15', mockStorage)).toBe(
      false
    );

    // Privacy check: only readerKey -> date mapping is stored
    const storedRaw = store.get(ON_THIS_DAY_DISMISS_STORAGE_KEY) ?? '';
    expect(JSON.parse(storedRaw)).toEqual({ rk_alice: '2026-12-15' });
  });
});
