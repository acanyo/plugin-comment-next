import { rsbuildConfig } from '@halo-dev/ui-plugin-bundler-kit/rsbuild';
import { UnoCSSRspackPlugin } from '@unocss/webpack/rspack';

const MANIFEST_PATH = '../src/main/resources/plugin.yaml';
const OUT_DIR_PROD = '../src/main/resources/ui';
const OUT_DIR_DEV = '../build/resources/main/ui';
const PLUGIN_CSS_LAYER = 'halo-plugins.PluginCommentNext';
const COMMENT_ELEMENTS = new Set([
  'comment-next',
  'comment-next-content',
  'comment-widget',
  'comment-ranking',
  'comment-ranking-sidebar',
]);

function wrapPackageCssInLayerPlugin() {
  return {
    postcssPlugin: 'plugin-comment-next-wrap-package-css',
    Once(root, { AtRule }) {
      const file = root.source?.input?.file || '';
      if (!file.includes('comment-next.css')) {
        return;
      }
      const alreadyLayered = root.nodes.every(
        (node) =>
          node.type === 'comment' ||
          (node.type === 'atrule' &&
            node.name === 'layer' &&
            node.params.startsWith(PLUGIN_CSS_LAYER))
      );
      if (alreadyLayered) {
        return;
      }
      const layer = new AtRule({
        name: 'layer',
        params: PLUGIN_CSS_LAYER,
      });
      layer.append(root.nodes);
      root.removeAll();
      root.append(layer);
    },
  };
}
wrapPackageCssInLayerPlugin.postcss = true;

export default rsbuildConfig({
  manifestPath: MANIFEST_PATH,
  vue: {
    vueLoaderOptions: {
      compilerOptions: {
        isCustomElement: (tag) => COMMENT_ELEMENTS.has(tag),
      },
    },
  },
  rsbuild: ({ envMode }) => {
    const outDir = envMode === 'production' ? OUT_DIR_PROD : OUT_DIR_DEV;

    return {
      resolve: {
        alias: {
          '@': './src',
        },
      },
      tools: {
        postcss: (_opts, { addPlugins }) => {
          addPlugins(wrapPackageCssInLayerPlugin());
        },
        rspack: {
          plugins: [UnoCSSRspackPlugin()],
          optimization: {
            // Keep Svelte's DOM globals separate from Halo editor exports such as Node.
            concatenateModules: false,
          },
        },
      },
      output: {
        distPath: {
          root: outDir,
        },
      },
    };
  },
});
