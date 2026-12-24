import { generateUUID } from '../../../shared/utils/uuid';
import { promotionIsLive, Promotion } from '../domain/promotions';
import { PromotionRepository } from '../repositories/PromotionRepository';
import type { PromotionServiceInterface } from './PromotionServiceInterface';

/** Throws a plain Error with a message suitable for showing to a manager. */
export function validatePromotion(p: Omit<Promotion, 'id'>): void {
  if (!p.name || p.name.trim().length === 0) throw new Error('A promotion needs a name');
  if (p.startsAt !== undefined && p.endsAt !== undefined && p.endsAt < p.startsAt) {
    throw new Error('A promotion must end after it starts');
  }
  if (!Number.isInteger(p.priority)) throw new Error('Promotion priority must be a whole number');

  switch (p.kind) {
    case 'season_sale':
    case 'second_piece':
      if (p.percentOff === undefined || !(p.percentOff > 0 && p.percentOff <= 100)) {
        throw new Error('Percentage off must be above 0 and at most 100');
      }
      return;
    case 'buy_x_get_y':
      if (!Number.isInteger(p.buyQty) || !(p.buyQty! >= 1) || !Number.isInteger(p.getQty) || !(p.getQty! >= 1)) {
        throw new Error('Buy X get Y needs whole numbers of at least 1 for both X and Y');
      }
      return;
    case 'bundle':
      if (!p.bundleScopes || p.bundleScopes.length < 2) throw new Error('A bundle needs at least two items');
      if (p.bundlePriceCents === undefined || !(p.bundlePriceCents > 0) || !Number.isInteger(p.bundlePriceCents)) {
        throw new Error('A bundle needs a price in cents above zero');
      }
      return;
    default:
      throw new Error('Unknown promotion kind');
  }
}

export class PromotionService implements PromotionServiceInterface {
  constructor(private readonly repo: PromotionRepository = new PromotionRepository()) {}

  list(): Promise<Promotion[]> {
    return this.repo.list();
  }

  async listActive(now: number): Promise<Promotion[]> {
    const all = await this.repo.list();
    return all.filter(p => promotionIsLive(p, now));
  }

  async save(input: Omit<Promotion, 'id'> & { id?: string }, now: number = Date.now()): Promise<Promotion> {
    validatePromotion(input);
    const promotion: Promotion = { ...input, id: input.id ?? generateUUID() } as Promotion;
    await this.repo.save(promotion, now);
    return promotion;
  }

  async setActive(id: string, active: boolean, now: number = Date.now()): Promise<void> {
    await this.repo.setActive(id, active, now);
  }
}

export const promotionService: PromotionServiceInterface = new PromotionService();
