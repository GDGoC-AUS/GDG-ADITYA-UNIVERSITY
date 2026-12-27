import baseConfig from '@gdg/eslint-config';
import nextPlugin from '@next/eslint-plugin-next';

export default [
  {
    ignores: ['.next/**', 'node_modules/**', 'dist/**', 'coverage/**', 'src/components/liquid-glass/**']
  },
  ...baseConfig,
  {
    plugins: { '@next/next': nextPlugin },
    rules: nextPlugin.configs.recommended.rules
  },
  {
    rules: {
      '@typescript-eslint/no-explicit-any': 'off'
    }
  }
];
