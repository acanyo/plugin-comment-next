import {
  getAnonymousAvatarUrlFromHash,
  getDefaultAnonymousAvatarUrl,
} from '../avatar/weavatar';
import { snippetRaw } from '../snippets/anchor';
import type {
  CommentNextBadge,
  CommentNextComment,
  CommentNextCommentPage,
  CommentNextCommentSort,
} from '../types/comment';
import type { CommentNextSnippetAnchor } from '../types/snippet';
import { sanitizeCommentSubmitHtml } from '../utils/html';
import {
  CAPSULE_OPEN_AT_ANNOTATION,
  CAPSULE_OPEN_AT_HEADER,
} from '../utils/time-capsule';
import {
  contentSafetyMessage,
  type HaloProblemDetail,
  hasChineseText,
  readProblemDetail,
  resolveApiUrl,
} from './api';
import type { CommentNextCaptchaType } from './captcha';
import { getCaptchaCodeHeader, isCaptchaRequired } from './captcha';

export const COMMENTS_ENDPOINT =
  '/apis/api.commentnext.xhhao.com/v1alpha1/comments';

export interface FetchCommentsOptions {
  baseUrl?: string;
  group: string;
  kind: string;
  name: string;
  version: string;
  page?: number;
  size?: number;
  withReplies?: boolean;
  replySize?: number;
  sort?: CommentNextCommentSort;
  separatePinned?: boolean;
  signal?: AbortSignal;
}

interface FetchRepliesOptions {
  baseUrl?: string;
  commentName: string;
  page?: number;
  size?: number;
  signal?: AbortSignal;
}

import type { DraftMedia } from './image-draft-store';
import { submitWithImages } from './image-submission';

interface CreateCommentOptions {
  allowNotification?: boolean;
  media?: DraftMedia;
  uploadHeaders?: Record<string, string>;
  snippet?: CommentNextSnippetAnchor;
  baseUrl?: string;
  group: string;
  kind: string;
  name: string;
  version: string;
  content: string;
  allowedLottieHosts?: readonly unknown[];
  hidden?: boolean;
  capsuleOpenAt?: string;
  captchaCode?: string;
  owner?: {
    displayName: string;
    email: string;
    website?: string;
  };
}

interface UpvoteOptions {
  baseUrl?: string;
  name: string;
  plural: 'comments' | 'replies';
}

interface CreateReplyOptions {
  hidden?: boolean;
  allowNotification?: boolean;
  media?: DraftMedia;
  uploadHeaders?: Record<string, string>;
  baseUrl?: string;
  commentName: string;
  content: string;
  allowedLottieHosts?: readonly unknown[];
  captchaCode?: string;
  quoteReply?: string;
  owner?: {
    displayName: string;
    email: string;
    website?: string;
  };
}

interface HaloCommentRequest {
  raw: string;
  content: string;
  allowNotification: boolean;
  hidden: boolean;
  subjectRef: {
    group: string;
    kind: string;
    name: string;
    version: string;
  };
  owner?: {
    displayName: string;
    email: string;
    website?: string;
  };
}

interface HaloReplyRequest {
  hidden?: boolean;
  raw: string;
  content: string;
  allowNotification: boolean;
  quoteReply?: string;
  owner?: {
    displayName: string;
    email: string;
    website?: string;
  };
}

interface CommentProblemDetail extends HaloProblemDetail {
  captcha?: string;
  captchaType?: CommentNextCaptchaType;
}

interface HaloCommentPage {
  page?: number;
  size?: number;
  total?: number;
  totalPages?: number;
  hasNext?: boolean;
  hasPrevious?: boolean;
  firstCommentName?: string;
  pinnedItems?: HaloComment[];
  items?: HaloComment[];
}

