import { render } from 'svelte/server';
import { describe, expect, it } from 'vitest';
import CommentNextCommentItem from './CommentNextCommentItem.svelte';
import type { CommentNextComment } from './types/comment';

describe('CommentNextCommentItem reply pagination', () => {
  it('shows how many replies remain beyond the initial page', () => {
    const { body } = render(CommentNextCommentItem, {
      props: {
        comment: commentWithFiveOfSevenReplies(),
        replySize: 5,
      },
    });

    expect(body).toContain('展开剩余 2 条回复');
  });

  it('shows a collapse action when more than three replies are all loaded', () => {
    const { body } = render(CommentNextCommentItem, {
      props: {
        comment: {
          ...commentWithFiveOfSevenReplies(),
          stats: { replies: 5 },
          replyPage: {
            page: 1,
            size: 5,
            total: 5,
            totalPages: 1,
            hasNext: false,
            hasPrevious: false,
          },
        },
        replySize: 5,
      },
    });

    expect(body).toContain('收起回复');
  });
});

it('shows saved locations on comments and replies that have no timestamp', () => {
  const { body } = render(CommentNextCommentItem, {
    props: {
      comment: {
        id: 'located-comment',
        content: '<p>Comment</p>',
        author: { displayName: 'Commenter' },
        ipLocation: '广东',
        replies: [
          {
            id: 'located-reply',
            content: '<p>Reply</p>',
            author: { displayName: 'Replier' },
            ipLocation: '日本',
          },
        ],
      },
      showCommenterDevice: false,
    },
  });

  expect(body).toContain('title="IP 属地：广东"');
  expect(body).toContain('title="IP 属地：日本"');
  expect(body).not.toContain('<time');
});

it('renders blogger stamps on both comments and replies with custom image matching', () => {
  const { body } = render(CommentNextCommentItem, {
    props: {
      comment: {
        id: 'stamped-comment',
        content: '<p>Main comment</p>',
        stamp: '朕已阅',
        author: { displayName: 'Reader' },
        replies: [
          {
            id: 'stamped-reply',
            content: '<p>Reply content</p>',
            stamp: '感谢投喂',
            author: { displayName: 'Replier' },
          },
        ],
      },
      reactionConfig: {
        customStamps: [
          { label: '朕已阅', image: '/upload/read-stamp.png' },
          { label: '感谢投喂', image: 'javascript:alert(1)' },
        ],
      },
    },
  });

  expect(body).toContain('aria-label="博主翻牌印章：朕已阅"');
  expect(body).toContain('src="/upload/read-stamp.png"');
  expect(body).toContain('aria-label="博主翻牌印章：感谢投喂"');
  expect(body).not.toContain('javascript:alert(1)');
});

it('shows share poster entry only on public approved comments and hides it when private or parent is private', () => {
  const publicResult = render(CommentNextCommentItem, {
    props: {
      comment: {
        id: 'pub-comment',
        content: '<p>Public</p>',
        approved: true,
        private: false,
        author: { displayName: 'Alice' },
        replies: [
          {
            id: 'pub-reply',
            content: '<p>Public reply</p>',
            approved: true,
            private: false,
            author: { displayName: 'Bob' },
          },
          {
            id: 'pending-reply',
            content: '<p>Pending reply</p>',
            approved: false,
            private: false,
            author: { displayName: 'Carol' },
          },
        ],
      },
    },
  });

  expect(publicResult.body).toContain('aria-label="生成分享海报"');
  expect(publicResult.body).toContain('aria-label="生成回复分享海报"');

  const privateParentResult = render(CommentNextCommentItem, {
    props: {
      comment: {
        id: 'priv-comment',
        content: '<p>Private parent</p>',
        approved: true,
        private: true,
        author: { displayName: 'Alice' },
        replies: [
          {
            id: 'child-of-priv',
            content: '<p>Reply under private parent</p>',
            approved: true,
            private: false,
            author: { displayName: 'Bob' },
          },
        ],
      },
    },
  });

  expect(privateParentResult.body).not.toContain('aria-label="生成分享海报"');
  expect(privateParentResult.body).not.toContain(
    'aria-label="生成回复分享海报"'
  );

  const unknownApprovalResult = render(CommentNextCommentItem, {
    props: {
      comment: {
        id: 'unknown-approved-comment',
        content: '<p>Missing approved flag</p>',
        private: false,
        author: { displayName: 'Alice' },
      },
    },
  });
  expect(unknownApprovalResult.body).not.toContain('aria-label="生成分享海报"');
});

it('renders time capsule badge instead of private badge when hidden and capsuleOpenAt is set, without changing normal private comments', () => {
  const capsuleResult = render(CommentNextCommentItem, {
    props: {
      comment: {
        id: 'capsule-comment',
        content: '<p>Future note</p>',
        approved: true,
        private: true,
        capsuleOpenAt: '2027-02-01T08:30:00.000Z',
        author: { displayName: 'Alice' },
      },
    },
  });

  expect(capsuleResult.body).toContain('时光胶囊 ·');
  expect(capsuleResult.body).toContain('开启');
  expect(capsuleResult.body).not.toContain('只有评论者和管理员可见');
  expect(capsuleResult.body).not.toContain('aria-label="生成分享海报"');

  const normalPrivateResult = render(CommentNextCommentItem, {
    props: {
      comment: {
        id: 'normal-private-comment',
        content: '<p>Secret note</p>',
        approved: true,
        private: true,
        author: { displayName: 'Alice' },
      },
    },
  });

  expect(normalPrivateResult.body).toContain('私密');
  expect(normalPrivateResult.body).not.toContain('时光胶囊 ·');
});

function commentWithFiveOfSevenReplies(): CommentNextComment {
  return {
    id: 'comment-1',
    content: '<p>Comment</p>',
    author: { displayName: 'Commenter' },
    stats: { replies: 7 },
    replyPage: {
      page: 1,
      size: 5,
      total: 7,
      totalPages: 2,
      hasNext: true,
      hasPrevious: false,
    },
    replies: Array.from({ length: 5 }, (_, index) => ({
      id: `reply-${index + 1}`,
      content: `<p>reply-${index + 1}</p>`,
      author: { displayName: `User ${index + 1}` },
    })),
  };
}
