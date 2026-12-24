import type { Promotion } from '../domain/promotions';

/**
 * Promotion rules for the POS. Later modules (reporting, a back-office
 * promotions screen, an online storefront) depend on this interface, not on SQLite.
 */
export interface PromotionServiceInterface {
  list(): Promise<Promotion[]>;
  /** Promotions that are switched on and inside their date window at `now`. */
  listActive(now: number): Promise<Promotion[]>;
  /** Creates or updates a promotion after checking its parameters. Returns the saved rule. */
  save(input: Omit<Promotion, 'id'> & { id?: string }, now?: number): Promise<Promotion>;
  setActive(id: string, active: boolean, now?: number): Promise<void>;
}