interface HaloComment {
  permalink?: string;
  replyToName?: string;
  metadata?: {
    name?: string;
    creationTimestamp?: string;
    annotations?: Record<string, string>;
  };
  top?: boolean;
  featured?: boolean;
  stamp?: string;
  priority?: number;
  owner?: {
    displayName?: string;
    avatar?: string;
    kind?: string;
    name?: string;
    role?: string;
    activeCommentCount?: number;
    badges?: CommentNextBadge[];
    identity?: CommentNextComment['author']['identity'];
  };
  spec?: {
    subjectRef?: { group: string; kind: string; name: string };
    content?: string;
    creationTime?: string;
    approved?: boolean;
    hidden?: boolean;
    quoteReply?: string;
    userAgent?: string;
    ipLocation?: string;
    top?: boolean;
    priority?: number;
    owner?: {
      name?: string;
      displayName?: string;
      kind?: string;
      role?: string;
      email?: string;
      annotations?: {
        'email-hash'?: string;
        website?: string;
      };
    };
  };
  stats?: {
    upvote?: number;
  };
  status?: {
    visibleReplyCount?: number;
  };
  replies?: HaloCommentPage;
}

export class CommentNextCommentError extends Error {
  status: number;
  type?: string;
  title?: string;
  detail?: string;
  safetyMessage?: string;
  captchaRequired: boolean;
  captchaImage?: string;
  captchaType?: CommentNextCaptchaType;

  constructor({
    status,
    type,
    title,
    detail,
    safetyMessage,
    captchaRequired,
    captchaImage,
    captchaType,
  }: {
    status: number;
    type?: string;
    title?: string;
    detail?: string;
    safetyMessage?: string;
    captchaRequired?: boolean;
    captchaImage?: string;
    captchaType?: CommentNextCaptchaType;
  }) {
    super(detail || title || `Failed to submit comment: ${status}`);
    this.name = 'CommentNextCommentError';
    this.status = status;
    this.type = type;
    this.title = title;
    this.detail = detail;
    this.safetyMessage = safetyMessage;
    this.captchaRequired = Boolean(captchaRequired);
    this.captchaImage = captchaImage;
    this.captchaType = captchaType;
  }
}

export function getCommentSubmitErrorMessage(
  error: CommentNextCommentError
): string {
  if (error.safetyMessage) return error.safetyMessage;

  const type = error.type ?? '';
  const title = error.title?.trim() ?? '';
  const detail = error.detail?.trim() ?? '';
  const combined = `${title} ${detail}`.toLowerCase();

  if (type.includes('captcha-invalid')) {
    return detail && hasChineseText(detail)
      ? detail
      : '验证码错误，请重新输入。';
  }

  if (type.includes('captcha-required') || error.captchaRequired) {
    return detail && hasChineseText(detail) ? detail : '请先输入验证码。';
  }

  if (combined.includes('allow only system users to comment')) {
    return '当前站点仅允许登录用户评论，请登录后再试。';
  }

  if (
    combined.includes('access denied') ||
    combined.includes('forbidden') ||
    error.status === 403
  ) {
    return '没有权限提交评论，请检查登录状态或站点评论设置。';
  }

  if (error.status === 401) {
    return '请先登录后再提交评论。';
  }

  if (
    combined.includes('comment is not allowed') ||
    combined.includes('comments are closed') ||
    combined.includes('not allowed to comment')
  ) {
    return '当前内容不允许评论。';
  }

  if (error.status === 400) {
    return detail || title || '评论提交失败，请稍后再试。';
  }

  if (error.status === 429) {
    return '提交过于频繁，请稍后再试。';
  }

  if (error.status >= 500) {
    return '服务器处理评论失败，请稍后再试。';
  }

  if (detail && hasChineseText(detail)) {
    return detail;
  }

  if (title && hasChineseText(title)) {
    return title;
  }

  return '评论提交失败，请稍后再试。';
}

