export const STAMP_ANNOTATION = 'commentnext.xhhao.com/stamp';

export const PRESET_COMMENT_STAMPS = [
  '朕已阅',
  '说到心坎了',
  '感谢投喂',
  '神评认证',
  '已采纳',
] as const;

export const STAMP_MAX_LENGTH = 12;

const STAMP_SOUND_STORAGE_KEY = 'comment-next:stamp-sound';

function hasControlCharacters(value: string): boolean {
  for (const ch of value) {
    const code = ch.codePointAt(0);
    if (
      code !== undefined &&
      (code <= 0x1f || (code >= 0x7f && code <= 0x9f))
    ) {
      return true;
    }
  }
  return false;
}

export interface CommentStampConfigItem {
  label?: string;
  image?: string;
}

export interface CommentStampOption {
  label: string;
  image?: string;
  preset: boolean;
}

export interface ResolvedCommentStamp {
  label: string;
  image?: string;
}

let sharedAudioContext: AudioContext | null = null;

export function normalizeStampLabel(value?: string | null): string {
  if (typeof value !== 'string') {
    return '';
  }

  return value.trim();
}

export function isValidStampLabel(value?: string | null): boolean {
  const label = normalizeStampLabel(value);
  if (!label || hasControlCharacters(label)) {
    return false;
  }

  return Array.from(label).length <= STAMP_MAX_LENGTH;
}

export function resolveSafeStampImageUrl(
  value?: string | null,
  resolveRelative?: (relativePath: string) => string
): string | undefined {
  if (typeof value !== 'string') {
    return undefined;
  }

  const raw = value.trim();
  if (!raw || hasControlCharacters(raw)) {
    return undefined;
  }

  if (/^\/(?!\/)/.test(raw)) {
    return resolveRelative ? resolveRelative(raw) : raw;
  }

  if (raw.startsWith('//')) {
    return undefined;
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

export function mergeCommentStampOptions(
  customStamps?: readonly CommentStampConfigItem[],
  resolveRelative?: (relativePath: string) => string
): CommentStampOption[] {
  const options: CommentStampOption[] = PRESET_COMMENT_STAMPS.map((label) => ({
    label,
    preset: true,
  }));
  const indexByLabel = new Map<string, number>(
    options.map((item, index) => [item.label, index])
  );

  for (const item of customStamps ?? []) {
    const label = normalizeStampLabel(item?.label);
    if (!isValidStampLabel(label)) {
      continue;
    }

    const image = resolveSafeStampImageUrl(item?.image, resolveRelative);
    const existingIndex = indexByLabel.get(label);
    if (existingIndex !== undefined) {
      const existing = options[existingIndex];
      if (existing && image) {
        options[existingIndex] = {
          ...existing,
          image,
        };
      }
      continue;
    }

    indexByLabel.set(label, options.length);
    options.push({
      label,
      image,
      preset: false,
    });
  }

  return options;
}

export function resolveCommentStampVisual(
  stamp?: string | null,
  customStamps?: readonly CommentStampConfigItem[],
  resolveRelative?: (relativePath: string) => string
): ResolvedCommentStamp | undefined {
  const label = normalizeStampLabel(stamp);
  if (!label) {
    return undefined;
  }

  let matchedImage: string | undefined;
  for (const item of customStamps ?? []) {
    if (normalizeStampLabel(item?.label) !== label) {
      continue;
    }
    const safeUrl = resolveSafeStampImageUrl(item?.image, resolveRelative);
    if (safeUrl) {
      matchedImage = safeUrl;
    }
  }

  return {
    label,
    image: matchedImage,
  };
}

export function readStampSoundEnabled(): boolean {
  if (typeof window === 'undefined') {
    return true;
  }

  try {
    return window.localStorage.getItem(STAMP_SOUND_STORAGE_KEY) !== '0';
  } catch {
    return true;
  }
}

export function writeStampSoundEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') {
    return;
  }

  try {
    window.localStorage.setItem(STAMP_SOUND_STORAGE_KEY, enabled ? '1' : '0');
  } catch {
    // Ignore storage failures in restricted browsing contexts.
  }
}

export function playStampSound(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }

  const AudioContextCtor =
    window.AudioContext ||
    (window as Window & { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioContextCtor) {
    return false;
  }

  try {
    if (!sharedAudioContext || sharedAudioContext.state === 'closed') {
      sharedAudioContext = new AudioContextCtor();
    }
    const ctx = sharedAudioContext;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime;
    const thumpOsc = ctx.createOscillator();
    const thumpGain = ctx.createGain();
    thumpOsc.type = 'triangle';
    thumpOsc.frequency.setValueAtTime(165, now);
    thumpOsc.frequency.exponentialRampToValueAtTime(56, now + 0.068);
    thumpGain.gain.setValueAtTime(0.001, now);
    thumpGain.gain.linearRampToValueAtTime(0.22, now + 0.006);
    thumpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
    thumpOsc.connect(thumpGain);
    thumpGain.connect(ctx.destination);
    thumpOsc.start(now);
    thumpOsc.stop(now + 0.09);

    const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * 0.032));
    const noiseBuffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const channelData = noiseBuffer.getChannelData(0);
    for (let index = 0; index < sampleCount; index += 1) {
      const decay = 1 - index / sampleCount;
      channelData[index] = (Math.random() * 2 - 1) * decay;
    }

    const noiseSource = ctx.createBufferSource();
    noiseSource.buffer = noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(980, now);
    filter.Q.setValueAtTime(1.1, now);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.09, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.032);

    noiseSource.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    noiseSource.start(now);
    noiseSource.stop(now + 0.035);

    return true;
  } catch {
    return false;
  }
}
