import type { MoreStackParamList } from './types';

export interface BackStackEntry {
  tab: 'Sale' | 'Inventory' | 'More';
  screen?: keyof MoreStackParamList;
}

const stack: BackStackEntry[] = [];
const MAX_STACK_DEPTH = 50;

function isSameEntry(a: BackStackEntry | undefined, b: BackStackEntry): boolean {
  return !!a && a.tab === b.tab && a.screen === b.screen;
}

/** Push a visited screen onto the universal back stack (skips consecutive duplicates). */
export function pushBackEntry(entry: BackStackEntry): void {
  if (isSameEntry(stack[stack.length - 1], entry)) return;
  stack.push(entry);
  if (stack.length > MAX_STACK_DEPTH) {
    stack.shift();
  }
}

/**
 * Remove the current screen from the stack and return the previous screen to go back to.
 * Returns undefined when there is no recorded previous screen.
 */
export function popBackEntry(): BackStackEntry | undefined {
  if (stack.length === 0) return undefined;
  stack.pop();
  return stack[stack.length - 1];
}

/** Peek at the current top of the stack (used by tests). */
export function peekBackEntry(): BackStackEntry | undefined {
  return stack[stack.length - 1];
}

/** Clear the stack (used by tests and logout). */
export function resetBackStack(): void {
  stack.length = 0;
}
