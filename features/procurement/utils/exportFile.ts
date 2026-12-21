/**
 * Cross-platform CSV download/share helper for purchase exports.
 * On web/Electron, triggers a Blob download; on native, opens the OS Share sheet.
 */

import { Platform, Share } from 'react-native';

export interface CsvExportOutcome {
  exported: boolean;
  cancelled?: boolean;
}

export async function exportCsvFile(filename: string, csv: string): Promise<CsvExportOutcome> {
  if (Platform.OS === 'web' && typeof document !== 'undefined' && typeof Blob !== 'undefined') {
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    try {
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } finally {
      URL.revokeObjectURL(url);
    }
    return { exported: true };
  }

  const result = await Share.share({
    title: filename,
    message: csv,
  });

  if (result.action === Share.dismissedAction) {
    return { exported: false, cancelled: true };
  }
  return { exported: true };
}
