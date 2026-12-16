import {
  type CommentNextReaderAchievementItem,
  formatAchievementProgress,
  resolveAchievementVisual,
} from '../services/reader-achievements';
import {
  resolvePosterSiteMetadata,
  type SharePosterTheme,
  segmentGraphemes,
  wrapTextLines,
} from './share-poster';

export interface AchievementShareCardInput {
  achievement: CommentNextReaderAchievementItem;
  displayName?: string;
  theme?: SharePosterTheme;
  siteName?: string;
  siteHost?: string;
  unlockedCount?: number;
  totalCount?: number;
}

export interface AchievementShareCardResult {
  blob: Blob;
  filename: string;
}

const CARD_WIDTH = 720;
const CARD_HEIGHT = 500;
const CARD_SCALE = 2;

const FONT_STACK =
  '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", system-ui, -apple-system, "Segoe UI", "Apple Color Emoji", "Segoe UI Emoji", sans-serif';

/**
 * Generates an achievement share PNG entirely offline on a local HTML5 canvas.
 * Rejects locked achievements and includes only public display metadata (site,
 * displayName, achievement label, condition/description, and progress).
 */
export async function renderAchievementSharePng(
  input: AchievementShareCardInput
): Promise<AchievementShareCardResult> {
  if (!input.achievement.unlocked) {
    throw new Error('未解锁的成就暂不支持分享图片。');
  }

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('当前浏览器不支持绘制成就分享图片。');
  }

  const theme = input.theme ?? 'paper';
  const siteMeta = resolvePosterSiteMetadata();
  const siteName = input.siteName?.trim() || siteMeta.siteName || '读者成就';
  const siteHost = input.siteHost?.trim() || siteMeta.siteHost || '';
  const displayName = input.displayName?.trim() || '读者';
  const visual = resolveAchievementVisual(input.achievement.id);
  const accent = theme === 'night' ? visual.accentDark : visual.accentLight;
  const palette = getAchievementCardPalette(theme, accent);

  canvas.width = CARD_WIDTH * CARD_SCALE;
  canvas.height = CARD_HEIGHT * CARD_SCALE;
  ctx.scale(CARD_SCALE, CARD_SCALE);

  // Outer backdrop gradient.
  const bg = ctx.createLinearGradient(0, 0, CARD_WIDTH, CARD_HEIGHT);
  bg.addColorStop(0, palette.backdropStart);
  bg.addColorStop(1, palette.backdropEnd);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

  // Subtle decorative glow behind the emblem.
  const glow = ctx.createRadialGradient(560, 148, 12, 560, 148, 190);
  glow.addColorStop(0, palette.glowInner);
  glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

  // Main certificate card.
  const cardX = 28;
  const cardY = 28;
  const innerCardW = CARD_WIDTH - cardX * 2;
  const innerCardH = CARD_HEIGHT - cardY * 2;

  ctx.save();
  ctx.shadowColor = palette.cardShadow;
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 10;
  drawRoundedRect(ctx, cardX, cardY, innerCardW, innerCardH, 24);
  ctx.fillStyle = palette.cardBg;
  ctx.fill();
  ctx.restore();

  drawRoundedRect(ctx, cardX, cardY, innerCardW, innerCardH, 24);
  ctx.strokeStyle = palette.cardBorder;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Top accent bar.
  ctx.save();
  drawRoundedRect(ctx, cardX, cardY, innerCardW, innerCardH, 24);
  ctx.clip();
  ctx.fillStyle = accent;
  ctx.fillRect(cardX, cardY, innerCardW, 6);
  ctx.restore();

  const padX = cardX + 42;
  const contentW = innerCardW - 84;

  // Header: site badge + site name + achievement tag.
  const siteGlyph = segmentGraphemes(siteName)[0] || '读';
  drawRoundedRect(ctx, padX, cardY + 34, 34, 34, 10);
  ctx.fillStyle = palette.accentSoft;
  ctx.fill();
  ctx.fillStyle = accent;
  ctx.font = `700 17px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(siteGlyph, padX + 17, cardY + 52);

  ctx.textAlign = 'left';
  ctx.fillStyle = palette.textPrimary;
  ctx.font = `650 18px ${FONT_STACK}`;
  ctx.fillText(
    truncateText(
      (text) => ctx.measureText(text).width,
      siteName,
      contentW - 180
    ),
    padX + 46,
    cardY + 51
  );

  // Right-side "读者成就" pill.
  const tagText = '读者成就 · 已解锁';
  ctx.font = `650 13px ${FONT_STACK}`;
  const tagWidth = ctx.measureText(tagText).width + 24;
  const tagX = padX + contentW - tagWidth;
  drawRoundedRect(ctx, tagX, cardY + 38, tagWidth, 26, 13);
  ctx.fillStyle = palette.accentSoft;
  ctx.fill();
  ctx.strokeStyle = palette.accentBorder;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = accent;
  ctx.textAlign = 'center';
  ctx.fillText(tagText, tagX + tagWidth / 2, cardY + 51);

  // Divider.
  ctx.strokeStyle = palette.divider;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(padX, cardY + 90);
  ctx.lineTo(padX + contentW, cardY + 90);
  ctx.stroke();

  // Left text column + right medallion emblem.
  const emblemRadius = 56;
  const emblemCx = padX + contentW - emblemRadius - 6;
  const emblemCy = cardY + 194;
  const leftColumnW = contentW - emblemRadius * 2 - 36;

  // Achievement title.
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = palette.textPrimary;
  ctx.font = `750 32px ${FONT_STACK}`;
  const titleText = truncateText(
    (text) => ctx.measureText(text).width,
    input.achievement.label,
    leftColumnW
  );
  ctx.fillText(titleText, padX, cardY + 122);

  // Achievement condition / description.
  ctx.fillStyle = palette.textSecondary;
  ctx.font = `400 18px ${FONT_STACK}`;
  const descLines = wrapTextLines(
    (text) => ctx.measureText(text).width,
    [input.achievement.description || '已达成该读者成就条件'],
    leftColumnW,
    3
  );
  descLines.lines.forEach((line, index) => {
    ctx.fillText(line, padX, cardY + 174 + index * 28);
  });

  // Progress pill.
  const progressText = `达成进度：${formatAchievementProgress(input.achievement)}`;
  ctx.font = `600 14px ${FONT_STACK}`;
  const progressPillW = Math.min(
    leftColumnW,
    ctx.measureText(progressText).width + 26
  );
  const progressPillY = cardY + 272;
  drawRoundedRect(ctx, padX, progressPillY, progressPillW, 30, 8);
  ctx.fillStyle = palette.pillBg;
  ctx.fill();
  ctx.fillStyle = accent;
  ctx.textBaseline = 'middle';
  ctx.fillText(progressText, padX + 13, progressPillY + 15);

  // Draw decorative vector medallion on the right.
  drawAchievementMedallion(
    ctx,
    emblemCx,
    emblemCy,
    emblemRadius,
    visual.sealChar,
    accent,
    palette
  );

  // Bottom footer bar with reader displayName & site host.
  const footerY = cardY + innerCardH - 86;
  ctx.strokeStyle = palette.divider;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(padX, footerY);
  ctx.lineTo(padX + contentW, footerY);
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = palette.textMuted;
  ctx.font = `400 13px ${FONT_STACK}`;
  ctx.fillText('授予读者', padX, footerY + 18);

  ctx.fillStyle = palette.textPrimary;
  ctx.font = `700 20px ${FONT_STACK}`;
  ctx.fillText(
    truncateText(
      (text) => ctx.measureText(text).width,
      displayName,
      contentW * 0.56
    ),
    padX,
    footerY + 38
  );

  ctx.textAlign = 'right';
  if (
    typeof input.unlockedCount === 'number' &&
    typeof input.totalCount === 'number' &&
    input.totalCount > 0
  ) {
    ctx.fillStyle = accent;
    ctx.font = `650 14px ${FONT_STACK}`;
    ctx.fillText(
      `已收集 ${input.unlockedCount} / ${input.totalCount} 枚成就`,
      padX + contentW,
      footerY + 20
    );
  }

  if (siteHost) {
    ctx.fillStyle = palette.textMuted;
    ctx.font = `400 13px ${FONT_STACK}`;
    ctx.fillText(
      truncateText((text) => ctx.measureText(text).width, siteHost, 240),
      padX + contentW,
      footerY + 44
    );
  }

  const blob = await new Promise<Blob>((resolve, reject) => {
    if (typeof canvas.toBlob !== 'function') {
      reject(new Error('当前浏览器不支持导出成就图片。'));
      return;
    }
    canvas.toBlob((output) => {
      if (!output || output.size === 0) {
        reject(new Error('导出成就图片失败，请重试。'));
        return;
      }
      resolve(output);
    }, 'image/png');
  });

  return {
    blob,
    filename: buildAchievementFilename(input.achievement.id),
  };
}

function drawAchievementMedallion(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  sealChar: string,
  accent: string,
  palette: AchievementCardPalette
) {
  ctx.save();
  // Outer soft halo ring.
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fillStyle = palette.accentSoft;
  ctx.fill();
  ctx.strokeStyle = palette.accentBorder;
  ctx.lineWidth = 2;
  ctx.stroke();

  // Inner dashed ceremonial ring.
  ctx.beginPath();
  ctx.arc(cx, cy, radius - 10, 0, Math.PI * 2);
  ctx.setLineDash([4, 4]);
  ctx.strokeStyle = palette.accentBorder;
  ctx.lineWidth = 1.25;
  ctx.stroke();
  ctx.setLineDash([]);

  // Center emblem glyph.
  ctx.fillStyle = accent;
  ctx.font = `700 38px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(sealChar, cx, cy + 2);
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

