import { composeMoreMenu } from './MoreMenuComposer';
import { getPlatformCapabilities } from '../../shared/utils/platformCapabilities';
import { ECommercePlatform } from '../../shared/utils/platforms';

describe('MoreMenuComposer', () => {
  it('hides admin/manager items from cashiers and includes them for admins', () => {
    const caps = getPlatformCapabilities(ECommercePlatform.SHOPIFY);

    const cashierItems = composeMoreMenu({ userRole: 'cashier', platform: ECommercePlatform.SHOPIFY, capabilities: caps });
    expect(cashierItems.some(i => i.key === 'Settings')).toBe(false);
    expect(cashierItems.some(i => i.key === 'Refund')).toBe(false);
    expect(cashierItems.some(i => i.key === 'Exchange')).toBe(false);
    expect(cashierItems.some(i => i.key === 'OrderHistory')).toBe(true);
    const cashierCustomers = cashierItems.find(i => i.key === 'Customers');
    expect(cashierCustomers?.status).toBe('enabled');

    const adminItems = composeMoreMenu({ userRole: 'admin', platform: ECommercePlatform.SHOPIFY, capabilities: caps });
    expect(adminItems.some(i => i.key === 'Settings')).toBe(true);
    expect(adminItems.some(i => i.key === 'Users')).toBe(true);

    const offlineCaps = getPlatformCapabilities(ECommercePlatform.OFFLINE);
    const offlineAdminItems = composeMoreMenu({ userRole: 'admin', platform: ECommercePlatform.OFFLINE, capabilities: offlineCaps });
    expect(offlineAdminItems.some(i => i.key === 'Procurement')).toBe(false);
    expect(offlineAdminItems.some(i => i.key === 'SyncQueue')).toBe(false);
    expect(offlineAdminItems.some(i => i.key === 'OrderHistory')).toBe(true);
    expect(offlineAdminItems.some(i => i.key === 'Reports')).toBe(true);

    const offlineCashierItems = composeMoreMenu({ userRole: 'cashier', platform: ECommercePlatform.OFFLINE, capabilities: offlineCaps });
    expect(offlineCashierItems.some(i => i.key === 'Procurement')).toBe(false);
    expect(offlineCashierItems.some(i => i.key === 'SyncQueue')).toBe(false);
  });
});
