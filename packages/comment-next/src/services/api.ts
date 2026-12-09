export interface HaloProblemDetail {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  code?: string;
  recordId?: string;
}

export async function readProblemDetail<
  T extends HaloProblemDetail = HaloProblemDetail,
>(response: Response): Promise<T | undefined> {
  const contentType = response.headers.get('content-type') ?? '';

  if (!contentType.includes('json')) {
    return undefined;
  }

  try {
    return (await response.json()) as T;
  } catch {
    return undefined;
  }
}

export function resolveApiUrl(baseUrl = '', endpoint: string): string {
  if (!baseUrl) {
    return endpoint;
  }

  return `${baseUrl.replace(/\/$/, '')}${endpoint}`;
}

export function contentSafetyMessage(
  status: number,
  problem?: HaloProblemDetail
): string | undefined {
  if (
    ![422, 429, 503].includes(status) ||
    !problem?.code ||
    typeof problem.recordId !== 'string' ||
    !problem.title
  )
    return undefined;

  return problem.recordId
    ? `${problem.title}（检测记录编号：${problem.recordId}）`
    : problem.title;
}

export function hasChineseText(value: string): boolean {
  return /[\u3400-\u9fff]/.test(value);
}