export async function fetchCommentPage(
  options: FetchCommentsOptions
): Promise<CommentNextCommentPage> {
  const page = options.page ?? 1;
  const size = options.size ?? 20;
  const url = new URL(
    resolveApiUrl(options.baseUrl, COMMENTS_ENDPOINT),
    window.location.origin
  );

  url.searchParams.set('group', options.group);
  url.searchParams.set('kind', options.kind);
  url.searchParams.set('name', options.name);
  url.searchParams.set('version', options.version);
  url.searchParams.set('page', String(page));
  url.searchParams.set('size', String(size));
  url.searchParams.set('withReplies', String(options.withReplies ?? true));
  url.searchParams.set('replySize', String(options.replySize ?? 10));
  url.searchParams.set('sort', options.sort ?? 'latest');
  if (options.separatePinned === false) {
    url.searchParams.set('separatePinned', 'false');
  }

  const response = await fetch(url, {
    credentials: 'include',
    signal: options.signal,
    headers: {
      Accept: 'application/json',
    },
  });

  if (!response.ok) {
    throw new Error(`Failed to fetch comments: ${response.status}`);
  }

  return adaptHaloCommentPage(
    (await response.json()) as HaloCommentPage,
    page,
    size
  );
}

export async function fetchReplyPage(
  options: FetchRepliesOptions
): Promise<CommentNextCommentPage> {
  const page = options.page ?? 1;
  const size = options.size ?? 10;
  const url = new URL(
    resolveApiUrl(
      options.baseUrl,
      `${COMMENTS_ENDPOINT}/${encodeURIComponent(options.commentName)}/replies`
    ),
    window.location.origin
  );

  url.searchParams.set('page', String(page));
  url.searchParams.set('size', String(size));

  const response = await fetch(url, {
    credentials: 'include',
    signal: options.signal,
    headers: {
      Accept: 'application/json',
    },
  });

  if (!response.ok) {
    throw new Error(`Failed to fetch replies: ${response.status}`);
  }

  return adaptHaloCommentPage(
    (await response.json()) as HaloCommentPage,
    page,
    size
  );
}

export async function createComment(
  options: CreateCommentOptions
): Promise<CommentNextComment> {
  if (options.media) {
    const { media, ...rest } = options;
    const fingerprint = createCommentSubmissionFingerprint(options);
    return submitWithImages(
      options.baseUrl ?? '',
      media,
      fingerprint,
      (headers) => createComment({ ...rest, uploadHeaders: headers }),
      (id) =>
        adaptHaloComment({
          metadata: { name: id },
          spec: {
            content: options.content,
            hidden: Boolean(options.hidden || options.capsuleOpenAt),
          },
        })
    );
  }
  const capsuleHeaders: Record<string, string> = options.capsuleOpenAt
    ? { [CAPSULE_OPEN_AT_HEADER]: options.capsuleOpenAt }
    : {};
  const response = await fetch(
    resolveApiUrl(options.baseUrl, '/apis/api.halo.run/v1alpha1/comments'),
    {
      method: 'POST',
      credentials: 'include',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        ...capsuleHeaders,
        ...options.uploadHeaders,
        ...getCaptchaCodeHeader(options.captchaCode ?? ''),
      },
      body: JSON.stringify(createCommentRequest(options)),
    }
  );

  if (!response.ok) {
    throw await commentSubmitError(response);
  }

  return adaptHaloComment((await response.json()) as HaloComment);
}

export async function upvoteCommentTarget(
  options: UpvoteOptions
): Promise<void> {
  const response = await fetch(
    resolveApiUrl(
      options.baseUrl,
      '/apis/api.halo.run/v1alpha1/trackers/upvote'
    ),
    {
      method: 'POST',
      credentials: 'include',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: options.name,
        plural: options.plural,
        group: 'content.halo.run',
      }),
    }
  );

  if (!response.ok) {
    throw new Error(`Failed to upvote ${options.plural}: ${response.status}`);
  }
}

