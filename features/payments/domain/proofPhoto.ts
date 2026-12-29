import { randomHex } from '../../../shared/utils/crypto';

/** Folder inside the app's documents directory where transfer photos are kept. */
export const PROOF_DIRECTORY = 'payment-proofs';

/** Unique file name for a new transfer photo. `suffix` lets tests fix the value. */
export function newProofFileName(suffix: string = randomHex(6)): string {
  return `proof-${suffix}.jpg`;
}
