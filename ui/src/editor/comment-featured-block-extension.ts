import { IconDeleteBin, IconMessage } from '@halo-dev/components';
import {
  type Editor,
  type EditorState,
  isActive,
  Node,
  type Range,
  ToolboxItem,
  VueNodeViewRenderer,
} from '@halo-dev/richtext-editor';
import { markRaw } from 'vue';
import CommentFeaturedBlockView from './CommentFeaturedBlockView.vue';
import {
  type CommentFeaturedBlockAttrs,
  DEFAULT_COMMENT_FEATURED_ATTRS,
  normalizeFeaturedColor,
  normalizeFeaturedLimit,
  normalizeFeaturedMode,
  normalizeFeaturedTarget,
  parseFeaturedBoolean,
} from './comment-featured-config';
import { deleteEditorNode } from './delete-editor-node';

declare module '@halo-dev/richtext-editor' {
  interface Commands<ReturnType> {
    'comment-featured-block': {
      setCommentFeaturedBlock: (
        options?: Partial<CommentFeaturedBlockAttrs>
      ) => ReturnType;
    };
  }
}

const CommentFeaturedBlockExtension = Node.create({
  name: 'comment-featured-block',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: true,
  fakeSelection: true,

  addAttributes() {
    return {
      mode: {
        default: DEFAULT_COMMENT_FEATURED_ATTRS.mode,
        parseHTML: (element: HTMLElement) =>
          normalizeFeaturedMode(
            element.getAttribute('mode'),
            element.getAttribute('layout')
          ),
      },
      limit: {
        default: DEFAULT_COMMENT_FEATURED_ATTRS.limit,
        parseHTML: (element: HTMLElement) =>
          normalizeFeaturedLimit(element.getAttribute('limit')),
      },
      target: {
        default: DEFAULT_COMMENT_FEATURED_ATTRS.target,
        parseHTML: (element: HTMLElement) =>
          normalizeFeaturedTarget(element.getAttribute('target')),
      },
      title: {
        default: DEFAULT_COMMENT_FEATURED_ATTRS.title,
        parseHTML: (element: HTMLElement) =>
          element.getAttribute('heading') ||
          element.getAttribute('title') ||
          DEFAULT_COMMENT_FEATURED_ATTRS.title,
      },
      subtitle: {
        default: DEFAULT_COMMENT_FEATURED_ATTRS.subtitle,
        parseHTML: (element: HTMLElement) =>
          element.getAttribute('subtitle') ??
          DEFAULT_COMMENT_FEATURED_ATTRS.subtitle,
      },
      moreUrl: {
        default: DEFAULT_COMMENT_FEATURED_ATTRS.moreUrl,
        parseHTML: (element: HTMLElement) =>
          element.getAttribute('more-url') ?? '',
      },
      moreText: {
        default: DEFAULT_COMMENT_FEATURED_ATTRS.moreText,
        parseHTML: (element: HTMLElement) =>
          element.getAttribute('more-text') ||
          DEFAULT_COMMENT_FEATURED_ATTRS.moreText,
      },
      actionUrl: {
        default: DEFAULT_COMMENT_FEATURED_ATTRS.actionUrl,
        parseHTML: (element: HTMLElement) =>
          element.getAttribute('action-url') ?? '',
      },
      actionText: {
        default: DEFAULT_COMMENT_FEATURED_ATTRS.actionText,
        parseHTML: (element: HTMLElement) =>
          element.getAttribute('action-text') ||
          DEFAULT_COMMENT_FEATURED_ATTRS.actionText,
      },
      autoplay: {
        default: DEFAULT_COMMENT_FEATURED_ATTRS.autoplay,
        parseHTML: (element: HTMLElement) =>
          parseFeaturedBoolean(
            element.getAttribute('autoplay'),
            DEFAULT_COMMENT_FEATURED_ATTRS.autoplay
          ),
      },
      showHeader: {
        default: DEFAULT_COMMENT_FEATURED_ATTRS.showHeader,
        parseHTML: (element: HTMLElement) =>
          parseFeaturedBoolean(
            element.getAttribute('show-header'),
            DEFAULT_COMMENT_FEATURED_ATTRS.showHeader
          ),
      },
      showPagination: {
        default: DEFAULT_COMMENT_FEATURED_ATTRS.showPagination,
        parseHTML: (element: HTMLElement) =>
          parseFeaturedBoolean(
            element.getAttribute('show-pagination'),
            DEFAULT_COMMENT_FEATURED_ATTRS.showPagination
          ),
      },
      accentColor: {
        default: DEFAULT_COMMENT_FEATURED_ATTRS.accentColor,
        parseHTML: (element: HTMLElement) =>
          normalizeFeaturedColor(
            element.getAttribute('accent-color'),
            DEFAULT_COMMENT_FEATURED_ATTRS.accentColor
          ),
      },
      surfaceColor: {
        default: DEFAULT_COMMENT_FEATURED_ATTRS.surfaceColor,
        parseHTML: (element: HTMLElement) =>
          normalizeFeaturedColor(
            element.getAttribute('surface-color'),
            DEFAULT_COMMENT_FEATURED_ATTRS.surfaceColor
          ),
      },
      textColor: {
        default: DEFAULT_COMMENT_FEATURED_ATTRS.textColor,
        parseHTML: (element: HTMLElement) =>
          normalizeFeaturedColor(
            element.getAttribute('text-color'),
            DEFAULT_COMMENT_FEATURED_ATTRS.textColor
          ),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'comment-featured' }];
  },

  renderHTML({ node }) {
    const attrs = node.attrs as CommentFeaturedBlockAttrs;
    const htmlAttrs: Record<string, string | number> = {};
    if (attrs.mode && attrs.mode !== DEFAULT_COMMENT_FEATURED_ATTRS.mode) {
      htmlAttrs.mode = attrs.mode;
    }
    if (attrs.limit && attrs.limit !== DEFAULT_COMMENT_FEATURED_ATTRS.limit) {
      htmlAttrs.limit = attrs.limit;
    }
    if (
      attrs.target &&
      attrs.target !== DEFAULT_COMMENT_FEATURED_ATTRS.target
    ) {
      htmlAttrs.target = attrs.target;
    }
    if (attrs.title && attrs.title !== DEFAULT_COMMENT_FEATURED_ATTRS.title) {
      htmlAttrs.heading = attrs.title;
    }
    if (attrs.subtitle !== DEFAULT_COMMENT_FEATURED_ATTRS.subtitle) {
      htmlAttrs.subtitle = attrs.subtitle;
    }
    if (attrs.moreUrl) {
      htmlAttrs['more-url'] = attrs.moreUrl;
    }
    if (
      attrs.moreText &&
      attrs.moreText !== DEFAULT_COMMENT_FEATURED_ATTRS.moreText
    ) {
      htmlAttrs['more-text'] = attrs.moreText;
    }
    if (attrs.actionUrl) {
      htmlAttrs['action-url'] = attrs.actionUrl;
    }
    if (
      attrs.actionText &&
      attrs.actionText !== DEFAULT_COMMENT_FEATURED_ATTRS.actionText
    ) {
      htmlAttrs['action-text'] = attrs.actionText;
    }
    if (!attrs.autoplay) {
      htmlAttrs.autoplay = 'false';
    }
    if (!attrs.showHeader) {
      htmlAttrs['show-header'] = 'false';
    }
    if (!attrs.showPagination) {
      htmlAttrs['show-pagination'] = 'false';
    }
    const accentColor = normalizeFeaturedColor(
      attrs.accentColor,
      DEFAULT_COMMENT_FEATURED_ATTRS.accentColor
    );
    const surfaceColor = normalizeFeaturedColor(attrs.surfaceColor, '');
    const textColor = normalizeFeaturedColor(attrs.textColor, '');
    if (accentColor !== DEFAULT_COMMENT_FEATURED_ATTRS.accentColor) {
      htmlAttrs['accent-color'] = accentColor;
    }
    if (surfaceColor) {
      htmlAttrs['surface-color'] = surfaceColor;
    }
    if (textColor) {
      htmlAttrs['text-color'] = textColor;
    }
    return ['comment-featured', htmlAttrs];
  },

  addCommands() {
    return {
      setCommentFeaturedBlock:
        (options = {}) =>
        ({ commands }) =>
          commands.insertContent({
            type: this.name,
            attrs: {
              mode: normalizeFeaturedMode(options.mode),
              limit: normalizeFeaturedLimit(options.limit),
              target: normalizeFeaturedTarget(options.target),
              title: options.title || DEFAULT_COMMENT_FEATURED_ATTRS.title,
              subtitle:
                options.subtitle ?? DEFAULT_COMMENT_FEATURED_ATTRS.subtitle,
              moreUrl: options.moreUrl ?? '',
              moreText:
                options.moreText || DEFAULT_COMMENT_FEATURED_ATTRS.moreText,
              actionUrl: options.actionUrl ?? '',
              actionText:
                options.actionText || DEFAULT_COMMENT_FEATURED_ATTRS.actionText,
              autoplay:
                options.autoplay ?? DEFAULT_COMMENT_FEATURED_ATTRS.autoplay,
              showHeader:
                options.showHeader ?? DEFAULT_COMMENT_FEATURED_ATTRS.showHeader,
              showPagination:
                options.showPagination ??
                DEFAULT_COMMENT_FEATURED_ATTRS.showPagination,
              accentColor: normalizeFeaturedColor(
                options.accentColor,
                DEFAULT_COMMENT_FEATURED_ATTRS.accentColor
              ),
              surfaceColor: normalizeFeaturedColor(
                options.surfaceColor,
                DEFAULT_COMMENT_FEATURED_ATTRS.surfaceColor
              ),
              textColor: normalizeFeaturedColor(
                options.textColor,
                DEFAULT_COMMENT_FEATURED_ATTRS.textColor
              ),
            },
          }),
    };
  },

  addNodeView() {
    return VueNodeViewRenderer(CommentFeaturedBlockView);
  },

  addOptions() {
    return {
      getCommandMenuItems() {
        return {
          priority: 208,
          icon: markRaw(IconMessage),
          title: '精选评论',
          keywords: [
            'comment-featured',
            'featured',
            'comment',
            '精选',
            '精选评论',
            '走心评论',
            '热评',
          ],
          command: ({ editor, range }: { editor: Editor; range: Range }) => {
            editor
              .chain()
              .focus()
              .setCommentFeaturedBlock()
              .deleteRange(range)
              .run();
          },
        };
      },
      getToolboxItems({ editor }: { editor: Editor }) {
        return {
          priority: 64,
          component: markRaw(ToolboxItem),
          props: {
            editor,
            icon: markRaw(IconMessage),
            title: '精选评论',
            action: () =>
              editor.chain().focus().setCommentFeaturedBlock().run(),
          },
        };
      },
      getBubbleMenu({ editor }: { editor: Editor }) {
        return {
          pluginKey: 'comment-featured-block-bubble-menu',
          shouldShow: ({ state }: { state: EditorState }) =>
            isActive(state, CommentFeaturedBlockExtension.name),
          items: [
            {
              priority: 10,
              props: {
                icon: markRaw(IconDeleteBin),
                title: '删除',
                action: () =>
                  deleteEditorNode(CommentFeaturedBlockExtension.name, editor),
              },
            },
          ],
        };
      },
    };
  },
});

export default CommentFeaturedBlockExtension;
