import { getContext, setContext } from 'svelte';
import type { CommentNextPluginConfig } from './config';

const managerKey = Symbol('comment-next-manager');
export function provideCommentManager(read: () => boolean) {
  setContext(managerKey, read);
}
export function useCommentManager() {
  return getContext<() => boolean>(managerKey) ?? (() => false);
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
