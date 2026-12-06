import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import prettier from 'eslint-config-prettier';

export default tseslint.config(
  { ignores: ['**/node_modules/**', '**/dist/**', '**/coverage/**'] },
  js.configs.recommended,
  ...tseslint.configs.strictTypeChecked,
  {
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', destructuredArrayIgnorePattern: '^_' },
      ],
    },
  },
  {
    files: ['packages/engine/src/**/*.ts'],
    rules: {
      // ADR-0001: the engine is pure — no IO, no clock, no randomness, no runtime deps.
      'no-restricted-imports': ['error', { patterns: ['node:*', 'fs', 'path', 'http', 'https'] }],
      'no-restricted-properties': [
        'error',
        { object: 'Date', property: 'now', message: 'Engine must be pure (ADR-0001).' },
        { object: 'Math', property: 'random', message: 'Engine must be pure (ADR-0001).' },
      ],
      'no-restricted-globals': ['error', 'fetch', 'process', 'console'],
    },
  },
  {
    files: ['**/test/**/*.ts'],
    rules: { '@typescript-eslint/no-non-null-assertion': 'off' },
  },
  {
    files: ['**/*.js', '**/*.config.ts'],
    ...tseslint.configs.disableTypeChecked,
  },
  prettier,
);
