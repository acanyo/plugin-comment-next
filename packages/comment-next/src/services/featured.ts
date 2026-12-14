import { getAnonymousAvatarUrlFromHash } from '../avatar/weavatar';
import { safeFeaturedUrl } from '../featured/presentation';
import type { CommentNextBadge } from '../types/comment';
import {
  type CommentFeaturedItem,
  type CommentFeaturedPage,
  type CommentFeaturedTarget,
  normalizeCommentFeaturedLimit,
  normalizeCommentFeaturedTarget,
} from '../types/featured';
import { resolveApiUrl } from './api';

type RawFeaturedItem = {
  targetType?: string;
  parentName?: string;
  subject?: string;
  subjectTitle?: string;
  subjectUrl?: string;
  subjectKindName?: string;
  commentUrl?: string;
  featuredAt?: string;
  top?: boolean;
  metadata?: {
    name?: string;
    creationTimestamp?: string;
  };
  spec?: {
    content?: string;
    creationTime?: string;
    top?: boolean;
    owner?: {
      displayName?: string;
      name?: string;
      kind?: string;
      annotations?: Record<string, string>;
    };
  };
  owner?: {
    displayName?: string;
    avatar?: string;
    kind?: string;
    role?: string;
    badges?: CommentNextBadge[];
  };
  stats?: {
    upvote?: number;
  };
};

type RawFeaturedPage = {
  page?: number;
  size?: number;
  total?: number;
  totalPages?: number;
  hasNext?: boolean;
  hasPrevious?: boolean;
  items?: RawFeaturedItem[];
};

export interface FetchFeaturedCommentsOptions {
  baseUrl?: string;
  page?: number;
  size?: number;
  target?: CommentFeaturedTarget;
  signal?: AbortSignal;
}

export async function fetchFeaturedComments(
  options: FetchFeaturedCommentsOptions
): Promise<CommentFeaturedPage> {
  const page = Math.max(1, Math.round(Number(options.page) || 1));
  const size = normalizeCommentFeaturedLimit(options.size, 6);
  const target = normalizeCommentFeaturedTarget(options.target);
  const params = new URLSearchParams({
    page: String(page),
    size: String(size),
    target,
    publicOnly: 'true',
  });
  const endpoint = resolveApiUrl(
    options.baseUrl ?? '',
    `/apis/api.commentnext.xhhao.com/v1alpha1/comments/featured?${params.toString()}`
  );
  const response = await fetch(endpoint, { signal: options.signal });
  if (!response.ok) {
    throw new Error(`精选评论加载失败（${response.status}）`);
  }

  const data = (await response.json()) as RawFeaturedPage;
  const items = Array.isArray(data.items)
    ? data.items
        .map(mapFeaturedItem)
        .filter((item): item is CommentFeaturedItem => Boolean(item))
    : [];
  const total = Math.max(0, Number(data.total) || items.length);
  const resolvedSize = Math.max(1, Number(data.size) || size);
  const resolvedPage = Math.max(1, Number(data.page) || page);
  const totalPages = Math.max(
    1,
    Number(data.totalPages) || Math.ceil(total / resolvedSize) || 1
  );

  return {
    page: resolvedPage,
    size: resolvedSize,
    total,
    totalPages,
    hasNext:
      typeof data.hasNext === 'boolean'
        ? data.hasNext
        : resolvedPage < totalPages,
    hasPrevious:
      typeof data.hasPrevious === 'boolean'
        ? data.hasPrevious
        : resolvedPage > 1,
    items,
  };
}

