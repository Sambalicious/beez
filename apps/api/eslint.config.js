import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['dist/**', 'node_modules/**', 'test/fixtures/**', 'coverage/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.ts'],
    languageOptions: { globals: { ...globals.node } },
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
    },
  },
  {
    files: ['src/domain/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['node:*', 'hono', '@hono/*', 'zod', '../*', '../../*'],
              message: 'API domain must stay pure: only @beez/contracts and local domain modules.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/parsers/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                'hono',
                '@hono/*',
                'node:fs',
                'node:fs/*',
                '**/engine/**',
                '**/server*',
                '**/db*',
                '**/store*',
                '**/context*',
                '**/ai/**',
                '**/workspaces*',
                '**/fs-utils*',
                '**/lock*',
              ],
              message: 'parsers are pure transformations: no HTTP, storage, AI, or application-service imports.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/engine/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['hono', '@hono/*', '**/server*'],
              message: 'engine services are application use cases and must not depend on HTTP transport.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/ai/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/engine/**', '**/server*', '**/db*', '**/store*', '**/context*', '**/workspaces*'],
              message: 'AI adapters must not depend on HTTP routes, storage, or application services.',
            },
          ],
        },
      ],
    },
  },
);
