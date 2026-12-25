import config from './packages/eslint-config/index.js';

export default [{ ignores: ['.agents/**', '.agent/**'] }, ...config];
