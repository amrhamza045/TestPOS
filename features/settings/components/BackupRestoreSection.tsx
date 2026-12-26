import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Alert, Platform } from 'react-native';
import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { db } from '../../../shared/utils/db';
import { Button } from '../../../shared/components/Button';
import { lightColors, spacing, typography, borderRadius, elevation } from '../../../shared/utils/theme';
import { offlineProductService } from '../../catalogue/services/product/platforms/OfflineProductService';
import { offlineCategoryService } from '../../catalogue/services/category/platforms/OfflineCategoryService';
import { syncEventBus } from '../../multi-register/services/sync/SyncEventBus';
import { buildBackupFilename, exportStoreBackup, restoreStoreBackup, validateBackupPayload } from '../services/DataBackupService';

export const BackupRestoreSection: React.FC = () => {
  const [isExporting, setIsExporting] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleExport = async () => {
    setIsExporting(true);
    setStatusMessage(null);
    setErrorMessage(null);
    try {
      const payload = await exportStoreBackup(db);
      const json = JSON.stringify(payload, null, 2);
      const filename = buildBackupFilename();

      if (Platform.OS === 'web' && typeof document !== 'undefined') {
        const blob = new Blob([json], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = filename;
        document.body.appendChild(anchor);
        anchor.click();
        document.body.removeChild(anchor);
        URL.revokeObjectURL(url);
        setStatusMessage(`Backup exported as ${filename}. Store it in a safe place.`);
      } else {
        const baseDir =
          (FileSystem as unknown as { cacheDirectory?: string; documentDirectory?: string }).cacheDirectory ??
          (FileSystem as unknown as { documentDirectory?: string }).documentDirectory ??
          '';
        const fileUri = `${baseDir}${filename}`;
        await FileSystem.writeAsStringAsync(fileUri, json);
        const canShare = await Sharing.isAvailableAsync();
        if (canShare) {
          await Sharing.shareAsync(fileUri, {
            mimeType: 'application/json',
            dialogTitle: 'Export TestPOS Backup',
          });
        }
        setStatusMessage(`Backup saved: ${filename}`);
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to export backup.');
    } finally {
      setIsExporting(false);
    }
  };

  const applyRestoreJson = async (jsonText: string) => {
    setIsRestoring(true);
    setStatusMessage(null);
    setErrorMessage(null);
    try {
      const parsed: unknown = JSON.parse(jsonText);
      const validation = validateBackupPayload(parsed);
      if (!validation.valid) {
        setErrorMessage(validation.error ?? 'Invalid backup file.');
        return;
      }

      const proceed = async () => {
        const result = await restoreStoreBackup(db, parsed);
        if (result.success) {
          // Reload in-memory offline caches and notify open screens so restored
          // products, categories, and stock appear immediately without restart.
          await Promise.all([offlineProductService.initialize(), offlineCategoryService.initialize()]);
          syncEventBus.emit('product:updated', { productId: '*', action: 'update' });
          syncEventBus.emit('inventory:updated', { productId: '*', variantId: '*', quantity: 0 });
          setStatusMessage(
            `Restored ${result.restoredRows} record(s) across ${result.restoredTables} table(s). Products, stock, and orders have been refreshed. Restart the app to refresh all settings (such as currency and tax).`
          );
        } else {
          setErrorMessage(result.error ?? 'Restore failed.');
        }
      };

      const confirmText = `This will replace current store data with ${validation.rowCount ?? 0} record(s) from ${validation.payload?.exportedAt ?? 'this backup'}. Continue?`;
      Alert.alert('Restore Backup', confirmText, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Restore', style: 'destructive', onPress: () => void proceed() },
      ]);
    } catch (err) {
      setErrorMessage(err instanceof Error ? `Invalid JSON backup: ${err.message}` : 'Could not read backup file.');
    } finally {
      setIsRestoring(false);
    }
  };

  const handleRestoreWebFile = () => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') {
      Alert.alert('Restore Backup', 'File restore is currently available on the desktop/web app.');
      return;
    }
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          void applyRestoreJson(reader.result);
        }
      };
      reader.readAsText(file);
    };
    input.click();
  };

  return (
    <ScrollView style={styles.container}>
      <Text style={styles.title}>Backup & Restore</Text>
      <Text style={styles.description}>
        Export a full copy of your local store data (products, variants, stock, orders, returns, customers, users, and settings) as a JSON
        file, or restore from an earlier backup.
      </Text>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Export Backup</Text>
        <Text style={styles.cardText}>Save a dated backup file before updates or at the end of the day. Keep it somewhere private.</Text>
        <Button title={isExporting ? 'Exporting...' : 'Export Store Backup'} onPress={() => void handleExport()} disabled={isExporting} />
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Restore Backup</Text>
        <Text style={styles.cardText}>
          Select a previously exported TestPOS backup file. The file is checked first, and nothing changes if validation or restore fails.
        </Text>
        <Button
          title={isRestoring ? 'Restoring...' : 'Restore from Backup File'}
          variant="outline"
          onPress={handleRestoreWebFile}
          disabled={isRestoring}
        />
      </View>

      {statusMessage && (
        <View style={styles.successBox}>
          <Text style={styles.successText}>{statusMessage}</Text>
        </View>
      )}
      {errorMessage && (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{errorMessage}</Text>
        </View>
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: spacing.lg,
    backgroundColor: lightColors.background,
  },
  title: {
    fontSize: typography.fontSize.xl,
    fontWeight: '700',
    color: lightColors.textPrimary,
    marginBottom: spacing.xs,
  },
  description: {
    fontSize: typography.fontSize.sm,
    color: lightColors.textSecondary,
    lineHeight: 20,
    marginBottom: spacing.lg,
  },
  card: {
    backgroundColor: lightColors.surface,
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
    marginBottom: spacing.md,
    ...elevation.low,
  },
  cardTitle: {
    fontSize: typography.fontSize.md,
    fontWeight: '600',
    color: lightColors.textPrimary,
    marginBottom: spacing.xs,
  },
  cardText: {
    fontSize: typography.fontSize.sm,
    color: lightColors.textSecondary,
    marginBottom: spacing.md,
    lineHeight: 20,
  },
  successBox: {
    backgroundColor: lightColors.success + '15',
    borderRadius: borderRadius.md,
    padding: spacing.md,
    marginTop: spacing.sm,
  },
  successText: {
    color: lightColors.success,
    fontSize: typography.fontSize.sm,
    fontWeight: '500',
  },
  errorBox: {
    backgroundColor: lightColors.error + '15',
    borderRadius: borderRadius.md,
    padding: spacing.md,
    marginTop: spacing.sm,
  },
  errorText: {
    color: lightColors.error,
    fontSize: typography.fontSize.sm,
    fontWeight: '500',
  },
});

export default BackupRestoreSection;
