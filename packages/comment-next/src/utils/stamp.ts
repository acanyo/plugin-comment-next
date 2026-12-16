import {
  type CommentStampOption,
  isValidStampLabel,
  mergeCommentStampOptions,
  normalizeStampLabel,
  PRESET_COMMENT_STAMPS,
  playStampSound,
  type ResolvedCommentStamp,
  readStampSoundEnabled,
  resolveSafeStampImageUrl as resolveSharedSafeStampImageUrl,
  resolveCommentStampVisual as resolveSharedStampVisual,
  STAMP_ANNOTATION,
  STAMP_MAX_LENGTH,
  writeStampSoundEnabled,
} from '../../../../shared/comment-stamps';
import { resolveApiUrl } from '../services/api';
import type { CommentNextCustomStamp } from '../services/config';

export {
  isValidStampLabel,
  normalizeStampLabel,
  playStampSound,
  PRESET_COMMENT_STAMPS,
  readStampSoundEnabled,
  STAMP_ANNOTATION,
  STAMP_MAX_LENGTH,
  writeStampSoundEnabled,
};

export type CommentNextStampOption = CommentStampOption;
export type ResolvedCommentNextStamp = ResolvedCommentStamp;

export function resolveSafeStampImageUrl(
  value?: string | null,
  baseUrl = ''
): string | undefined {
  return resolveSharedSafeStampImageUrl(value, (relativePath) =>
    resolveApiUrl(baseUrl, relativePath)
  );
}

export function resolveStampOptions(
  customStamps?: readonly CommentNextCustomStamp[],
  baseUrl = ''
): CommentNextStampOption[] {
  return mergeCommentStampOptions(customStamps, (relativePath) =>
    resolveApiUrl(baseUrl, relativePath)
  );
}

export function resolveCommentStampVisual(
  stamp?: string | null,
  customStamps?: readonly CommentNextCustomStamp[],
  baseUrl = ''
): ResolvedCommentNextStamp | undefined {
  return resolveSharedStampVisual(stamp, customStamps, (relativePath) =>
    resolveApiUrl(baseUrl, relativePath)
  );
}
