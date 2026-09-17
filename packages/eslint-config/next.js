module.exports = {
  extends: ['./index.js', 'next/core-web-vitals'],
  rules: {
    '@typescript-eslint/no-explicit-any': 'error',
    'react/react-in-jsx-scope': 'off'
  }
};
