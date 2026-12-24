/**
 * Swap a cart line's size/colour: the line keeps its id and quantity, and a
 * second line for the target variant merges instead of duplicating.
 */
import type { SQLiteDatabase } from 'expo-sqlite';

jest.mock('expo-sqlite', () => {
  const { openDb } = require('../../../tests/helpers/nodeSqliteAdapter');
  const real = openDb();
  return {
    openDatabaseAsync: jest.fn(async () => real),
    openDatabaseSync: jest.fn(() => real),
  };
});

jest.mock('../../customers/services/customer/LocalCustomerService', () => ({
  localCustomerService: { upsert: jest.fn().mockResolvedValue('mock-id') },
}));

jest.mock('../../discounts/services/DiscountServiceFactory', () => ({
  DiscountServiceFactory: { getInstance: jest.fn() },
}));

import { db } from '../../../shared/utils/db';
import { initializeSchema } from '../../../shared/utils/dbSchema';
import { BasketService } from './BasketService';
import { BasketRepository } from '../repositories/BasketRepository';
import type { LoggerInterface } from '../../../shared/services/logger/LoggerInterface';

const realDb = db as unknown as SQLiteDatabase;
const logger = {
  debug: jest.fn(),
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
  setLevel: jest.fn(),
  getLevel: jest.fn(),
  createChild: jest.fn(),
} as unknown as LoggerInterface;

const redM = {
  productId: 'tee',
  variantId: 'tee-m-red',
  name: 'Tee',
  price: 25,
  optionSummary: 'Size: M / Color: Red',
  properties: { size: 'M', color: 'Red' },
};
const redL = {
  productId: 'tee',
  variantId: 'tee-l-red',
  sku: 'TEE-L-RED',
  name: 'Tee',
  price: 27,
  optionSummary: 'Size: L / Color: Red',
  properties: { size: 'L', color: 'Red' },
};

describe('BasketService.swapItemVariant', () => {
  let service: BasketService;

  beforeEach(async () => {
    await initializeSchema(realDb);
    await realDb.runAsync('DELETE FROM baskets');
    service = new BasketService(new BasketRepository(), logger);
  });

  it('changes size on the line, keeping its id and quantity', async () => {
    const seeded = await service.restoreItems([{ ...redM, quantity: 2 }]);
    const lineId = seeded.items[0].id;

    const basket = await service.swapItemVariant(lineId, {
      variantId: 'tee-l-red',
      sku: 'TEE-L-RED',
      price: 27,
      optionSummary: 'Size: L / Color: Red',
      properties: { size: 'L', color: 'Red' },
    });

    expect(basket.items).toHaveLength(1);
    expect(basket.items[0]).toMatchObject({
      id: lineId,
      variantId: 'tee-l-red',
      sku: 'TEE-L-RED',
      price: 27,
      quantity: 2,
      properties: { size: 'L', color: 'Red' },
    });

    const stored = await service.getBasket();
    expect(stored.items[0]).toMatchObject({ id: lineId, variantId: 'tee-l-red', quantity: 2 });
  });

  it('merges into the existing line for the target variant and sums quantities', async () => {
    const seeded = await service.restoreItems([
      { ...redM, quantity: 1 },
      { ...redL, quantity: 3 },
    ]);
    const mLine = seeded.items.find(i => i.variantId === 'tee-m-red')!;

    const basket = await service.swapItemVariant(mLine.id, {
      variantId: 'tee-l-red',
      sku: 'TEE-L-RED',
      price: 27,
      optionSummary: 'Size: L / Color: Red',
      properties: { size: 'L', color: 'Red' },
    });

    expect(basket.items).toHaveLength(1);
    expect(basket.items[0]).toMatchObject({ variantId: 'tee-l-red', quantity: 4 });
  });

  it('leaves the basket unchanged when the target is the current variant', async () => {
    const seeded = await service.restoreItems([{ ...redM, quantity: 2 }]);
    const before = seeded.items[0];

    const basket = await service.swapItemVariant(before.id, {
      variantId: 'tee-m-red',
      price: 25,
      optionSummary: 'Size: M / Color: Red',
      properties: { size: 'M', color: 'Red' },
    });

    expect(basket.items).toHaveLength(1);
    expect(basket.items[0]).toMatchObject({ id: before.id, variantId: 'tee-m-red', quantity: 2 });
  });

  it('rejects an unknown line', async () => {
    await service.restoreItems([{ ...redM, quantity: 1 }]);

    await expect(service.swapItemVariant('no-such-line', { variantId: 'tee-l-red', price: 27 })).rejects.toThrow('Cart line not found');
  });
});
