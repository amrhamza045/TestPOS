/**
 * Receipt barcode, as raw ESC/POS: the standard GS k command with the Code 128 symbology
 * (type 73), using code set B so any printable receipt code is accepted. The payload is the
 * full order id, which is what the returns lookup scans back in.
 */

const GS = 0x1d;
const CODE128_TYPE = 73;
const CODE_SET_B = '{B';
const MAX_PAYLOAD_BYTES = 255 - CODE_SET_B.length;

/** Printable ASCII only, so code set B encodes every character exactly. */
export function isPrintableBarcodeText(text: string): boolean {
  return /^[\x20-\x7e]+$/.test(text) && text.length <= MAX_PAYLOAD_BYTES;
}

/** The short order number printed on a receipt: the last eight characters of the order id. */
export function receiptOrderNumber(orderId: string): string {
  return orderId.slice(-8).toUpperCase();
}

export function receiptBarcodeCommand(payload: string): Uint8Array {
  if (!isPrintableBarcodeText(payload)) {
    throw new Error('Receipt barcode payload must be printable ASCII and short enough for Code 128');
  }
  const data = Array.from(CODE_SET_B + payload, ch => ch.charCodeAt(0));
  return new Uint8Array([GS, 0x6b, CODE128_TYPE, data.length, ...data]);
}
