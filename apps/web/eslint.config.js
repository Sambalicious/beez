import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const DOMAIN_BANS = [
  'react',
  'react-dom',
  'react-router-dom',
  '@tanstack/*',
  '@ui-sdk/*',
  'lucide-react',
  'cn',
  'class-variance-authority',
  '**/shared/ui/**',
  '**/shared/copy/**',
  '**/shared/api/**',
  '**/shared/hooks/**',
  '**/api/**',
  '**/hooks/**',
  '**/ui/**',
];

export default tseslint.config(
  { ignores: ['dist/**', 'node_modules/**', 'coverage/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: { globals: { ...globals.browser } },
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
    },
  },
  {
    files: ['src/features/*/domain/**/*.ts', 'src/shared/domain/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: DOMAIN_BANS,
              message: 'domain must stay pure: import only @beez/contracts and domain modules.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/features/*/api/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['react', 'react-dom', '@tanstack/*', '@ui-sdk/*', '**/hooks/**', '**/ui/**', '**/shared/ui/**'],
              message: 'api modules are transport adapters only; application logic belongs in hooks.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/features/*/hooks/**/*.{ts,tsx}', 'src/shared/hooks/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['react-dom', '@ui-sdk/*', 'lucide-react', 'cn', '**/ui/**', '**/shared/ui/**'],
              message: 'hooks are the application layer and must not depend on UI components.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/features/*/ui/**/*.{ts,tsx}', 'src/app/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/shared/api/**', '**/api/**'],
              message: 'UI must reach transport through hooks or shared application error helpers, never API adapters directly.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/shared/ui/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/features/**', '**/shared/api/**'],
              message: 'shared UI primitives must not depend on feature slices or transport adapters.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/shared/hooks/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/features/**', '**/shared/ui/**', '**/shared/api/**'],
              message: 'shared hooks must not depend on features, UI components, or transport adapters.',
            },
          ],
        },
      ],
    },
  },
);
