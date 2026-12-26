import { Alert } from 'react-native';
import {
  cancelWebAlert,
  getCurrentWebAlert,
  installWebAlertPolyfill,
  resetWebAlertQueue,
  resolveWebAlert,
  showWebAlert,
  subscribeWebAlerts,
} from './webAlert';

describe('webAlert', () => {
  beforeEach(() => {
    resetWebAlertQueue();
  });

  it('routes Alert.alert into the in-app queue with a default OK button when omitted', () => {
    installWebAlertPolyfill(true);
    Alert.alert('Saved', 'Your changes have been saved.');

    const current = getCurrentWebAlert();
    expect(current).not.toBeNull();
    expect(current?.title).toBe('Saved');
    expect(current?.message).toBe('Your changes have been saved.');
    expect(current?.buttons).toEqual([{ text: 'OK', style: 'default' }]);
  });

  it('preserves all buttons, fires the chosen onPress, and queues multiple alerts in order', () => {
    const onDelete = jest.fn();
    const onCancel = jest.fn();
    const snapshots: Array<string | null> = [];
    const unsubscribe = subscribeWebAlerts(current => snapshots.push(current?.title ?? null));

    showWebAlert('Delete Product', 'Are you sure?', [
      { text: 'Cancel', style: 'cancel', onPress: onCancel },
      { text: 'Delete', style: 'destructive', onPress: onDelete },
    ]);
    showWebAlert('Second Alert', 'Follow-up');

    expect(getCurrentWebAlert()?.title).toBe('Delete Product');
    expect(getCurrentWebAlert()?.buttons).toHaveLength(2);

    resolveWebAlert(getCurrentWebAlert()?.buttons[1]);
    expect(onDelete).toHaveBeenCalledTimes(1);
    expect(onCancel).not.toHaveBeenCalled();
    expect(getCurrentWebAlert()?.title).toBe('Second Alert');

    resolveWebAlert(getCurrentWebAlert()?.buttons[0]);
    expect(getCurrentWebAlert()).toBeNull();
    unsubscribe();
    expect(snapshots).toContain('Delete Product');
    expect(snapshots).toContain('Second Alert');
  });

  it('supports cancelable backdrop dismiss and ignores dismiss when not cancelable', () => {
    const onDismiss = jest.fn();
    showWebAlert('Locked', 'Must choose', [{ text: 'OK' }], { cancelable: false, onDismiss });
    cancelWebAlert();
    expect(getCurrentWebAlert()?.title).toBe('Locked');
    expect(onDismiss).not.toHaveBeenCalled();

    resetWebAlertQueue();
    showWebAlert('Dismissable', 'Tap outside', [{ text: 'OK' }], { cancelable: true, onDismiss });
    cancelWebAlert();
    expect(getCurrentWebAlert()).toBeNull();
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});
