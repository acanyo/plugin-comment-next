import presetHaloDesignTokens from '@halo-dev/design-tokens/unocss';
import { defineConfig, presetWind4, transformerCompileClass } from 'unocss';

const haloDesignTokens = presetHaloDesignTokens({ preset: 'wind4' });

export default defineConfig({
  presets: [
    presetWind4({
      dark: {
        dark: '[data-theme="dark"]',
      },
      preflights: {
        reset: false,
        theme: false,
        property: false,
      },
      variablePrefix: 'comment-next-',
    }),
    {
      ...haloDesignTokens,
      preflights: [],
    },
  ],
  rules: [
    [
      'animate-spin',
      [
        { animation: 'PluginCommentNext-spin 1s linear infinite' },
        '@keyframes PluginCommentNext-spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}',
      ],
    ],
  ],
  transformers: [transformerCompileClass()],
  outputToCssLayers: {
    cssLayerName: (layer) =>
      layer === 'default'
        ? 'halo-plugins.PluginCommentNext'
        : `halo-plugins.PluginCommentNext.${layer}`,
  },
});
