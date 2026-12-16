import { encode as encodeQr } from 'uqr';
import type { CommentNextComment } from '../types/comment';
import { getCommentAnchorHref, nativeCommentLink } from './comment-anchor';
import { formatCommentDate } from './date';
import { SPOILER_SELECTOR } from './spoiler';

export type SharePosterTheme = 'paper' | 'night';

export interface SharePosterEligibilityInput {
  enabled?: boolean;
  entry: Pick<CommentNextComment, 'private' | 'approved'> & {
    capsuleOpenAt?: string;
  };
  parentComment?: Pick<CommentNextComment, 'private' | 'approved'> & {
    capsuleOpenAt?: string;
  };
}

export interface PosterContentSummary {
  paragraphs: string[];
  firstImageUrl?: string;
  imageCount: number;
  hasSpoiler: boolean;
}

export interface PosterSiteMetadata {
  siteName: string;
  articleTitle: string;
  siteHost: string;
}

export interface SharePosterRenderInput {
  entry: CommentNextComment;
  parentName?: string;
  replyToName?: string;
  theme?: SharePosterTheme;
  siteName?: string;
  articleTitle?: string;
  permalink?: string;
}

export interface SharePosterRenderResult {
  blob: Blob;
  filename: string;
  permalink: string;
  degradedImages: boolean;
  truncated: boolean;
}

export const POSTER_SPOILER_MASK = '████ [剧透已打码] ████';

const POSTER_LOGICAL_WIDTH = 720;
const POSTER_SCALE = 2;
const POSTER_PADDING_X = 48;
const POSTER_MAX_LINES = 13;
const IMAGE_LOAD_TIMEOUT_MS = 2200;

export function canShareCommentPoster({
  enabled = true,
  entry,
  parentComment,
}: SharePosterEligibilityInput): boolean {
  if (enabled === false) {
    return false;
  }

  if (
    entry.private === true ||
    entry.approved !== true ||
    Boolean(entry.capsuleOpenAt?.trim())
  ) {
    return false;
  }

  if (
    parentComment &&
    (parentComment.private === true ||
      parentComment.approved !== true ||
      Boolean(parentComment.capsuleOpenAt?.trim()))
  ) {
    return false;
  }

  return true;
}

const ARTICLE_LOCATING_PARAMS = new Set([
  'p',
  'id',
  'post',
  'page_id',
  'slug',
  'name',
  'article',
]);

export function resolvePosterPermalink(
  entry: Pick<CommentNextComment, 'id' | 'permalink'>,
  parentName?: string,
  currentHref?: string
): string {
  const originHref =
    currentHref ||
    (typeof window !== 'undefined'
      ? window.location.href
      : 'https://example.com/');

  const anchorHash = parentName
    ? nativeCommentLink(parentName, entry.id)
    : entry.id
      ? nativeCommentLink(entry.id)
      : getCommentAnchorHref('comment', entry.id);

  try {
    const explicitPermalink = entry.permalink?.trim();
    if (explicitPermalink) {
      const resolved = new URL(explicitPermalink, originHref);
      if (resolved.protocol === 'http:' || resolved.protocol === 'https:') {
        sanitizePosterUrlSearchParams(resolved, true);
        if (!resolved.hash) {
          resolved.hash = anchorHash;
        }
        return resolved.href;
      }
    }

    const base = new URL(originHref);
    if (base.protocol === 'http:' || base.protocol === 'https:') {
      sanitizePosterUrlSearchParams(base, false);
      base.hash = anchorHash;
      return base.href;
    }
  } catch {
    // Fall back to originHref below.
  }

  return originHref;
}

function sanitizePosterUrlSearchParams(
  url: URL,
  fromExplicitPermalink: boolean
) {
  const kept = new URLSearchParams();
  for (const [key, value] of url.searchParams.entries()) {
    const lower = key.toLowerCase();
    const isNoiseParam =
      lower.startsWith('utm_') ||
      lower === 'preview' ||
      lower === 'previewtoken' ||
      lower === 'preview_token' ||
      lower === 'token' ||
      lower === 'comment-page' ||
      lower === 'fbclid' ||
      lower === 'gclid' ||
      lower === 'spm' ||
      lower === 'ref' ||
      lower === 'from' ||
      lower === 'debug';
    if (isNoiseParam) {
      continue;
    }
    if (fromExplicitPermalink || ARTICLE_LOCATING_PARAMS.has(lower)) {
      kept.append(key, value);
    }
  }
  url.search = kept.toString();
}

