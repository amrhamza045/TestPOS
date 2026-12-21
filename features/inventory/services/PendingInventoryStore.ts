import { KeyValueRepository } from '../../../shared/repositories/KeyValueRepository';
import { withKeyedLock } from '../../../shared/utils/keyedLock';
import { generateUUID } from '../../../shared/utils/uuid';
import { InventoryUpdate } from './InventoryServiceInterface';

const STORAGE_KEY = 'inventory:pendingUpdates';

export interface PendingInventoryUpdate {
  id?: string;
  platform: string;
  update: InventoryUpdate;
  queuedAt: number;
}

/**
 * KV-backed store for inventory updates that failed to reach the platform.
 * Drained by RetryingInventoryService on subsequent successful reads/writes.
 */
export class PendingInventoryStore {
  private kv = new KeyValueRepository();

  private async readAll(): Promise<PendingInventoryUpdate[]> {
    const raw = await this.kv.getItem(STORAGE_KEY);
    if (!raw) return [];
    try {
      return JSON.parse(raw) as PendingInventoryUpdate[];
    } catch {
      return [];
    }
  }

  private async writeAll(entries: PendingInventoryUpdate[]): Promise<void> {
    await this.kv.setItem(STORAGE_KEY, entries);
  }

  private updateKey(u: InventoryUpdate): string {
    return `${u.productId}::${u.variantId ?? ''}`;
  }

  private legacyEntryKey(e: PendingInventoryUpdate): string {
    return `${e.platform}::${e.queuedAt}::${this.updateKey(e.update)}::${e.update.adjustment ? 'd' : 'a'}::${e.update.quantity}`;
  }

  /**
   * Queue failed updates. Absolute (`adjustment:false`) writes coalesce per
   * item — the latest target quantity wins. Deltas append (each represents a
   * distinct intended change).
   *
   * The queue is one JSON value, so the read-modify-write must be
   * serialized — parallel adds used to overwrite each other and lose
   * updates permanently (INV-02).
   */
  async add(platform: string, updates: InventoryUpdate[]): Promise<void> {
    if (updates.length === 0) return;
    await withKeyedLock('pending-inventory', async () => {
      const all = await this.readAll();
      for (const update of updates) {
        if (update.adjustment === false) {
          // Latest absolute value wins for the same item
          const key = this.updateKey(update);
          for (let i = all.length - 1; i >= 0; i--) {
            if (all[i].platform === platform && all[i].update.adjustment === false && this.updateKey(all[i].update) === key) {
              all.splice(i, 1);
            }
          }
        }
        all.push({ id: generateUUID(), platform, update, queuedAt: Date.now() });
      }
      await this.writeAll(all);
    });
  }

  async list(platform: string): Promise<PendingInventoryUpdate[]> {
    return (await this.readAll()).filter(e => e.platform === platform);
  }

  async remove(platform: string, entries: PendingInventoryUpdate[]): Promise<void> {
    await withKeyedLock('pending-inventory', async () => {
      const dropIds = new Set(entries.map(e => e.id).filter((id): id is string => Boolean(id)));
      const dropLegacy = new Set(entries.filter(e => !e.id).map(e => this.legacyEntryKey(e)));
      const remaining = (await this.readAll()).filter(e => {
        if (e.platform !== platform) return true;
        if (e.id && dropIds.has(e.id)) return false;
        if (!e.id && dropLegacy.has(this.legacyEntryKey(e))) return false;
        return true;
      });
      await this.writeAll(remaining);
    });
  }

  async count(platform: string): Promise<number> {
    return (await this.list(platform)).length;
  }
}

export const pendingInventoryStore = new PendingInventoryStore();
