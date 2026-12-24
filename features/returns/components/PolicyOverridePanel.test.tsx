import React from 'react';
import { act } from '@testing-library/react-native';
import { renderUi, hasText, findPressableByText, pressByText } from '../../../tests/testUtils';
import { PolicyOverridePanel } from './PolicyOverridePanel';

jest.mock('../../../shared/hooks/useTranslate', () => {
  const en = jest.requireActual('../../../shared/locales/en/common.json');
  const lookup = (key: string): string =>
    (key.split('.').reduce<unknown>((node, part) => (node as Record<string, unknown>)?.[part], en) as string) ?? key;
  return { useTranslate: () => ({ t: lookup }) };
});

describe('PolicyOverridePanel', () => {
  it('lists the blocked lines and asks for a reason', async () => {
    const tree = await renderUi(
      <PolicyOverridePanel blockedLabels={['Sale coat: Final sale']} onConfirm={jest.fn()} onCancel={jest.fn()} />
    );
    expect(hasText(tree, 'Return policy override')).toBe(true);
    expect(hasText(tree, '• Sale coat: Final sale')).toBe(true);
    expect(hasText(tree, 'Reason for override')).toBe(true);
  });

  it('keeps Override disabled until a reason is typed', async () => {
    const tree = await renderUi(<PolicyOverridePanel blockedLabels={['x']} onConfirm={jest.fn()} onCancel={jest.fn()} />);
    expect(findPressableByText(tree, 'Override and return')?.props.disabled).toBe(true);
  });

  it('confirms with the trimmed reason', async () => {
    const onConfirm = jest.fn();
    const tree = await renderUi(<PolicyOverridePanel blockedLabels={['x']} onConfirm={onConfirm} onCancel={jest.fn()} />);
    const input = tree.container.queryAll(
      n => n.props.accessibilityLabel === 'Reason for override' && typeof n.props.onChangeText === 'function'
    )[0];
    await act(async () => input.props.onChangeText('  Faulty on arrival  '));
    expect(findPressableByText(tree, 'Override and return')?.props.disabled).toBe(false);
    await pressByText(tree, 'Override and return');
    expect(onConfirm).toHaveBeenCalledWith('Faulty on arrival');
  });

  it('cancel calls onCancel without confirming', async () => {
    const onConfirm = jest.fn();
    const onCancel = jest.fn();
    const tree = await renderUi(<PolicyOverridePanel blockedLabels={['x']} onConfirm={onConfirm} onCancel={onCancel} />);
    await pressByText(tree, 'Cancel');
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
  });
});