export function resolvePosterSiteMetadata(): PosterSiteMetadata {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return {
      siteName: '评论分享',
      articleTitle: '',
      siteHost: '',
    };
  }

  const siteName =
    readMetaContent('meta[property="og:site_name"]') ||
    readMetaContent('meta[name="application-name"]') ||
    readSiteTitleFromDocumentTitle(document.title) ||
    window.location.hostname ||
    '评论分享';

  const headingTitle =
    document.querySelector('article h1, main h1, h1')?.textContent?.trim() ||
    '';
  const articleTitle =
    readMetaContent('meta[property="og:title"]') ||
    headingTitle ||
    document.title.trim() ||
    '';

  return {
    siteName: siteName.slice(0, 48),
    articleTitle: articleTitle.slice(0, 120),
    siteHost: window.location.host || '',
  };
}

export function extractPosterContent(html: string): PosterContentSummary {
  if (!html?.trim()) {
    return {
      paragraphs: [],
      imageCount: 0,
      hasSpoiler: false,
    };
  }

  if (typeof document === 'undefined') {
    const hasSpoiler = /comment-next-spoiler/i.test(html);
    const masked = html.replace(
      /<code\b[^>]*comment-next-spoiler[^>]*>[\s\S]*?<\/code>/gi,
      POSTER_SPOILER_MASK
    );
    const text = masked
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(?:p|div|li|blockquote|pre)>/gi, '\n')
      .replace(/<[^>]+>/g, '')
      .trim();
    return {
      paragraphs: text
        .split(/\n+/)
        .map((line) => line.trim())
        .filter(Boolean),
      imageCount: 0,
      hasSpoiler,
    };
  }

  const template = document.createElement('template');
  template.innerHTML = html;

  let hasSpoiler = false;
  for (const spoiler of Array.from(
    template.content.querySelectorAll(SPOILER_SELECTOR)
  )) {
    hasSpoiler = true;
    spoiler.replaceWith(document.createTextNode(` ${POSTER_SPOILER_MASK} `));
  }

  let firstImageUrl: string | undefined;
  let imageCount = 0;

  for (const lottie of Array.from(
    template.content.querySelectorAll('halo-lottie')
  )) {
    lottie.replaceWith(document.createTextNode('[动态表情]'));
  }

  for (const img of Array.from(template.content.querySelectorAll('img'))) {
    const src = normalizeSafePosterImageSrc(img.getAttribute('src'));
    const isEmote = img.classList.contains('comment-next-emote-image');
    const alt = img.getAttribute('alt')?.trim();
    if (!isEmote) {
      imageCount += 1;
      if (!firstImageUrl && src) {
        firstImageUrl = src;
      }
      img.replaceWith(
        document.createTextNode(alt ? `[图片：${alt}]` : '[图片]')
      );
    } else {
      img.replaceWith(document.createTextNode(alt ? `[${alt}]` : '[表情]'));
    }
  }

  const lines: string[] = [];
  const collect = (node: Node, buffer: string[]) => {
    if (node.nodeType === Node.TEXT_NODE) {
      buffer.push(node.textContent ?? '');
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) {
      return;
    }
    const el = node as Element;
    const tag = el.tagName.toLowerCase();
    if (tag === 'br') {
      buffer.push('\n');
      return;
    }
    const isBlock = [
      'p',
      'div',
      'blockquote',
      'pre',
      'li',
      'ul',
      'ol',
    ].includes(tag);
    if (isBlock && buffer.length) {
      buffer.push('\n');
    }
    if (tag === 'blockquote') {
      buffer.push('“');
    }
    for (const child of Array.from(el.childNodes)) {
      collect(child, buffer);
    }
    if (tag === 'blockquote') {
      buffer.push('”');
    }
    if (isBlock) {
      buffer.push('\n');
    }
  };

  const parts: string[] = [];
  for (const child of Array.from(template.content.childNodes)) {
    collect(child, parts);
  }

  const rawText = parts.join('');
  for (const line of rawText.split(/\n+/)) {
    const normalized = line.replace(/\s+/g, ' ').trim();
    if (normalized) {
      lines.push(normalized);
    }
  }

  return {
    paragraphs: lines,
    firstImageUrl,
    imageCount,
    hasSpoiler,
  };
}

