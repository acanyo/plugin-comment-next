import aiPanelStyles from '../ai/panel.css?inline';
import snippetButtonStyles from '../snippets/button.css?inline';

const PORTAL_VARIABLE_PREFIXES = ['--comment-next-', '--halo-cw-'];
const PORTAL_STYLE_ID = 'comment-next-portal-styles';

type PortalOptions = {
  style?: string;
};

export function portalToBody(node: HTMLElement, options: PortalOptions = {}) {
  if (typeof document === 'undefined') {
    return {};
  }

  ensurePortalStyles();
  const styleSource = resolveStyleSource(node);
  applyPortalInlineStyle(styleSource, node, options);
  document.body.appendChild(node);

  return {
    update(nextOptions: PortalOptions = {}) {
      applyPortalInlineStyle(styleSource, node, nextOptions);
    },
    destroy() {
      node.remove();
    },
  };
}

function resolveStyleSource(node: HTMLElement): Element {
  const root = node.getRootNode();

  if (root instanceof ShadowRoot) {
    return node.closest('.comment-next-root') ?? root.host;
  }

  return node.parentElement ?? document.documentElement;
}

function copyPortalVariables(source: Element, target: HTMLElement) {
  const sourceStyle = getComputedStyle(source);
  target.style.colorScheme = sourceStyle.colorScheme;
  target.style.setProperty(
    '--comment-next-dialog-font-family',
    sourceStyle.getPropertyValue('--comment-next-dialog-font-family').trim() ||
      sourceStyle.fontFamily
  );

  for (let index = 0; index < sourceStyle.length; index += 1) {
    const property = sourceStyle.item(index);

    if (
      !PORTAL_VARIABLE_PREFIXES.some((prefix) => property.startsWith(prefix))
    ) {
      continue;
    }

    const value = sourceStyle.getPropertyValue(property);

    if (value) {
      target.style.setProperty(property, value);
    }
  }
}

function applyPortalInlineStyle(
  source: Element,
  target: HTMLElement,
  options: PortalOptions
) {
  target.removeAttribute('style');

  if (options.style?.trim()) {
    target.setAttribute('style', options.style);
  }

  copyPortalVariables(source, target);
}

