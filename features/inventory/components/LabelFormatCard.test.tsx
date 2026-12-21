import React from 'react';
import { renderUi, hasText, pressByText } from '../../../tests/testUtils';
import { lightColors } from '../../../shared/utils/theme';
import { LabelFormatCard } from './LabelFormatCard';
import type { LabelFormat } from '../services/BarcodeLabelService';

jest.mock('../../../shared/contexts/ThemeProvider', () => ({
  useTheme: () => ({ colors: lightColors }),
}));

jest.mock('../../../shared/hooks/useTranslate', () => ({
  useTranslate: () => ({
    t: (key: string) =>
      ({
        'inventory.labels.formatTitle': 'Label Format',
        'inventory.labels.fontSizeLabel': 'Font Size:',
        'inventory.labels.fontSizes.small': 'Small',
        'inventory.labels.fontSizes.medium': 'Medium',
        'inventory.labels.fontSizes.large': 'Large',
        'inventory.labels.includeName': 'Product Name',
        'inventory.labels.includeSku': 'SKU',
        'inventory.labels.includePrice': 'Price',
      })[key] ?? key,
  }),
}));

const format: LabelFormat = {
  width: 50,
  height: 30,
  fontSize: 'medium',
  includePrice: true,
  includeName: true,
  includeSku: false,
};

describe('LabelFormatCard', () => {
  it('renders the title, font sizes and format toggles', async () => {
    const tree = await renderUi(<LabelFormatCard format={format} onFormatChange={jest.fn()} />);
    expect(hasText(tree, 'Label Format')).toBe(true);
    expect(hasText(tree, 'Small')).toBe(true);
    expect(hasText(tree, 'Product Name')).toBe(true);
    expect(hasText(tree, 'SKU')).toBe(true);
    expect(hasText(tree, 'Price')).toBe(true);
  });

  it('fires onFormatChange with a fontSize updater', async () => {
    const onFormatChange = jest.fn();
    const tree = await renderUi(<LabelFormatCard format={format} onFormatChange={onFormatChange} />);
    await pressByText(tree, 'Large');
    const updater = onFormatChange.mock.calls[0][0] as (prev: LabelFormat) => LabelFormat;
    expect(updater(format)).toEqual({ ...format, fontSize: 'large' });
  });

  it('fires onFormatChange with a flag-toggling updater', async () => {
    const onFormatChange = jest.fn();
    const tree = await renderUi(<LabelFormatCard format={format} onFormatChange={onFormatChange} />);
    await pressByText(tree, 'Price');
    const updater = onFormatChange.mock.calls[0][0] as (prev: LabelFormat) => LabelFormat;
    expect(updater(format)).toEqual({ ...format, includePrice: false });
  });
});
