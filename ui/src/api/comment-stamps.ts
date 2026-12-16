import { axiosInstance } from '@halo-dev/api-client';
import {
  type CommentStampConfigItem,
  type CommentStampOption,
  isValidStampLabel,
  mergeCommentStampOptions,
  normalizeStampLabel,
  PRESET_COMMENT_STAMPS,
  playStampSound,
  type ResolvedCommentStamp,
  readStampSoundEnabled,
  resolveCommentStampVisual,
  resolveSafeStampImageUrl,
  STAMP_ANNOTATION,
  STAMP_MAX_LENGTH,
  writeStampSoundEnabled,
} from '../../../shared/comment-stamps';
import type { CommentModerationState } from './comment-moderation';

export const FEATURED_ANNOTATION = 'commentnext.xhhao.com/featured';
export const FEATURED_AT_ANNOTATION = 'commentnext.xhhao.com/featured-at';

export {
  type CommentStampConfigItem,
  type CommentStampOption,
  isValidStampLabel,
  mergeCommentStampOptions,
  normalizeStampLabel,
  playStampSound,
  PRESET_COMMENT_STAMPS,
  type ResolvedCommentStamp,
  readStampSoundEnabled,
  resolveCommentStampVisual,
  resolveSafeStampImageUrl,
  STAMP_ANNOTATION,
  STAMP_MAX_LENGTH,
  writeStampSoundEnabled,
};

const PUBLIC_CONFIG_ENDPOINT =
  '/apis/api.commentnext.xhhao.com/v1alpha1/config';

interface PublicConfigResponse {
  reaction?: {
    customStamps?: CommentStampConfigItem[];
  };
}

export async function fetchCustomCommentStamps(): Promise<
  CommentStampConfigItem[]
> {
  const { data } = await axiosInstance.get<PublicConfigResponse>(
    PUBLIC_CONFIG_ENDPOINT
  );
  return Array.isArray(data?.reaction?.customStamps)
    ? data.reaction.customStamps
    : [];
}

export function readResourceStamp(resource?: {
  metadata?: { annotations?: Record<string, string> };
}): string {
  return normalizeStampLabel(
    resource?.metadata?.annotations?.[STAMP_ANNOTATION]
  );
}

export function applyCommentModerationStateToResource(
  resource: {
    metadata?: { annotations?: Record<string, string> };
    spec?: { top?: boolean; priority?: number };
  },
  state: CommentModerationState
) {
  resource.spec ??= {};
  resource.spec.top = state.top;
  resource.spec.priority = state.priority;

  resource.metadata ??= {};
  resource.metadata.annotations ??= {};

  if (state.featured) {
    resource.metadata.annotations[FEATURED_ANNOTATION] = 'true';
    resource.metadata.annotations[FEATURED_AT_ANNOTATION] =
      new Date().toISOString();
  } else {
    delete resource.metadata.annotations[FEATURED_ANNOTATION];
    delete resource.metadata.annotations[FEATURED_AT_ANNOTATION];
  }

  if (typeof state.stamp === 'string') {
    const normalizedStamp = normalizeStampLabel(state.stamp);
    if (normalizedStamp) {
      resource.metadata.annotations[STAMP_ANNOTATION] = normalizedStamp;
    } else {
      delete resource.metadata.annotations[STAMP_ANNOTATION];
    }
  }
}
