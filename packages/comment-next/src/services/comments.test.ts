// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CommentNextCommentError,
  createComment,
  createReply,
  fetchCommentPage,
  fetchReplyPage,
  getCommentSubmitErrorMessage,
} from './comments';

afterEach(() => vi.unstubAllGlobals());

describe('content safety responses from Halo', () => {
  const post = {
    group: 'content.halo.run',
    kind: 'Post',
    version: 'v1alpha1',
    name: 'post',
    content: '评论',
  };
  it.each([
    [
      422,
      '内容无法提交，请修改后重试。',
      'r1',
      '内容无法提交，请修改后重试。（检测记录编号：r1）',
    ],
    [
      503,
      '服务暂时不可用，请稍后重试。',
      'r2',
      '服务暂时不可用，请稍后重试。（检测记录编号：r2）',
    ],
    [429, '提交过于频繁，请稍后重试。', '', '提交过于频繁，请稍后重试。'],
  ] as const)(
    'preserves the public message on HTTP %i for comments and replies',
    async (status, title, recordId, message) => {
      const fetch = vi.fn(async () =>
        Response.json({ status, title, code: 'TEST', recordId }, { status })
      );
      vi.stubGlobal('fetch', fetch);
      for (const submit of [
        () => createComment(post),
        () => createReply({ commentName: 'parent', content: '回复' }),
      ]) {
        const error = await submit().catch((cause: unknown) => cause);
        expect(error).toBeInstanceOf(CommentNextCommentError);
        expect(
          getCommentSubmitErrorMessage(error as CommentNextCommentError)
        ).toBe(message);
      }
      expect(fetch.mock.calls).toHaveLength(2);
    }
  );
});

describe('separate pinned comment response', () => {
  it('adapts pinned content and replies without mixing them into normal pagination', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        Response.json({
          page: 2,
          size: 2,
          total: 3,
          totalPages: 2,
          hasPrevious: true,
          hasNext: false,
          firstCommentName: 'pin',
          pinnedItems: [
            {
              metadata: { name: 'pin' },
              top: true,
              spec: { content: '<p>Pinned</p>' },
              replies: {
                total: 1,
                items: [
                  {
                    metadata: { name: 'reply' },
                    spec: { content: '<p>Reply</p>' },
                  },
                ],
              },
            },
          ],
          items: [
            {
              metadata: { name: 'normal' },
              spec: { content: '<p>Normal</p>' },
            },
          ],
        })
      )
    );

    const result = await fetchCommentPage({
      group: 'content.halo.run',
      kind: 'Post',
      name: 'post',
      version: 'v1alpha1',
      page: 2,
      size: 2,
    });

    expect(result.items.map((item) => item.id)).toEqual(['normal']);
    expect(result.pinnedItems?.map((item) => item.id)).toEqual(['pin']);
    expect(result.pinnedItems?.[0].replies?.[0].id).toBe('reply');
    expect(result).toMatchObject({
      page: 2,
      total: 3,
      totalPages: 2,
      firstCommentId: 'pin',
    });
  });

  it('keeps pinned replies in reply pagination', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        Response.json({
          total: 1,
          items: [{ metadata: { name: 'pinned-reply' }, top: true }],
        })
      )
    );

    const result = await fetchReplyPage({ commentName: 'comment' });
    expect(result.items[0].id).toBe('pinned-reply');
    expect(result.items[0].top).toBe(true);
  });
});
