import { axiosInstance } from '@halo-dev/api-client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { updateCommentModeration } from '../comment-moderation';
import {
  applyCommentModerationStateToResource,
  FEATURED_ANNOTATION,
  fetchCustomCommentStamps,
  mergeCommentStampOptions,
  PRESET_COMMENT_STAMPS,
  readResourceStamp,
  resolveCommentStampVisual,
  resolveSafeStampImageUrl,
  STAMP_ANNOTATION,
} from '../comment-stamps';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('console comment stamps helpers', () => {
  it('filters unsafe image URLs and preserves relative and http(s) URLs', () => {
    expect(resolveSafeStampImageUrl('/upload/seal.png')).toBe(
      '/upload/seal.png'
    );
    expect(resolveSafeStampImageUrl('https://cdn.example.com/seal.webp')).toBe(
      'https://cdn.example.com/seal.webp'
    );
    expect(resolveSafeStampImageUrl('javascript:alert(1)')).toBeUndefined();
    expect(
      resolveSafeStampImageUrl('data:image/svg+xml,<svg/>')
    ).toBeUndefined();
    expect(
      resolveSafeStampImageUrl('//cdn.example.com/seal.png')
    ).toBeUndefined();
  });

  it('merges custom stamps with the 5 presets and enforces the 12-char limit', () => {
    const merged = mergeCommentStampOptions([
      { label: '已采纳', image: '/upload/accepted.png' },
      { label: '精选好问', image: 'https://cdn.example.com/q.png' },
      { label: '一二三四五六七八九十十一二', image: '/upload/too-long.png' },
    ]);

    expect(PRESET_COMMENT_STAMPS).toHaveLength(5);
    expect(merged.map((item) => item.label)).toEqual([
      '朕已阅',
      '说到心坎了',
      '感谢投喂',
      '神评认证',
      '已采纳',
      '精选好问',
    ]);
    expect(merged[4]?.image).toBe('/upload/accepted.png');
    expect(resolveCommentStampVisual('精选好问', merged)?.image).toBe(
      'https://cdn.example.com/q.png'
    );
  });

  it('loads custom stamps from the public plugin config endpoint', async () => {
    const getSpy = vi.spyOn(axiosInstance, 'get').mockResolvedValueOnce({
      data: {
        reaction: {
          customStamps: [{ label: '神评认证', image: '/upload/god.png' }],
        },
      },
    } as never);

    const stamps = await fetchCustomCommentStamps();
    expect(getSpy).toHaveBeenCalledWith(
      '/apis/api.commentnext.xhhao.com/v1alpha1/config'
    );
    expect(stamps).toEqual([{ label: '神评认证', image: '/upload/god.png' }]);
  });

  it('sends stamp updates through the moderation endpoint and syncs annotations without breaking top/featured', async () => {
    const putSpy = vi.spyOn(axiosInstance, 'put').mockResolvedValueOnce({
      data: {
        name: 'comment-1',
        top: true,
        featured: true,
        priority: 1,
        stamp: '朕已阅',
      },
    } as never);

    const state = await updateCommentModeration('comment', 'comment-1', {
      stamp: '朕已阅',
    });
    expect(putSpy).toHaveBeenCalledWith(
      '/apis/api.commentnext.xhhao.com/v1alpha1/comments/comment-1/moderation',
      { stamp: '朕已阅' }
    );

    const resource: {
      metadata?: { annotations?: Record<string, string> };
      spec?: { top?: boolean; priority?: number };
    } = {};
    applyCommentModerationStateToResource(resource, state);
    expect(resource.spec?.top).toBe(true);
    expect(resource.metadata?.annotations?.[FEATURED_ANNOTATION]).toBe('true');
    expect(resource.metadata?.annotations?.[STAMP_ANNOTATION]).toBe('朕已阅');
    expect(readResourceStamp(resource)).toBe('朕已阅');

    // Revoke stamp while keeping featured/top intact.
    applyCommentModerationStateToResource(resource, {
      ...state,
      stamp: '',
    });
    expect(resource.metadata?.annotations?.[FEATURED_ANNOTATION]).toBe('true');
    expect(resource.metadata?.annotations?.[STAMP_ANNOTATION]).toBeUndefined();
    expect(readResourceStamp(resource)).toBe('');
  });
});
