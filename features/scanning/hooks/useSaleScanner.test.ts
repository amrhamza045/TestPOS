import React, { act } from 'react';
import { createRoot } from 'test-renderer';
import { useSaleScanner } from './useSaleScanner';
import { ECommercePlatform } from '../../../shared/utils/platforms';
import { productVariantRepository } from '../../catalogue/repositories/ProductVariantRepository';
import { resolveDisplayProduct } from '../../catalogue/services/product/resolveProduct';
import type { DisplayProduct } from '../../catalogue/services/product/displayProduct';

const mockLogger = {
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
  debug: jest.fn(),
};

jest.mock('../../../shared/hooks/useLogger', () => ({
  useLogger: () => mockLogger,
}));

const mockRelease = jest.fn();
const mockConnectForSale = jest.fn(async () => mockRelease);

jest.mock('../../hardware/services/scanner/ScannerServiceFactory', () => ({
  ScannerServiceFactory: {
    getInstance: () => ({
      connectForSale: mockConnectForSale,
    }),
  },
}));

jest.mock('../../../shared/services/search/SearchServiceFactory', () => ({
  SearchServiceFactory: {
    getInstance: () => ({
      getService: () => ({
        isInitialized: () => false,
      }),
    }),
  },
}));

jest.mock('../../catalogue/repositories/ProductVariantRepository', () => ({
  productVariantRepository: {
    findByBarcode: jest.fn().mockResolvedValue(null),
    findBySku: jest.fn().mockResolvedValue(null),
  },
}));

jest.mock('../../catalogue/services/product/resolveProduct', () => ({
  resolveDisplayProduct: jest.fn(),
}));

jest.mock('../../platform-clients/services/config/POSConfigService', () => ({
  posConfig: { values: { saleScanDedupMs: 500 } },
}));

describe('useSaleScanner', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('resolves scanned barcode from loaded catalogue, adds product, and deduplicates rapid repeat scans', async () => {
    const sampleProduct: DisplayProduct = {
      id: 'p1',
      name: 'Flat White',
      price: 3.8,
      image: null,
      isEcommerceProduct: false,
      sellable: true,
      barcode: '12345678',
    };
    const addProduct = jest.fn().mockResolvedValue(true);

    let latest: ReturnType<typeof useSaleScanner> | null = null;
    function Harness() {
      latest = useSaleScanner({
        products: [sampleProduct],
        catalogPlatform: ECommercePlatform.OFFLINE,
        addProduct,
      });
      return null;
    }

    let root: ReturnType<typeof createRoot> | null = null;
    await act(async () => {
      root = createRoot();
      root.render(React.createElement(Harness));
    });

    expect(mockConnectForSale).toHaveBeenCalledTimes(1);

    await act(async () => {
      await latest!.handleScan('12345678');
      // Immediate duplicate within 500ms dedup window should be ignored
      await latest!.handleScan('12345678');
    });

    expect(addProduct).toHaveBeenCalledTimes(1);
    expect(latest!.notice?.kind).toBe('added');

    await act(async () => {
      await latest!.handleScan('UNKNOWN-CODE');
    });
    expect(latest!.notice?.kind).toBe('not_found');

    // Unmount to clear the pending notice-dismiss timer (avoids leaking it past teardown)
    await act(async () => {
      root!.unmount();
    });
  });
});

const teeVariants = [
  { id: 'tee-m-red', barcode: 'TEE-M-RED-BC', sku: 'TEE-M-RED', price: 25, options: { size: 'M', color: 'Red' } },
  { id: 'tee-l-red', barcode: 'TEE-L-RED-BC', sku: 'TEE-L-RED', price: 27, options: { size: 'L', color: 'Red' } },
];

const teeProduct: DisplayProduct = {
  id: 'tee',
  name: 'Tee',
  price: 25,
  image: null,
  isEcommerceProduct: false,
  sellable: true,
  variants: teeVariants,
} as unknown as DisplayProduct;

function renderScanner(products: DisplayProduct[], addProduct: jest.Mock) {
  let latest: ReturnType<typeof useSaleScanner> | null = null;
  function Harness() {
    latest = useSaleScanner({ products, catalogPlatform: ECommercePlatform.OFFLINE, addProduct });
    return null;
  }
  let root: ReturnType<typeof createRoot> | null = null;
  return {
    mount: async () => {
      await act(async () => {
        root = createRoot();
        root.render(React.createElement(Harness));
      });
    },
    scan: async (code: string) => {
      await act(async () => {
        await latest!.handleScan(code);
      });
    },
    get latest() {
      return latest!;
    },
    unmount: async () => {
      await act(async () => {
        root!.unmount();
      });
    },
  };
}

describe('useSaleScanner — variant barcodes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('a variant barcode from the loaded catalogue adds that exact size and colour', async () => {
    const addProduct = jest.fn().mockResolvedValue(true);
    const scanner = renderScanner([teeProduct], addProduct);
    await scanner.mount();

    await scanner.scan('TEE-L-RED-BC');

    expect(addProduct).toHaveBeenCalledTimes(1);
    expect(addProduct).toHaveBeenCalledWith(teeProduct, 'tee-l-red');
    expect(scanner.latest.notice?.kind).toBe('added');
    await scanner.unmount();
  });

  it('a variant SKU from the local variant table adds the exact variant, not the default one', async () => {
    const addProduct = jest.fn().mockResolvedValue(true);
    (productVariantRepository.findByBarcode as jest.Mock).mockResolvedValueOnce(null);
    (productVariantRepository.findBySku as jest.Mock).mockResolvedValueOnce({ id: 'tee-m-red', product_id: 'tee' });
    (resolveDisplayProduct as jest.Mock).mockResolvedValueOnce(teeProduct);

    const scanner = renderScanner([], addProduct);
    await scanner.mount();

    await scanner.scan('TEE-M-RED');

    expect(resolveDisplayProduct).toHaveBeenCalledWith(ECommercePlatform.OFFLINE, 'tee');
    expect(addProduct).toHaveBeenCalledWith(teeProduct, 'tee-m-red');
    await scanner.unmount();
  });
});
