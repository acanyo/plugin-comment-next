/// <reference types="@rsbuild/core/types" />

import type { FormKitInputs } from '@formkit/inputs';

declare module '@formkit/inputs' {
  // biome-ignore lint/correctness/noUnusedVariables: type parameter must match @formkit/inputs declaration
  interface FormKitInputProps<Props extends FormKitInputs<Props>> {
    switch: {
      type: 'switch';
      value?: boolean;
    };
    iconify: {
      type: 'iconify';
      value?: string;
      format?: string;
      valueOnly?: boolean;
    };
    userSelect: {
      type: 'userSelect';
      value?: string | string[];
      clearable?: boolean;
      multiple?: boolean;
    };
    postSelect: {
      type: 'postSelect';
      value?: string | string[];
      clearable?: boolean;
      multiple?: boolean;
    };
    aiModelSelector: {
      type: 'aiModelSelector';
      value?: string;
      modelType?: string;
      available?: boolean;
      clearable?: boolean;
      delay?: number;
    };
  }
}
