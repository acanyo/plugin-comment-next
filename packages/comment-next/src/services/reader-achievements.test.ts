import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ACHIEVEMENT_VISUALS,
  type CommentNextReaderAchievementItem,
  calculateAchievementPercent,
  clearMemoryAchievementBaseline,
  fetchReaderAchievements,
  formatAchievementProgress,
  READER_ACHIEVEMENTS_SEEN_STORAGE_KEY,
  ReaderAchievementsError,
  reconcileAchievementBaseline,
  resolveAchievementVisual,
} from './reader-achievements';

afterEach(() => {
  clearMemoryAchievementBaseline();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const EIGHT_IDS = [
  'first-comment',
  'first-seat',
  'night-owl',
  'archaeologist',
  'resonance',
  'old-friend',
  'explorer',
  'favorite',
] as const;

describe('reader-achievements service', () => {
  it('fetches reader-achievements with include credentials, no-store, and reused baseUrl', async () => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) =>
      Response.json({
        enabled: true,
        readerKey: 'rk_alice',
        displayName: '林深',
        badges: [
          { id: 'lv-3', label: 'Lv.3 常客', tone: 'level' },
          { id: 'custom-1', label: '老朋友', tone: 'custom', color: '#7c3aed' },
        ],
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
      })
    );
    vi.stubGlobal('fetch', fetchMock);

    const result = await fetchReaderAchievements('https://blog.example.com/');

    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(
      'https://blog.example.com/apis/api.commentnext.xhhao.com/v1alpha1/reader-achievements'
    );
    expect(init?.credentials).toBe('include');
    expect(init?.cache).toBe('no-store');
    expect(result.enabled).toBe(true);
    expect(result.displayName).toBe('林深');
    expect(result.badges).toHaveLength(2);
    expect(result.items).toHaveLength(1);
  });

  it('distinguishes 401/403 unauthorized from retryable server errors', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(null, { status: 401 }))
    );

    await expect(fetchReaderAchievements('')).rejects.toMatchObject({
      name: 'ReaderAchievementsError',
      status: 401,
      unauthorized: true,
    });

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(null, { status: 503 }))
    );

    try {
      await fetchReaderAchievements('');
      expect.unreachable('should have thrown');
    } catch (error) {
      expect(error).toBeInstanceOf(ReaderAchievementsError);
      expect((error as ReaderAchievementsError).unauthorized).toBe(false);
      expect((error as ReaderAchievementsError).status).toBe(503);
    }
  });

  it('provides distinct icons and colors for all 8 achievement IDs plus fallback', () => {
    const icons = new Set<string>();
    const lightColors = new Set<string>();

    for (const id of EIGHT_IDS) {
      const visual = resolveAchievementVisual(id);
      expect(ACHIEVEMENT_VISUALS[id]).toBeDefined();
      expect(visual.icon).toBeTruthy();
      expect(visual.accentLight).toMatch(/^#[0-9a-f]{6}$/i);
      expect(visual.accentDark).toMatch(/^#[0-9a-f]{6}$/i);
      icons.add(visual.icon);
      lightColors.add(visual.accentLight);
    }

    expect(icons.size).toBe(8);
    expect(lightColors.size).toBe(8);
    expect(resolveAchievementVisual('future-badge').icon).toBe('medal');
  });

  it('establishes a silent baseline on first visit, detects subsequent unlocks, never repeats, and keeps storage private', () => {
    const store = new Map<string, string>();
    const mockStorage: Pick<Storage, 'getItem' | 'setItem'> = {
      getItem: (key) => store.get(key) ?? null,
      setItem: (key, value) => {
        store.set(key, value);
      },
    };

    const initialItems: CommentNextReaderAchievementItem[] = [
      {
        id: 'first-comment',
        label: '初来乍到',
        description: '发表第 1 条评论',
        progress: 1,
        target: 1,
        unit: '条',
        unlocked: true,
      },
      {
        id: 'night-owl',
        label: '深夜诗人',
        description: '深夜发表评论',
        progress: 0,
        target: 1,
        unit: '次',
        unlocked: false,
      },
    ];

    // First visit: establishes baseline without popping up historical achievements
    const first = reconcileAchievementBaseline(
      'rk_alice',
      initialItems,
      mockStorage
    );
    expect(first.initializedBaseline).toBe(true);
    expect(first.newlyUnlocked).toEqual([]);

    // Subsequent visit with no new unlock
    const second = reconcileAchievementBaseline(
      'rk_alice',
      initialItems,
      mockStorage
    );
    expect(second.initializedBaseline).toBe(false);
    expect(second.newlyUnlocked).toEqual([]);

    // Next refresh after unlocking night-owl
    const updatedItems: CommentNextReaderAchievementItem[] = [
      initialItems[0],
      { ...initialItems[1], progress: 1, unlocked: true },
    ];
    const third = reconcileAchievementBaseline(
      'rk_alice',
      updatedItems,
      mockStorage
    );
    expect(third.newlyUnlocked.map((i) => i.id)).toEqual(['night-owl']);

    // Re-checking again MUST NOT repeat notify
    const fourth = reconcileAchievementBaseline(
      'rk_alice',
      updatedItems,
      mockStorage
    );
    expect(fourth.newlyUnlocked).toEqual([]);

    // Privacy check: only readerKey -> array of IDs is persisted
    const storedRaw = store.get(READER_ACHIEVEMENTS_SEEN_STORAGE_KEY) ?? '';
    expect(JSON.parse(storedRaw)).toEqual({
      rk_alice: ['first-comment', 'night-owl'],
    });
    expect(storedRaw).not.toContain('深夜诗人');
  });

  it('calculates clamped percentages and formats progress with unit', () => {
    expect(calculateAchievementPercent(0, 5, false)).toBe(0);
    expect(calculateAchievementPercent(2, 5, false)).toBe(40);
    expect(calculateAchievementPercent(9, 5, false)).toBe(100);
    expect(calculateAchievementPercent(0, 5, true)).toBe(100);

    expect(
      formatAchievementProgress({
        progress: 3,
        target: 5,
        unit: '篇',
        unlocked: false,
      })
    ).toBe('3 / 5 篇');
    expect(
      formatAchievementProgress({
        progress: 7,
        target: 5,
        unit: '条',
        unlocked: true,
      })
    ).toBe('7 / 5 条');
  });
});
