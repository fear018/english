import { describe, expect, it } from 'vitest';
import { pageTitle } from './pageTitle';

describe('pageTitle', () => {
  it('appends the placeholder suffix', () => {
    expect(pageTitle('App')).toBe('App: coming soon');
  });
});
