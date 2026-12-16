// @vitest-environment jsdom

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CommentNextBaseComposer from './CommentNextBaseComposer.svelte';
import CommentNextRoot from './CommentNextRoot.svelte';
import { commentDraftKey, saveCommentDraft } from './services/comment-drafts';
import {
  CAPSULE_UNCONFIRMED_MESSAGE,
  CAPSULE_VISIBILITY_NOTICE,
  toLocalDateTimeInputValue,
} from './utils/time-capsule';

let mounted: ReturnType<typeof mount> | undefined;

afterEach(async () => {
  if (mounted) {
    await unmount(mounted);
    mounted = undefined;
  }
  document.body.innerHTML = '';
  localStorage.clear();
  sessionStorage.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('CommentNext time capsule', () => {
  it('hides time capsule by default when basic.enableTimeCapsule is not enabled', () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(null, { status: 401 }))
    );

    mounted = mount(CommentNextBaseComposer, {
      target: document.body,
      props: {
        loggedIn: true,
        enablePrivate: true,
        variant: 'comment',
      },
    });
    flushSync();

    expect(document.querySelector('input[name="timeCapsule"]')).toBeNull();
  });

  it('prevents expired capsule draft from silently becoming public and requires re-selection', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json({
          user: { metadata: { name: 'alice' }, spec: { displayName: 'Alice' } },
        })
      )
    );
    const onSubmit = vi.fn();
    const target = '["https://example.com/","comment","post-1"]';
    const key = commentDraftKey(target, 'alice');
    saveCommentDraft(
      key,
      JSON.stringify({
        html: '<p>写给未来的信</p>',
        privateComment: false,
        timeCapsule: true,
        capsuleOpenAt: toLocalDateTimeInputValue(Date.now() - 10 * 60 * 1000),
      })
    );

    mounted = mount(CommentNextBaseComposer, {
      target: document.body,
      props: {
        loggedIn: true,
        enablePrivate: true,
        draftTarget: target,
        variant: 'comment',
        onSubmit,
      },
    });

    await vi.waitFor(() => {
      expect(document.body.textContent).toContain('时光胶囊');
    });

    const form = document.querySelector<HTMLFormElement>('form')!;
    form.dispatchEvent(
      new Event('submit', { bubbles: true, cancelable: true })
    );
    flushSync();

    expect(onSubmit).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain('取消时光胶囊');
  });

  it('keeps capsule mutually exclusive with private, sends header+hidden, and warns while clearing draft if backend omits annotation', async () => {
    let postCalls = 0;
    let lastPostHeaders: Record<string, string> = {};
    let lastPostBody: Record<string, unknown> = {};

    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const url =
          typeof input === 'string'
            ? input
            : input instanceof URL
              ? input.href
              : input.url;
        if (url.includes('/apis/api.commentnext.xhhao.com/v1alpha1/config')) {
          return Response.json({
            basic: {
              enablePrivateComment: true,
              enableTimeCapsule: true,
            },
          });
        }
        if (url.includes('/actuator/globalinfo')) {
          return Response.json({ allowAnonymousComments: true });
        }
        if (url.includes('/emotes')) {
          return Response.json({});
        }
        if (url.includes('/users/-/permissions')) {
          return Response.json({ uiPermissions: [] });
        }
        if (url.includes('/users/-')) {
          return Response.json({
            user: {
              metadata: { name: 'alice' },
              spec: { displayName: 'Alice' },
            },
          });
        }
        if (
          url.includes('/apis/api.halo.run/v1alpha1/comments') &&
          init?.method === 'POST'
        ) {
          postCalls += 1;
          lastPostHeaders = (init.headers ?? {}) as Record<string, string>;
          lastPostBody = JSON.parse(String(init.body ?? '{}')) as Record<
            string,
            unknown
          >;
          // Simulate plugin offline / annotation missing on successful POST.
          return Response.json({
            metadata: { name: 'created-without-annotation' },
            spec: { content: '<p>写给明年</p>', hidden: true, approved: true },
          });
        }
        return Response.json({
          items: [],
          total: 0,
          page: 1,
          size: 20,
          totalPages: 1,
        });
      }
    );
    vi.stubGlobal('fetch', fetchMock);

    mounted = mount(CommentNextRoot, {
      target: document.body,
      props: {
        group: 'content.halo.run',
        kind: 'Post',
        version: 'v1alpha1',
        name: 'post-capsule',
        loggedIn: true,
        showComments: false,
      },
    });

    await vi.waitFor(() => {
      expect(
        document.querySelector('input[name="timeCapsule"]')
      ).not.toBeNull();
    });

    const privateCheckbox = document.querySelector<HTMLInputElement>(
      'input[name="hidden"]'
    )!;
    const capsuleCheckbox = document.querySelector<HTMLInputElement>(
      'input[name="timeCapsule"]'
    )!;

    // Toggle private on, then toggle capsule on -> private turns off automatically.
    privateCheckbox.click();
    flushSync();
    expect(privateCheckbox.checked).toBe(true);

    capsuleCheckbox.click();
    flushSync();
    expect(capsuleCheckbox.checked).toBe(true);
    expect(privateCheckbox.checked).toBe(false);
    expect(document.body.textContent).toContain(CAPSULE_VISIBILITY_NOTICE);

    // Fill editor content and valid future time.
    const editor = document.querySelector<HTMLElement>(
      '[contenteditable="true"]'
    )!;
    editor.innerHTML = '写给明年';
    editor.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();

    const dateInput = document.querySelector<HTMLInputElement>(
      'input[type="datetime-local"]'
    )!;
    const futureVal = toLocalDateTimeInputValue(
      Date.now() + 2 * 60 * 60 * 1000
    );
    dateInput.value = futureVal;
    dateInput.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();

    const form = document.querySelector<HTMLFormElement>('form')!;
    form.dispatchEvent(
      new Event('submit', { bubbles: true, cancelable: true })
    );

    await vi.waitFor(() => {
      expect(document.body.textContent).toContain(CAPSULE_UNCONFIRMED_MESSAGE);
    });

    expect(postCalls).toBe(1);
    expect(lastPostBody.hidden).toBe(true);
    expect(lastPostHeaders['X-Comment-Next-Open-At']).toMatch(
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/
    );
    // Editor & draft must be cleared so user will not accidentally resend.
    expect(editor.textContent?.trim()).toBe('');
    expect(capsuleCheckbox.checked).toBe(false);
  });
});
