import baseConfig from '@gdg/eslint-config';

export default [
  ...baseConfig,
  {
    ignores: ['.next/**', 'node_modules/**', 'dist/**', 'coverage/**'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'off'
    }
  }
];
