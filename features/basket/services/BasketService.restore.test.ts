/**
 * Resume a held sale: lines go into an empty basket only, and the held copy
 * is not lost when the basket refuses.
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

describe('BasketService.restoreItems', () => {
  let service: BasketService;

  beforeEach(async () => {
    await initializeSchema(realDb);
    await realDb.runAsync('DELETE FROM baskets');
    service = new BasketService(new BasketRepository(), logger);
  });

  it('puts held lines, with their size and colour, into an empty basket', async () => {
    const basket = await service.restoreItems([
      {
        productId: 'tee',
        variantId: 'tee-m-red',
        name: 'Tee',
        price: 25,
        quantity: 2,
        optionSummary: 'Size: M / Color: Red',
        properties: { size: 'M', color: 'Red' },
      },
    ]);

    expect(basket.items).toHaveLength(1);
    expect(basket.items[0]).toMatchObject({ variantId: 'tee-m-red', quantity: 2, properties: { size: 'M', color: 'Red' } });
    expect(basket.items[0].id).toBeTruthy();
  });

  it('refuses to merge into a sale that already has items', async () => {
    await service.addItem({ productId: 'p-1', name: 'Widget', price: 10, quantity: 1 });
    await expect(service.restoreItems([{ productId: 'tee', name: 'Tee', price: 25, quantity: 1 }])).rejects.toThrow('Hold or clear');

    const after = await service.getBasket();
    expect(after.items.map(i => i.productId)).toEqual(['p-1']);
  });

  it('refuses an empty held sale', async () => {
    await expect(service.restoreItems([])).rejects.toThrow('no items');
  });
});
