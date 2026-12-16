import { type AppContext, h, render } from 'vue';
import type {
  CommentModerationState,
  CommentModerationTarget,
} from '../api/comment-moderation';
import CommentStampModal from '../components/CommentStampModal.vue';

export interface OpenCommentStampModalOptions {
  targetType: CommentModerationTarget;
  targetName: string;
  currentStamp?: string;
  targetLabel?: string;
  onUpdated?: (state: CommentModerationState) => void;
}

export function openCommentStampModal(
  options: OpenCommentStampModalOptions,
  appContext?: AppContext
) {
  const container = document.createElement('div');
  document.body.append(container);
  let cleaned = false;

  const cleanup = () => {
    if (cleaned) {
      return;
    }
    cleaned = true;
    render(null, container);
    container.remove();
  };

  const vnode = h(CommentStampModal, {
    targetType: options.targetType,
    targetName: options.targetName,
    currentStamp: options.currentStamp,
    targetLabel: options.targetLabel,
    onClose: cleanup,
    onUpdated: options.onUpdated,
  });

  if (appContext) {
    vnode.appContext = appContext;
  }

  render(vnode, container);
}
