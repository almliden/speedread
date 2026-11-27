import type { TimingRule } from '../duration';
import { blockPause } from './blockPause';
import { punctuationPause } from './punctuationPause';
import { wordLength } from './wordLength';

/**
 * The active timing rules. Their multipliers are combined, so the order
 * doesn't matter. To add a rule: create a file in this folder and list it here.
 */
export const timingRules: TimingRule[] = [blockPause, punctuationPause, wordLength];
