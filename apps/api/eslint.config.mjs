import { nextJsConfig } from "@repo/eslint-config/next-js";

const eslintConfig = [
  ...nextJsConfig,
  {
    rules: {
      '@typescript-eslint/ban-ts-comment': 'warn',
      '@typescript-eslint/no-empty-object-type': 'warn',
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-unused-vars': [
        'warn',
        {
          vars: 'all',
          args: 'after-used',
          ignoreRestSiblings: false,
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          destructuredArrayIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^(_|ignore)',
        },
      ],
    },
  },
  {
    /**
     * ⚠️ **Generated files are not authored code.**
     *
     * Payload writes `payload-types.ts` and `payload-generated-schema.ts` from the
     * collection config, and `drizzle-kit` writes every file in `src/migrations/`.
     * Linting them produced ~50 of this app's warnings — the top eleven files by
     * warning count were all generated migrations — and not one is actionable,
     * because the next `generate:types` or `payload migrate:create` overwrites
     * whatever anyone "fixed".
     *
     * ESLint 9's flat config does not read `.gitignore`, so the exclusion has to be
     * stated. Kept here rather than in the shared config: these are Payload's
     * paths, not every app's.
     */
    ignores: [
      '.next/',
      'src/migrations/**',
      'src/payload-types.ts',
      'src/payload-generated-schema.ts',
    ],
  },
]

export default eslintConfig
