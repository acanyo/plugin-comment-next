export const CAPSULE_OPEN_AT_ANNOTATION =
  'commentnext.xhhao.com/capsule-open-at';
export const CAPSULE_OPEN_AT_HEADER = 'X-Comment-Next-Open-At';

export const CAPSULE_MIN_OFFSET_MS = 60 * 1000;
export const CAPSULE_MAX_OFFSET_MS = 365 * 24 * 60 * 60 * 1000;

export const CAPSULE_VISIBILITY_NOTICE =
  '开启前本人（登录）和管理员可见，届时审核通过后公开';
export const CAPSULE_UNCONFIRMED_MESSAGE =
  '评论已提交，未能确认开启时间，请联系管理员，不要重复提交';

export type TimeCapsuleValidationResult =
  | {
      ok: true;
      iso: string;
      timestamp: number;
    }
  | {
      ok: false;
      reason: 'empty' | 'invalid' | 'too-soon' | 'too-far';
      message: string;
    };

export function parseLocalDateTimeToIso(
  rawValue?: string | null,
  now = Date.now()
): TimeCapsuleValidationResult {
  const value = typeof rawValue === 'string' ? rawValue.trim() : '';
  if (!value) {
    return {
      ok: false,
      reason: 'empty',
      message: '请设置时光胶囊的开启日期和时间（未来 1 分钟至 365 天内）。',
    };
  }

  const parsedDate = parseDateInput(value);
  if (!parsedDate) {
    return {
      ok: false,
      reason: 'invalid',
      message: '时光胶囊开启时间格式无效，请重新选择。',
    };
  }

  const timestamp = parsedDate.getTime();
  if (timestamp < now + CAPSULE_MIN_OFFSET_MS) {
    return {
      ok: false,
      reason: 'too-soon',
      message: '时光胶囊开启时间须晚于当前时间至少 1 分钟，请重新选择。',
    };
  }

  if (timestamp > now + CAPSULE_MAX_OFFSET_MS) {
    return {
      ok: false,
      reason: 'too-far',
      message: '时光胶囊开启时间不能超过未来 365 天，请重新选择。',
    };
  }

  return {
    ok: true,
    iso: parsedDate.toISOString(),
    timestamp,
  };
}

export function toLocalDateTimeInputValue(
  input: Date | number | string
): string {
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) {
    return '';
  }

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${year}-${month}-${day}T${hours}:${minutes}`;
}

export function formatCapsuleOpenAtLabel(iso?: string | null): string {
  if (!iso?.trim()) {
    return '';
  }

  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return '';
  }

  const now = new Date();
  const year = date.getFullYear();
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');

  if (year === now.getFullYear()) {
    return `${month}月${day}日 ${hours}:${minutes}`;
  }

  return `${year}年${month}月${day}日 ${hours}:${minutes}`;
}

export function isActiveTimeCapsule(comment: {
  private?: boolean;
  capsuleOpenAt?: string;
}): boolean {
  if (comment.private !== true) {
    return false;
  }

  const raw = comment.capsuleOpenAt?.trim();
  if (!raw) {
    return false;
  }

  return !Number.isNaN(new Date(raw).getTime());
}

function parseDateInput(value: string): Date | undefined {
  const localMatch = value.match(
    /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/
  );
  if (localMatch) {
    const [, y, m, d, h, min, sec] = localMatch;
    const year = Number(y);
    const month = Number(m);
    const day = Number(d);
    const hours = Number(h);
    const minutes = Number(min);
    const seconds = sec ? Number(sec) : 0;
    const date = new Date(year, month - 1, day, hours, minutes, seconds, 0);
    if (
      date.getFullYear() === year &&
      date.getMonth() === month - 1 &&
      date.getDate() === day &&
      date.getHours() === hours &&
      date.getMinutes() === minutes &&
      date.getSeconds() === seconds
    ) {
      return date;
    }
    return undefined;
  }

  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
}
