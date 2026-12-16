export const SPOILER_CLASS = 'comment-next-spoiler';
export const SPOILER_SELECTOR = `code.${SPOILER_CLASS}`;
export const SPOILER_PLACEHOLDER_TEXT = '[剧透内容]';

const SAFE_CODE_LANGUAGE_CLASS = /^(?:language|lang)-[a-z0-9_+-]{1,32}$/i;
const SPOILER_HTML_PATTERN =
  /<code\b[^>]*\bclass\s*=\s*(?:"[^"]*\bcomment-next-spoiler\b[^"]*"|'[^']*\bcomment-next-spoiler\b[^']*'|comment-next-spoiler\b)[^>]*>[\s\S]*?<\/code>/gi;

export interface SpoilerToggleResult {
  changed: boolean;
  active: boolean;
  message?: string;
}

export function normalizeCodeClassAttribute(
  value: string | null | undefined
): string | undefined {
  if (!value) {
    return undefined;
  }

  const tokens = value
    .split(/\s+/)
    .map((token) => token.trim())
    .filter(Boolean);

  if (tokens.includes(SPOILER_CLASS)) {
    return SPOILER_CLASS;
  }

  const safeLanguageClasses = tokens.filter((token) =>
    SAFE_CODE_LANGUAGE_CLASS.test(token)
  );
  return safeLanguageClasses.length
    ? Array.from(new Set(safeLanguageClasses)).join(' ')
    : undefined;
}

export function isSpoilerElement(
  node: Node | null | undefined
): node is HTMLElement {
  return (
    node instanceof Element &&
    node.tagName.toLowerCase() === 'code' &&
    node.classList.contains(SPOILER_CLASS)
  );
}

export function findClosestSpoiler(
  node: Node | null | undefined,
  boundary: HTMLElement
): HTMLElement | null {
  let current: Node | null = node ?? null;
  while (current && current !== boundary) {
    if (isSpoilerElement(current)) {
      return current;
    }
    current = current.parentNode;
  }
  return null;
}

export function stripSpoilersForPlainText(html: string): string {
  if (!html) {
    return '';
  }

  if (typeof document !== 'undefined') {
    const template = document.createElement('template');
    template.innerHTML = html;
    const spoilers = Array.from(
      template.content.querySelectorAll(SPOILER_SELECTOR)
    );
    if (spoilers.length) {
      for (const spoiler of spoilers) {
        spoiler.replaceWith(document.createTextNode(SPOILER_PLACEHOLDER_TEXT));
      }
      return template.innerHTML;
    }
  }

  return html.replace(SPOILER_HTML_PATTERN, SPOILER_PLACEHOLDER_TEXT);
}

function getRootSelection(editorRoot: HTMLElement): Selection | null {
  const root = editorRoot.getRootNode() as ShadowRoot & {
    getSelection?: () => Selection | null;
  };
  return root.getSelection?.() ?? window.getSelection();
}

function isRangeInsideEditor(editorRoot: HTMLElement, range: Range): boolean {
  return (
    (editorRoot === range.startContainer ||
      editorRoot.contains(range.startContainer)) &&
    (editorRoot === range.endContainer ||
      editorRoot.contains(range.endContainer))
  );
}

export function isSelectionInSpoiler(
  editorRoot: HTMLElement | undefined,
  selectedMedia?: HTMLElement
): boolean {
  if (!editorRoot) {
    return false;
  }

  if (selectedMedia && editorRoot.contains(selectedMedia)) {
    return Boolean(findClosestSpoiler(selectedMedia, editorRoot));
  }

  const selection = getRootSelection(editorRoot);
  if (!selection?.rangeCount) {
    return false;
  }

  const range = selection.getRangeAt(0);
  if (!isRangeInsideEditor(editorRoot, range)) {
    return false;
  }

  const startSpoiler = findClosestSpoiler(range.startContainer, editorRoot);
  if (range.collapsed) {
    return Boolean(startSpoiler);
  }

  const endSpoiler = findClosestSpoiler(range.endContainer, editorRoot);
  return Boolean(startSpoiler && startSpoiler === endSpoiler);
}

