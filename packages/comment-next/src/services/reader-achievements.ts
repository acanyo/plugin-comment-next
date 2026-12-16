import type { CommentNextBadge, CommentNextBadgeTone } from '../types/comment';
import { resolveApiUrl } from './api';

export interface CommentNextReaderAchievementItem {
  id: string;
  label: string;
  description: string;
  progress: number;
  target: number;
  unit: string;
  unlocked: boolean;
}

export interface CommentNextReaderAchievementsResponse {
  enabled: boolean;
  readerKey: string;
  displayName: string;
  badges: CommentNextBadge[];
  items: CommentNextReaderAchievementItem[];
}

export interface AchievementVisualMeta {
  id: string;
  icon: string;
  accentLight: string;
  accentDark: string;
  sealChar: string;
}

export class ReaderAchievementsError extends Error {
  readonly status: number;
  readonly unauthorized: boolean;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ReaderAchievementsError';
    this.status = status;
    this.unauthorized = status === 401 || status === 403;
  }
}

export const READER_ACHIEVEMENTS_ENDPOINT =
  '/apis/api.commentnext.xhhao.com/v1alpha1/reader-achievements';
export const READER_ACHIEVEMENTS_SEEN_STORAGE_KEY =
  'comment-next:reader-achievements:seen:v1';

const MAX_STORED_READERS = 20;
const VALID_BADGE_TONES = new Set<CommentNextBadgeTone>([
  'first',
  'admin',
  'level',
  'custom',
  'muted',
]);

export const ACHIEVEMENT_VISUALS: Record<string, AchievementVisualMeta> = {
  'first-comment': {
    id: 'first-comment',
    icon: 'sprout',
    accentLight: '#059669',
    accentDark: '#34d399',
    sealChar: '芽',
  },
  'first-seat': {
    id: 'first-seat',
    icon: 'crown',
    accentLight: '#d97706',
    accentDark: '#fbbf24',
    sealChar: '座',
  },
  'night-owl': {
    id: 'night-owl',
    icon: 'moon',
    accentLight: '#4f46e5',
    accentDark: '#818cf8',
    sealChar: '夜',
  },
  archaeologist: {
    id: 'archaeologist',
    icon: 'hourglass',
    accentLight: '#b45309',
    accentDark: '#fb923c',
    sealChar: '古',
  },
  resonance: {
    id: 'resonance',
    icon: 'heart',
    accentLight: '#e11d48',
    accentDark: '#fb7185',
    sealChar: '鸣',
  },
  'old-friend': {
    id: 'old-friend',
    icon: 'calendar',
    accentLight: '#0284c7',
    accentDark: '#38bdf8',
    sealChar: '友',
  },
  explorer: {
    id: 'explorer',
    icon: 'compass',
    accentLight: '#7c3aed',
    accentDark: '#a78bfa',
    sealChar: '游',
  },
  favorite: {
    id: 'favorite',
    icon: 'award',
    accentLight: '#c026d3',
    accentDark: '#e879f9',
    sealChar: '宠',
  },
};

const FALLBACK_VISUAL: AchievementVisualMeta = {
  id: 'default',
  icon: 'medal',
  accentLight: '#475569',
  accentDark: '#94a3b8',
  sealChar: '勋',
};

export function resolveAchievementVisual(id: string): AchievementVisualMeta {
  return ACHIEVEMENT_VISUALS[id] ?? FALLBACK_VISUAL;
}

export async function fetchReaderAchievements(
  baseUrl = '',
  signal?: AbortSignal
): Promise<CommentNextReaderAchievementsResponse> {
  const response = await fetch(
    resolveApiUrl(baseUrl, READER_ACHIEVEMENTS_ENDPOINT),
    {
      credentials: 'include',
      cache: 'no-store',
      headers: {
        Accept: 'application/json',
      },
      signal,
    }
  );

  if (!response.ok) {
    throw new ReaderAchievementsError(
      `加载成就失败（HTTP ${response.status}）`,
      response.status
    );
  }

  const raw = (await response.json()) as unknown;
  const normalized = normalizeReaderAchievementsResponse(raw);
  if (!normalized) {
    throw new ReaderAchievementsError('成就数据格式无效', 500);
  }

  return normalized;
}

