jest.mock('../../../shared/services/logger/LoggerFactory', () => ({
  LoggerFactory: {
    getInstance: () => ({ createLogger: () => ({ debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() }) }),
  },
}));
jest.mock('../../authentication/repositories/UserRepository', () => ({ userRepository: {}, getUserRepository: () => ({}) }));
jest.mock('../../authentication/repositories/PermissionRepository', () => ({ permissionRepository: {} }));

import { composeSettingsTabs } from './SettingsTabComposer';
import { getPlatformCapabilities } from '../../../shared/utils/platformCapabilities';
import { ECommercePlatform } from '../../../shared/utils/platforms';

const capabilities = getPlatformCapabilities(ECommercePlatform.OFFLINE);
const CREDENTIAL_TABS = ['auth', 'payment', 'ecommerce', 'multiregister'];

describe('composeSettingsTabs', () => {
  it('returns no tabs when the role is unknown', () => {
    expect(composeSettingsTabs({ platform: ECommercePlatform.OFFLINE, capabilities })).toEqual([]);
  });

  it('withholds credential-bearing tabs from managers', () => {
    const keys = composeSettingsTabs({ userRole: 'manager', platform: ECommercePlatform.OFFLINE, capabilities }).map(t => t.key);
    for (const key of CREDENTIAL_TABS) expect(keys).not.toContain(key);
    expect(keys).toContain('generic');
  });

  it('shows admin tabs to admins while hiding ecommerce and multi-register in offline mode', () => {
    const keys = composeSettingsTabs({ userRole: 'admin', platform: ECommercePlatform.OFFLINE, capabilities }).map(t => t.key);
    expect(keys).toEqual(expect.arrayContaining(['auth', 'payment', 'generic', 'pos', 'receipt', 'theme']));
    expect(keys).not.toContain('ecommerce');
    expect(keys).not.toContain('multiregister');
  });

  it('keeps ecommerce tab visible for online platforms', () => {
    const shopifyCaps = getPlatformCapabilities(ECommercePlatform.SHOPIFY);
    const keys = composeSettingsTabs({ userRole: 'admin', platform: ECommercePlatform.SHOPIFY, capabilities: shopifyCaps }).map(t => t.key);
    expect(keys).toContain('ecommerce');
  });
});
