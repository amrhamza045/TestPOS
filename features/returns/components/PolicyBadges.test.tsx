import React from 'react';
import { renderUi, hasText } from '../../../tests/testUtils';
import { PolicyBadges } from './PolicyBadges';

jest.mock('../../../shared/hooks/useTranslate', () => {
  const en = jest.requireActual('../../../shared/locales/en/common.json');
  const lookup = (key: string): string =>
    (key.split('.').reduce<unknown>((node, part) => (node as Record<string, unknown>)?.[part], en) as string) ?? key;
  return { useTranslate: () => ({ t: lookup }) };
});

describe('PolicyBadges', () => {
  it('renders nothing for a returnable line', async () => {
    const tree = await renderUi(<PolicyBadges blocks={[]} />);
    expect(tree.toJSON()).toBeNull();
  });

  it('shows a badge for a final-sale line', async () => {
    const tree = await renderUi(<PolicyBadges blocks={['final_sale']} />);
    expect(hasText(tree, 'Final sale')).toBe(true);
    expect(hasText(tree, 'Return window expired')).toBe(false);
  });

  it('shows both badges when a line is final sale and out of window', async () => {
    const tree = await renderUi(<PolicyBadges blocks={['final_sale', 'window_expired']} />);
    expect(hasText(tree, 'Final sale')).toBe(true);
    expect(hasText(tree, 'Return window expired')).toBe(true);
  });
});