function mapFeaturedItem(raw: RawFeaturedItem): CommentFeaturedItem | null {
  const id = raw.metadata?.name?.trim();
  if (!id) {
    return null;
  }

  const ownerAnnotations = raw.spec?.owner?.annotations ?? {};
  const emailHash = ownerAnnotations['email-hash']?.trim() || undefined;
  const website = safeFeaturedUrl(ownerAnnotations.website) || undefined;
  const avatar =
    raw.owner?.avatar?.trim() ||
    (emailHash ? getAnonymousAvatarUrlFromHash(emailHash) : undefined);
  const displayName =
    raw.owner?.displayName?.trim() ||
    raw.spec?.owner?.displayName?.trim() ||
    raw.spec?.owner?.name?.trim() ||
    '匿名读者';
  const targetType = raw.targetType === 'reply' ? 'reply' : 'comment';

  return {
    id,
    targetType,
    parentName: raw.parentName?.trim() || undefined,
    content: raw.spec?.content ?? '',
    creationTime:
      raw.spec?.creationTime || raw.metadata?.creationTimestamp || undefined,
    featuredAt: raw.featuredAt || undefined,
    top: Boolean(raw.top ?? raw.spec?.top),
    upvotes: Math.max(0, Number(raw.stats?.upvote) || 0),
    author: {
      displayName,
      avatar,
      website,
      emailHash,
      kind: raw.owner?.kind || raw.spec?.owner?.kind || undefined,
      role: raw.owner?.role || undefined,
      badges: Array.isArray(raw.owner?.badges) ? raw.owner.badges : [],
    },
    subject: raw.subject?.trim() || undefined,
    subjectTitle: raw.subjectTitle?.trim() || undefined,
    subjectUrl: safeFeaturedUrl(raw.subjectUrl) || undefined,
    subjectKindName: raw.subjectKindName?.trim() || undefined,
    commentUrl: safeFeaturedUrl(raw.commentUrl) || undefined,
  };
}

