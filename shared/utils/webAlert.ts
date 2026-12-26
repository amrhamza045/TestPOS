import { Alert, Platform, type AlertButton, type AlertOptions } from 'react-native';

export interface AlertDialogRequest {
  id: number;
  title: string;
  message?: string;
  buttons: AlertButton[];
  options?: AlertOptions;
}

type AlertListener = (current: AlertDialogRequest | null) => void;

let nextId = 1;
let queue: AlertDialogRequest[] = [];
const listeners = new Set<AlertListener>();
let polyfillInstalled = false;

function emit(): void {
  const current = queue[0] ?? null;
  for (const listener of listeners) {
    listener(current);
  }
}

export function normalizeAlertButtons(buttons?: AlertButton[]): AlertButton[] {
  if (!buttons || buttons.length === 0) {
    return [{ text: 'OK', style: 'default' }];
  }
  return buttons;
}

/** Enqueue an in-app alert dialog (used by the web/desktop Alert.alert polyfill). */
export function showWebAlert(title: string, message?: string, buttons?: AlertButton[], options?: AlertOptions): void {
  const request: AlertDialogRequest = {
    id: nextId++,
    title,
    message,
    buttons: normalizeAlertButtons(buttons),
    options,
  };
  queue = [...queue, request];
  emit();
}

export function getCurrentWebAlert(): AlertDialogRequest | null {
  return queue[0] ?? null;
}

export function subscribeWebAlerts(listener: AlertListener): () => void {
  listeners.add(listener);
  listener(queue[0] ?? null);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Dismiss the active alert and invoke the chosen button callback after it is
 * removed from the queue (so chained alerts inside onPress open cleanly).
 */
export function resolveWebAlert(button?: AlertButton): void {
  if (queue.length === 0) return;
  queue = queue.slice(1);
  emit();
  button?.onPress?.();
}

/** Dismiss the active alert via backdrop press / cancelable options. */
export function cancelWebAlert(): void {
  const active = queue[0];
  if (!active || !active.options?.cancelable) return;
  const cancelButton = active.buttons.find(b => b.style === 'cancel');
  queue = queue.slice(1);
  emit();
  if (cancelButton?.onPress) {
    cancelButton.onPress();
  } else {
    active.options?.onDismiss?.();
  }
}

/** Reset alert queue (for unit tests). */
export function resetWebAlertQueue(): void {
  queue = [];
  emit();
}

/**
 * Replace React Native Web's no-op Alert.alert with our in-app dialog queue.
 * Safe to call multiple times; does nothing on native iOS/Android.
 */
export function installWebAlertPolyfill(force: boolean = false): void {
  if (polyfillInstalled && !force) return;
  if (Platform.OS !== 'web' && !force) return;
  polyfillInstalled = true;
  Alert.alert = (title: string, message?: string, buttons?: AlertButton[], options?: AlertOptions) => {
    showWebAlert(title, message, buttons, options);
  };
}
