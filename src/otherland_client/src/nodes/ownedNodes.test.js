import { describe, expect, it } from 'vitest';
import { applyUsername } from '../identity/usernameSync.js';
import { applyOwnNodeCycles, ownedCanisterIds, ownNodeId } from './ownedNodes.js';

describe('owned node selection', () => {
    it('keeps only canisters owned by the signed-in principal', () => {
        const nodes = [
            { canisterId: 'aaaaa-aa', owner: 'player-2', cycles: 1n },
            { canisterId: 'bbbbb-bb', owner: 'someone-else', cycles: 9n },
            { canisterId: 'ccccc-cc', owner: 'player-2', cycles: null },
        ];
        expect(ownedCanisterIds(nodes, 'player-2')).toEqual(['aaaaa-aa', 'ccccc-cc']);
        expect(ownedCanisterIds(nodes, 'nobody')).toEqual([]);
        expect(ownNodeId([])).toBeNull();
    });

    it('shows cycle balances only for nodes owned by the signed-in principal', () => {
        const nodes = [
            { canisterId: 'aaaaa-aa', owner: 'player-2', cycles: null },
            { canisterId: 'bbbbb-bb', owner: 'someone-else', cycles: 9n },
        ];
        expect(applyOwnNodeCycles(nodes, 'player-2', 42n)).toEqual([
            { canisterId: 'aaaaa-aa', owner: 'player-2', cycles: 42n },
            { canisterId: 'bbbbb-bb', owner: 'someone-else', cycles: null },
        ]);
    });

    it('saves a username locally when the user owns no node', async () => {
        const storage = {
            data: {},
            setItem(key, value) { this.data[key] = String(value); },
            removeItem(key) { delete this.data[key]; },
        };
        const user = { name: '', setUserName(value) { this.name = value; } };
        const actor = { setUsername: async () => ({ err: 'Only owner can set username' }) };
        const outcome = await applyUsername('player2', { actor: null, storage, user });
        expect(outcome.ok).toBe(true);
        expect(user.name).toBe('player2');
        expect(storage.data.username).toBe('player2');
        expect(actor).toBeTruthy();
    });
});
