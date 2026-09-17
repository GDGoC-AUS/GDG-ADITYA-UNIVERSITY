import nestConfig from '@gdg/eslint-config/nest';

export default [
  ...nestConfig,
  {
    ignores: ['dist/**', 'node_modules/**', 'coverage/**']
  }
];
