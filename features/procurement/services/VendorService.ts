/**
 * VendorService
 *
 * CRUD & AP balance stats for vendor/supplier records.
 * Enforces 'vendor:manage' permission on all mutations.
 */

import { procurementRepository, CreateVendorInput, VendorBalanceSummary, VendorRow } from '../repositories/ProcurementRepository';
import { auditLogService } from '../../../shared/services/audit/AuditLogService';
import { permissionService } from '../../authentication/services/permissions/PermissionService';

export interface VendorWithStats extends VendorRow {
  stats: VendorBalanceSummary;
}

const EMPTY_STATS = (vendorId: string): VendorBalanceSummary => ({
  vendorId,
  poCount: 0,
  openPOCount: 0,
  totalOrdered: 0,
  totalPaid: 0,
  outstandingAP: 0,
  returnCredit: 0,
});

export class VendorService {
  private static instance: VendorService;

  private constructor() {}

  static getInstance(): VendorService {
    if (!VendorService.instance) {
      VendorService.instance = new VendorService();
    }
    return VendorService.instance;
  }

  async create(input: CreateVendorInput, createdBy?: string): Promise<string> {
    if (!createdBy || !(await permissionService.can(createdBy, 'vendor:manage'))) {
      throw new Error('Permission denied: vendor:manage');
    }
    if (!input.name.trim()) {
      throw new Error('Vendor name is required');
    }
    const id = await procurementRepository.createVendor(input);
    await auditLogService.log('vendor:created', {
      userId: createdBy,
      details: `Vendor "${input.name.trim()}" created`,
      metadata: { vendorId: id },
    });
    return id;
  }

  async findAll(options?: { includeInactive?: boolean }): Promise<VendorRow[]> {
    return procurementRepository.findAllVendors(options);
  }

  async findAllWithStats(options?: { includeInactive?: boolean }): Promise<VendorWithStats[]> {
    const [vendors, balances] = await Promise.all([
      procurementRepository.findAllVendors(options),
      procurementRepository.getVendorBalances(),
    ]);
    return vendors.map(v => ({
      ...v,
      stats: balances.get(v.id) ?? EMPTY_STATS(v.id),
    }));
  }

  async findById(id: string): Promise<VendorRow | null> {
    return procurementRepository.findVendorById(id);
  }

  async getBalances(): Promise<Map<string, VendorBalanceSummary>> {
    return procurementRepository.getVendorBalances();
  }

  async update(id: string, input: Partial<CreateVendorInput>, updatedBy?: string): Promise<void> {
    if (!updatedBy || !(await permissionService.can(updatedBy, 'vendor:manage'))) {
      throw new Error('Permission denied: vendor:manage');
    }
    if (input.name !== undefined && !input.name.trim()) {
      throw new Error('Vendor name is required');
    }
    await procurementRepository.updateVendor(id, input);
    await auditLogService.log('vendor:updated', {
      userId: updatedBy,
      details: `Vendor ${id} updated`,
      metadata: { vendorId: id, fields: Object.keys(input) },
    });
  }

  async softDelete(id: string, deletedBy?: string): Promise<void> {
    if (!deletedBy || !(await permissionService.can(deletedBy, 'vendor:manage'))) {
      throw new Error('Permission denied: vendor:manage');
    }
    await procurementRepository.softDeleteVendor(id);
    await auditLogService.log('vendor:deleted', {
      userId: deletedBy,
      details: `Vendor ${id} soft-deleted`,
      metadata: { vendorId: id },
    });
  }
}

export const vendorService = VendorService.getInstance();
