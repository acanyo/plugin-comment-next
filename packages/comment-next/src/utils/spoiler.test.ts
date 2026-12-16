// @vitest-environment jsdom

import { describe, expect, it } from 'vitest';
import { featuredPlainExcerpt } from '../featured/presentation';
import { cleanDraftHtml } from '../services/comment-drafts';
import {
  sanitizeCommentHtml,
  sanitizeCommentSubmitHtml,
  sanitizeConsoleCommentHtml,
} from './html';
import {
  normalizeCodeClassAttribute,
  SPOILER_PLACEHOLDER_TEXT,
  stripSpoilersForPlainText,
  toggleSpoilerInEditor,
} from './spoiler';

describe('spoiler HTML sanitization and plain-text masking', () => {
  it('only allows comment-next-spoiler or standard language-* code classes', () => {
    expect(normalizeCodeClassAttribute('comment-next-spoiler')).toBe(
      'comment-next-spoiler'
    );
    expect(
      normalizeCodeClassAttribute('comment-next-spoiler evil-custom-class')
    ).toBe('comment-next-spoiler');
    expect(normalizeCodeClassAttribute('language-ts')).toBe('language-ts');
    expect(normalizeCodeClassAttribute('lang-java bad-class')).toBe(
      'lang-java'
    );
    expect(normalizeCodeClassAttribute('arbitrary-class foo')).toBeUndefined();
  });

  it('preserves spoiler markup and ordinary code highlighting across submit, display, and draft paths while stripping arbitrary classes', () => {
    const raw =
      '<p>前文 <code class="comment-next-spoiler evil">真相是主角醒了</code> <code class="evil-inline">x</code></p>' +
      '<pre><code class="language-ts injected">const a = 1;</code></pre>';

    const submitHtml = sanitizeCommentSubmitHtml(raw);
    expect(submitHtml).toContain(
      '<code class="comment-next-spoiler">真相是主角醒了</code>'
    );
    expect(submitHtml).toContain('<code>x</code>');
    expect(submitHtml).toContain(
      '<code class="language-ts">const a = 1;</code>'
    );
    expect(submitHtml).not.toContain('evil');
    expect(submitHtml).not.toContain('injected');

    const displayHtml = sanitizeCommentHtml(submitHtml);
    expect(displayHtml).toContain(
      '<code class="comment-next-spoiler">真相是主角醒了</code>'
    );
    expect(displayHtml).toContain(
      '<code class="language-ts">const a = 1;</code>'
    );

    const draftHtml = cleanDraftHtml(submitHtml, true);
    expect(draftHtml).toContain(
      '<code class="comment-next-spoiler">真相是主角醒了</code>'
    );

    const noImageDisplay = sanitizeConsoleCommentHtml(
      '<p><code class="comment-next-spoiler"><img src="https://example.com/a.png" alt="结局图"></code></p>'
    );
    expect(noImageDisplay).toContain(
      '<code class="comment-next-spoiler">[图片]</code>'
    );
    expect(noImageDisplay).not.toContain('结局图');
  });

  it('masks spoilers in plain-text previews and featured excerpts', () => {
    const html =
      '<p>强烈推荐这部剧，不过<code class="comment-next-spoiler">大结局反派才是幕后好人</code>真的惊艳。</p>';

    expect(stripSpoilersForPlainText(html)).not.toContain('反派才是幕后好人');
    expect(featuredPlainExcerpt(html, 50)).toBe(
      `强烈推荐这部剧，不过${SPOILER_PLACEHOLDER_TEXT}真的惊艳。`
    );
  });
});

describe('spoiler editor toggling', () => {
  it('wraps and unwraps selected text cleanly without nesting', () => {
    const editor = document.createElement('div');
    editor.contentEditable = 'true';
    editor.innerHTML = '前面核心剧透后面';
    document.body.appendChild(editor);

    const textNode = editor.firstChild!;
    const range = document.createRange();
    range.setStart(textNode, 2);
    range.setEnd(textNode, 6);
    const selection = window.getSelection()!;
    selection.removeAllRanges();
    selection.addRange(range);

    const applied = toggleSpoilerInEditor(editor);
    expect(applied.changed).toBe(true);
    expect(applied.active).toBe(true);
    expect(editor.innerHTML).toBe(
      '前面<code class="comment-next-spoiler">核心剧透</code>后面'
    );

    // Toggle off on the selected spoiler text.
    const removed = toggleSpoilerInEditor(editor);
    expect(removed.changed).toBe(true);
    expect(removed.active).toBe(false);
    expect(editor.querySelector('code.comment-next-spoiler')).toBeNull();
    expect(editor.textContent).toBe('前面核心剧透后面');

    editor.remove();
  });

  it('wraps and unwraps a selected image inside the editor', () => {
    const editor = document.createElement('div');
    const img = document.createElement('img');
    img.src = 'https://example.com/pic.png';
    img.className = 'comment-next-editor-image';
    editor.appendChild(img);
    document.body.appendChild(editor);

    const wrapped = toggleSpoilerInEditor(editor, img);
    expect(wrapped.changed).toBe(true);
    expect(wrapped.active).toBe(true);
    expect(img.parentElement?.tagName.toLowerCase()).toBe('code');
    expect(img.parentElement?.className).toBe('comment-next-spoiler');

    const unwrapped = toggleSpoilerInEditor(editor, img);
    expect(unwrapped.changed).toBe(true);
    expect(unwrapped.active).toBe(false);
    expect(img.parentElement).toBe(editor);
    expect(editor.querySelector('code.comment-next-spoiler')).toBeNull();

    editor.remove();
  });
});
