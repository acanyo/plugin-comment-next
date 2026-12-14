import { normalizeRankingColor } from './comment-ranking-config';

export type CommentFeaturedMode = 'wall' | 'showcase' | 'editorial';
export type CommentFeaturedTarget = 'all' | 'comment' | 'reply';

export interface CommentFeaturedBlockAttrs {
  mode: CommentFeaturedMode;
  limit: number;
  target: CommentFeaturedTarget;
  title: string;
  subtitle: string;
  moreUrl: string;
  moreText: string;
  actionUrl: string;
  actionText: string;
  autoplay: boolean;
  showHeader: boolean;
  showPagination: boolean;
  accentColor: string;
  surfaceColor: string;
  textColor: string;
}

export const DEFAULT_COMMENT_FEATURED_ATTRS: CommentFeaturedBlockAttrs = {
  mode: 'wall',
  limit: 10,
  target: 'all',
  title: '精选评论',
  subtitle: '把认真读过文字的人留下的回响，像明信片一样收在桌上',
  moreUrl: '',
  moreText: '全部精选',
  actionUrl: '',
  actionText: '去留言',
  autoplay: true,
  showHeader: true,
  showPagination: true,
  accentColor: '',
  surfaceColor: '',
  textColor: '',
};

export function normalizeFeaturedMode(
  value: unknown,
  legacyLayout?: unknown
): CommentFeaturedMode {
  if (value === 'wall' || value === 'showcase' || value === 'editorial') {
    return value;
  }
  if (value === 'carousel') {
    return 'showcase';
  }
  if (legacyLayout === 'list') {
    return 'editorial';
  }
  return DEFAULT_COMMENT_FEATURED_ATTRS.mode;
}

export function normalizeFeaturedTarget(value: unknown): CommentFeaturedTarget {
  if (value === 'comment' || value === 'reply') {
    return value;
  }
  return 'all';
}

export function normalizeFeaturedLimit(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0
    ? Math.min(Math.max(Math.round(parsed), 1), 50)
    : DEFAULT_COMMENT_FEATURED_ATTRS.limit;
}

export function normalizeFeaturedColor(
  value: unknown,
  fallback: string
): string {
  return normalizeRankingColor(value, fallback);
}

export function parseFeaturedBoolean(
  value: string | null,
  fallback: boolean
): boolean {
  return value === null ? fallback : value !== 'false';
}
