// lint só de bug: estilo é do prettier. Tudo é erro (no CI, aviso ninguém lê)
import js from '@eslint/js';
import globals from 'globals';
import nounsanitized from 'eslint-plugin-no-unsanitized';

// o que monta html já escapado: chamada a eles dentro de `...` não conta como texto cru
const escapa = { escape: { methods: ['esc', 'nomeHtml', 'valorHtml', 'comSifrao', 'autorHtml', 'reais'] } };

export default [
  {
    ignores: [
      'widget/**',
      '**/node_modules/**',
      'specs/.gerado/**',
      'specs/.resultados/**',
      'specs/.cobertura/**',
      'playwright-report/**',
      '.lighthouseci/**',
      'docs/**',
    ],
  },
  // diretiva de desligar que não desliga nada vira erro: o comentário de justificativa não fica órfão
  { linterOptions: { reportUnusedDisableDirectives: 'error' } },
  js.configs.recommended,
  {
    rules: {
      'no-unused-vars': ['error', { args: 'after-used', caughtErrors: 'none', ignoreRestSiblings: true }],
      'no-empty': ['error', { allowEmptyCatch: true }],
      'no-empty-pattern': ['error', { allowObjectPatternsAsParameters: true }], // fixture do playwright: async ({}, use)
      eqeqeq: ['error', 'smart'],
      'prefer-const': ['error', { destructuring: 'all' }],
      'no-var': 'error',
      'no-implicit-globals': 'error',
      'no-self-compare': 'error',
      'no-template-curly-in-string': 'error',
      'no-unmodified-loop-condition': 'error',
      'no-unreachable-loop': 'error',
      'no-constructor-return': 'error',
      'array-callback-return': 'error',
      'no-throw-literal': 'error',
      'prefer-promise-reject-errors': 'error',
      radix: 'error',
      // deixadas de fora de propósito, só dão ruído aqui: no-shadow, no-await-in-loop (os loops em série são de propósito),
      // require-atomic-updates (as travas saving = true; await …), no-promise-executor-return, no-loop-func
    },
  },
  // o site: script comum (sem módulo), navegador. innerHTML novo quebra o lint até alguém escrever por que é seguro
  {
    files: ['app.js', 'en.js', 'qr.js', 'vai.js', 'admin/**/*.js', 'mesa/**/*.js'],
    languageOptions: { sourceType: 'script', globals: { ...globals.browser } },
    plugins: { 'no-unsanitized': nounsanitized },
    rules: { 'no-unsanitized/property': ['error', escapa], 'no-unsanitized/method': ['error', escapa] },
  },
  // o qr.js define, o app e a plaquinha usam (o index.html e o mesa/ carregam o qr.js antes)
  { files: ['app.js', 'mesa/**/*.js'], languageOptions: { globals: { qrSvg: 'readonly', qrMatriz: 'readonly' } } },
  // o service worker tem o escopo global só dele: função solta ali não vaza pra ninguém
  {
    files: ['sw.js'],
    languageOptions: { sourceType: 'script', globals: { ...globals.serviceworker } },
    rules: { 'no-implicit-globals': 'off' },
  },
  // a API: Worker da Cloudflare, módulo ES
  { files: ['servidor/src/**/*.js'], languageOptions: { sourceType: 'module', globals: { ...globals.worker } } },
  // ferramenta e testes em node; o page.evaluate(() => …) roda no navegador, daí os dois
  {
    files: ['**/*.cjs'],
    languageOptions: { sourceType: 'commonjs', globals: { ...globals.node, ...globals.browser } },
  },
  { files: ['**/*.mjs'], languageOptions: { sourceType: 'module', globals: { ...globals.node } } },
];
