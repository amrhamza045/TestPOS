/* eslint-disable @typescript-eslint/no-explicit-any -- raw platform API response mapping */
import { Product, ProductQueryOptions, ProductResult, SyncResult } from '../ProductServiceInterface';
import { PlatformProductServiceInterface, PlatformConfigRequirements, PlatformProductConfig } from './PlatformProductServiceInterface';
import { LoggerFactory } from '../../../../../shared/services/logger/LoggerFactory';
import { keyValueRepository } from '../../../../../shared/repositories/KeyValueRepository';
import { productVariantRepository, CreateProductVariantInput } from '../../../repositories/ProductVariantRepository';

/** Variant stock lives in product_variants (v19). The catalogue blob keeps metadata only. */
const toVariantRows = (product: Product): CreateProductVariantInput[] =>
  product.variants.map((v, position) => ({
    id: v.id,
    productId: product.id,
    title: v.title ?? 'Default',
    sku: v.sku || null,
    barcode: v.barcode || null,
    price: v.price,
    compareAtPrice: v.compareAtPrice ?? null,
    costPrice: v.costPrice ?? null,
    inventoryQuantity: v.inventoryQuantity ?? 0,
    trackInventory: v.trackInventory ?? true,
    taxable: v.taxable ?? true,
    isAvailable: v.isAvailable ?? true,
    position,
  }));

const PRODUCTS_STORAGE_KEY = 'offline_local_products';

/**
 * Offline product service for local-first POS operation.
 * All operations are local-only via SQLite — no network calls.
 */
export class OfflineProductService implements PlatformProductServiceInterface {
  private initialized: boolean = false;
  private products: Product[] = [];
  private logger = LoggerFactory.getInstance().createLogger('OfflineProductService');

  constructor(_config: PlatformProductConfig = {}) {}

  /**
   * Initialize the offline product service — loads products from local storage.
   */
  async initialize(): Promise<boolean> {
    try {
      const storedProducts = await keyValueRepository.getItem(PRODUCTS_STORAGE_KEY);
      if (storedProducts) {
        this.products = (JSON.parse(storedProducts) as Product[]).map(stripStock);
        this.logger.info(`Loaded ${this.products.length} products from local storage`);
      } else {
        this.products = [];
      }

      this.initialized = true;
      this.logger.info('Offline product service initialized (local-only mode)');
      return true;
    } catch (error) {
      this.logger.error(
        { message: 'Error initializing offline product service' },
        error instanceof Error ? error : new Error(String(error))
      );
      this.initialized = false;
      return false;
    }
  }

  /**
   * Check if the service is initialized
   */
  isInitialized(): boolean {
    return this.initialized;
  }

  /**
   * Get configuration requirements for offline platform
   */
  getConfigRequirements(): PlatformConfigRequirements {
    return {
      required: [],
      optional: [],
      description: 'Offline local-only mode. All product data is managed locally.',
    };
  }

  /**
   * Get products from local storage
   */
  async getProducts(options: ProductQueryOptions): Promise<ProductResult> {
    if (!this.initialized) {
      await this.initialize();
    }

    let filteredProducts = await this.withStock(this.products);

    // Apply category filter
    if (options.category) {
      filteredProducts = filteredProducts.filter(p => p.productType === options.category || p.tags?.includes(options.category || ''));
    }

    // Brand and season filters (apparel)
    if (options.brand) {
      const brand = options.brand.trim().toLowerCase();
      filteredProducts = filteredProducts.filter(p => (p.vendor ?? '').trim().toLowerCase() === brand);
    }
    if (options.season) {
      const season = options.season.trim().toLowerCase();
      filteredProducts = filteredProducts.filter(p => (p.season ?? '').trim().toLowerCase() === season);
    }

    // Apply search filter: name, description, brand, category, season, tags, SKU and barcode
    if (options.search) {
      const searchLower = options.search.trim().toLowerCase();
      filteredProducts = filteredProducts.filter(p => productMatchesSearch(p, searchLower));
    }

    // Apply ID filter
    if (options.ids && options.ids.length > 0) {
      filteredProducts = filteredProducts.filter(p => options.ids!.includes(p.id));
    }

    // Apply out of stock filter — the canonical availability policy:
    // tracked variants need stock; untracked ones use the platform-
    // reported availability flag (CAT-01).
    if (!options.includeOutOfStock) {
      filteredProducts = filteredProducts.filter(p =>
        p.variants.some(v => ((v.trackInventory ?? true) ? v.inventoryQuantity > 0 : (v.isAvailable ?? true)))
      );
    }

    // Apply pagination
    const page = options.page || 1;
    const limit = options.limit || 50;
    const startIndex = (page - 1) * limit;
    const paginatedProducts = filteredProducts.slice(startIndex, startIndex + limit);

    return {
      products: paginatedProducts,
      pagination: {
        currentPage: page,
        totalPages: Math.ceil(filteredProducts.length / limit),
        totalItems: filteredProducts.length,
        perPage: limit,
      },
    };
  }