export function segmentGraphemes(text: string): string[] {
  if (!text) return [];
  const SegmenterCtor = (
    Intl as typeof Intl & {
      Segmenter?: new (
        locale?: string,
        options?: { granularity: 'grapheme' }
      ) => {
        segment(input: string): Iterable<{ segment: string }>;
      };
    }
  ).Segmenter;

  if (typeof SegmenterCtor === 'function') {
    const segmenter = new SegmenterCtor('zh-CN', { granularity: 'grapheme' });
    return Array.from(segmenter.segment(text), (part) => part.segment);
  }

  return Array.from(text);
}

export function encodePosterQrMatrix(text: string): boolean[][] {
  const result = encodeQr(text || 'https://example.com', {
    ecc: 'M',
    border: 2,
  });
  return result.data;
}

export function wrapTextLines(
  measure: (text: string) => number,
  paragraphs: readonly string[],
  maxWidth: number,
  maxLines: number
): { lines: string[]; truncated: boolean } {
  const lines: string[] = [];
  let truncated = false;

  for (let pIndex = 0; pIndex < paragraphs.length; pIndex += 1) {
    const paragraph = paragraphs[pIndex];
    const graphemes = segmentGraphemes(paragraph);
    let current = '';

    for (const glyph of graphemes) {
      const candidate = current + glyph;
      if (current && measure(candidate) > maxWidth) {
        lines.push(current.trimEnd());
        current = glyph.trimStart();
        if (lines.length >= maxLines) {
          truncated = true;
          break;
        }
      } else {
        current = candidate;
      }
    }

    if (truncated) {
      break;
    }

    if (current.trim()) {
      lines.push(current.trimEnd());
    }

    if (lines.length >= maxLines) {
      if (pIndex < paragraphs.length - 1) {
        truncated = true;
      }
      break;
    }
  }

  if (truncated && lines.length > 0) {
    const lastIndex = lines.length - 1;
    let trimmed = lines[lastIndex];
    while (trimmed.length > 1 && measure(`${trimmed}…`) > maxWidth) {
      const segments = segmentGraphemes(trimmed);
      segments.pop();
      trimmed = segments.join('');
    }
    lines[lastIndex] = `${trimmed}…`;
  }

  return { lines, truncated };
}

export async function renderSharePosterPng(
  input: SharePosterRenderInput
): Promise<SharePosterRenderResult> {
  const theme = input.theme ?? 'paper';
  const siteMeta = resolvePosterSiteMetadata();
  const siteName = input.siteName?.trim() || siteMeta.siteName;
  const articleTitle = input.articleTitle?.trim() || siteMeta.articleTitle;
  const permalink =
    input.permalink?.trim() ||
    resolvePosterPermalink(input.entry, input.parentName);
  const content = extractPosterContent(input.entry.content);
  const qrMatrix = encodePosterQrMatrix(permalink);

  const [avatarResult, attachmentResult] = await Promise.all([
    loadCorsSafeImage(input.entry.author.avatar),
    loadCorsSafeImage(content.firstImageUrl),
  ]);

  let degradedImages = Boolean(
    (input.entry.author.avatar && !avatarResult.image) ||
      (content.firstImageUrl && !attachmentResult.image)
  );

  try {
    const { blob, truncated } = await drawAndExportPoster({
      entry: input.entry,
      replyToName: input.replyToName,
      theme,
      siteName,
      siteHost: siteMeta.siteHost,
      articleTitle,
      permalink,
      content,
      qrMatrix,
      avatarImage: avatarResult.image,
      attachmentImage: attachmentResult.image,
    });
    return {
      blob,
      filename: buildPosterFilename(input.entry.id),
      permalink,
      degradedImages,
      truncated,
    };
  } catch {
    // If an image tainted the canvas despite CORS checks, retry without remote bitmaps.
    degradedImages = true;
    const { blob, truncated } = await drawAndExportPoster({
      entry: input.entry,
      replyToName: input.replyToName,
      theme,
      siteName,
      siteHost: siteMeta.siteHost,
      articleTitle,
      permalink,
      content,
      qrMatrix,
    });
    return {
      blob,
      filename: buildPosterFilename(input.entry.id),
      permalink,
      degradedImages,
      truncated,
    };
  }
}

