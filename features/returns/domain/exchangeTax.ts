/**
 * Tax fields for a new exchange line, from the rate resolved for its product's tax profile.
 * Mirrors the basket rule: a line with no resolved rate is not taxed.
 */
export function exchangeLineTaxFields(taxRate: number | undefined): { taxable: boolean; taxRate?: number } {
  return { taxable: taxRate !== undefined, taxRate };
}
