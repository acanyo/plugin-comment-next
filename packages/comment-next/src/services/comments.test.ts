// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CommentNextCommentError,
  createComment,
  createCommentSubmissionFingerprint,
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
          items: [
            {
              metadata: { name: 'pinned-reply' },
              top: true,
              stamp: '已采纳',
            },
          ],
        })
      )
    );

    const result = await fetchReplyPage({ commentName: 'comment' });
    expect(result.items[0].id).toBe('pinned-reply');
    expect(result.items[0].top).toBe(true);
    expect(result.items[0].stamp).toBe('已采纳');
  });

  it('adapts top-level stamp and annotation fallback on comments and replies', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        Response.json({
          total: 2,
          items: [
            {
              metadata: { name: 'stamped-top' },
              stamp: '朕已阅',
              spec: { content: '<p>Hi</p>' },
              replies: {
                total: 1,
                items: [
                  {
                    metadata: {
                      name: 'stamped-reply',
                      annotations: {
                        'commentnext.xhhao.com/stamp': '说到心坎了',
                      },
                    },
                    spec: { content: '<p>Reply</p>' },
                  },
                ],
              },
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
    });

    expect(result.items[0].stamp).toBe('朕已阅');
    expect(result.items[0].replies?.[0].stamp).toBe('说到心坎了');
  });

  it('sends X-Comment-Next-Open-At header and hidden=true for time capsule comments and maps annotation back', async () => {
    const openAt = '2027-01-01T00:00:00.000Z';
    const fetchMock = vi.fn<
      (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>
    >(async () =>
      Response.json({
        metadata: {
          name: 'capsule-1',
          annotations: {
            'commentnext.xhhao.com/capsule-open-at': openAt,
          },
        },
        spec: {
          content: '<p>写给 2027</p>',
          hidden: true,
          approved: true,
        },
      })
    );
    vi.stubGlobal('fetch', fetchMock);

    const created = await createComment({
      group: 'content.halo.run',
      kind: 'Post',
      version: 'v1alpha1',
      name: 'post-1',
      content: '<p>写给 2027</p>',
      hidden: false,
      capsuleOpenAt: openAt,
    });

    expect(fetchMock).toHaveBeenCalledOnce();
    const [, init] = fetchMock.mock.calls[0]!;
    expect(
      (init?.headers as Record<string, string>)['X-Comment-Next-Open-At']
    ).toBe(openAt);
    expect(JSON.parse(String(init?.body)).hidden).toBe(true);
    expect(created.private).toBe(true);
    expect(created.capsuleOpenAt).toBe(openAt);
  });

  it('preserves legacy image submission fingerprints for ordinary and private comments while distinguishing capsuleOpenAt', async () => {
    const postBodies: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn<
        (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>
      >(async (_input, init) => {
        postBodies.push(String(init?.body ?? ''));
        return Response.json({
          metadata: { name: 'comment-id' },
          spec: { content: '<p>带图评论</p>' },
        });
      })
    );

    const publicOptions = {
      group: 'content.halo.run',
      kind: 'Post',
      version: 'v1alpha1',
      name: 'post-1',
      content: '<p>带图评论</p>',
      hidden: false,
    };
    const privateOptions = {
      ...publicOptions,
      hidden: true,
    };

    await createComment(publicOptions);
    await createComment(privateOptions);

    const publicFp = createCommentSubmissionFingerprint(publicOptions);
    const privateFp = createCommentSubmissionFingerprint(privateOptions);
    expect(publicFp).toBe(postBodies[0]);
    expect(privateFp).toBe(postBodies[1]);

    const fpA = createCommentSubmissionFingerprint({
      ...privateOptions,
      capsuleOpenAt: '2027-01-01T00:00:00.000Z',
    });
    const fpB = createCommentSubmissionFingerprint({
      ...privateOptions,
      capsuleOpenAt: '2027-01-02T00:00:00.000Z',
    });

    expect(fpA).not.toBe(privateFp);
    expect(fpA).not.toBe(fpB);
  });
});
