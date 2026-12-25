import { Platform, Share } from 'react-native';
import { formatDateTime } from '../../../shared/utils/dateTimeFormat';

export interface PdfDeliveryResult {
  delivered: boolean;
  cancelled?: boolean;
  method: 'print' | 'download' | 'share';
}

export interface PdfReportOptions {
  title: string;
  subtitle?: string;
  csv: string;
  filename: string;
  language?: string;
  isRtl?: boolean;
  generatedLabel?: string;
}

/**
 * Parse simple RFC-4180 CSV lines (handles quoted cells and escaped quotes).
 */
export function parseCsvRows(csv: string): string[][] {
  const clean = csv.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n') {
      row.push(cell);
      if (row.some(c => c.trim().length > 0)) {
        rows.push(row);
      }
      row = [];
      cell = '';
    } else if (ch !== '\r') {
      cell += ch;
    }
  }

  row.push(cell);
  if (row.some(c => c.trim().length > 0)) {
    rows.push(row);
  }
  return rows;
}

function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/**
 * Build a clean, print-ready HTML document for Save-as-PDF export with full
 * Arabic/RTL support and consistent A4 styling.
 */
export function buildReportPdfHtml(options: PdfReportOptions): string {
  const { title, subtitle, csv, language = 'en', isRtl = false, generatedLabel = 'Generated' } = options;
  const rows = parseCsvRows(csv);
  const header = rows[0] ?? [];
  const body = rows.slice(1);
  const dir = isRtl ? 'rtl' : 'ltr';
  const textAlign = isRtl ? 'right' : 'left';
  const generatedAt = formatDateTime(new Date());

  const headerHtml = header.map(col => `<th>${escapeHtml(col)}</th>`).join('');
  const bodyHtml = body
    .map(cols => {
      const cells = header.map((_, idx) => `<td>${escapeHtml(cols[idx] ?? '')}</td>`).join('');
      return `<tr>${cells}</tr>`;
    })
    .join('');

  return `<!DOCTYPE html>
<html lang="${escapeHtml(language)}" dir="${dir}">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(title)}</title>
  <style>
    @page { size: A4; margin: 16mm; }
    * { box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Tahoma, Arial, sans-serif;
      color: #1f2937;
      margin: 0;
      padding: 24px;
      direction: ${dir};
      text-align: ${textAlign};
    }
    .header {
      border-bottom: 2px solid #2196F3;
      padding-bottom: 12px;
      margin-bottom: 20px;
    }
    h1 {
      margin: 0 0 4px 0;
      font-size: 22px;
      color: #111827;
    }
    .meta {
      font-size: 12px;
      color: #6b7280;
      margin: 0;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 12px;
    }
    th, td {
      border: 1px solid #e5e7eb;
      padding: 8px 10px;
      text-align: ${textAlign};
      vertical-align: top;
    }
    th {
      background: #f3f4f6;
      font-weight: 600;
      color: #111827;
    }
    tr:nth-child(even) td {
      background: #f9fafb;
    }
    @media print {
      body { padding: 0; }
      .no-print { display: none; }
    }
  </style>
</head>
<body>
  <div class="header">
    <h1>${escapeHtml(title)}</h1>
    ${subtitle ? `<p class="meta">${escapeHtml(subtitle)}</p>` : ''}
    <p class="meta">${escapeHtml(generatedLabel)}: ${escapeHtml(generatedAt)}</p>
  </div>
  <table>
    <thead><tr>${headerHtml}</tr></thead>
    <tbody>${bodyHtml}</tbody>
  </table>
</body>
</html>`;
}

interface WebWindowLike {
  open: (
    url: string,
    target: string,
    features?: string
  ) => {
    document: { open: () => void; write: (html: string) => void; close: () => void };
    focus: () => void;
    print: () => void;
  } | null;
}

interface WebDocumentLike {
  createElement: (tag: string) => { href: string; download: string; style: { display: string }; click: () => void };
  body: {
    appendChild: (node: unknown) => void;
    removeChild: (node: unknown) => void;
  };
}

interface WebUrlLike {
  createObjectURL: (blob: Blob) => string;
  revokeObjectURL: (url: string) => void;
}

/**
 * Deliver a report as a printable PDF on Web/Electron (via Save-as-PDF print
 * dialog with full RTL/Arabic font shaping) or fallback HTML download if popups
 * are blocked; uses OS Share sheet on native.
 */
export async function deliverPdfReport(options: PdfReportOptions): Promise<PdfDeliveryResult> {
  const html = buildReportPdfHtml(options);
  const htmlFilename = options.filename.replace(/\.csv$/i, '.html');

  if (Platform.OS === 'web') {
    const win = (globalThis as { window?: WebWindowLike }).window;
    if (win?.open) {
      const printWin = win.open('', '_blank', 'width=1024,height=768');
      if (printWin) {
        printWin.document.open();
        printWin.document.write(html);
        printWin.document.close();
        printWin.focus();
        printWin.print();
        return { delivered: true, method: 'print' };
      }
    }

    const doc = (globalThis as { document?: WebDocumentLike }).document;
    const urlApi = (globalThis as { URL?: WebUrlLike }).URL;
    if (doc && urlApi && typeof Blob !== 'undefined') {
      const blob = new Blob([html], { type: 'text/html;charset=utf-8;' });
      const objectUrl = urlApi.createObjectURL(blob);
      const link = doc.createElement('a');
      link.href = objectUrl;
      link.download = htmlFilename;
      link.style.display = 'none';
      doc.body.appendChild(link);
      try {
        link.click();
      } finally {
        doc.body.removeChild(link);
        urlApi.revokeObjectURL(objectUrl);
      }
      return { delivered: true, method: 'download' };
    }
  }

  const response = await Share.share({
    message: `${options.title}\n${options.subtitle ?? ''}\n\n${options.csv}`,
    title: options.title,
  });
  if (response?.action === Share.dismissedAction) {
    return { delivered: false, cancelled: true, method: 'share' };
  }
  return { delivered: true, method: 'share' };
}