async function drawAndExportPoster(params: {
  entry: CommentNextComment;
  replyToName?: string;
  theme: SharePosterTheme;
  siteName: string;
  siteHost: string;
  articleTitle: string;
  permalink: string;
  content: PosterContentSummary;
  qrMatrix: boolean[][];
  avatarImage?: HTMLImageElement;
  attachmentImage?: HTMLImageElement;
}): Promise<{ blob: Blob; truncated: boolean }> {
  const palette = getPosterPalette(params.theme);
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('当前浏览器不支持绘制分享海报。');
  }

  const cardX = 32;
  const cardWidth = POSTER_LOGICAL_WIDTH - cardX * 2;
  const innerX = cardX + POSTER_PADDING_X;
  const innerWidth = cardWidth - POSTER_PADDING_X * 2;
  const fontStack =
    '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", system-ui, -apple-system, "Segoe UI", "Apple Color Emoji", "Segoe UI Emoji", sans-serif';

  // Measure title and body lines to compute an exact balanced poster height.
  ctx.font = `600 22px ${fontStack}`;
  const titleWrap = params.articleTitle
    ? wrapTextLines(
        (text) => ctx.measureText(text).width,
        [params.articleTitle],
        innerWidth,
        2
      )
    : { lines: [], truncated: false };

  ctx.font = `400 25px ${fontStack}`;
  const bodyParagraphs = params.content.paragraphs.length
    ? params.content.paragraphs
    : ['（图片 / 表情评论）'];
  const bodyWrap = wrapTextLines(
    (text) => ctx.measureText(text).width,
    bodyParagraphs,
    innerWidth,
    POSTER_MAX_LINES
  );

  const headerHeight = 76;
  const titleBlockHeight = titleWrap.lines.length
    ? titleWrap.lines.length * 32 + 26
    : 12;
  const authorHeight = 78;
  const bodyLineHeight = 40;
  const bodyHeight = Math.max(bodyWrap.lines.length * bodyLineHeight, 64);
  const imageBoxHeight = params.attachmentImage
    ? 220
    : params.content.imageCount > 0
      ? 52
      : 0;
  const imageGap = imageBoxHeight > 0 ? 20 : 0;
  const spoilerHintHeight = params.content.hasSpoiler ? 34 : 0;
  const footerHeight = 148;
  const cardPaddingY = 44;

  const cardHeight =
    cardPaddingY * 2 +
    headerHeight +
    titleBlockHeight +
    authorHeight +
    bodyHeight +
    imageGap +
    imageBoxHeight +
    spoilerHintHeight +
    footerHeight;
  const totalHeight = Math.max(660, cardHeight + 64);

  canvas.width = POSTER_LOGICAL_WIDTH * POSTER_SCALE;
  canvas.height = totalHeight * POSTER_SCALE;
  ctx.scale(POSTER_SCALE, POSTER_SCALE);

  // Outer backdrop gradient.
  const bgGradient = ctx.createLinearGradient(
    0,
    0,
    POSTER_LOGICAL_WIDTH,
    totalHeight
  );
  bgGradient.addColorStop(0, palette.backdropStart);
  bgGradient.addColorStop(1, palette.backdropEnd);
  ctx.fillStyle = bgGradient;
  ctx.fillRect(0, 0, POSTER_LOGICAL_WIDTH, totalHeight);

  // Main card container.
  const cardY = 32;
  const finalCardHeight = totalHeight - 64;
  ctx.save();
  ctx.shadowColor = palette.cardShadow;
  ctx.shadowBlur = 28;
  ctx.shadowOffsetY = 12;
  drawRoundedRect(ctx, cardX, cardY, cardWidth, finalCardHeight, 24);
  ctx.fillStyle = palette.cardBg;
  ctx.fill();
  ctx.restore();

  drawRoundedRect(ctx, cardX, cardY, cardWidth, finalCardHeight, 24);
  ctx.strokeStyle = palette.cardBorder;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  let cursorY = cardY + cardPaddingY;

  // Site badge + name header.
  const siteGlyph = segmentGraphemes(params.siteName)[0] || '评';
  ctx.save();
  drawRoundedRect(ctx, innerX, cursorY, 36, 36, 10);
  ctx.fillStyle = palette.accentBg;
  ctx.fill();
  ctx.fillStyle = palette.accentText;
  ctx.font = `700 18px ${fontStack}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(siteGlyph, innerX + 18, cursorY + 19);
  ctx.restore();

  ctx.fillStyle = palette.textPrimary;
  ctx.font = `700 19px ${fontStack}`;
  ctx.textBaseline = 'middle';
  ctx.fillText(params.siteName, innerX + 48, cursorY + 18);

  if (params.entry.stamp) {
    drawPosterStamp(
      ctx,
      params.entry.stamp,
      cardX + cardWidth - POSTER_PADDING_X,
      cursorY + 18,
      fontStack,
      palette
    );
  }

  cursorY += headerHeight - 16;

  // Article title bar.
  if (titleWrap.lines.length) {
    ctx.fillStyle = palette.accentBar;
    drawRoundedRect(
      ctx,
      innerX,
      cursorY + 4,
      4,
      titleWrap.lines.length * 32 - 6,
      2
    );
    ctx.fill();

    ctx.fillStyle = palette.textSecondary;
    ctx.font = `600 21px ${fontStack}`;
    ctx.textBaseline = 'top';
    titleWrap.lines.forEach((line, index) => {
      ctx.fillText(line, innerX + 16, cursorY + index * 32);
    });
    cursorY += titleBlockHeight;
  }

  // Divider.
  ctx.strokeStyle = palette.divider;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(innerX, cursorY);
  ctx.lineTo(innerX + innerWidth, cursorY);
  ctx.stroke();
  cursorY += 22;

  // Author row (avatar + display name + date + optional reply target).
  const avatarSize = 48;
  drawAvatar(
    ctx,
    innerX,
    cursorY,
    avatarSize,
    params.entry.author.displayName,
    params.avatarImage,
    fontStack,
    palette
  );

  const authorTextX = innerX + avatarSize + 14;
  ctx.fillStyle = palette.textPrimary;
  ctx.font = `700 20px ${fontStack}`;
  ctx.textBaseline = 'top';
  const displayName = params.entry.author.displayName || '匿名读者';
  ctx.fillText(displayName, authorTextX, cursorY + 2);

  const dateText = params.entry.creationTime
    ? formatCommentDate(params.entry.creationTime)
    : '';
  const metaLine = [
    dateText,
    params.replyToName ? `回复 @${params.replyToName}` : '',
  ]
    .filter(Boolean)
    .join(' · ');
  ctx.fillStyle = palette.textMuted;
  ctx.font = `400 15px ${fontStack}`;
  ctx.fillText(metaLine || '读者评论', authorTextX, cursorY + 28);

  cursorY += authorHeight;

  // Comment body lines with inline spoiler masking pills.
  ctx.font = `400 25px ${fontStack}`;
  ctx.textBaseline = 'top';
  for (const line of bodyWrap.lines) {
    drawBodyLine(ctx, line, innerX, cursorY, fontStack, palette);
    cursorY += bodyLineHeight;
  }

  if (params.content.hasSpoiler) {
    cursorY += 6;
    ctx.fillStyle = palette.textMuted;
    ctx.font = `500 14px ${fontStack}`;
    ctx.fillText(
      '含防剧透内容，海报已自动打码保护，扫码至原评论可点击揭晓',
      innerX,
      cursorY
    );
    cursorY += spoilerHintHeight;
  }

  if (imageBoxHeight > 0) {
    cursorY += imageGap;
    if (params.attachmentImage) {
      drawPosterAttachment(
        ctx,
        params.attachmentImage,
        innerX,
        cursorY,
        innerWidth,
        imageBoxHeight,
        palette
      );
    } else {
      drawRoundedRect(ctx, innerX, cursorY, innerWidth, imageBoxHeight, 12);
      ctx.fillStyle = palette.pillBg;
      ctx.fill();
      ctx.fillStyle = palette.textMuted;
      ctx.font = `500 15px ${fontStack}`;
      ctx.textBaseline = 'middle';
      ctx.fillText(
        `评论包含 ${params.content.imageCount} 张图片（跨域图片已降级，扫码查看原图）`,
        innerX + 16,
        cursorY + imageBoxHeight / 2
      );
    }
    cursorY += imageBoxHeight;
  }

  // Footer anchored to bottom of card.
  const footerTop = cardY + finalCardHeight - cardPaddingY - footerHeight + 24;
  ctx.strokeStyle = palette.divider;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(innerX, footerTop);
  ctx.lineTo(innerX + innerWidth, footerTop);
  ctx.stroke();

  const qrBoxSize = 104;
  const qrX = innerX + innerWidth - qrBoxSize;
  const qrY = footerTop + 20;
  drawQrCode(ctx, params.qrMatrix, qrX, qrY, qrBoxSize);

  const footerTextMaxWidth = innerWidth - qrBoxSize - 24;
  ctx.fillStyle = palette.textPrimary;
  ctx.font = `600 17px ${fontStack}`;
  ctx.textBaseline = 'top';
  ctx.fillText(
    bodyWrap.truncated ? '扫码查看完整原评论' : '扫码直达原评论',
    innerX,
    qrY + 14
  );

  ctx.fillStyle = palette.textMuted;
  ctx.font = `400 14px ${fontStack}`;
  const hostDisplay = params.siteHost || extractHostFromUrl(params.permalink);
  ctx.fillText(
    truncateToWidth(
      (text) => ctx.measureText(text).width,
      hostDisplay || params.permalink,
      footerTextMaxWidth
    ),
    innerX,
    qrY + 44
  );

  ctx.fillStyle = palette.textSubtle;
  ctx.font = `400 13px ${fontStack}`;
  ctx.fillText('长按或识别右侧二维码访问原文讨论', innerX, qrY + 72);

  const blob = await new Promise<Blob>((resolve, reject) => {
    if (typeof canvas.toBlob !== 'function') {
      reject(new Error('当前浏览器不支持导出海报图片。'));
      return;
    }
    canvas.toBlob((output) => {
      if (!output || output.size === 0) {
        reject(new Error('导出海报失败，请重试。'));
        return;
      }
      resolve(output);
    }, 'image/png');
  });

  return { blob, truncated: bodyWrap.truncated };
}

function drawBodyLine(
  ctx: CanvasRenderingContext2D,
  line: string,
  x: number,
  y: number,
  fontStack: string,
  palette: PosterPalette
) {
  if (!line.includes(POSTER_SPOILER_MASK)) {
    ctx.fillStyle = palette.textPrimary;
    ctx.font = `400 25px ${fontStack}`;
    ctx.fillText(line, x, y);
    return;
  }

  const segments = line.split(POSTER_SPOILER_MASK);
  let offsetX = x;
  segments.forEach((segment, index) => {
    if (segment) {
      ctx.fillStyle = palette.textPrimary;
      ctx.font = `400 25px ${fontStack}`;
      ctx.fillText(segment, offsetX, y);
      offsetX += ctx.measureText(segment).width;
    }
    if (index < segments.length - 1) {
      const badgeText = '剧透已打码';
      ctx.font = `600 16px ${fontStack}`;
      const badgeWidth = ctx.measureText(badgeText).width + 22;
      drawRoundedRect(ctx, offsetX + 2, y + 3, badgeWidth, 28, 6);
      ctx.fillStyle = palette.spoilerBg;
      ctx.fill();
      ctx.fillStyle = palette.spoilerText;
      ctx.textBaseline = 'middle';
      ctx.fillText(badgeText, offsetX + 13, y + 17);
      ctx.textBaseline = 'top';
      offsetX += badgeWidth + 6;
    }
  });
}

function drawAvatar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  displayName: string,
  image: HTMLImageElement | undefined,
  fontStack: string,
  palette: PosterPalette
) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x + size / 2, y + size / 2, size / 2, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();

  if (image) {
    ctx.drawImage(image, x, y, size, size);
  } else {
    ctx.fillStyle = palette.accentBg;
    ctx.fillRect(x, y, size, size);
    const initial = segmentGraphemes(displayName.trim() || '读')[0] || '读';
    ctx.fillStyle = palette.accentText;
    ctx.font = `700 20px ${fontStack}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(initial.toUpperCase(), x + size / 2, y + size / 2 + 1);
  }
  ctx.restore();
}

