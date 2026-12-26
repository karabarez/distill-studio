import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FlatCompat } from '@eslint/eslintrc';

const compat = new FlatCompat({ baseDirectory: dirname(fileURLToPath(import.meta.url)) });

const config = [
  { ignores: ['.next/', 'out/', 'coverage/', 'playwright-report/', 'test-results/', 'marketing/', 'next-env.d.ts'] },
  ...compat.extends('next/core-web-vitals', 'next/typescript'),
  // This rule is for the old Pages Router. The root layout already covers every page.
  { rules: { '@next/next/no-page-custom-font': 'off' } },
];

export default config;