export function createDemoFeaturedCommentPage(
  page = 1,
  size = 10,
  target: CommentFeaturedTarget = 'all'
): CommentFeaturedPage {
  const now = Date.now();
  const day = 1000 * 60 * 60 * 24;
  const allItems: CommentFeaturedItem[] = [
    {
      id: 'demo-featured-1',
      targetType: 'comment',
      content:
        '<p>每天一睁眼就是工作，都已经忘记停下看看身边的风景，更别提仰望更加广阔无垠的星空，有时候在想，是不是活得“太效率”，失去了太多的美好。</p>',
      creationTime: new Date(now - 1000 * 60 * 60 * 4).toISOString(),
      featuredAt: new Date(now - 1000 * 60 * 45).toISOString(),
      top: true,
      upvotes: 18,
      author: {
        displayName: '瓦匠',
        website: 'https://www.xhhao.com',
        badges: [
          {
            id: 'demo-level-regular',
            label: '常驻读者',
            tone: 'level',
            color: '#3b82f6',
            title: '累计评论达到 8 条',
          },
        ],
      },
      subjectTitle: '把生活调回慢速：一些关于日常与星空的随想',
      subjectUrl: '#demo-post-1',
      subjectKindName: '文章',
      commentUrl: '#halo-comment=demo-comment-1',
    },
    {
      id: 'demo-featured-2',
      targetType: 'comment',
      content:
        '<p>机缘巧合看到这样一个克制又耐看的独立博客，交互细腻却不喧宾夺主。读完之后我也重新燃起认真写字、整理自己小站的想法。</p>',
      creationTime: new Date(now - day * 1).toISOString(),
      featuredAt: new Date(now - 1000 * 60 * 60 * 6).toISOString(),
      upvotes: 14,
      author: {
        displayName: '寻境者·唐',
        badges: [
          {
            id: 'demo-custom-builder',
            label: '共建者',
            tone: 'custom',
            color: '#10b981',
            title: '站点授予的专属徽章',
          },
        ],
      },
      subjectTitle: '关于本站与开源计划',
      subjectUrl: '#demo-page-about',
      subjectKindName: '页面',
      commentUrl: '#halo-comment=demo-comment-2',
    },
    {
      id: 'demo-featured-3',
      targetType: 'comment',
      content:
        '<p>料峭春风吹酒醒，微冷，山头斜照却相迎。坚守自己的精神基调，顺不骄，逆不惧，少些烦恼，多些宁静。祝君安康。</p>',
      creationTime: new Date(now - day * 3).toISOString(),
      featuredAt: new Date(now - day * 2).toISOString(),
      upvotes: 12,
      author: {
        displayName: 'LIN 林',
      },
      subjectTitle: '春日限定的微小欢喜',
      subjectUrl: '#demo-post-3',
      subjectKindName: '文章',
      commentUrl: '#halo-comment=demo-comment-3',
    },
    {
      id: 'demo-featured-4',
      targetType: 'reply',
      parentName: 'demo-comment-1',
      content:
        '<p>生活的快节奏使我们经常受到他人情绪影响。保持一分清静，保持一分清醒，难为却难不为。</p>',
      creationTime: new Date(now - day * 5).toISOString(),
      featuredAt: new Date(now - day * 4).toISOString(),
      upvotes: 9,
      author: {
        displayName: 'Handsome',
        role: 'admin',
        badges: [
          {
            id: 'demo-admin',
            label: '站长',
            tone: 'admin',
            title: '站点管理员',
          },
        ],
      },
      subjectTitle: '把生活调回慢速：一些关于日常与星空的随想',
      subjectUrl: '#demo-post-1',
      subjectKindName: '文章',
      commentUrl: '#halo-comment=demo-comment-1&reply=demo-reply-1',
    },
    {
      id: 'demo-featured-5',
      targetType: 'comment',
      content:
        '<p>太棒了，非常实用的字体分包总结！把中文字体按需加载做好之后，博客首屏的文字呼吸感立刻提升了一个档次。</p>',
      creationTime: new Date(now - day * 8).toISOString(),
      featuredAt: new Date(now - day * 7).toISOString(),
      upvotes: 11,
      author: {
        displayName: '纸鹿',
      },
      subjectTitle: 'Web 网站中文字体按需分包实践笔记',
      subjectUrl: '#demo-post-5',
      subjectKindName: '文章',
      commentUrl: '#halo-comment=demo-comment-5',
    },
    {
      id: 'demo-featured-6',
      targetType: 'comment',
      content:
        '<p>设计本质上是为人与内容服务的，当所有模板都趋于同质化的时候，真正有温度的字句和真诚的讨论反而最打动人。</p>',
      creationTime: new Date(now - day * 12).toISOString(),
      featuredAt: new Date(now - day * 10).toISOString(),
      upvotes: 8,
      author: {
        displayName: '青栀',
      },
      subjectTitle: '为什么我们还需要独立博客',
      subjectUrl: '#demo-post-6',
      subjectKindName: '文章',
      commentUrl: '#halo-comment=demo-comment-6',
    },
    {
      id: 'demo-featured-7',
      targetType: 'comment',
      content:
        '<p>把精选评论放在首页上，新来的访客不用翻很多篇文章，一眼就能感受到这个小站真实的交流氛围，很温暖。</p>',
      creationTime: new Date(now - day * 16).toISOString(),
      featuredAt: new Date(now - day * 14).toISOString(),
      upvotes: 10,
      author: {
        displayName: '满心',
      },
      subjectTitle: 'Halo 评论组件交互打磨笔记',
      subjectUrl: '#demo-post-7',
      subjectKindName: '文章',
      commentUrl: '#halo-comment=demo-comment-7',
    },
    {
      id: 'demo-featured-8',
      targetType: 'comment',
      content:
        '<p>认真记录下来的每一个问题与解法，都会在某一天帮到素未谋面的另一个人。感谢持续分享这些细节。</p>',
      creationTime: new Date(now - day * 21).toISOString(),
      featuredAt: new Date(now - day * 19).toISOString(),
      upvotes: 6,
      author: {
        displayName: 'Ming',
      },
      subjectTitle: '留言板',
      subjectUrl: '#demo-page-board',
      subjectKindName: '页面',
      commentUrl: '#halo-comment=demo-comment-8',
    },
  ];

  const filtered =
    target === 'all'
      ? allItems
      : allItems.filter((item) => item.targetType === target);
  const safeSize = normalizeCommentFeaturedLimit(size, 10);
  const safePage = Math.max(1, Math.round(Number(page) || 1));
  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / safeSize));
  const start = (safePage - 1) * safeSize;
  const items = filtered.slice(start, start + safeSize);

  return {
    page: safePage,
    size: safeSize,
    total,
    totalPages,
    hasNext: safePage < totalPages,
    hasPrevious: safePage > 1,
    items,
  };
}