function drawPosterStamp(
  ctx: CanvasRenderingContext2D,
  label: string,
  rightX: number,
  centerY: number,
  fontStack: string,
  palette: PosterPalette
) {
  ctx.save();
  ctx.font = `700 15px ${fontStack}`;
  const textWidth = ctx.measureText(label).width;
  const width = textWidth + 20;
  const height = 28;
  ctx.translate(rightX - width / 2, centerY);
  ctx.rotate((-3 * Math.PI) / 180);
  drawRoundedRect(ctx, -width / 2, -height / 2, width, height, 6);
  ctx.fillStyle = palette.stampBg;
  ctx.fill();
  ctx.strokeStyle = palette.stampBorder;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = palette.stampText;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 0, 1);
  ctx.restore();
}

function drawPosterAttachment(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement,
  x: number,
  y: number,
  width: number,
  height: number,
  palette: PosterPalette
) {
  ctx.save();
  drawRoundedRect(ctx, x, y, width, height, 14);
  ctx.fillStyle = palette.pillBg;
  ctx.fill();
  ctx.clip();

  const ratio = Math.min(
    width / Math.max(image.naturalWidth, 1),
    height / Math.max(image.naturalHeight, 1)
  );
  const drawWidth = image.naturalWidth * ratio;
  const drawHeight = image.naturalHeight * ratio;
  ctx.drawImage(
    image,
    x + (width - drawWidth) / 2,
    y + (height - drawHeight) / 2,
    drawWidth,
    drawHeight
  );
  ctx.restore();

  drawRoundedRect(ctx, x, y, width, height, 14);
  ctx.strokeStyle = palette.divider;
  ctx.lineWidth = 1;
  ctx.stroke();
}