export function toggleSpoilerInEditor(
  editorRoot: HTMLElement,
  selectedMedia?: HTMLElement
): SpoilerToggleResult {
  if (selectedMedia && editorRoot.contains(selectedMedia)) {
    return toggleMediaSpoiler(editorRoot, selectedMedia);
  }

  const selection = getRootSelection(editorRoot);
  if (!selection?.rangeCount) {
    return {
      changed: false,
      active: false,
      message: '请先选中要设为剧透的文字或图片。',
    };
  }

  const range = selection.getRangeAt(0);
  if (!isRangeInsideEditor(editorRoot, range)) {
    return {
      changed: false,
      active: false,
      message: '请先选中要设为剧透的文字或图片。',
    };
  }

  const startSpoiler = findClosestSpoiler(range.startContainer, editorRoot);
  const endSpoiler = findClosestSpoiler(range.endContainer, editorRoot);

  if (range.collapsed) {
    if (startSpoiler) {
      unwrapSpoilerElement(startSpoiler, selection);
      return { changed: true, active: false };
    }
    return {
      changed: false,
      active: false,
      message: '请先选中要设为剧透的文字或图片。',
    };
  }

  // Selection is completely within a single spoiler -> remove spoiler on the selected portion.
  if (startSpoiler && startSpoiler === endSpoiler) {
    unwrapRangeFromSpoiler(startSpoiler, range, selection);
    return { changed: true, active: false };
  }

  const fragment = range.extractContents();
  if (!hasMeaningfulSpoilerFragment(fragment)) {
    return {
      changed: false,
      active: false,
      message: '请先选中要设为剧透的文字或图片。',
    };
  }

  // If the user selected an exact spoiler element (or only spoilers + whitespace), toggle off.
  if (isFragmentEntirelySpoilers(fragment)) {
    flattenNestedSpoilers(fragment);
    const inserted = insertFragmentAndSelect(range, fragment, selection);
    cleanupEmptySpoilers(editorRoot);
    return { changed: inserted, active: false };
  }

  flattenNestedSpoilers(fragment);
  const spoiler = document.createElement('code');
  spoiler.className = SPOILER_CLASS;
  spoiler.appendChild(fragment);

  range.insertNode(spoiler);

  // Ensure the caret can leave the spoiler cleanly afterwards.
  const nextRange = document.createRange();
  nextRange.selectNodeContents(spoiler);
  selection.removeAllRanges();
  selection.addRange(nextRange);

  cleanupEmptySpoilers(editorRoot);
  return { changed: true, active: true };
}

function toggleMediaSpoiler(
  editorRoot: HTMLElement,
  media: HTMLElement
): SpoilerToggleResult {
  const existing = findClosestSpoiler(media, editorRoot);
  if (existing) {
    const parent = existing.parentNode;
    if (!parent) {
      return { changed: false, active: true };
    }
    if (existing.childNodes.length === 1 && existing.firstChild === media) {
      parent.insertBefore(media, existing);
      existing.remove();
    } else {
      const range = document.createRange();
      range.selectNode(media);
      const selection = getRootSelection(editorRoot);
      unwrapRangeFromSpoiler(existing, range, selection);
    }
    cleanupEmptySpoilers(editorRoot);
    return { changed: true, active: false };
  }

  const parent = media.parentNode;
  if (!parent) {
    return { changed: false, active: false };
  }

  const spoiler = document.createElement('code');
  spoiler.className = SPOILER_CLASS;
  parent.insertBefore(spoiler, media);
  spoiler.appendChild(media);
  return { changed: true, active: true };
}

function unwrapSpoilerElement(
  spoiler: HTMLElement,
  selection: Selection | null
) {
  const parent = spoiler.parentNode;
  if (!parent) {
    return;
  }

  const firstChild = spoiler.firstChild;
  const lastChild = spoiler.lastChild;
  while (spoiler.firstChild) {
    parent.insertBefore(spoiler.firstChild, spoiler);
  }
  spoiler.remove();

  if (selection && firstChild && lastChild) {
    const nextRange = document.createRange();
    nextRange.setStartBefore(firstChild);
    nextRange.setEndAfter(lastChild);
    selection.removeAllRanges();
    selection.addRange(nextRange);
  }
}

