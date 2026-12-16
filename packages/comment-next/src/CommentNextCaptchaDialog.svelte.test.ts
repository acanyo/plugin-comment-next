import shaWasm from '@cap.js/wasm/browser/cap_wasm_bg.wasm?url&inline';
import hashwxWasm from '@cap.js/wasm/browser/hashwx.wasm?url&inline';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, assert, describe, expect, it, vi } from 'vitest';
import CommentNextCaptchaDialog from './CommentNextCaptchaDialog.svelte';

const baseUrl = 'https://blog.example';
const assets = `${baseUrl}/plugins/PluginCommentNext/assets/static/vendor/cap`;
let dialog: ReturnType<typeof mount>;

afterEach(async () => {
  await unmount(dialog);
  document.head.querySelector('script[src*="/vendor/cap/"]')?.remove();
  vi.unstubAllGlobals();
});

async function openCap(challenge: object, redeem: () => Response) {
  const onVerified = vi.fn();
  const onError = vi.fn();
  const fetchAsset = globalThis.fetch;
  const fetch = vi.fn(async (url: string) => {
    if (url === `${baseUrl}/cap/challenge`) return Response.json(challenge);
    if (url === `${baseUrl}/cap/redeem`) return redeem();
    if (url === window.CAP_CUSTOM_WASM_URL) return fetchAsset(shaWasm);
    if (url === window.CAP_CUSTOM_HASHWX_URL) return fetchAsset(hashwxWasm);
    throw new Error(`Unexpected Cap request: ${url}`);
  });
  vi.stubGlobal('fetch', fetch);
  vi.stubGlobal('CAP_SILENT', true);
  vi.stubGlobal('CAP_CUSTOM_WASM_URL', undefined);
  vi.stubGlobal('CAP_CUSTOM_HASHWX_URL', undefined);
  vi.stubGlobal(
    'URL',
    class extends URL {
      static createObjectURL = () => 'blob:cap-worker';
    }
  );
  // jsdom has no Web Workers. Keep Cap's real challenge and redemption logic.
  vi.stubGlobal(
    'Worker',
    class extends EventTarget {
      postMessage({ kind }: { kind?: string }) {
        if (kind !== 'stop') {
          this.dispatchEvent(
            new MessageEvent('message', { data: { found: true, nonce: 0 } })
          );
        }
      }
      terminate = vi.fn();
    }
  );

  dialog = mount(CommentNextCaptchaDialog, {
    target: document.body,
    props: {
      open: true,
      type: 'CAP',
      baseUrl,
      captchaConfig: { cap: { apiEndpoint: '/cap/' } },
      onVerified,
      onError,
    },
  });
  flushSync();
  const script = document.head.querySelector<HTMLScriptElement>(
    'script[src*="/vendor/cap/"]'
  );
  assert.isNotNull(script);
  expect(script.src).toContain(`${assets}/cap.min.js?version=`);
  expect(window.CAP_CUSTOM_WASM_URL).toContain(
    `${assets}/cap_wasm_bg.wasm?version=`
  );
  expect(window.CAP_CUSTOM_HASHWX_URL).toContain(
    `${assets}/hashwx.wasm?version=`
  );
  await import('cap-widget');
  script.dispatchEvent(new Event('load'));
  await vi.waitFor(() =>
    expect(document.querySelector('[data-loading="true"]')).toBeNull()
  );
  const widget = document.querySelector('cap-widget');
  assert.isNotNull(widget);
  widget.setWorkersCount(1);
  return { widget, onVerified, onError, fetch };
}

describe('Cap captcha', () => {
  it('loads the local HashWX module for a format-2 challenge and reports one token', async () => {
    const redeem = vi.fn(() =>
      Response.json({
        success: true,
        token: 'verified',
        expires: Date.now() + 60000,
      })
    );
    const { widget, onVerified, fetch } = await openCap(
      {
        token: 'challenge',
        format: 2,
        challenges: [
          { protocol: 'hashwx', payload: { c: '0'.repeat(64), d: 1, n: 1 } },
        ],
      },
      redeem
    );
    await widget.solve();
    expect(fetch).toHaveBeenCalledWith(window.CAP_CUSTOM_HASHWX_URL);
    expect(redeem).toHaveBeenCalledTimes(1);
    expect(onVerified).toHaveBeenCalledExactlyOnceWith('verified');
  });

  it('keeps the first SHA-256 rejection without redeeming that challenge again', async () => {
    const redeem = vi.fn(() =>
      Response.json(
        { success: false, error: 'Blocked by a site rule' },
        { status: 403 }
      )
    );
    const { widget, onVerified, onError } = await openCap(
      {
        token: 'challenge',
        challenge: { c: 1, s: 16, d: 1 },
      },
      redeem
    );
    // A visible widget begins speculative verification on first interaction.
    widget.checkVisibility = () => true;
    window.dispatchEvent(new MouseEvent('mousemove'));
    await expect(widget.solve()).rejects.toThrow('Blocked by a site rule');
    expect(redeem).toHaveBeenCalledTimes(1);
    expect(onError).toHaveBeenCalledExactlyOnceWith('Blocked by a site rule');
    expect(onVerified).not.toHaveBeenCalled();
  });
});
