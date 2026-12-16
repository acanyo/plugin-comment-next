import type { CommentFeaturedItem } from '../types/featured';
import { stripSpoilersForPlainText } from '../utils/spoiler';

export type FeaturedContentTone = 'media' | 'short' | 'standard';

export function safeFeaturedUrl(value?: string | null): string {
  const url = value?.trim() ?? '';
  if (!url) return '';
  if (/^\/(?!\/)/.test(url) || /^#[^\s]+$/.test(url)) {
    return url;
  }
  try {
    const parsed = new URL(url);
    return ['http:', 'https:'].includes(parsed.protocol) ? url : '';
  } catch {
    return '';
  }
}

export function featuredColorStyle(
  accentColor: string,
  surfaceColor: string,
  textColor: string
): string {
  return [
    colorVariable('--comment-featured-accent-color', accentColor),
    colorVariable('--comment-featured-surface-color', surfaceColor),
    colorVariable('--comment-featured-text-color', textColor),
  ]
    .filter(Boolean)
    .join(';');
}

export function featuredDisplayName(item: CommentFeaturedItem): string {
  return item.author.displayName?.trim() || '匿名读者';
}

export function featuredAvatarSeed(item: CommentFeaturedItem): string {
  return item.author.emailHash || item.author.displayName || item.id;
}

export function featuredCommentLink(item: CommentFeaturedItem): string {
  return safeFeaturedUrl(item.commentUrl) || safeFeaturedUrl(item.subjectUrl);
}

export function featuredSourceLabel(item: CommentFeaturedItem): string {
  const title = item.subjectTitle?.trim();
  const kindName = item.subjectKindName?.trim();
  if (title) {
    return title;
  }
  return kindName || '';
}

export function featuredDateLabel(value?: string): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}·${month}·${day}`;
}

export function featuredPostmarkParts(value?: string): {
  monthDay: string;
  year: string;
} {
  if (!value) {
    return { monthDay: 'NOTE', year: '' };
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return { monthDay: 'NOTE', year: '' };
  }
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return {
    monthDay: `${month}·${day}`,
    year: String(date.getFullYear()),
  };
}

export function featuredPlainExcerpt(html?: string, maxLength = 34): string {
  if (!html) return '';
  const maskedHtml = stripSpoilersForPlainText(html);
  const hasImage = /<img\b/i.test(maskedHtml);
  const text = maskedHtml
    .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<\/p\s*>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();

  if (!text) {
    return hasImage ? '[图片 / 表情]' : '';
  }
  if (text.length <= maxLength) {
    return text;
  }
  return `${text.slice(0, maxLength).trimEnd()}…`;
}

export function classifyFeaturedContent(html?: string): FeaturedContentTone {
  if (!html) return 'standard';
  const maskedHtml = stripSpoilersForPlainText(html);
  const hasMedia = /<(?:img|picture|video|svg)\b/i.test(maskedHtml);
  const hasBlockStructure = /<(?:pre|code|blockquote|ul|ol|table|hr)\b/i.test(
    maskedHtml
  );
  const plainText = maskedHtml
    .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (hasMedia && plainText.length === 0) {
    return 'media';
  }
  if (
    !hasMedia &&
    !hasBlockStructure &&
    plainText.length > 0 &&
    plainText.length <= 28
  ) {
    return 'short';
  }
  return 'standard';
}

export function formatStampNumber(index: number): string {
  return String(index + 1).padStart(2, '0');
}

function colorVariable(name: string, value: string): string {
  const color = value.trim();
  return /^#(?:[\da-f]{3}|[\da-f]{6}|[\da-f]{8})$/i.test(color)
    ? `${name}:${color}`
    : '';
}
