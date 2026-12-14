import type { CommentNextBadge } from './comment';

export type CommentFeaturedTarget = 'all' | 'comment' | 'reply';

export type CommentFeaturedMode =
  | 'wall'
  | 'showcase'
  | 'editorial'
  | 'carousel';

export type CommentFeaturedLayout = 'grid' | 'list';

export interface CommentFeaturedAuthor {
  displayName: string;
  avatar?: string;
  website?: string;
  emailHash?: string;
  kind?: string;
  role?: string;
  badges?: CommentNextBadge[];
}

export interface CommentFeaturedItem {
  id: string;
  targetType: 'comment' | 'reply';
  parentName?: string;
  content: string;
  creationTime?: string;
  featuredAt?: string;
  top?: boolean;
  upvotes: number;
  author: CommentFeaturedAuthor;
  subject?: string;
  subjectTitle?: string;
  subjectUrl?: string;
  subjectKindName?: string;
  commentUrl?: string;
}

export interface CommentFeaturedPage {
  page: number;
  size: number;
  total: number;
  totalPages: number;
  hasNext: boolean;
  hasPrevious: boolean;
  items: CommentFeaturedItem[];
}

export function normalizeCommentFeaturedTarget(
  value?: string | null
): CommentFeaturedTarget {
  if (value === 'comment' || value === 'reply') {
    return value;
  }
  return 'all';
}

export function normalizeCommentFeaturedMode(
  mode?: string | null,
  legacyLayout?: string | null
): CommentFeaturedMode {
  if (
    mode === 'wall' ||
    mode === 'showcase' ||
    mode === 'editorial' ||
    mode === 'carousel'
  ) {
    return mode;
  }
  if (legacyLayout === 'list') {
    return 'editorial';
  }
  if (legacyLayout === 'grid') {
    return 'wall';
  }
  return 'wall';
}

export function normalizeCommentFeaturedLayout(
  value?: string | null
): CommentFeaturedLayout {
  return value === 'list' ? 'list' : 'grid';
}

export function normalizeCommentFeaturedLimit(
  value?: number | string | null,
  fallback = 10
): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return fallback;
  }
  return Math.min(Math.max(Math.round(parsed), 1), 50);
}
