import { describe, expect, it } from 'vitest';
import {
  isValidStampLabel,
  PRESET_COMMENT_STAMPS,
  resolveCommentStampVisual,
  resolveSafeStampImageUrl,
  resolveStampOptions,
} from './stamp';

describe('comment stamp utilities', () => {
  it('exposes the five built-in preset stamps in order', () => {
    expect(PRESET_COMMENT_STAMPS).toEqual([
      '朕已阅',
      '说到心坎了',
      '感谢投喂',
      '神评认证',
      '已采纳',
    ]);
  });

  it('validates stamp labels against the 12 code-point and control-char limits', () => {
    expect(isValidStampLabel('朕已阅')).toBe(true);
    expect(isValidStampLabel('一二三四五六七八九十十一')).toBe(true);
    expect(isValidStampLabel('一二三四五六七八九十十一二')).toBe(false);
    expect(isValidStampLabel('   ')).toBe(false);
    expect(isValidStampLabel('包含\n换行')).toBe(false);
  });

  it('only allows safe image URLs and rejects unsafe schemes or credentials', () => {
    expect(resolveSafeStampImageUrl('/upload/stamp.png')).toBe(
      '/upload/stamp.png'
    );
    expect(
      resolveSafeStampImageUrl('/upload/stamp.png', 'https://blog.example/')
    ).toBe('https://blog.example/upload/stamp.png');
    expect(resolveSafeStampImageUrl('https://cdn.example.com/a.webp')).toBe(
      'https://cdn.example.com/a.webp'
    );
    expect(resolveSafeStampImageUrl('http://localhost:8090/a.png')).toBe(
      'http://localhost:8090/a.png'
    );

    expect(resolveSafeStampImageUrl('javascript:alert(1)')).toBeUndefined();
    expect(
      resolveSafeStampImageUrl('data:image/svg+xml,<svg onload=alert(1)>')
    ).toBeUndefined();
    expect(
      resolveSafeStampImageUrl('blob:https://example.com/1')
    ).toBeUndefined();
    expect(resolveSafeStampImageUrl('//evil.example/a.png')).toBeUndefined();
    expect(
      resolveSafeStampImageUrl('https://user:pass@cdn.example.com/a.png')
    ).toBeUndefined();
    expect(resolveSafeStampImageUrl('relative/a.png')).toBeUndefined();
  });

  it('merges custom stamps with presets, overrides preset images, and filters invalid entries', () => {
    const options = resolveStampOptions(
      [
        { label: '朕已阅', image: '/upload/read.png' },
        { label: '年度最佳', image: 'https://cdn.example.com/best.png' },
        { label: '危险图', image: 'javascript:alert(1)' },
        {
          label: '超过十二个字符的自定义印章标签',
          image: '/upload/too-long.png',
        },
        { label: '   ', image: '/upload/empty.png' },
      ],
      'https://site.example'
    );

    expect(options.map((item) => item.label)).toEqual([
      '朕已阅',
      '说到心坎了',
      '感谢投喂',
      '神评认证',
      '已采纳',
      '年度最佳',
      '危险图',
    ]);
    expect(options[0]).toEqual({
      label: '朕已阅',
      image: 'https://site.example/upload/read.png',
      preset: true,
    });
    expect(options[5]).toEqual({
      label: '年度最佳',
      image: 'https://cdn.example.com/best.png',
      preset: false,
    });
    expect(options[6]).toEqual({
      label: '危险图',
      image: undefined,
      preset: false,
    });
  });

  it('resolves stamp visuals by label with safe image fallback', () => {
    const customStamps = [
      { label: '神评认证', image: '/upload/god.png' },
      { label: '不安全', image: 'data:image/png;base64,abc' },
    ];

    expect(resolveCommentStampVisual('神评认证', customStamps)).toEqual({
      label: '神评认证',
      image: '/upload/god.png',
    });
    expect(resolveCommentStampVisual('不安全', customStamps)).toEqual({
      label: '不安全',
      image: undefined,
    });
    expect(resolveCommentStampVisual('   ', customStamps)).toBeUndefined();
  });
});
