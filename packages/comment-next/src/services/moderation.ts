import { readProblemDetail, resolveApiUrl } from './api';

export type CommentNextModerationResource = 'comments' | 'replies';

export interface CommentNextModerationRequest {
  top?: boolean;
  featured?: boolean;
  priority?: number;
  stamp?: string;
}

export interface CommentNextModerationState {
  name: string;
  top: boolean;
  featured: boolean;
  priority: number;
  stamp?: string;
}

export async function updateCommentModeration({
  baseUrl = '',
  resource,
  name,
  payload,
}: {
  baseUrl?: string;
  resource: CommentNextModerationResource;
  name: string;
  payload: CommentNextModerationRequest;
}): Promise<CommentNextModerationState> {
  const endpoint = `/apis/api.commentnext.xhhao.com/v1alpha1/${resource}/${encodeURIComponent(name)}/moderation`;
  const response = await fetch(resolveApiUrl(baseUrl, endpoint), {
    method: 'PUT',
    credentials: 'include',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const problem = await readProblemDetail(response);
    if (response.status === 401) {
      throw new Error('请先登录后再进行管理操作。');
    }
    if (response.status === 403) {
      throw new Error('没有权限执行翻牌印章操作。');
    }
    if (response.status === 404) {
      throw new Error('目标评论或回复不存在，可能已被删除。');
    }
    throw new Error(
      problem?.detail || problem?.title || '更新印章状态失败，请稍后重试。'
    );
  }

  return response.json() as Promise<CommentNextModerationState>;
}
