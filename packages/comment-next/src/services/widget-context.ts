import { getContext, setContext } from 'svelte';
import type { CommentNextPluginConfig } from './config';

const managerKey = Symbol('comment-next-manager');
export function provideCommentManager(read: () => boolean) {
  setContext(managerKey, read);
}
export function useCommentManager() {
  return getContext<() => boolean>(managerKey) ?? (() => false);
}

const moderatorKey = Symbol('comment-next-moderator');
export function provideCommentModerator(read: () => boolean) {
  setContext(moderatorKey, read);
}
export function useCommentModerator() {
  return getContext<() => boolean>(moderatorKey) ?? (() => false);
}

const key = Symbol('comment-next-settings');
export function provideWidgetSettings(
  read: () => CommentNextPluginConfig | undefined
) {
  setContext(key, read);
}
export function useWidgetSettings() {
  return (
    getContext<() => CommentNextPluginConfig | undefined>(key) ??
    (() => undefined)
  );
}

export const NARROW_THREAD_BREAKPOINT_PX = 576;

const narrowThreadKey = Symbol('comment-next-narrow-thread');
export function provideThreadNarrow(read: () => boolean) {
  setContext(narrowThreadKey, read);
}
export function useThreadNarrow() {
  return getContext<() => boolean>(narrowThreadKey) ?? (() => false);
}

const threadWidthKey = Symbol('comment-next-thread-width');
export function provideThreadWidth(read: () => number) {
  setContext(threadWidthKey, read);
}
export function useThreadWidth() {
  return getContext<() => number>(threadWidthKey) ?? (() => 0);
}
