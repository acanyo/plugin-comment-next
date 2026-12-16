// @vitest-environment jsdom

import { describe, expect, it } from 'vitest';
import {
  canShareCommentPoster,
  encodePosterQrMatrix,
  extractPosterContent,
  POSTER_SPOILER_MASK,
  resolvePosterPermalink,
  segmentGraphemes,
  wrapTextLines,
} from './share-poster';

describe('share poster eligibility rules', () => {
  it('allows only public, approved comments and replies when enabled', () => {
    expect(
      canShareCommentPoster({
        enabled: true,
        entry: { private: false, approved: true },
      })
    ).toBe(true);

    expect(
      canShareCommentPoster({
        enabled: false,
        entry: { private: false, approved: true },
      })
    ).toBe(false);

    expect(
      canShareCommentPoster({
        entry: { private: true, approved: true },
      })
    ).toBe(false);

    expect(
      canShareCommentPoster({
        entry: { private: false, approved: false },
      })
    ).toBe(false);

    // Missing approved state MUST NOT be shareable for comments, replies, or parent comments.
    expect(
      canShareCommentPoster({
        entry: { private: false },
      })
    ).toBe(false);
    expect(
      canShareCommentPoster({
        entry: { private: false, approved: true },
        parentComment: { private: false },
      })
    ).toBe(false);

    // Public reply under a private or unapproved parent MUST NOT be shareable.
    expect(
      canShareCommentPoster({
        entry: { private: false, approved: true },
        parentComment: { private: true, approved: true },
      })
    ).toBe(false);
    expect(
      canShareCommentPoster({
        entry: { private: false, approved: true },
        parentComment: { private: false, approved: false },
      })
    ).toBe(false);

    // Time-capsule comment cannot be shared before opening.
    expect(
      canShareCommentPoster({
        entry: {
          private: false,
          approved: true,
          capsuleOpenAt: '2027-01-01T00:00:00Z',
        },
      })
    ).toBe(false);
  });
});

describe('share poster content extraction, emoji wrapping, and local QR', () => {
  it('always masks spoiler text and spoiler images', () => {
    const summary = extractPosterContent(
      '<p>看完了，<code class="comment-next-spoiler">大结局全员存活<img src="https://example.com/secret.png"></code>，非常推荐！</p>'
    );

    expect(summary.hasSpoiler).toBe(true);
    expect(summary.firstImageUrl).toBeUndefined();
    expect(summary.paragraphs.join(' ')).toContain(POSTER_SPOILER_MASK);
    expect(summary.paragraphs.join(' ')).not.toContain('大结局全员存活');
  });

  it('keeps compound emojis intact and truncates long content gracefully', () => {
    const segments = segmentGraphemes('赞👍🏽家庭👨‍👩‍👧‍👦');
    expect(segments).toContain('👍🏽');
    expect(segments).toContain('👨‍👩‍👧‍👦');

    const wrapped = wrapTextLines(
      (text) => segmentGraphemes(text).length * 20,
      [
        '这是一段非常非常长的评论内容用来验证换行和省略号截断是否正常工作👍🏽👨‍👩‍👧‍👦',
      ],
      120,
      2
    );
    expect(wrapped.lines).toHaveLength(2);
    expect(wrapped.truncated).toBe(true);
    expect(wrapped.lines[1].endsWith('…')).toBe(true);
  });

  it('generates a local QR matrix for direct comment links and strips unrelated query params', () => {
    const permalink = resolvePosterPermalink(
      { id: 'c-123' },
      'parent-99',
      'https://blog.example.com/archives/hello?preview=true&token=secret&utm_source=weibo&comment-page=2'
    );
    expect(permalink).toBe(
      'https://blog.example.com/archives/hello#halo-comment=parent-99&reply=c-123'
    );

    const queryRouted = resolvePosterPermalink(
      { id: 'c-456' },
      undefined,
      'https://blog.example.com/?p=42&preview=1&utm_medium=share'
    );
    expect(queryRouted).toBe(
      'https://blog.example.com/?p=42#halo-comment=c-456'
    );

    const explicitWithPreview = resolvePosterPermalink(
      {
        id: 'c-789',
        permalink:
          'https://blog.example.com/posts/abc?preview=true&utm_campaign=test#halo-comment=c-789',
      },
      undefined,
      'https://blog.example.com/posts/abc'
    );
    expect(explicitWithPreview).toBe(
      'https://blog.example.com/posts/abc#halo-comment=c-789'
    );

    const matrix = encodePosterQrMatrix(permalink);
    expect(matrix.length).toBeGreaterThan(20);
    expect(matrix.every((row) => row.length === matrix.length)).toBe(true);
    expect(matrix.some((row) => row.some(Boolean))).toBe(true);
  });
});