function truncateText(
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

function buildAchievementFilename(id: string): string {
  const safeId =
    id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) || 'achievement';
  return `reader-achievement-${safeId}.png`;
}

interface AchievementCardPalette {
  backdropStart: string;
  backdropEnd: string;
  cardBg: string;
  cardBorder: string;
  cardShadow: string;
  divider: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  pillBg: string;
  accentSoft: string;
  accentBorder: string;
  glowInner: string;
}

function getAchievementCardPalette(
  theme: SharePosterTheme,
  accent: string
): AchievementCardPalette {
  if (theme === 'night') {
    return {
      backdropStart: '#0f172a',
      backdropEnd: '#1e1b4b',
      cardBg: '#18181b',
      cardBorder: 'rgba(148, 163, 184, 0.22)',
      cardShadow: 'rgba(0, 0, 0, 0.48)',
      divider: 'rgba(148, 163, 184, 0.16)',
      textPrimary: '#f4f4f5',
      textSecondary: '#cbd5e1',
      textMuted: '#a1a1aa',
      pillBg: 'rgba(148, 163, 184, 0.12)',
      accentSoft: hexToRgba(accent, 0.16),
      accentBorder: hexToRgba(accent, 0.42),
      glowInner: hexToRgba(accent, 0.22),
    };
  }

  return {
    backdropStart: '#f5f2eb',
    backdropEnd: '#ebe5d8',
    cardBg: '#fffdf9',
    cardBorder: 'rgba(23, 32, 51, 0.08)',
    cardShadow: 'rgba(15, 23, 42, 0.12)',
    divider: 'rgba(23, 32, 51, 0.09)',
    textPrimary: '#172033',
    textSecondary: '#334155',
    textMuted: '#64748b',
    pillBg: '#f3f5f8',
    accentSoft: hexToRgba(accent, 0.1),
    accentBorder: hexToRgba(accent, 0.34),
    glowInner: hexToRgba(accent, 0.14),
  };
}

function hexToRgba(hex: string, alpha: number): string {
  const normalized = hex.replace('#', '');
  if (normalized.length !== 6) {
    return `rgba(59, 130, 246, ${alpha})`;
  }
  const r = Number.parseInt(normalized.slice(0, 2), 16);
  const g = Number.parseInt(normalized.slice(2, 4), 16);
  const b = Number.parseInt(normalized.slice(4, 6), 16);
  if ([r, g, b].some((channel) => Number.isNaN(channel))) {
    return `rgba(59, 130, 246, ${alpha})`;
  }
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
