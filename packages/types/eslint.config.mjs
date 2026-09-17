import baseConfig from '@gdg/eslint-config';

export default [
  ...baseConfig,
  {
    ignores: ['dist/**', 'node_modules/**']
  }
];
