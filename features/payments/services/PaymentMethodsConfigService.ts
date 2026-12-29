import { keyValueRepository } from '../../../shared/repositories/KeyValueRepository';
import { randomHex as cryptoRandomHex } from '../../../shared/utils/crypto';
import {
  CustomMethodInput,
  CustomPaymentMethod,
  newCustomMethodId,
  validateCustomMethod,
  CustomMethodError,
} from '../domain/customPaymentMethods';
import { migratePaymentMethodsConfig, PAYMENT_METHODS_SCHEMA_VERSION, PaymentMethodsConfig } from '../domain/paymentMethodsMigration';

export const PAYMENT_METHODS_KEY = 'payment_methods';

export class PaymentMethodsError extends Error {
  constructor(public readonly code: CustomMethodError | 'notFound') {
    super(code);
    this.name = 'PaymentMethodsError';
  }
}

/** Owner-defined payment methods, stored versioned under one key. */
export class PaymentMethodsConfigService {
  private config: PaymentMethodsConfig = { schemaVersion: PAYMENT_METHODS_SCHEMA_VERSION, methods: [] };

  constructor(private readonly randomHex: (byteCount: number) => string = cryptoRandomHex) {}

  /** Loads and upgrades the saved config. Persists the upgraded copy when the version changed. */
  async load(): Promise<CustomPaymentMethod[]> {
    const saved = await keyValueRepository.getObject<unknown>(PAYMENT_METHODS_KEY);
    this.config = migratePaymentMethodsConfig(saved);
    const savedVersion = (saved as { schemaVersion?: number } | null)?.schemaVersion;
    if (saved !== null && savedVersion !== PAYMENT_METHODS_SCHEMA_VERSION) {
      await keyValueRepository.setObject(PAYMENT_METHODS_KEY, this.config);
    }
    return [...this.config.methods];
  }

  list(): CustomPaymentMethod[] {
    return [...this.config.methods];
  }

  async add(input: CustomMethodInput): Promise<CustomPaymentMethod> {
    const error = validateCustomMethod(input, this.config.methods);
    if (error) throw new PaymentMethodsError(error);
    const method: CustomPaymentMethod = { ...normalise(input), id: newCustomMethodId(this.randomHex(6)) };
    await this.save({ ...this.config, methods: [...this.config.methods, method] });
    return method;
  }

  async update(id: string, changes: Partial<CustomMethodInput>): Promise<CustomPaymentMethod> {
    const current = this.config.methods.find(m => m.id === id);
    if (!current) throw new PaymentMethodsError('notFound');
    const next = normalise({ ...current, ...changes });
    const error = validateCustomMethod(next, this.config.methods, id);
    if (error) throw new PaymentMethodsError(error);
    const updated: CustomPaymentMethod = { ...next, id };
    await this.save({ ...this.config, methods: this.config.methods.map(m => (m.id === id ? updated : m)) });
    return updated;
  }

  async remove(id: string): Promise<void> {
    await this.save({ ...this.config, methods: this.config.methods.filter(m => m.id !== id) });
  }

  private async save(next: PaymentMethodsConfig): Promise<void> {
    await keyValueRepository.setObject(PAYMENT_METHODS_KEY, next);
    this.config = next;
  }
}

function normalise(input: CustomMethodInput): CustomMethodInput {
  return { ...input, nameEn: input.nameEn.trim(), nameAr: input.nameAr.trim() };
}

export const paymentMethodsConfigService = new PaymentMethodsConfigService();