export function normalizeReaderAchievementsResponse(
  raw: unknown
): CommentNextReaderAchievementsResponse | undefined {
  if (!raw || typeof raw !== 'object') {
    return undefined;
  }

  const record = raw as Record<string, unknown>;
  const enabled = record.enabled === true;
  const readerKey =
    typeof record.readerKey === 'string' ? record.readerKey.trim() : '';
  const displayName =
    typeof record.displayName === 'string' ? record.displayName.trim() : '';

  if (!enabled) {
    return {
      enabled: false,
      readerKey,
      displayName,
      badges: [],
      items: [],
    };
  }

  const badges = normalizeBadges(record.badges);
  const items = normalizeAchievementItems(record.items);

  return {
    enabled: true,
    readerKey,
    displayName,
    badges,
    items,
  };
}

function normalizeBadges(value: unknown): CommentNextBadge[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const badges: CommentNextBadge[] = [];
  for (const entry of value) {
    if (!entry || typeof entry !== 'object') {
      continue;
    }
    const record = entry as Record<string, unknown>;
    const id = typeof record.id === 'string' ? record.id.trim() : '';
    const label = typeof record.label === 'string' ? record.label.trim() : '';
    if (!id || !label) {
      continue;
    }
    const tone: CommentNextBadgeTone =
      typeof record.tone === 'string' &&
      VALID_BADGE_TONES.has(record.tone as CommentNextBadgeTone)
        ? (record.tone as CommentNextBadgeTone)
        : 'custom';
    badges.push({
      id,
      label,
      tone,
      icon: typeof record.icon === 'string' ? record.icon.trim() : undefined,
      color: typeof record.color === 'string' ? record.color.trim() : undefined,
      title: typeof record.title === 'string' ? record.title.trim() : undefined,
    });
  }
  return badges;
}

function normalizeAchievementItems(
  value: unknown
): CommentNextReaderAchievementItem[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const items: CommentNextReaderAchievementItem[] = [];
  for (const entry of value) {
    if (!entry || typeof entry !== 'object') {
      continue;
    }
    const record = entry as Record<string, unknown>;
    const id = typeof record.id === 'string' ? record.id.trim() : '';
    const label = typeof record.label === 'string' ? record.label.trim() : '';
    if (!id || !label) {
      continue;
    }
    const description =
      typeof record.description === 'string' ? record.description.trim() : '';
    const unit = typeof record.unit === 'string' ? record.unit.trim() : '';
    const progress = toNonNegativeNumber(record.progress);
    const target = Math.max(1, toNonNegativeNumber(record.target));
    const unlocked = record.unlocked === true;

    items.push({
      id,
      label,
      description,
      progress,
      target,
      unit,
      unlocked,
    });
  }

  return items;
}

function toNonNegativeNumber(value: unknown): number {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) {
    return 0;
  }
  return Math.floor(num);
}

export function calculateAchievementPercent(
  progress: number,
  target: number,
  unlocked = false
): number {
  if (unlocked) {
    return 100;
  }
  if (!Number.isFinite(target) || target <= 0) {
    return 0;
  }
  const safeProgress = Number.isFinite(progress) ? Math.max(0, progress) : 0;
  return Math.min(100, Math.round((safeProgress / target) * 100));
}

export function formatAchievementProgress(
  item: Pick<
    CommentNextReaderAchievementItem,
    'progress' | 'target' | 'unit' | 'unlocked'
  >
): string {
  const displayProgress = item.unlocked
    ? Math.max(item.progress, item.target)
    : Math.min(item.progress, item.target);
  const suffix = item.unit ? ` ${item.unit}` : '';
  return `${displayProgress} / ${item.target}${suffix}`;
}

