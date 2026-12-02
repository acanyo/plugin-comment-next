import { hashText } from '../avatar/email-hash';
import { resolveApiUrl } from './api';
import type { DraftMedia } from './image-draft-store';
import {
  completeTicket,
  forgetTicket,
  insertTicket,
  readTicket,
} from './image-draft-store';

function ticketRequest(baseUrl: string, token: string) {
  const endpoint = resolveApiUrl(
    baseUrl,
    '/apis/api.commentnext.xhhao.com/v1alpha1/submissions'
  );
  const headers = { 'X-Comment-Next-Upload-Token': token };
  const options = {
    credentials: 'include' as const,
    headers,
    cache: 'no-store' as const,
  };
  return { endpoint, headers, options };
}

// A consumed ticket can still confirm a post after the HTTP response has been lost.
export async function releaseUnusedTicket(
  baseUrl: string,
  token: string
): Promise<boolean> {
  const ticket = await readTicket(token);
  if (!ticket) return true;
  const { endpoint, options } = ticketRequest(baseUrl, token);
  const url = endpoint + '/' + encodeURIComponent(ticket.id);
  const response = await fetch(url, options);
  if (!response.ok) return false;
  const { state } = await response.json();
  if (
    state !== 'FAILED' &&
    (state !== 'ISSUED' ||
      !(await fetch(url, { ...options, method: 'DELETE' })).ok)
  )
    return false;
  await forgetTicket(token, ticket.id);
  return true;
}

export async function submitWithImages<T>(
  baseUrl: string,
  media: DraftMedia,
  fingerprint: string,
  send: (headers: Record<string, string>) => Promise<T>,
  confirmed: (name: string) => T
) {
  const { endpoint, headers, options } = ticketRequest(baseUrl, media.token);
  const signature = await hashText(fingerprint);
  let ticket = await readTicket(media.token);
  if (ticket) {
    const url = endpoint + '/' + encodeURIComponent(ticket.id);
    const result = await fetch(url, options);
    if (!result.ok)
      throw new Error('无法确认上次带图提交的结果，请检查评论列表后再试。');
    const status = await result.json();
    if (status.state === 'BOUND') {
      if (ticket.fingerprint === signature) {
        await completeTicket(media.token, ticket).catch(() => {});
        return confirmed(status.targetName);
      }
      throw new Error(
        '上一次评论已发布，当前草稿有新修改。请复制修改后另发评论。'
      );
    }
    if (
      status.state === 'FAILED' ||
      (status.state === 'ISSUED' && ticket.fingerprint !== signature)
    ) {
      if (
        status.state === 'ISSUED' &&
        !(await fetch(url, { ...options, method: 'DELETE' })).ok
      )
        throw new Error('上次提交正在处理，请稍后重试。');
      await forgetTicket(media.token, ticket.id);
      ticket = undefined;
    } else if (status.state !== 'ISSUED') {
      throw new Error('服务器正在确认上次提交，请稍后重试。');
    }
  }
  if (!ticket) {
    if (!media.images.some((image) => image.uploadId)) return send({});
    const response = await fetch(endpoint, { ...options, method: 'POST' });
    if (!response.ok) throw new Error('无法开始带图提交，请稍后重试。');
    ticket = { id: (await response.json()).id, fingerprint: signature };
    // Persist before POST. Only one tab can win for this draft.
    await insertTicket(media.token, ticket);
  }
  const result = await send({
    ...headers,
    'X-Comment-Next-Submission': ticket.id,
    'X-Comment-Next-Uploads': [
      ...new Set(
        media.images.flatMap((image) =>
          image.uploadId ? [image.uploadId] : []
        )
      ),
    ].join(','),
  });
  await completeTicket(media.token, ticket).catch(() => {});
  return result;
}