export async function createReply(
  options: CreateReplyOptions
): Promise<CommentNextComment> {
  if (options.media) {
    const { media, ...rest } = options;
    const fingerprint = JSON.stringify(createReplyRequest(options));
    return submitWithImages(
      options.baseUrl ?? '',
      media,
      fingerprint,
      (headers) => createReply({ ...rest, uploadHeaders: headers }),
      (id) =>
        adaptHaloComment({
          metadata: { name: id },
          spec: { content: options.content, hidden: options.hidden },
        })
    );
  }
  const response = await fetch(
    resolveApiUrl(
      options.baseUrl,
      `/apis/api.halo.run/v1alpha1/comments/${encodeURIComponent(options.commentName)}/reply`
    ),
    {
      method: 'POST',
      credentials: 'include',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        ...options.uploadHeaders,
        ...getCaptchaCodeHeader(options.captchaCode ?? ''),
      },
      body: JSON.stringify(createReplyRequest(options)),
    }
  );

  if (!response.ok) {
    throw await commentSubmitError(response);
  }

  return adaptHaloComment((await response.json()) as HaloComment);
}

export function createCommentSubmissionFingerprint(
  options: CreateCommentOptions
): string {
  const request = createCommentRequest(options);
  if (!options.capsuleOpenAt) {
    return JSON.stringify(request);
  }

  return JSON.stringify({
    request,
    capsuleOpenAt: options.capsuleOpenAt,
  });
}

function createCommentRequest(
  options: CreateCommentOptions
): HaloCommentRequest {
  const content = sanitizeCommentSubmitHtml(
    options.content,
    options.allowedLottieHosts
  );
  const request: HaloCommentRequest = {
    raw: snippetRaw(content, options.snippet),
    content,
    allowNotification: options.allowNotification ?? true,
    hidden: Boolean(options.hidden || options.capsuleOpenAt),
    subjectRef: {
      group: options.group,
      kind: options.kind,
      name: options.name,
      version: options.version,
    },
  };

  if (options.owner) {
    request.owner = {
      displayName: options.owner.displayName,
      email: options.owner.email,
      website: options.owner.website,
    };
  }

  return request;
}

function createReplyRequest(options: CreateReplyOptions): HaloReplyRequest {
  const content = sanitizeCommentSubmitHtml(
    options.content,
    options.allowedLottieHosts
  );
  const request: HaloReplyRequest = {
    raw: content,
    content,
    allowNotification: options.allowNotification ?? true,
  };

  if (options.hidden) request.hidden = true;
  if (options.quoteReply) {
    request.quoteReply = options.quoteReply;
  }

  if (options.owner) {
    request.owner = {
      displayName: options.owner.displayName,
      email: options.owner.email,
      website: options.owner.website,
    };
  }

  return request;
}

async function commentSubmitError(
  response: Response
): Promise<CommentNextCommentError> {
  const problem = await readProblemDetail<CommentProblemDetail>(response);
  return new CommentNextCommentError({
    ...problem,
    status: response.status,
    safetyMessage: contentSafetyMessage(response.status, problem),
    captchaRequired: isCaptchaRequired(response),
    captchaImage: problem?.captcha,
  });
}

function adaptHaloCommentPage(
  data: HaloCommentPage,
  fallbackPage: number,
  fallbackSize: number
): CommentNextCommentPage {
  return {
    page: data.page ?? fallbackPage,
    size: data.size ?? fallbackSize,
    total: data.total ?? data.items?.length ?? 0,
    totalPages: data.totalPages ?? 1,
    hasNext: Boolean(data.hasNext),
    hasPrevious: Boolean(data.hasPrevious),
    firstCommentId: data.firstCommentName,
    pinnedItems: (data.pinnedItems ?? []).map(adaptHaloComment),
    items: (data.items ?? []).map(adaptHaloComment),
  };
}

export async function fetchCommentDetail(
  options: FetchCommentsOptions,
  parent: string,
  reply?: string
) {
  const url = new URL(
    resolveApiUrl(
      options.baseUrl,
      COMMENTS_ENDPOINT + '/' + encodeURIComponent(parent) + '/detail'
    ),
    window.location.origin
  );
  for (const key of ['group', 'kind', 'name', 'version'] as const)
    url.searchParams.set(key, options[key]);
  url.searchParams.set('withReplies', String(!reply));
  url.searchParams.set('replySize', String(options.replySize ?? 10));
  if (reply) url.searchParams.set('reply', reply);
  const response = await fetch(url, {
    credentials: 'include',
    cache: 'no-store',
    signal: options.signal,
  });
  if (response.status === 404) return undefined;
  if (!response.ok) throw new Error('讨论加载失败，请重试。');
  return adaptHaloComment(await response.json());
}