  /**
   * Get a single product by ID
   */
  async getProductById(productId: string): Promise<Product | null> {
    if (!this.initialized) {
      await this.initialize();
    }

    const product = this.products.find(p => p.id === productId);
    return product ? (await this.withStock([product]))[0] : null;
  }

  /**
   * Create a new product (local only)
   */
  async createProduct(product: Product): Promise<Product> {
    if (!this.initialized) {
      await this.initialize();
    }

    const newProduct = {
      ...product,
      id: product.id || `local-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    this.products.push(newProduct);
    await this.saveProductsToStorage();
    await productVariantRepository.upsertMany(toVariantRows(newProduct), { preserveStock: true });

    this.logger.info(`Created local product: ${newProduct.title}`);
    return newProduct;
  }

  /**
   * Update an existing product (local only)
   */
  async updateProduct(productId: string, productData: Partial<Product>): Promise<Product> {
    if (!this.initialized) {
      await this.initialize();
    }

    const index = this.products.findIndex(p => p.id === productId);
    if (index === -1) {
      throw new Error(`Product not found: ${productId}`);
    }

    const updatedProduct = {
      ...this.products[index],
      ...productData,
      id: productId,
      updatedAt: new Date(),
    };

    this.products[index] = updatedProduct;
    await this.saveProductsToStorage();
    await productVariantRepository.upsertMany(toVariantRows(updatedProduct), { preserveStock: true });

    this.logger.info(`Updated local product: ${updatedProduct.title}`);
    return updatedProduct;
  }

  /**
   * Delete a product (local only)
   */
  async deleteProduct(productId: string): Promise<boolean> {
    if (!this.initialized) {
      await this.initialize();
    }

    const index = this.products.findIndex(p => p.id === productId);
    if (index === -1) {
      return false;
    }

    this.products.splice(index, 1);
    await this.saveProductsToStorage();
    await productVariantRepository.deleteByProductId(productId);

    this.logger.info(`Deleted local product: ${productId}`);
    return true;
  }

  /**
   * Sync products - In offline mode, this just saves to local storage
   * No online sync is performed
   */
  async syncProducts(products: Product[]): Promise<SyncResult> {
    try {
      this.products = products;
      await this.saveProductsToStorage();
      const keep = new Set(products.map(p => p.id));
      for (const row of await productVariantRepository.findAll()) {
        if (!keep.has(row.product_id)) await productVariantRepository.delete(row.id);
      }
      for (const product of products) {
        await productVariantRepository.upsertMany(toVariantRows(product), { preserveStock: true });
      }

      this.logger.info(`Synced ${products.length} products to local storage`);

      return {
        successful: products.length,
        failed: 0,
        errors: [],
      };
    } catch (error) {
      this.logger.error({ message: 'Error syncing products locally' }, error instanceof Error ? error : new Error(String(error)));

      return {
        successful: 0,
        failed: products.length,
        errors: products.map(p => ({
          productId: p.id,
          error: error instanceof Error ? error.message : 'Unknown error',
        })),
      };
    }
  }

  /**
   * Save products to local storage
   */
  private async saveProductsToStorage(): Promise<void> {
    await keyValueRepository.setItem(PRODUCTS_STORAGE_KEY, JSON.stringify(this.products.map(stripStock)));
  }

  /**
   * Attach live stock from product_variants to each variant.
   * Self-heals legacy products stored in KeyValue without product_variants rows
   * so InventoryScreen can adjust their stock instead of failing with "Variant not found".
   */
  private async withStock(products: Product[]): Promise<Product[]> {
    if (products.length === 0) return [];
    const rows = await productVariantRepository.findByProductIds(products.map(p => p.id));
    const quantities = new Map(rows.map(r => [r.id, r.inventory_quantity]));

    const missingRows: CreateProductVariantInput[] = [];
    for (const product of products) {
      const missingVariants = product.variants.filter(v => !quantities.has(v.id));
      if (missingVariants.length > 0) {
        missingRows.push(...toVariantRows({ ...product, variants: missingVariants }));
      }
    }

    if (missingRows.length > 0) {
      try {
        await productVariantRepository.upsertMany(missingRows, { preserveStock: true });
        for (const row of missingRows) {
          if (row.id) quantities.set(row.id, row.inventoryQuantity ?? 0);
        }
      } catch (err) {
        this.logger.warn(
          { message: `Failed to backfill ${missingRows.length} missing product_variants row(s)` },
          err instanceof Error ? err : new Error(String(err))
        );
      }
    }

    return products.map(p => ({
      ...p,
      variants: p.variants.map(v => ({ ...v, inventoryQuantity: quantities.get(v.id) ?? 0 })),
    }));
  }

  /**
   * Map external product format to standard Product format
   */
  private mapToProduct(item: any): Product {
    // An explicit 0 is a real stock level; only a missing value means "not tracked"
    const stock = [item.stock, item.quantity, item.inventoryQuantity].map(value => parseInt(value, 10)).find(n => Number.isFinite(n));
    return {
      id: item.id?.toString() || `item-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      title: item.title || item.name || 'Untitled Product',
      description: item.description || '',
      vendor: item.vendor || item.brand || '',
      productType: item.category || item.productType || item.type || '',
      season: item.season || undefined,
      tags: item.tags || [],
      options: item.options || [],
      variants: item.variants || [
        {
          id: item.id?.toString() || `var-${Date.now()}`,
          title: 'Default',
          sku: item.sku || '',
          barcode: item.barcode || '',
          price: parseFloat(item.price) || 0,
          compareAtPrice: item.compareAtPrice ? parseFloat(item.compareAtPrice) : undefined,
          inventoryQuantity: stock ?? 0,
          trackInventory: stock !== undefined,
          isAvailable: stock === undefined || stock > 0,
        },
      ],
      images:
        item.images?.map((img: any, index: number) => ({
          id: img.id || `img-${index}`,
          url: typeof img === 'string' ? img : img.url || img.src || '',
          alt: img.alt || '',
        })) ||
        (item.image
          ? [
              {
                id: 'main',
                url: typeof item.image === 'string' ? item.image : item.image.url || item.image.src || '',
                alt: '',
              },
            ]
          : []),
      createdAt: item.createdAt ? new Date(item.createdAt) : new Date(),
      updatedAt: item.updatedAt ? new Date(item.updatedAt) : new Date(),
    };
  }

  /**
   * Clear all local products
   */
  async clearLocalProducts(): Promise<void> {
    this.products = [];
    await keyValueRepository.removeItem(PRODUCTS_STORAGE_KEY);
    await productVariantRepository.deleteAll();
    this.logger.info('Cleared all local products');
  }
}

export const offlineProductService = new OfflineProductService();

/** Whether a product matches a free-text search (already lower-cased). */
export function productMatchesSearch(p: Product, searchLower: string): boolean {
  const hit = (value?: string) => !!value && value.toLowerCase().includes(searchLower);
  return (
    hit(p.title) ||
    hit(p.description) ||
    hit(p.vendor) ||
    hit(p.productType) ||
    hit(p.season) ||
    (p.tags ?? []).some(tag => hit(tag)) ||
    p.variants.some(v => hit(v.sku) || hit(v.barcode))
  );
}

/** Drop the stock field from a catalogue variant before it is stored as metadata. */
function stripStock(product: Product): Product {
  return {
    ...product,
    variants: product.variants.map(({ inventoryQuantity: _stock, ...rest }) => rest as Product['variants'][number]),
  };
}
