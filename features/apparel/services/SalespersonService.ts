import { keyValueRepository } from '../../../shared/repositories/KeyValueRepository';
import { generateUUID } from '../../../shared/utils/uuid';
import type { Salesperson } from './apparelTypes';

const SALESPEOPLE_KEY = 'apparel.salespeople';
const ACTIVE_SALESPERSON_KEY = 'apparel.activeSalesperson';

/**
 * Salespeople are staff who sell. They are separate from the cashier, who is the
 * logged-in user taking payment. A sale carries one salesperson and a line may
 * override it.
 */
export class SalespersonService {
  async list(): Promise<Salesperson[]> {
    return (await keyValueRepository.getObject<Salesperson[]>(SALESPEOPLE_KEY)) ?? [];
  }

  async add(name: string): Promise<Salesperson> {
    const trimmed = name.trim();
    if (!trimmed) throw new Error('A salesperson needs a name');
    const people = await this.list();
    if (people.some(p => p.name.toLowerCase() === trimmed.toLowerCase())) {
      throw new Error('A salesperson with this name already exists');
    }
    const person: Salesperson = { id: generateUUID(), name: trimmed, active: true };
    await keyValueRepository.setObject(SALESPEOPLE_KEY, [...people, person]);
    return person;
  }

  async setActive(id: string, active: boolean): Promise<void> {
    const people = await this.list();
    if (!people.some(p => p.id === id)) throw new Error('Salesperson not found');
    await keyValueRepository.setObject(
      SALESPEOPLE_KEY,
      people.map(p => (p.id === id ? { ...p, active } : p))
    );
    if (!active && (await this.getActiveForSale())?.id === id) {
      await this.setActiveForSale(null);
    }
  }

  /** The salesperson selected for the sale in progress, or null. Inactive people are never returned. */
  async getActiveForSale(): Promise<Salesperson | null> {
    const id = await keyValueRepository.getItem(ACTIVE_SALESPERSON_KEY);
    if (!id) return null;
    const person = (await this.list()).find(p => p.id === id);
    return person && person.active ? person : null;
  }

  async setActiveForSale(id: string | null): Promise<void> {
    if (id === null) {
      await keyValueRepository.removeItem(ACTIVE_SALESPERSON_KEY);
      return;
    }
    const person = (await this.list()).find(p => p.id === id);
    if (!person || !person.active) throw new Error('Salesperson is not active');
    await keyValueRepository.setItem(ACTIVE_SALESPERSON_KEY, id);
  }
}

export const salespersonService = new SalespersonService();
