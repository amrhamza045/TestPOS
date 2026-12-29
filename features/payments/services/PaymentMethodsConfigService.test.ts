const store = new Map<string, unknown>();
jest.mock('../../../shared/repositories/KeyValueRepository', () => ({
  keyValueRepository: {
    getObject: jest.fn(async (key: string) => (store.has(key) ? store.get(key) : null)),
    setObject: jest.fn(async (key: string, value: unknown) => {
      store.set(key, value);
    }),
  },
}));

import { keyValueRepository } from '../../../shared/repositories/KeyValueRepository';
import { PaymentMethodsConfigService, PAYMENT_METHODS_KEY, PaymentMethodsError } from './PaymentMethodsConfigService';
import type { CustomMethodInput } from '../domain/customPaymentMethods';

const input: CustomMethodInput = {
  nameEn: 'InstaPay',
  nameAr: 'انستاباي',
  requiresReference: true,
  requiresPhoto: true,
  enabled: true,
  showAtCheckout: true,
};

describe('PaymentMethodsConfigService', () => {
  beforeEach(() => {
    store.clear();
    jest.clearAllMocks();
  });

  it('adds a method with a generated id and saves it under the versioned key', async () => {
    const service = new PaymentMethodsConfigService(() => 'abcdef123456');
    await service.load();
    const added = await service.add({ ...input, nameEn: '  InstaPay  ' });
    expect(added.id).toBe('pm_abcdef123456');
    expect(added.nameEn).toBe('InstaPay');
    expect(store.get(PAYMENT_METHODS_KEY)).toEqual({ schemaVersion: 1, methods: [added] });
  });

  it('refuses to add a method with a duplicate name', async () => {
    const service = new PaymentMethodsConfigService(() => '111111111111');
    await service.load();
    await service.add(input);
    await expect(service.add(input)).rejects.toMatchObject({ code: 'duplicateName' });
    expect(service.list()).toHaveLength(1);
  });

  it('updates a method and keeps its id', async () => {
    const service = new PaymentMethodsConfigService(() => '111111111111');
    await service.load();
    const added = await service.add(input);
    const updated = await service.update(added.id, { showAtCheckout: false });
    expect(updated.id).toBe(added.id);
    expect(updated.showAtCheckout).toBe(false);
    expect(store.get(PAYMENT_METHODS_KEY)).toMatchObject({ methods: [{ id: added.id, showAtCheckout: false }] });
  });

  it('throws notFound when updating an unknown method', async () => {
    const service = new PaymentMethodsConfigService();
    await service.load();
    await expect(service.update('missing', { enabled: false })).rejects.toBeInstanceOf(PaymentMethodsError);
    await expect(service.update('missing', { enabled: false })).rejects.toMatchObject({ code: 'notFound' });
  });

  it('removes a method', async () => {
    const service = new PaymentMethodsConfigService(() => '111111111111');
    await service.load();
    const added = await service.add(input);
    await service.remove(added.id);
    expect(service.list()).toEqual([]);
  });

  it('upgrades a v0 bare array on load and saves the v1 copy', async () => {
    store.set(PAYMENT_METHODS_KEY, [
      { id: 'pm_old', nameEn: 'Old', nameAr: 'قديم', requiresReference: false, requiresPhoto: false, enabled: true, showAtCheckout: true },
    ]);
    const service = new PaymentMethodsConfigService();
    const loaded = await service.load();
    expect(loaded.map(m => m.id)).toEqual(['pm_old']);
    expect(keyValueRepository.setObject).toHaveBeenCalledWith(PAYMENT_METHODS_KEY, expect.objectContaining({ schemaVersion: 1 }));
  });

  it('does not write back when nothing is saved yet', async () => {
    const service = new PaymentMethodsConfigService();
    await service.load();
    expect(keyValueRepository.setObject).not.toHaveBeenCalled();
  });
});
