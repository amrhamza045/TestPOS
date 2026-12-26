import React, { useEffect, useState } from 'react';
import { Modal, View, Text, StyleSheet, TouchableOpacity, ScrollView, Pressable } from 'react-native';
import { borderRadius, elevation, lightColors, spacing, typography } from '../utils/theme';
import {
  cancelWebAlert,
  getCurrentWebAlert,
  installWebAlertPolyfill,
  resolveWebAlert,
  subscribeWebAlerts,
  type AlertDialogRequest,
} from '../utils/webAlert';

/**
 * Global in-app dialog host for Alert.alert calls on web/desktop (Electron),
 * where React Native Web's Alert.alert is otherwise a no-op.
 */
export const AlertDialogHost: React.FC = () => {
  const [active, setActive] = useState<AlertDialogRequest | null>(() => getCurrentWebAlert());

  useEffect(() => {
    installWebAlertPolyfill();
    return subscribeWebAlerts(setActive);
  }, []);

  if (!active) return null;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={cancelWebAlert}>
      <Pressable style={styles.backdrop} onPress={cancelWebAlert}>
        <Pressable style={styles.card} onPress={e => e.stopPropagation()}>
          <Text style={styles.title}>{active.title}</Text>
          {active.message ? (
            <ScrollView style={styles.messageScroll} showsVerticalScrollIndicator={false}>
              <Text style={styles.message}>{active.message}</Text>
            </ScrollView>
          ) : null}

          <View style={styles.buttonRow}>
            {active.buttons.map((button, index) => {
              const isDestructive = button.style === 'destructive';
              const isCancel = button.style === 'cancel';
              return (
                <TouchableOpacity
                  key={`${active.id}-${index}-${button.text ?? 'btn'}`}
                  style={[
                    styles.button,
                    isDestructive && styles.destructiveButton,
                    isCancel && styles.cancelButton,
                    !isDestructive && !isCancel && styles.defaultButton,
                  ]}
                  onPress={() => resolveWebAlert(button)}
                >
                  <Text
                    style={[
                      styles.buttonText,
                      isDestructive && styles.destructiveText,
                      isCancel && styles.cancelText,
                      !isDestructive && !isCancel && styles.defaultText,
                    ]}
                  >
                    {button.text ?? 'OK'}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.lg,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: lightColors.surface,
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
    ...elevation.high,
  },
  title: {
    fontSize: typography.fontSize.lg,
    fontWeight: '700',
    color: lightColors.textPrimary,
    marginBottom: spacing.xs,
  },
  messageScroll: {
    maxHeight: 240,
    marginBottom: spacing.md,
  },
  message: {
    fontSize: typography.fontSize.sm,
    color: lightColors.textSecondary,
    lineHeight: 20,
  },
  buttonRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  button: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: borderRadius.md,
    minWidth: 72,
    alignItems: 'center',
  },
  defaultButton: {
    backgroundColor: lightColors.primary,
  },
  cancelButton: {
    backgroundColor: lightColors.background,
    borderWidth: 1,
    borderColor: lightColors.border,
  },
  destructiveButton: {
    backgroundColor: lightColors.error,
  },
  buttonText: {
    fontSize: typography.fontSize.sm,
    fontWeight: '600',
  },
  defaultText: {
    color: lightColors.surface,
  },
  cancelText: {
    color: lightColors.textPrimary,
  },
  destructiveText: {
    color: lightColors.surface,
  },
});

export default AlertDialogHost;
