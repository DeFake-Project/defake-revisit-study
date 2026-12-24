import { MantineProvider } from '@mantine/core';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, test } from 'vitest';
import { ResponseFlagCell, ResponseFlagHeader } from '../ResponseFlagCell';
import type { ResponseFlagLevel } from '../responseFlags';

const markup = (level: ResponseFlagLevel, reasons: string[] = []) => renderToStaticMarkup(
  <MantineProvider><ResponseFlagCell flags={{ level, reasons }} /></MantineProvider>,
);

describe('ResponseFlagCell', () => {
  test('labels the icon with the level and every reason', () => {
    expect(markup('High', ['Pasted 212 characters into item 9', 'Wrong answer on listing check']))
      .toContain('aria-label="High. Pasted 212 characters into item 9. Wrong answer on listing check."');
    expect(markup('None')).toContain('aria-label="None."');
  });

  test('shows a different icon or color for each level, with no text', () => {
    const all = (['High', 'Medium', 'Low', 'None'] as const).map((level) => markup(level));
    expect(new Set(all.map((html) => html.replace(/aria-label="[^"]*"/, ''))).size).toBe(4);
    expect(all[0]).toContain('flag-filled');
    all.forEach((html) => {
      expect(html.match(/<svg/g)).toHaveLength(1);
      expect(html.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]*>/g, '')).toBe('');
    });
  });

  test('says in the header that flags are for review only', () => {
    expect(renderToStaticMarkup(<MantineProvider><ResponseFlagHeader /></MantineProvider>))
      .toContain('For review only. Not a reason to exclude.');
  });
});
