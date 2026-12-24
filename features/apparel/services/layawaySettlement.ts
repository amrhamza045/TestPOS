/**
 * Settles a fully paid layaway as a normal sale: the items become an order,
 * the recorded deposits and balance payments become its tender, and the usual
 * stock deduction runs. The live basket is left alone (preserveBasket).
 */
import { getServiceContainer } from '../../basket/services/BasketServiceFactory';
import type { PaymentLine, PaymentMethod } from '../../orders-sync/services/order/order';
import type { BasketItem } from '../../basket/services/basket';
import type { Layaway } from './LayawayService';
import { salespersonService, SalespersonService } from './SalespersonService';

export async function settleLayawayAsSale(
  layaway: Layaway,
  cashier?: { id?: string; name?: string },
  people: Pick<SalespersonService, 'list'> = salespersonService
): Promise<string> {
  const { checkoutService } = await getServiceContainer();
  const person = layaway.salespersonId ? (await people.list()).find(p => p.id === layaway.salespersonId) : undefined;
  const order = await checkoutService.createOrderFromItems(layaway.items as BasketItem[], cashier?.id, cashier?.name, {
    id: person?.id,
    name: person?.name,
  });

  const payments: PaymentLine[] = layaway.payments.map(p => ({
    id: p.id,
    method: p.method as PaymentMethod,
    amount: p.amount,
    processedAt: p.createdAt.getTime(),
  }));
  const primary = payments[0]?.method ?? ('other' as PaymentMethod);
  await checkoutService.completePayment(order.id, primary, undefined, payments, { preserveBasket: true });
  return order.id;
}
