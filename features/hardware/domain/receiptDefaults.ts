/** Default receipt sections and text. Kept free of service imports so domain code can use them safely. */
import type { ReceiptLanguage, ReceiptLocalizedText, ReceiptSections } from '../services/printer/ReceiptConfigService';

export const DEFAULT_RECEIPT_SECTIONS: ReceiptSections = {
  customer: true,
  salesperson: true,
  sizeColour: true,
  sku: true,
  discounts: true,
  originalPrice: true,
  barcode: true,
  returnPolicy: true,
  layaway: true,
  alterations: true,
  loyalty: true,
};

export const DEFAULT_RECEIPT_TEXT: Record<ReceiptLanguage, ReceiptLocalizedText> = {
  en: {
    footerLine1: 'Thank you for your purchase!',
    footerLine2: 'Please come again',
    footerLine3: '',
    returnPolicy: 'Returns within {{days}} days with this receipt. Final sale items cannot be returned.',
    giftNote: 'Gift receipt: no prices shown.',
  },
  ar: {
    footerLine1: 'شكراً لتسوقكم معنا!',
    footerLine2: 'نتطلع لزيارتكم مجدداً',
    footerLine3: '',
    returnPolicy: 'الإرجاع خلال {{days}} يوماً مع هذا الإيصال. البضائع المباعة نهائياً لا تُرجع.',
    giftNote: 'إيصال هدية: الأسعار غير معروضة.',
  },
};
