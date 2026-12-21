import React from 'react';
import { renderUi, hasText, pressByText } from '../../../tests/testUtils';
import { TransferOrderCreateView } from './TransferOrderCreateView';

jest.mock('../../../shared/contexts/ThemeProvider', () => ({
  useTheme: () => ({ colors: require('../../../shared/utils/theme').lightColors }),
}));

jest.mock('../../../shared/hooks/useTranslate', () => ({
  useTranslate: () => ({ t: (key: string) => key }),
}));

const baseProps = {
  selectedProducts: [{ productId: 'p1', productName: 'Iced Latte', quantity: '2' }],
  fromLocation: '',
  toLocation: '',
  notes: '',
  isProcessing: false,
  onBack: jest.fn(),
  onFromLocationChange: jest.fn(),
  onToLocationChange: jest.fn(),
  onNotesChange: jest.fn(),
  onOpenProductPicker: jest.fn(),
  onRemoveProduct: jest.fn(),
  onQuantityChange: jest.fn(),
  onCreate: jest.fn(),
};

describe('TransferOrderCreateView', () => {
  it('renders location fields and the selected product row', async () => {
    const tree = await renderUi(<TransferOrderCreateView {...baseProps} />);
    expect(hasText(tree, 'purchases.transfers.newTitle')).toBe(true);
    expect(hasText(tree, 'purchases.transfers.fromLabel')).toBe(true);
    expect(hasText(tree, 'Iced Latte')).toBe(true);
  });

  it('fires onCreate and onOpenProductPicker', async () => {
    const onCreate = jest.fn();
    const onOpenProductPicker = jest.fn();
    const tree = await renderUi(<TransferOrderCreateView {...baseProps} onCreate={onCreate} onOpenProductPicker={onOpenProductPicker} />);
    await pressByText(tree, 'purchases.transfers.createAction');
    expect(onCreate).toHaveBeenCalledTimes(1);
    await pressByText(tree, 'purchases.form.addItem');
    expect(onOpenProductPicker).toHaveBeenCalledTimes(1);
  });

  it('fires onQuantityChange with the row index', async () => {
    const onQuantityChange = jest.fn();
    const tree = await renderUi(<TransferOrderCreateView {...baseProps} onQuantityChange={onQuantityChange} />);
    const qtyInput = tree.root.findAll(n => n.type === 'TextInput' && n.props.value === '2')[0];
    qtyInput.props.onChangeText('7');
    expect(onQuantityChange).toHaveBeenCalledWith(0, '7');
  });
});
