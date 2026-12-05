// @ts-check
const eslint = require('@eslint/js');
const tseslint = require('typescript-eslint');
const angular = require('angular-eslint');

module.exports = tseslint.config(
  {
    ignores: ['dist', '.angular', 'node_modules', 'playwright-report', 'test-results', '.superpowers', '.videos'],
  },
  {
    files: ['**/*.ts'],
    extends: [eslint.configs.recommended, ...tseslint.configs.recommended, ...angular.configs.tsRecommended],
    processor: angular.processInlineTemplates,
  },
  {
    files: ['**/*.html'],
    // The GitHub Pages site is plain HTML, not an Angular template.
    ignores: ['docs/**'],
    extends: [...angular.configs.templateRecommended],
    rules: {},
  },
);