function drawQrCode(
  ctx: CanvasRenderingContext2D,
  matrix: boolean[][],
  x: number,
  y: number,
  size: number
) {
  ctx.save();
  drawRoundedRect(ctx, x, y, size, size, 12);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.08)';
  ctx.lineWidth = 1;
  ctx.stroke();

  const count = matrix.length;
  if (count > 0) {
    const innerPad = 6;
    const cell = (size - innerPad * 2) / count;
    ctx.fillStyle = '#111827';
    for (let row = 0; row < count; row += 1) {
      for (let col = 0; col < count; col += 1) {
        if (matrix[row][col]) {
          ctx.fillRect(
            x + innerPad + col * cell,
            y + innerPad + row * cell,
            Math.ceil(cell),
            Math.ceil(cell)
          );
        }
      }
    }
  }
  ctx.restore();
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

function loadCorsSafeImage(
  rawUrl?: string
): Promise<{ image?: HTMLImageElement }> {
  const safeUrl = normalizeSafePosterImageSrc(rawUrl);
  if (!safeUrl || typeof Image === 'undefined') {
    return Promise.resolve({});
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';
    let settled = false;
    const finish = (image?: HTMLImageElement) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve({ image });
    };

    const timer = window.setTimeout(
      () => finish(undefined),
      IMAGE_LOAD_TIMEOUT_MS
    );
    img.onload = () => {
      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
        finish(img);
      } else {
        finish(undefined);
      }
    };
    img.onerror = () => finish(undefined);
    img.src = safeUrl;
  });
}

