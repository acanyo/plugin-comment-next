import { resolveApiUrl } from './api';

export type CommentNextReaderMemoryType = 'comment' | 'reply';

export interface CommentNextReaderMemoryItem {
  id: string;
  type: CommentNextReaderMemoryType;
  year: number;
  yearsAgo: number;
  daysAgo: number;
  excerpt: string;
  articleTitle: string;
  url: string;
}

export interface CommentNextReaderMemoriesResponse {
  enabled: boolean;
  readerKey: string;
  today: string;
  items: CommentNextReaderMemoryItem[];
}

export const READER_MEMORIES_ENDPOINT =
  '/apis/api.commentnext.xhhao.com/v1alpha1/reader-memories';
export const ON_THIS_DAY_DISMISS_STORAGE_KEY =
  'comment-next:on-this-day:dismissed:v1';

const MAX_MEMORY_ITEMS = 10;
const MAX_STORED_READERS = 20;

export async function fetchReaderMemories(
  baseUrl = '',
  signal?: AbortSignal
): Promise<CommentNextReaderMemoriesResponse | undefined> {
  const response = await fetch(
    resolveApiUrl(baseUrl, READER_MEMORIES_ENDPOINT),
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
    return undefined;
  }

  const raw = (await response.json()) as unknown;
  return normalizeReaderMemoriesResponse(raw);
}

export function normalizeReaderMemoriesResponse(
  raw: unknown
): CommentNextReaderMemoriesResponse | undefined {
  if (!raw || typeof raw !== 'object') {
    return undefined;
  }

  const record = raw as Record<string, unknown>;
  const enabled = record.enabled === true;
  const readerKey =
    typeof record.readerKey === 'string' ? record.readerKey.trim() : '';
  const today = typeof record.today === 'string' ? record.today.trim() : '';

  if (!enabled || !readerKey || !today) {
    return {
      enabled: false,
      readerKey,
      today,
      items: [],
    };
  }

  const rawItems = Array.isArray(record.items) ? record.items : [];
  const items: CommentNextReaderMemoryItem[] = [];

  for (const entry of rawItems) {
    if (items.length >= MAX_MEMORY_ITEMS) {
      break;
    }
    const normalized = normalizeMemoryItem(entry);
    if (normalized) {
      items.push(normalized);
    }
  }

  return {
    enabled: true,
    readerKey,
    today,
    items,
  };
}

function normalizeMemoryItem(
  entry: unknown
): CommentNextReaderMemoryItem | undefined {
  if (!entry || typeof entry !== 'object') {
    return undefined;
  }

  const record = entry as Record<string, unknown>;
  const id = typeof record.id === 'string' ? record.id.trim() : '';
  const yearsAgo = toPositiveInt(record.yearsAgo);
  const year = toNonNegativeInt(record.year);
  const daysAgo = toNonNegativeInt(record.daysAgo);

  if (!id || yearsAgo <= 0) {
    return undefined;
  }

  const type: CommentNextReaderMemoryType =
    record.type === 'reply' ? 'reply' : 'comment';
  const excerpt =
    typeof record.excerpt === 'string' ? record.excerpt.trim() : '';
  const articleTitle =
    typeof record.articleTitle === 'string' ? record.articleTitle.trim() : '';
  const safeUrl = normalizeSafeMemoryUrl(record.url) ?? '';

  return {
    id,
    type,
    year,
    yearsAgo,
    daysAgo,
    excerpt,
    articleTitle,
    url: safeUrl,
  };
}

function toPositiveInt(value: unknown): number {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) {
    return 0;
  }
  return Math.floor(num);
}

function toNonNegativeInt(value: unknown): number {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) {
    return 0;
  }
  return Math.floor(num);
}

/**
 * Only allows safe http(s) URLs, same-origin root-relative paths (`/path`),
 * or in-page hash anchors (`#comment-...`). Rejects protocol-relative `//`,
 * `javascript:`, `data:`, `vbscript:`, control chars, and embedded credentials.
 */
export function normalizeSafeMemoryUrl(url: unknown): string | undefined {
  if (typeof url !== 'string') {
    return undefined;
  }

  const trimmed = url.trim();
  if (!trimmed || hasControlChars(trimmed)) {
    return undefined;
  }

  if (trimmed.startsWith('/')) {
    if (trimmed.startsWith('//') || trimmed.startsWith('/\\')) {
      return undefined;
    }
    return trimmed;
  }

  if (trimmed.startsWith('#')) {
    return trimmed.length > 1 ? trimmed : undefined;
  }

  try {
    const parsed = new URL(trimmed);
    if (
      (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') ||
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

function hasControlChars(value: string): boolean {
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    if (code <= 0x1f || code === 0x7f) {
      return true;
    }
  }
  return false;
}

export function formatMemoryYearsAgoLabel(yearsAgo: number): string {
  const normalized = toPositiveInt(yearsAgo);
  if (normalized <= 1) {
    return '去年的今天';
  }
  return `${normalized} 年前的今天`;
}

export function isMemoryDismissedToday(
  readerKey: string,
  today: string,
  storage: Pick<Storage, 'getItem'> | undefined = getDefaultStorage()
): boolean {
  if (!readerKey || !today || !storage) {
    return false;
  }
  const map = readDismissMap(storage);
  return map[readerKey] === today;
}

export function dismissMemoryForToday(
  readerKey: string,
  today: string,
  storage:
    | Pick<Storage, 'getItem' | 'setItem'>
    | undefined = getDefaultStorage()
): void {
  if (!readerKey || !today || !storage) {
    return;
  }

  const map = readDismissMap(storage);
  // Keep only readerKey -> today date string; never store comment content or display names.
  delete map[readerKey];
  map[readerKey] = today;

  const keys = Object.keys(map);
  if (keys.length > MAX_STORED_READERS) {
    for (const staleKey of keys.slice(0, keys.length - MAX_STORED_READERS)) {
      delete map[staleKey];
    }
  }

  try {
    storage.setItem(ON_THIS_DAY_DISMISS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota/privacy-mode errors.
  }
}

function readDismissMap(
  storage: Pick<Storage, 'getItem'>
): Record<string, string> {
  try {
    const raw = storage.getItem(ON_THIS_DAY_DISMISS_STORAGE_KEY);
    if (!raw) {
      return {};
    }
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }
    const clean: Record<string, string> = {};
    for (const [key, value] of Object.entries(
      parsed as Record<string, unknown>
    )) {
      if (key && typeof value === 'string' && value.trim()) {
        clean[key] = value.trim();
      }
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
