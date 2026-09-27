import baseConfig from '@gdg/eslint-config';
import nextPlugin from '@next/eslint-plugin-next';

export default [
  ...baseConfig,
  {
    plugins: { '@next/next': nextPlugin },
    rules: nextPlugin.configs.recommended.rules
  },
  {
    ignores: ['.next/**', 'node_modules/**', 'dist/**', 'coverage/**'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'off'
    }
  }
];