function normalizeSafePosterImageSrc(
  value?: string | null
): string | undefined {
  if (typeof value !== 'string') return undefined;
  const raw = value.trim();
  if (!raw) return undefined;
  if (/^\/(?!\/)/.test(raw)) {
    return typeof window !== 'undefined'
      ? new URL(raw, window.location.origin).href
      : raw;
  }
  try {
    const parsed = new URL(raw);
    if (
      (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') ||
      parsed.username ||
      parsed.password
    ) {
      return undefined;
    }
    return parsed.href;
  } catch {
    return undefined;
  }
}

function readMetaContent(selector: string): string {
  return (
    document
      .querySelector<HTMLMetaElement>(selector)
      ?.getAttribute('content')
      ?.trim() || ''
  );
}

function readSiteTitleFromDocumentTitle(title: string): string {
  const parts = title.split(/\s[-|–—·]\s/);
  return parts.length > 1 ? parts[parts.length - 1].trim() : '';
}

function extractHostFromUrl(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return '';
  }
}

function truncateToWidth(
  measure: (text: string) => number,
  text: string,
  maxWidth: number
): string {
  if (measure(text) <= maxWidth) return text;
  const segments = segmentGraphemes(text);
  while (segments.length > 1 && measure(`${segments.join('')}…`) > maxWidth) {
    segments.pop();
  }
  return `${segments.join('')}…`;
}

