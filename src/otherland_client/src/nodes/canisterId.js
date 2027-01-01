/** Detect ICP canister/principal ids versus local labels such as TreeHouse. */

import { Principal } from '@icp-sdk/core/principal';

/**
 * True when `value` is an ICP canister/principal id.
 * Local labels such as `TreeHouse` are not canister ids.
 */
export function isCanisterId(value) {
    if (typeof value !== 'string') return false;
    const text = value.trim();
    if (!text || text === 'TreeHouse') return false;
    try {
        Principal.fromText(text);
        return true;
    } catch {
        return false;
    }
}
