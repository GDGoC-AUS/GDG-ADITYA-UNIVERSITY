import baseConfig from '@gdg/eslint-config';

export default [
  ...baseConfig,
  {
    ignores: ['.next/**', 'node_modules/**', 'dist/**', 'coverage/**']
  }
];
