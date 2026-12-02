import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DraftMedia } from './image-draft-store';
import * as store from './image-draft-store';
import { submitWithImages } from './image-submission';

vi.mock('./image-draft-store', () => ({
  readTicket: vi.fn(),
  insertTicket: vi.fn(),
  forgetTicket: vi.fn(),
  completeTicket: vi.fn(async () => {}),
}));
const fetchMock = vi.fn();
const media: DraftMedia = {
  token: 'a'.repeat(64),
  images: [{ id: 'local', uploadId: 'remote' }],
};
const send = vi.fn();
const confirmed = vi.fn((name: string) => name);

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe('managed image submission recovery', () => {
  it('confirms a lost response without creating a second comment and detects edited drafts', async () => {
    fetchMock.mockResolvedValueOnce(Response.json({ id: 'ticket' }));
    send.mockRejectedValueOnce(new TypeError('offline'));
    await expect(
      submitWithImages('', media, 'Original', send, confirmed)
    ).rejects.toThrow('offline');
    const [, ticket] = vi.mocked(store.insertTicket).mock.calls[0]!;
    vi.mocked(store.readTicket).mockResolvedValue(ticket);
    fetchMock.mockImplementation(async () =>
      Response.json({ state: 'BOUND', targetName: 'posted' })
    );
    await expect(
      submitWithImages('', media, 'Original', send, confirmed)
    ).resolves.toBe('posted');
    await expect(
      submitWithImages('', media, 'original', send, confirmed)
    ).rejects.toThrow('新修改');
    expect(send).toHaveBeenCalledTimes(1);
  });
  it('keeps unconfirmed posts pending', async () => {
    vi.mocked(store.readTicket).mockResolvedValue({
      id: 'ticket',
      fingerprint: 'old',
    });
    fetchMock.mockResolvedValueOnce(Response.json({ state: 'UNKNOWN' }));
    await expect(
      submitWithImages('', media, 'now', send, confirmed)
    ).rejects.toThrow('服务器正在确认');
    expect(send).not.toHaveBeenCalled();
    expect(store.forgetTicket).not.toHaveBeenCalled();
  });
  it('submits external image URLs through the regular comment API', async () => {
    await submitWithImages(
      '',
      {
        token: media.token,
        images: [{ id: 'local', url: 'https://example.org/photo' }],
      },
      'body',
      send,
      confirmed
    );
    expect(send).toHaveBeenCalledWith({});
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