function unwrapRangeFromSpoiler(
  spoiler: HTMLElement,
  range: Range,
  selection: Selection | null
) {
  const parent = spoiler.parentNode;
  if (!parent) {
    return;
  }

  const beforeRange = document.createRange();
  beforeRange.selectNodeContents(spoiler);
  beforeRange.setEnd(range.startContainer, range.startOffset);

  const afterRange = document.createRange();
  afterRange.selectNodeContents(spoiler);
  afterRange.setStart(range.endContainer, range.endOffset);

  const selectedFragment = range.extractContents();
  const beforeFragment = beforeRange.extractContents();
  const afterFragment = afterRange.extractContents();

  flattenNestedSpoilers(selectedFragment);

  const insertedNodes: Node[] = [];
  if (hasMeaningfulSpoilerFragment(beforeFragment)) {
    const beforeSpoiler = document.createElement('code');
    beforeSpoiler.className = SPOILER_CLASS;
    beforeSpoiler.appendChild(beforeFragment);
    parent.insertBefore(beforeSpoiler, spoiler);
  }

  while (selectedFragment.firstChild) {
    const node = selectedFragment.firstChild;
    insertedNodes.push(node);
    parent.insertBefore(node, spoiler);
  }

  if (hasMeaningfulSpoilerFragment(afterFragment)) {
    const afterSpoiler = document.createElement('code');
    afterSpoiler.className = SPOILER_CLASS;
    afterSpoiler.appendChild(afterFragment);
    parent.insertBefore(afterSpoiler, spoiler);
  }

  spoiler.remove();

  if (selection && insertedNodes.length) {
    const nextRange = document.createRange();
    nextRange.setStartBefore(insertedNodes[0]);
    nextRange.setEndAfter(insertedNodes[insertedNodes.length - 1]);
    selection.removeAllRanges();
    selection.addRange(nextRange);
  }
}

function insertFragmentAndSelect(
  range: Range,
  fragment: DocumentFragment,
  selection: Selection
): boolean {
  const nodes = Array.from(fragment.childNodes);
  if (!nodes.length) {
    return false;
  }

  range.insertNode(fragment);
  const nextRange = document.createRange();
  nextRange.setStartBefore(nodes[0]);
  nextRange.setEndAfter(nodes[nodes.length - 1]);
  selection.removeAllRanges();
  selection.addRange(nextRange);
  return true;
}

function hasMeaningfulSpoilerFragment(fragment: DocumentFragment): boolean {
  return Boolean(
    fragment.textContent?.trim() || fragment.querySelector('img, halo-lottie')
  );
}

function isFragmentEntirelySpoilers(fragment: DocumentFragment): boolean {
  let hasSpoiler = false;
  for (const node of Array.from(fragment.childNodes)) {
    if (node.nodeType === Node.TEXT_NODE) {
      if (node.textContent?.trim()) {
        return false;
      }
      continue;
    }
    if (isSpoilerElement(node)) {
      hasSpoiler = true;
      continue;
    }
    return false;
  }
  return hasSpoiler;
}

function flattenNestedSpoilers(root: ParentNode) {
  for (const nested of Array.from(root.querySelectorAll(SPOILER_SELECTOR))) {
    const parent = nested.parentNode;
    if (!parent) {
      continue;
    }
    while (nested.firstChild) {
      parent.insertBefore(nested.firstChild, nested);
    }
    nested.remove();
  }
}

function cleanupEmptySpoilers(root: HTMLElement) {
  for (const spoiler of Array.from(root.querySelectorAll(SPOILER_SELECTOR))) {
    if (
      !spoiler.textContent?.trim() &&
      !spoiler.querySelector('img, halo-lottie')
    ) {
      spoiler.remove();
    }
  }
}

export function isInsideUnrevealedSpoiler(node: Node | null): boolean {
  if (!(node instanceof Element)) {
    return false;
  }
  const spoiler = node.closest<HTMLElement>(SPOILER_SELECTOR);
  return Boolean(spoiler && spoiler.dataset.spoilerRevealed !== 'true');
}