function buildPosterFilename(id: string): string {
  const safeId = id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24) || 'comment';
  return `comment-poster-${safeId}.png`;
}

interface PosterPalette {
  backdropStart: string;
  backdropEnd: string;
  cardBg: string;
  cardBorder: string;
  cardShadow: string;
  divider: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  textSubtle: string;
  accentBg: string;
  accentText: string;
  accentBar: string;
  pillBg: string;
  spoilerBg: string;
  spoilerText: string;
  stampBg: string;
  stampBorder: string;
  stampText: string;
}

function getPosterPalette(theme: SharePosterTheme): PosterPalette {
  if (theme === 'night') {
    return {
      backdropStart: '#0f172a',
      backdropEnd: '#1e293b',
      cardBg: '#18181b',
      cardBorder: 'rgba(148, 163, 184, 0.2)',
      cardShadow: 'rgba(0, 0, 0, 0.45)',
      divider: 'rgba(148, 163, 184, 0.16)',
      textPrimary: '#f4f4f5',
      textSecondary: '#cbd5e1',
      textMuted: '#a1a1aa',
      textSubtle: '#71717a',
      accentBg: 'rgba(96, 165, 250, 0.18)',
      accentText: '#93c5fd',
      accentBar: '#60a5fa',
      pillBg: 'rgba(148, 163, 184, 0.1)',
      spoilerBg: '#3f4656',
      spoilerText: '#e2e8f0',
      stampBg: 'rgba(242, 132, 125, 0.12)',
      stampBorder: 'rgba(242, 132, 125, 0.56)',
      stampText: '#f2847d',
    };
  }

  return {
    backdropStart: '#f4f1ea',
    backdropEnd: '#eae5da',
    cardBg: '#fffdf9',
    cardBorder: 'rgba(23, 32, 51, 0.08)',
    cardShadow: 'rgba(15, 23, 42, 0.12)',
    divider: 'rgba(23, 32, 51, 0.09)',
    textPrimary: '#172033',
    textSecondary: '#334155',
    textMuted: '#64748b',
    textSubtle: '#94a3b8',
    accentBg: '#eff6ff',
    accentText: '#2563eb',
    accentBar: '#2563eb',
    pillBg: '#f3f5f8',
    spoilerBg: '#2c3444',
    spoilerText: '#f8fafc',
    stampBg: 'rgba(184, 50, 44, 0.06)',
    stampBorder: 'rgba(184, 50, 44, 0.54)',
    stampText: '#b8322c',
  };
}