export interface AchievementBaselineResult {
  initializedBaseline: boolean;
  newlyUnlocked: CommentNextReaderAchievementItem[];
}

const memorySeenStore = new Map<string, string[]>();

/**
 * Establishes a silent baseline on first visit per readerKey, and detects
 * newly unlocked achievements on subsequent visits or refreshes without
 * ever re-notifying previously acknowledged achievements.
 * Stores ONLY `{ [readerKey]: string[] }` in localStorage (no displayName or private data).
 */
export function reconcileAchievementBaseline(
  readerKey: string,
  items: readonly CommentNextReaderAchievementItem[],
  storage:
    | Pick<Storage, 'getItem' | 'setItem'>
    | undefined = getDefaultStorage()
): AchievementBaselineResult {
  if (!readerKey) {
    return {
      initializedBaseline: false,
      newlyUnlocked: [],
    };
  }

  const unlockedItems = items.filter((item) => item.unlocked);
  const unlockedIds = unlockedItems.map((item) => item.id);

  const storedMap = storage ? readSeenMap(storage) : undefined;
  const existingIds =
    storedMap && Object.hasOwn(storedMap, readerKey)
      ? storedMap[readerKey]
      : memorySeenStore.get(readerKey);

  if (existingIds === undefined) {
    saveSeenIds(readerKey, unlockedIds, storedMap, storage);
    return {
      initializedBaseline: true,
      newlyUnlocked: [],
    };
  }

  const seenSet = new Set(existingIds);
  const newlyUnlocked = unlockedItems.filter((item) => !seenSet.has(item.id));

  if (newlyUnlocked.length > 0) {
    const mergedIds = Array.from(new Set([...existingIds, ...unlockedIds]));
    saveSeenIds(readerKey, mergedIds, storedMap, storage);
  }

  return {
    initializedBaseline: false,
    newlyUnlocked,
  };
}

export function clearMemoryAchievementBaseline(): void {
  memorySeenStore.clear();
}

function saveSeenIds(
  readerKey: string,
  ids: string[],
  storedMap: Record<string, string[]> | undefined,
  storage: Pick<Storage, 'getItem' | 'setItem'> | undefined
): void {
  const uniqueIds = Array.from(new Set(ids));
  memorySeenStore.set(readerKey, uniqueIds);

  if (!storage) {
    return;
  }

  const nextMap: Record<string, string[]> = { ...(storedMap ?? {}) };
  delete nextMap[readerKey];
  nextMap[readerKey] = uniqueIds;

  const keys = Object.keys(nextMap);
  if (keys.length > MAX_STORED_READERS) {
    for (const staleKey of keys.slice(0, keys.length - MAX_STORED_READERS)) {
      delete nextMap[staleKey];
    }
  }

  try {
    storage.setItem(
      READER_ACHIEVEMENTS_SEEN_STORAGE_KEY,
      JSON.stringify(nextMap)
    );
  } catch {
    // Ignore storage quota/privacy-mode errors; memorySeenStore still prevents repeat notifications in-session.
  }
}

function readSeenMap(
  storage: Pick<Storage, 'getItem'>
): Record<string, string[]> {
  try {
    const raw = storage.getItem(READER_ACHIEVEMENTS_SEEN_STORAGE_KEY);
    if (!raw) {
      return {};
    }
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }
    const clean: Record<string, string[]> = {};
    for (const [key, value] of Object.entries(
      parsed as Record<string, unknown>
    )) {
      if (!key || !Array.isArray(value)) {
        continue;
      }
      clean[key] = value.filter(
        (entry): entry is string =>
          typeof entry === 'string' && entry.trim().length > 0
      );
    }
    return clean;
  } catch {
    return {};
  }
}

function getDefaultStorage(): Storage | undefined {
  if (typeof window === 'undefined') {
    return undefined;
  }
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}