function ensurePortalStyles() {
  const existingStyle = document.getElementById(PORTAL_STYLE_ID);
  const style =
    existingStyle instanceof HTMLStyleElement
      ? existingStyle
      : document.createElement('style');
  style.id = PORTAL_STYLE_ID;
  style.textContent = `
.comment-next-report-dialog-shell,
.comment-next-image-lightbox-shell,
.comment-next-ai-panel-layer {
  box-sizing: border-box;
  font-family: var(--comment-next-dialog-font-family, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif);
  font-size: 14px;
  line-height: 1.5;
  letter-spacing: 0;
  text-transform: none;
  color: var(--comment-next-text-color, #172033);
  -webkit-font-smoothing: antialiased;
  text-rendering: auto;
}
.comment-next-report-dialog-shell *,
.comment-next-report-dialog-shell *::before,
.comment-next-report-dialog-shell *::after,
.comment-next-image-lightbox-shell *,
.comment-next-image-lightbox-shell *::before,
.comment-next-image-lightbox-shell *::after,
.comment-next-ai-panel-layer *,
.comment-next-ai-panel-layer *::before,
.comment-next-ai-panel-layer *::after {
  box-sizing: border-box;
}
.comment-next-report-dialog-shell button,
.comment-next-report-dialog-shell input,
.comment-next-report-dialog-shell textarea,
.comment-next-image-lightbox-shell button,
.comment-next-ai-panel-layer button {
  font: inherit;
  letter-spacing: 0;
  text-transform: none;
}
.comment-next-report-dialog-shell button,
.comment-next-report-dialog-shell textarea,
.comment-next-ai-panel-layer button {
  appearance: none;
  -webkit-appearance: none;
  margin: 0;
}
.comment-next-report-dialog-shell {
  position: fixed;
  inset: 0;
  z-index: 2147483000;
  width: min(30rem, calc(100vw - 1.5rem));
  max-width: calc(100vw - 1.5rem);
  height: fit-content;
  max-height: calc(100vh - 1.5rem);
  max-height: calc(100dvh - 1.5rem - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px));
  margin: auto;
  padding: 0;
  overflow: hidden;
  border: 0;
  border-radius: 10px;
  background: transparent;
  color: var(--comment-next-text-color, #172033);
  box-shadow: 0 24px 60px rgb(15 23 42 / 0.22);
  isolation: isolate;
}
.comment-next-report-dialog-shell[open] {
  animation: comment-next-portal-dialog-in 200ms cubic-bezier(0.16, 1, 0.3, 1);
}
.comment-next-report-dialog-shell::backdrop {
  background: var(--comment-next-modal-backdrop-color, rgb(2 6 23 / 0.68));
  backdrop-filter: blur(4px) saturate(0.9);
}
.comment-next-report-dialog-shell[open]::backdrop {
  animation: comment-next-portal-backdrop-in 180ms ease-out;
}
.comment-next-report-dialog {
  display: flex;
  flex-direction: column;
  width: 100%;
  max-height: calc(100vh - 1.5rem);
  max-height: calc(100dvh - 1.5rem - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px));
  box-sizing: border-box;
  overflow: hidden;
  border-radius: 10px;
  border: 1px solid var(--comment-next-border-subtle-color, #e7ecf2);
  background: var(--comment-next-modal-bg-color, #fff);
  padding: 0;
  color: var(--comment-next-text-color, #172033);
}
.comment-next-report-dialog-header {
  display: flex;
  flex: none;
  align-items: flex-start;
  justify-content: space-between;
  gap: 0.75rem;
  padding: 1rem 1rem 0.75rem;
}
.comment-next-report-dialog-body {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  -webkit-overflow-scrolling: touch;
  padding: 0.125rem 1rem 0.25rem;
}
.comment-next-report-dialog-header h3 {
  margin: 0;
  font-size: 1rem;
  font-weight: 780;
  line-height: 1.5rem;
}
.comment-next-report-dialog-header p {
  margin: 0.125rem 0 0;
  font-size: 0.75rem;
  line-height: 1.25rem;
  color: var(--comment-next-muted-color, #6b7687);
}
.comment-next-report-dialog-close {
  display: inline-flex;
  width: 2rem;
  height: 2rem;
  flex: none;
  cursor: pointer;
  align-items: center;
  justify-content: center;
  border-radius: 6px;
  border: 0;
  background: transparent;
  padding: 0;
  color: var(--comment-next-muted-color, #6b7687);
  box-shadow: none;
  transition: background-color 140ms ease, color 140ms ease;
}
.comment-next-report-dialog-close:hover {
  background: var(--comment-next-muted-bg-color, #f4f6f8);
  color: var(--comment-next-text-color, #172033);
}
.comment-next-report-reasons {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.5rem;
}
.comment-next-report-reason {
  display: flex;
  min-width: 0;
  cursor: pointer;
  align-items: flex-start;
  gap: 0.5rem;
  border-radius: 7px;
  border: 1px solid var(--comment-next-border-subtle-color, #e7ecf2);
  background: transparent;
  padding: 0.5rem 0.625rem;
  text-align: left;
  transition: border-color 140ms ease, background-color 140ms ease;
}
.comment-next-report-reason:hover,
.comment-next-report-reason-active {
  border-color: var(--comment-next-primary-color, rgb(59, 130, 246));
  background: var(--comment-next-primary-soft-bg-color, rgb(59 130 246 / 0.08));
}
.comment-next-report-reason input[type="radio"] {
  width: 0.875rem;
  height: 0.875rem;
  flex: none;
  margin: 0.125rem 0 0;
  border-radius: 9999px;
  border: 1px solid var(--comment-next-border-color, #d7dee8);
  background: var(--comment-next-modal-input-bg-color, #fff);
  padding: 0;
  outline: none;
  appearance: none;
  -webkit-appearance: none;
  box-shadow: 0 0 0 1px rgb(15 23 42 / 0.02);
  transition: border-color 140ms ease, box-shadow 140ms ease, background-color 140ms ease;
}
.comment-next-report-reason input[type="radio"]:checked {
  border-color: var(--comment-next-primary-color, rgb(59, 130, 246));
  background: radial-gradient(circle at center, var(--comment-next-primary-color, rgb(59, 130, 246)) 0 42%, transparent 46%), var(--comment-next-modal-input-bg-color, #fff);
  box-shadow: 0 0 0 3px var(--comment-next-primary-ring-color, rgb(59 130 246 / 0.12));
}
.comment-next-report-reason input[type="radio"]:focus-visible {
  box-shadow: 0 0 0 3px var(--comment-next-primary-ring-color, rgb(59 130 246 / 0.16));
}
.comment-next-report-reason span {
  display: grid;
  min-width: 0;
  gap: 0.125rem;
}
.comment-next-report-reason strong {
  font-size: 0.8125rem;
  font-weight: 720;
  line-height: 1.25rem;
}
.comment-next-report-reason small {
  font-size: 0.75rem;
  line-height: 1.15rem;
  color: var(--comment-next-muted-color, #6b7687);
}
.comment-next-report-description {
  display: grid;
  gap: 0.375rem;
  margin-top: 0.75rem;
}
.comment-next-report-description span {
  font-size: 0.75rem;
  font-weight: 680;
  color: var(--comment-next-muted-color, #6b7687);
}
.comment-next-report-description textarea {
  width: 100%;
  min-height: 6rem;
  resize: vertical;
  border-radius: 7px;
  border: 1px solid var(--comment-next-border-color, #d7dee8);
  background: var(--comment-next-modal-input-bg-color, #fff);
  padding: 0.5rem 0.75rem;
  color: var(--comment-next-text-color, #172033);
  font-size: 0.875rem;
  line-height: 1.5rem;
  outline: none;
  box-shadow: none;
  transition: border-color 140ms ease, box-shadow 140ms ease;
}
.comment-next-report-description textarea::placeholder {
  color: var(--comment-next-placeholder-color, #8b96a7);
  opacity: 1;
}
.comment-next-report-description textarea:focus {
  border-color: var(--comment-next-primary-color, rgb(59, 130, 246));
  box-shadow: 0 0 0 3px var(--comment-next-primary-ring-color, rgb(59 130 246 / 0.16));
}
.comment-next-report-dialog-meta {
  display: flex;
  min-height: 1.25rem;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  margin-top: 0.375rem;
  font-size: 0.75rem;
  color: var(--comment-next-muted-color, #6b7687);
}
.comment-next-report-dialog-meta strong {
  text-align: right;
  color: var(--comment-next-error-color, #dc2626);
  font-weight: 650;
}
.comment-next-report-dialog-actions {
  display: flex;
  flex: none;
  justify-content: flex-end;
  gap: 0.5rem;
  padding: 0.75rem 1rem 1rem;
}
.comment-next-report-dialog-actions button {
  display: inline-flex;
  height: 2.25rem;
  cursor: pointer;
  align-items: center;
  justify-content: center;
  gap: 0.375rem;
  border-radius: 7px;
  border: 1px solid;
  padding: 0 0.875rem;
  font-size: 0.875rem;
  font-weight: 700;
  box-shadow: none;
  transition: background-color 140ms ease, border-color 140ms ease, color 140ms ease, opacity 140ms ease;
}
.comment-next-report-dialog-actions button:disabled {
  cursor: not-allowed;
  opacity: 0.6;
}
.comment-next-report-dialog-cancel {
  border-color: var(--comment-next-border-color, #d7dee8);
  background: transparent;
  color: var(--comment-next-muted-color, #6b7687);
}
.comment-next-report-dialog-cancel:hover {
  background: var(--comment-next-muted-bg-color, #f4f6f8);
  color: var(--comment-next-text-color, #172033);
}
.comment-next-report-dialog-submit {
  border-color: transparent;
  background: var(--comment-next-primary-color, rgb(59, 130, 246));
  color: #fff;
}
.comment-next-report-dialog-submit:hover {
  background: var(--comment-next-primary-hover-color, #2563eb);
}
.comment-next-image-lightbox-shell {
  position: fixed;
  inset: 0;
  z-index: 2147483010;
  width: 100vw;
  max-width: none;
  height: 100vh;
  max-height: none;
  margin: 0;
  padding: clamp(1rem, 3vw, 2.5rem);
  overflow: hidden;
  border: 0;
  background: rgb(2 6 23 / 0.94);
  color: #fff;
}
.comment-next-image-lightbox-shell[open] {
  animation: comment-next-portal-backdrop-in 180ms ease-out;
}
.comment-next-image-lightbox-shell::backdrop {
  background: rgb(2 6 23 / 0.94);
}
.comment-next-image-lightbox-shell[open]::backdrop {
  animation: comment-next-portal-backdrop-in 180ms ease-out;
}
.comment-next-image-lightbox-stage {
  display: flex;
  width: 100%;
  height: 100%;
  margin: 0;
  align-items: center;
  justify-content: center;
  flex-direction: column;
  gap: 0.75rem;
  border: 0;
  background: transparent;
  padding: 0;
  color: inherit;
  cursor: zoom-out;
}
.comment-next-image-lightbox-stage img {
  display: block;
  max-width: min(100%, 100rem);
  max-height: calc(100vh - 7rem);
  border-radius: 0.5rem;
  object-fit: contain;
  cursor: default;
  pointer-events: none;
  box-shadow: 0 24px 80px rgb(0 0 0 / 0.42);
}
.comment-next-image-lightbox-caption {
  max-width: min(42rem, 90vw);
  overflow: hidden;
  text-align: center;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: rgb(226 232 240 / 0.9);
  font-size: 0.8125rem;
  line-height: 1.25rem;
}
.comment-next-image-lightbox-close {
  position: fixed;
  z-index: 1;
  top: max(1rem, env(safe-area-inset-top));
  right: max(1rem, env(safe-area-inset-right));
  display: inline-flex;
  width: 2.5rem;
  height: 2.5rem;
  cursor: pointer;
  align-items: center;
  justify-content: center;
  border-radius: 9999px;
  border: 1px solid rgb(255 255 255 / 0.16);
  background: rgb(15 23 42 / 0.72);
  padding: 0;
  color: #fff;
  transition: background-color 140ms ease, transform 140ms ease;
}
.comment-next-image-lightbox-close:hover {
  background: rgb(30 41 59 / 0.96);
}
.comment-next-image-lightbox-close:active {
  transform: scale(0.95);
}
.comment-next-image-lightbox-close:focus-visible {
  outline: 2px solid #fff;
  outline-offset: 3px;
}
@keyframes comment-next-portal-dialog-in {
  from {
    opacity: 0;
    transform: translateY(0.5rem) scale(0.97);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}
@keyframes comment-next-portal-backdrop-in {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}
@media (max-width: 640px) {
  .comment-next-image-lightbox-shell {
    padding: 1rem;
  }
  .comment-next-image-lightbox-stage img {
    max-height: calc(100vh - 6rem);
    border-radius: 0.375rem;
  }
  .comment-next-report-dialog-header {
    padding: 0.875rem 0.875rem 0.625rem;
  }
  .comment-next-report-dialog-body {
    padding: 0.125rem 0.875rem 0.25rem;
  }
  .comment-next-report-reasons {
    grid-template-columns: 1fr;
    gap: 0.4375rem;
  }
  .comment-next-report-reason {
    padding: 0.4375rem 0.625rem;
  }
  .comment-next-report-description {
    margin-top: 0.625rem;
  }
  .comment-next-report-description textarea {
    min-height: 4.5rem;
  }
  .comment-next-report-dialog-actions {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    padding: 0.75rem 0.875rem 0.875rem;
    border-top: 1px solid var(--comment-next-border-subtle-color, #e7ecf2);
  }

}
@media (prefers-reduced-motion: reduce) {
  .comment-next-report-dialog-shell[open],
  .comment-next-report-dialog-shell[open]::backdrop,
  .comment-next-image-lightbox-shell[open],
  .comment-next-image-lightbox-shell[open]::backdrop,
  .comment-next-report-dialog-actions button,
  .comment-next-report-dialog-close,
  .comment-next-image-lightbox-close,
  .comment-next-report-reason {
    animation: none;
    transition: none;
  }
}
${aiPanelStyles}
${snippetButtonStyles}
`;

  if (!existingStyle) {
    document.head.appendChild(style);
  }
}
