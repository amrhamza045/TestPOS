/** Shared shapes for apparel selling. Money is in major units at this boundary. */

export interface ApparelSaleLine {
  productId: string;
  variantId?: string;
  name: string;
  price: number;
  quantity: number;
  sku?: string;
  optionSummary?: string;
  properties?: Record<string, string>;
}

export interface Salesperson {
  id: string;
  name: string;
  active: boolean;
}
