/**
 * pointsForCents turns a discount amount into the points that pay for it. It uses the
 * configured redeem rate (cents per point), so a rate of 2 means 2 cents per point.
 */
jest.mock('expo-sqlite', () => ({
  openDatabaseAsync: jest.fn(),
  openDatabaseSync: jest.fn(),
}));

import { LoyaltyService } from './LoyaltyService';

function withRate(redeemRate: number): LoyaltyService {
  const service = LoyaltyService.getInstance();
  jest.spyOn(service, 'getConfig').mockResolvedValue({
    enabled: true,
    earnRate: 100,
    redeemRate,
    expiryDays: 365,
  } as never);
  return service;
}

describe('LoyaltyService.pointsForCents', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('charges one point per cent at the default rate of 1', async () => {
    expect(await withRate(1).pointsForCents(250)).toBe(250);
  });

  it('rounds down to whole points when the rate is more than one cent per point', async () => {
    expect(await withRate(2).pointsForCents(250)).toBe(125);
    expect(await withRate(3).pointsForCents(250)).toBe(83);
  });

  it('never returns a negative number of points', async () => {
    expect(await withRate(1).pointsForCents(-40)).toBe(0);
  });

  it('falls back to a rate of 1 when the configured rate is not positive', async () => {
    expect(await withRate(0).pointsForCents(90)).toBe(90);
  });
});