export function adaptHaloComment(comment: HaloComment): CommentNextComment {
  const owner = comment.owner ?? {};
  const specOwner = comment.spec?.owner ?? {};
  const displayName = owner.displayName || specOwner.displayName || '匿名用户';
  const kind = owner.kind || specOwner.kind;
  const role = resolveAuthorRole(owner.role || specOwner.role, kind);
  const emailHash = specOwner.annotations?.['email-hash'];

  return {
    id: comment.metadata?.name || crypto.randomUUID(),
    permalink: comment.permalink,
    content: comment.spec?.content ?? '',
    creationTime:
      comment.spec?.creationTime ?? comment.metadata?.creationTimestamp,
    approved: comment.spec?.approved,
    private: comment.spec?.hidden,
    capsuleOpenAt: textValue(
      comment.metadata?.annotations?.[CAPSULE_OPEN_AT_ANNOTATION]
    ),
    top: Boolean(comment.top ?? comment.spec?.top),
    featured: Boolean(comment.featured ?? isFeaturedComment(comment)),
    stamp: resolveCommentStamp(comment),
    priority: normalizeNumber(comment.priority ?? comment.spec?.priority) ?? 0,
    quoteReplyId: comment.spec?.quoteReply,
    replyToName: textValue(comment.replyToName),
    userAgent: comment.spec?.userAgent,
    ipLocation: textValue(comment.spec?.ipLocation),
    author: {
      name: kind === 'User' ? owner.name || specOwner.name : undefined,
      displayName,
      avatar: resolveAuthorAvatar(owner.avatar, kind, emailHash),
      website: specOwner.annotations?.website,
      email: specOwner.email,
      kind,
      role,
      activeCommentCount: normalizeNumber(owner.activeCommentCount),
      badges: owner.badges,
      identity: owner.identity,
    },
    stats: {
      upvotes: comment.stats?.upvote ?? 0,
      replies: comment.status?.visibleReplyCount ?? comment.replies?.total ?? 0,
    },
    replyPage: comment.replies
      ? {
          page: comment.replies.page ?? 1,
          size: comment.replies.size ?? 10,
          total: comment.replies.total ?? comment.replies.items?.length ?? 0,
          totalPages: comment.replies.totalPages ?? 1,
          hasNext: Boolean(comment.replies.hasNext),
          hasPrevious: Boolean(comment.replies.hasPrevious),
        }
      : undefined,
    replies: (comment.replies?.items ?? []).map(adaptHaloComment),
  };
}

function isFeaturedComment(comment: HaloComment): boolean {
  return Boolean(
    comment.metadata?.annotations?.['commentnext.xhhao.com/featured'] === 'true'
  );
}

function resolveCommentStamp(comment: HaloComment): string | undefined {
  return (
    textValue(comment.stamp) ??
    textValue(comment.metadata?.annotations?.['commentnext.xhhao.com/stamp'])
  );
}

function resolveAuthorAvatar(
  avatar?: string,
  kind?: string,
  emailHash?: string
): string | undefined {
  if (avatar) {
    return avatar;
  }

  if (kind === 'Email') {
    return emailHash
      ? getAnonymousAvatarUrlFromHash(emailHash)
      : getDefaultAnonymousAvatarUrl();
  }

  return undefined;
}

function normalizeNumber(value: unknown): number | undefined {
  const normalizedValue = Number(value);
  return Number.isFinite(normalizedValue) ? normalizedValue : undefined;
}

function textValue(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function resolveAuthorRole(
  role?: string,
  kind?: string
): CommentNextComment['author']['role'] {
  if (role === 'admin' || role === 'member' || role === 'anonymous') {
    return role;
  }

  return kind === 'User' ? 'member' : 'anonymous';
}
