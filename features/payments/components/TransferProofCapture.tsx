import React, { useRef, useState } from 'react';
import { View, Text, Pressable, StyleSheet, Modal, Image } from 'react-native';
import { CameraView, useCameraPermissions, type CameraCapturedPicture } from 'expo-camera';
import { lightColors, spacing, borderRadius, typography, interactionStyle } from '../../../shared/utils/theme';
import { useTranslate } from '../../../shared/hooks/useTranslate';
import { newProofFileName, PROOF_DIRECTORY } from '../domain/proofPhoto';

interface TransferProofCaptureProps {
  /** Local path of the captured photo, or null when none is taken yet. */
  photoUri: string | null;
  onCapture: (uri: string) => void;
  onClear: () => void;
  disabled?: boolean;
}

/**
 * Takes a photo of a transfer confirmation (InstaPay, Vodafone Cash) with the till camera.
 * The photo is copied into the app's own documents folder and only its path is kept.
 */
export function TransferProofCapture({ photoUri, onCapture, onClear, disabled = false }: TransferProofCaptureProps) {
  const { t } = useTranslate();
  const [open, setOpen] = useState(false);
  const [permission, requestPermission] = useCameraPermissions();
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const cameraRef = useRef<CameraView>(null);

  const takePhoto = async () => {
    if (!cameraRef.current || saving) return;
    setSaving(true);
    setFailed(false);
    try {
      const picture: CameraCapturedPicture | undefined = await cameraRef.current.takePictureAsync({ quality: 0.5 });
      if (!picture?.uri) throw new Error('no picture');
      // Loaded on first use, so screens that only show the checkout do not load the file module
      const FileSystem = await import('expo-file-system/legacy');
      const dir = `${FileSystem.documentDirectory}${PROOF_DIRECTORY}`;
      await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
      const target = `${dir}/${newProofFileName()}`;
      await FileSystem.copyAsync({ from: picture.uri, to: target });
      onCapture(target);
      setOpen(false);
    } catch {
      setFailed(true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.wrap}>
      {photoUri ? (
        <View style={styles.preview}>
          <Image source={{ uri: photoUri }} style={styles.thumb} accessibilityLabel={t('paymentMethods.proof.previewLabel')} />
          <Pressable
            style={state => [styles.button, interactionStyle(state)]}
            onPress={() => setOpen(true)}
            disabled={disabled}
            accessibilityRole="button"
          >
            <Text style={styles.buttonText}>{t('paymentMethods.proof.retake')}</Text>
          </Pressable>
          <Pressable
            style={state => [styles.buttonGhost, interactionStyle(state)]}
            onPress={onClear}
            disabled={disabled}
            accessibilityRole="button"
          >
            <Text style={styles.buttonGhostText}>{t('paymentMethods.proof.remove')}</Text>
          </Pressable>
        </View>
      ) : (
        <Pressable
          style={state => [styles.button, disabled && styles.disabled, interactionStyle(state)]}
          onPress={() => setOpen(true)}
          disabled={disabled}
          accessibilityRole="button"
        >
          <Text style={styles.buttonText}>{t('paymentMethods.proof.take')}</Text>
        </Pressable>
      )}

      <Modal visible={open} animationType="slide" onRequestClose={() => setOpen(false)}>
        <View style={styles.modal}>
          <Text style={styles.title}>{t('paymentMethods.proof.cameraTitle')}</Text>
          {!permission?.granted ? (
            <View style={styles.center}>
              <Text style={styles.body}>{t('paymentMethods.proof.permissionNeeded')}</Text>
              <Pressable style={state => [styles.button, interactionStyle(state)]} onPress={requestPermission} accessibilityRole="button">
                <Text style={styles.buttonText}>{t('paymentMethods.proof.grantPermission')}</Text>
              </Pressable>
            </View>
          ) : (
            <CameraView ref={cameraRef} style={styles.camera} facing="back" />
          )}
          {failed && <Text style={styles.error}>{t('paymentMethods.proof.failed')}</Text>}
          <View style={styles.row}>
            <Pressable
              style={state => [styles.buttonGhost, interactionStyle(state)]}
              onPress={() => setOpen(false)}
              accessibilityRole="button"
            >
              <Text style={styles.buttonGhostText}>{t('common.cancel')}</Text>
            </Pressable>
            {permission?.granted && (
              <Pressable
                style={state => [styles.button, saving && styles.disabled, interactionStyle(state)]}
                onPress={takePhoto}
                disabled={saving}
                accessibilityRole="button"
              >
                <Text style={styles.buttonText}>{t('paymentMethods.proof.capture')}</Text>
              </Pressable>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.sm },
  preview: { gap: spacing.sm, alignItems: 'flex-start' },
  thumb: { width: 120, height: 160, borderRadius: borderRadius.md, backgroundColor: lightColors.divider },
  button: {
    backgroundColor: lightColors.primary,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.md,
    alignItems: 'center',
  },
  buttonText: { color: lightColors.surface, fontWeight: '600', fontSize: typography.fontSize.md },
  buttonGhost: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: lightColors.divider,
    alignItems: 'center',
  },
  buttonGhostText: { color: lightColors.textPrimary, fontWeight: '600', fontSize: typography.fontSize.md },
  disabled: { opacity: 0.5 },
  modal: { flex: 1, backgroundColor: lightColors.surface, padding: spacing.lg, gap: spacing.md },
  title: { fontSize: typography.fontSize.xl, fontWeight: '700', color: lightColors.textPrimary },
  camera: { flex: 1, borderRadius: borderRadius.md, overflow: 'hidden' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md },
  body: { color: lightColors.textSecondary, textAlign: 'center' },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm },
  error: { color: lightColors.error },
});
