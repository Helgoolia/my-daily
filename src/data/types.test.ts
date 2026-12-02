import { afterEach, describe, expect, it, vi } from 'vitest';
import { browserLanguage } from './types';

describe('browserLanguage', () => {
  afterEach(() => vi.unstubAllGlobals());
  it.each([
    [['uk-UA', 'en'], 'uk'],
    [['ru-RU'], 'uk'],
    [['en-US', 'uk'], 'uk'],
    [['en-GB'], 'en'],
    [['de-DE', 'en'], 'en'],
  ])('%j → %s', (languages, expected) => {
    vi.stubGlobal('navigator', { languages, language: languages[0] });
    expect(browserLanguage()).toBe(expected);
  });
});
