/**
 * Settings and the POS stay in step: a change made under Settings → Payment methods
 * shows up in the checkout the next time it opens, and survives a restart.
 */
import React from 'react';
import { Alert, Switch, Text } from 'react-native';
import { renderUi, hasText, pressByText, act } from '../../../tests/testUtils';
import { SplitTenderStep } from '../../checkout/components/SplitTenderStep';
import { PaymentMethodsSection } from '../../settings/components/PaymentMethodsSection';
import { usePaymentMethods } from '../hooks/usePaymentMethods';
import { methodsForCheckout } from '../domain/customPaymentMethods';
import { PAYMENT_METHODS_KEY, PaymentMethodsConfigService, paymentMethodsConfigService } from './PaymentMethodsConfigService';

const store = new Map<string, unknown>();
jest.mock('../../../shared/repositories/KeyValueRepository', () => ({
  keyValueRepository: {
    getObject: jest.fn(async (key: string) => (store.has(key) ? store.get(key) : null)),
    setObject: jest.fn(async (key: string, value: unknown) => {
      store.set(key, value);
    }),
  },
}));
jest.mock('../../../shared/hooks/useTranslate', () => ({
  useTranslate: () => ({ t: (k: string) => k, i18n: { language: 'en' } }),
}));
jest.mock('../../platform-clients/hooks/useCurrency', () => ({ useCurrency: () => ({ code: 'EGP', symbol: 'E£' }) }));

/** The checkout side: reloads the saved methods each time it opens, as CheckoutModal does. */
function CheckoutSide({ open }: { open: boolean }) {
  const { methods, reload } = usePaymentMethods();
  React.useEffect(() => {
    if (open) reload();
  }, [open, reload]);
  return (
    <SplitTenderStep
      visible
      orderTotal={100}
      paymentLines={[]}
      splitAmountStr=""
      onSplitAmountChange={jest.fn()}
      splitMethod="cash"
      onSplitMethodChange={jest.fn()}
      paymentMode="cash_only"
      loyaltyPoints={0}
      storeCreditDollars={0}
      error={null}
      isProcessing={false}
      customMethods={methodsForCheckout(methods)}
      onCompleteSplit={jest.fn()}
      onBack={jest.fn()}
      onCancel={jest.fn()}
    />
  );
}

/** Settings and checkout side by side, the way the app shows them. */
function Both({ open }: { open: boolean }) {
  return (
    <>
      <CheckoutSide open={open} />
      <PaymentMethodsSection />
    </>
  );
}

type Tree = Awaited<ReturnType<typeof renderUi>>;

const field = (tree: Tree, label: string) =>
  tree.root.findAll(
    (n: { props: Record<string, unknown> }) => n.props.accessibilityLabel === label && typeof n.props.onChangeText === 'function'
  )[0];

/** Switches in the settings cards: for the first saved method, 0 = enabled, 1 = show at checkout. */
const cardSwitch = (tree: Tree, index: number) => tree.root.findAll(n => (n.type as unknown) === Switch)[index];

/** Shows the checkout the way opening it does, then returns the names it offers. */
async function openCheckout(tree: Tree) {
  await act(async () => {
    tree.rerender(<Both open={false} />);
  });
  await act(async () => {
    tree.rerender(<Both open />);
  });
}

describe('payment methods stay in sync with the POS', () => {
  let tree: Tree;

  beforeEach(async () => {
    store.clear();
    jest.clearAllMocks();
    await paymentMethodsConfigService.load();
    jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => {
      const destructive = buttons?.find(b => b.style === 'destructive');
      destructive?.onPress?.();
    });
    tree = await renderUi(<Both open={false} />);
  });

  afterEach(() => jest.restoreAllMocks());

  // Checkout buttons show the name as their whole text. Settings cards and the form do not.
  const ui = () => ({
    checkoutOffers: (name: string) => tree.root.findAll(n => (n.type as unknown) === Text && n.props.children === name).length > 0,
  });

  async function addInstaPay(name = 'InstaPay') {
    await act(async () => {
      field(tree, 'paymentMethods.fields.nameEn').props.onChangeText(name);
      field(tree, 'paymentMethods.fields.nameAr').props.onChangeText('انستاباي');
    });
    await pressByText(tree, 'paymentMethods.form.add');
  }

  it('shows a newly added method in the checkout when it next opens', async () => {
    await openCheckout(tree);
    expect(ui().checkoutOffers('InstaPay')).toBe(false);

    await addInstaPay();
    await openCheckout(tree);
    expect(ui().checkoutOffers('InstaPay')).toBe(true);
  });

  it('shows an edited name in the checkout', async () => {
    await addInstaPay();
    await pressByText(tree, 'paymentMethods.edit');
    await act(async () => {
      field(tree, 'paymentMethods.fields.nameEn').props.onChangeText('InstaPay Business');
    });
    await pressByText(tree, 'common.save');

    await openCheckout(tree);
    expect(ui().checkoutOffers('InstaPay Business')).toBe(true);
    expect(ui().checkoutOffers('InstaPay')).toBe(false);
  });

  it('hides a method when it is switched off, and shows it again when switched on', async () => {
    await addInstaPay();
    await openCheckout(tree);
    expect(ui().checkoutOffers('InstaPay')).toBe(true);

    await act(async () => cardSwitch(tree, 0).props.onValueChange(false));
    await openCheckout(tree);
    expect(ui().checkoutOffers('InstaPay')).toBe(false);

    await act(async () => cardSwitch(tree, 0).props.onValueChange(true));
    await openCheckout(tree);
    expect(ui().checkoutOffers('InstaPay')).toBe(true);
  });

  it('hides a method when "show at checkout" is switched off, while keeping it enabled in settings', async () => {
    await addInstaPay();
    await act(async () => cardSwitch(tree, 1).props.onValueChange(false));
    await openCheckout(tree);
    expect(ui().checkoutOffers('InstaPay')).toBe(false);
    expect(paymentMethodsConfigService.list()[0]).toMatchObject({ enabled: true, showAtCheckout: false });
  });

  it('removes a deleted method from the checkout', async () => {
    await addInstaPay();
    await openCheckout(tree);
    expect(ui().checkoutOffers('InstaPay')).toBe(true);

    await pressByText(tree, 'paymentMethods.delete.action');
    await openCheckout(tree);
    expect(ui().checkoutOffers('InstaPay')).toBe(false);
    expect(paymentMethodsConfigService.list()).toEqual([]);
  });

  it('keeps the changes after a restart, reading the same saved config', async () => {
    await addInstaPay();
    await act(async () => cardSwitch(tree, 1).props.onValueChange(false));

    const restarted = new PaymentMethodsConfigService();
    const loaded = await restarted.load();
    expect(loaded).toEqual([expect.objectContaining({ nameEn: 'InstaPay', showAtCheckout: false })]);
    expect(store.get(PAYMENT_METHODS_KEY)).toMatchObject({ schemaVersion: 1 });
  });

  it('a method pulled from the checkout is not offered even if it is still in the list', () => {
    const list = [
      { id: 'a', nameEn: 'A', nameAr: 'أ', requiresReference: false, requiresPhoto: false, enabled: true, showAtCheckout: true },
      { id: 'b', nameEn: 'B', nameAr: 'ب', requiresReference: false, requiresPhoto: false, enabled: false, showAtCheckout: true },
    ];
    expect(methodsForCheckout(list).map(m => m.id)).toEqual(['a']);
  });

  it('shows the checkout copy as text, not only as a button', async () => {
    await addInstaPay();
    await openCheckout(tree);
    expect(hasText(tree, 'InstaPay')).toBe(true);
  });
});
