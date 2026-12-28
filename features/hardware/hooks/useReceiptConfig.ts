import { useState, useCallback, useEffect } from 'react';
import {
  receiptConfigService,
  ReceiptConfig,
  ReceiptLanguage,
  ReceiptLocalizedText,
  ReceiptSections,
} from '../services/printer/ReceiptConfigService';

interface UseReceiptConfigReturn {
  config: ReceiptConfig;
  isLoading: boolean;
  error: string | null;
  updateHeader: (header: Partial<ReceiptConfig['header']>) => Promise<void>;
  updateFooter: (footer: Partial<ReceiptConfig['footer']>) => Promise<void>;
  updateOptions: (options: Partial<ReceiptConfig['options']>) => Promise<void>;
  setPrinterModel: (model: 'snbc_orient' | 'epson' | 'star' | 'citizen' | 'generic') => Promise<void>;
  updateSections: (sections: Partial<ReceiptSections>) => Promise<void>;
  updateLanguage: (language: ReceiptLanguage) => Promise<void>;
  updateText: (language: ReceiptLanguage, text: Partial<ReceiptLocalizedText>) => Promise<void>;
  reload: () => Promise<void>;
}

export const useReceiptConfig = (): UseReceiptConfigReturn => {
  const [config, setConfig] = useState<ReceiptConfig>(receiptConfigService.getConfig());
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      await receiptConfigService.initialize();
      setConfig(receiptConfigService.getConfig());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load receipt config');
    } finally {
      setIsLoading(false);
    }
  }, []);

  const updateHeader = useCallback(async (header: Partial<ReceiptConfig['header']>) => {
    try {
      await receiptConfigService.updateHeader(header);
      setConfig(receiptConfigService.getConfig());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update header');
      throw err;
    }
  }, []);

  const updateFooter = useCallback(async (footer: Partial<ReceiptConfig['footer']>) => {
    try {
      await receiptConfigService.updateFooter(footer);
      setConfig(receiptConfigService.getConfig());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update footer');
      throw err;
    }
  }, []);

  const updateOptions = useCallback(async (options: Partial<ReceiptConfig['options']>) => {
    try {
      await receiptConfigService.updateOptions(options);
      setConfig(receiptConfigService.getConfig());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update options');
      throw err;
    }
  }, []);

  const setPrinterModel = useCallback(async (model: 'snbc_orient' | 'epson' | 'star' | 'citizen' | 'generic') => {
    try {
      await receiptConfigService.setPrinterModel(model);
      setConfig(receiptConfigService.getConfig());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to set printer model');
      throw err;
    }
  }, []);

  const updateSections = useCallback(async (sections: Partial<ReceiptSections>) => {
    try {
      await receiptConfigService.updateSections(sections);
      setConfig(receiptConfigService.getConfig());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update receipt sections');
      throw err;
    }
  }, []);

  const updateLanguage = useCallback(async (language: ReceiptLanguage) => {
    try {
      await receiptConfigService.updateLanguage(language);
      setConfig(receiptConfigService.getConfig());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update receipt language');
      throw err;
    }
  }, []);

  const updateText = useCallback(async (language: ReceiptLanguage, text: Partial<ReceiptLocalizedText>) => {
    try {
      await receiptConfigService.updateText(language, text);
      setConfig(receiptConfigService.getConfig());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update receipt text');
      throw err;
    }
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  return {
    config,
    isLoading,
    error,
    updateHeader,
    updateFooter,
    updateOptions,
    setPrinterModel,
    updateSections,
    updateLanguage,
    updateText,
    reload,
  };
};

export type { ReceiptConfig };
