import { describe, expect, test } from 'vitest';
import { usesDevData } from '../data-prefix.mjs';

describe('usesDevData', () => {
  test.each([
    ['a Cloudflare branch preview', { WORKERS_CI_BRANCH: 'claude/some-branch' }, true],
    ['the live site', { WORKERS_CI_BRANCH: 'main' }, false],
    ['a build outside Cloudflare', {}, false],
    ['a build that asks for dev data', { VITE_USE_DEV_DATA: 'true' }, true],
    ['a branch that asks for production data', { WORKERS_CI_BRANCH: 'other', VITE_USE_DEV_DATA: 'false' }, false],
  ])('%s', (_, env, expected) => {
    expect(usesDevData(env)).toBe(expected);
  });
});
