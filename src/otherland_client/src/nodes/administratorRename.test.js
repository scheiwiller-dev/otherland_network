import { describe, expect, it } from 'vitest';
import { CANISTER_IDS } from './canisterIds.js';
import { ADMINISTRATOR_UNREACHABLE } from '../network/network.js';
import { ADMIN_CLAIM_TEXT } from '../ui/adminClaim.js';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '../../../..');

describe('administrator rename', () => {
    it('binds the default directory to the administrator canister ID', () => {
        expect(Object.prototype.hasOwnProperty.call(CANISTER_IDS, 'ADMINISTRATOR')).toBe(true);
        expect(Object.prototype.hasOwnProperty.call(CANISTER_IDS, 'CARDINAL')).toBe(false);
        expect(ADMINISTRATOR_UNREACHABLE).toBe('Administrator is unreachable');
        expect(ADMIN_CLAIM_TEXT.title).toMatch(/Administrator/);
        expect(ADMIN_CLAIM_TEXT.offer).toMatch(/administrator/);
    });

    it('names the administrator canister in deploy config', () => {
        const icp = readFileSync(join(root, 'icp.yaml'), 'utf8');
        const mops = readFileSync(join(root, 'mops.toml'), 'utf8');
        expect(icp).toMatch(/name: administrator/);
        expect(icp).not.toMatch(/name: cardinal/);
        expect(mops).toMatch(/canisters\.administrator/);
        expect(mops).toMatch(/administrator\.mo/);
        expect(mops).not.toMatch(/cardinal/);
    });
});