export function spoilerContent(
  node: HTMLElement,
  options: { content: string }
) {
  let frameId: number | undefined;

  const syncSpoilers = () => {
    node.querySelectorAll<HTMLElement>(SPOILER_SELECTOR).forEach((spoiler) => {
      const revealed = spoiler.dataset.spoilerRevealed === 'true';
      applySpoilerState(spoiler, revealed);
    });
  };

  const toggleSpoiler = (spoiler: HTMLElement) => {
    const nextRevealed = spoiler.dataset.spoilerRevealed !== 'true';
    applySpoilerState(spoiler, nextRevealed);
  };

  const handleClick = (event: MouseEvent) => {
    const target = event.target;
    if (!(target instanceof Element)) {
      return;
    }

    const spoiler = target.closest<HTMLElement>(SPOILER_SELECTOR);
    if (!spoiler || !node.contains(spoiler)) {
      return;
    }

    const revealed = spoiler.dataset.spoilerRevealed === 'true';
    if (!revealed) {
      // Reveal first; prevent links or image lightboxes inside hidden spoiler from firing.
      event.preventDefault();
      event.stopPropagation();
      toggleSpoiler(spoiler);
      return;
    }

    // When already revealed, allow clicking links or images inside to work normally.
    if (target.closest('a, img, halo-lottie')) {
      return;
    }

    event.preventDefault();
    toggleSpoiler(spoiler);
  };

  const handleKeydown = (event: KeyboardEvent) => {
    if (event.key !== 'Enter' && event.key !== ' ') {
      return;
    }
    const target = event.target;
    if (!(target instanceof Element)) {
      return;
    }

    const spoiler = target.closest<HTMLElement>(SPOILER_SELECTOR);
    if (!spoiler || !node.contains(spoiler)) {
      return;
    }

    const revealed = spoiler.dataset.spoilerRevealed === 'true';
    if (
      revealed &&
      target !== spoiler &&
      target.closest('a, img, halo-lottie')
    ) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    toggleSpoiler(spoiler);
  };

  const scheduleSync = () => {
    syncSpoilers();
    if (frameId !== undefined) {
      cancelAnimationFrame(frameId);
    }
    frameId = requestAnimationFrame(() => {
      frameId = undefined;
      syncSpoilers();
    });
  };

  // Capture phase ensures hidden spoiler intercepts before lightbox or link navigation.
  node.addEventListener('click', handleClick, true);
  node.addEventListener('keydown', handleKeydown, true);
  scheduleSync();

  return {
    update(_nextOptions: { content: string }) {
      scheduleSync();
    },
    destroy() {
      if (frameId !== undefined) {
        cancelAnimationFrame(frameId);
      }
      node.removeEventListener('click', handleClick, true);
      node.removeEventListener('keydown', handleKeydown, true);
    },
  };
}

function applySpoilerState(spoiler: HTMLElement, revealed: boolean) {
  spoiler.dataset.spoilerRevealed = revealed ? 'true' : 'false';
  spoiler.setAttribute('role', 'button');
  spoiler.tabIndex = 0;
  spoiler.setAttribute('aria-expanded', revealed ? 'true' : 'false');
  spoiler.setAttribute(
    'aria-label',
    revealed ? '已展开剧透内容，点击或按回车收起' : '剧透内容，点击或按回车查看'
  );
  spoiler.setAttribute(
    'title',
    revealed ? '点击收起剧透内容' : '点击查看剧透内容'
  );

  // Prevent unrevealed images inside a spoiler from taking keyboard focus before reveal.
  spoiler.querySelectorAll<HTMLImageElement>('img').forEach((image) => {
    if (!revealed) {
      image.tabIndex = -1;
      image.setAttribute('aria-hidden', 'true');
    } else {
      image.removeAttribute('aria-hidden');
      if (image.classList.contains('comment-next-lightbox-trigger')) {
        image.tabIndex = 0;
      } else {
        image.removeAttribute('tabindex');
      }
    }
  });
}
