// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderAchievementSharePng } from './achievement-card';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('achievement-card local PNG generator', () => {
  it('rejects locked achievements', async () => {
    await expect(
      renderAchievementSharePng({
        achievement: {
          id: 'night-owl',
          label: '深夜诗人',
          description: '在深夜发表 1 条评论',
          progress: 0,
          target: 1,
          unit: '次',
          unlocked: false,
        },
        displayName: '林深',
      })
    ).rejects.toThrow('未解锁');
  });

  it('draws a local PNG offline with site, displayName, label, and condition without any network calls', async () => {
    const drawnTexts: string[] = [];
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);

    const mockCtx = {
      scale: vi.fn(),
      createLinearGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
      createRadialGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
      fillRect: vi.fn(),
      save: vi.fn(),
      restore: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      arcTo: vi.fn(),
      arc: vi.fn(),
      closePath: vi.fn(),
      clip: vi.fn(),
      fill: vi.fn(),
      stroke: vi.fn(),
      setLineDash: vi.fn(),
      measureText: vi.fn((text: string) => ({ width: text.length * 14 })),
      fillText: vi.fn((text: string) => {
        drawnTexts.push(text);
      }),
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      font: '',
      textAlign: 'left',
      textBaseline: 'top',
      shadowColor: '',
      shadowBlur: 0,
      shadowOffsetY: 0,
    };

    const originalCreateElement = document.createElement.bind(document);
    vi.spyOn(document, 'createElement').mockImplementation(((
      tagName: string
    ) => {
      const element = originalCreateElement(tagName);
      if (tagName.toLowerCase() === 'canvas') {
        const canvas = element as HTMLCanvasElement;
        canvas.getContext = vi.fn(
          () => mockCtx
        ) as unknown as HTMLCanvasElement['getContext'];
        canvas.toBlob = vi.fn((callback: BlobCallback) => {
          callback(new Blob(['fake-png-bytes'], { type: 'image/png' }));
        });
      }
      return element;
    }) as typeof document.createElement);

    const result = await renderAchievementSharePng({
      achievement: {
        id: 'night-owl',
        label: '深夜诗人',
        description: '在深夜 00:00–05:00 发表评论或回复',
        progress: 2,
        target: 1,
        unit: '次',
        unlocked: true,
      },
      displayName: '林深',
      siteName: '星海博客',
      siteHost: 'blog.example.com',
      theme: 'night',
      unlockedCount: 3,
      totalCount: 8,
    });

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(result.filename).toBe('reader-achievement-night-owl.png');
    expect(result.blob.type).toBe('image/png');
    expect(result.blob.size).toBeGreaterThan(0);

    const joined = drawnTexts.join('\n');
    expect(joined).toContain('星海博客');
    expect(joined).toContain('林深');
    expect(joined).toContain('深夜诗人');
    expect(joined).toContain('在深夜 00:00–05:00 发表评论或回复');
    expect(joined).toContain('2 / 1 次');
    expect(joined).toContain('3 / 8');
  });
});
