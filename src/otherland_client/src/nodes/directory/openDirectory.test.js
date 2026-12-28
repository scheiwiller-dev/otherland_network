import { describe, expect, it } from 'vitest';
import {
    administratorOnlyFeatureMessage,
    fetchDirectoryInfo,
    listDirectoryNodes,
    normalizeDirectoryInfo,
    normalizeDirectoryNodes,
    optionalNat,
} from './openDirectory.js';

describe('Open Directory Standard client service', () => {
    it('normalizes directory metadata from getDirectoryInfo()', () => {
        expect(normalizeDirectoryInfo({
            name: 'North Hub',
            description: 'Community directory',
            protocolVersion: '1.0.0',
            capabilities: { provisioning: false, wasmRegistry: false, adminManagement: false },
        })).toMatchObject({
            name: 'North Hub',
            description: 'Community directory',
            protocolVersion: '1.0.0',
            capabilities: { provisioning: false, wasmRegistry: false, adminManagement: false },
        });
    });

    it('lists nodes from listNodes() and falls back to getAccessibleCanisters()', async () => {
        const standard = {
            listNodes: async () => ([{
                canisterId: { toText: () => 'aaaaa-aa' },
                owner: { toText: () => '2vxsx-fae' },
                isPublic: true,
                username: 'ada',
                title: ['Hall'],
            }]),
        };
        await expect(listDirectoryNodes(standard)).resolves.toEqual([{
            canisterId: 'aaaaa-aa',
            owner: '2vxsx-fae',
            isPublic: true,
            username: 'ada',
            cycles: null,
            title: 'Hall',
            autoUpgrade: false,
        }]);

        const legacy = {
            getAccessibleCanisters: async () => ([
                [{ toText: () => 'ryjl3-tyaaa-aaaaa-aaaba-cai' }, { toText: () => '2vxsx-fae' }, false],
            ]),
        };
        const rows = await listDirectoryNodes(legacy);
        expect(rows[0].canisterId).toBe('ryjl3-tyaaa-aaaaa-aaaba-cai');
        expect(rows[0].isPublic).toBe(false);
    });

    it('reads getDirectoryInfo() and treats a missing method as a limited directory', async () => {
        const actor = {
            getDirectoryInfo: async () => ({
                name: 'Federated Atlas',
                description: 'Shared worlds',
                protocolVersion: '1.0.0',
                capabilities: { provisioning: false, wasmRegistry: true, adminManagement: false },
            }),
        };
        await expect(fetchDirectoryInfo(actor)).resolves.toMatchObject({
            name: 'Federated Atlas',
            standard: true,
        });

        const limited = {
            getAccessibleCanisters: async () => [],
        };
        await expect(fetchDirectoryInfo(limited, 'Legacy')).resolves.toMatchObject({
            name: 'Legacy',
            standard: false,
            capabilities: { provisioning: false, wasmRegistry: false, adminManagement: false },
        });
    });

    it('normalizes mixed node rows without throwing', () => {
        expect(normalizeDirectoryNodes(null)).toEqual([]);
        expect(administratorOnlyFeatureMessage('Creating a node')).toMatch(/Open Directory Standard/);
    });

    it('treats Candid optional cycles as missing instead of zero', () => {
        expect(optionalNat([])).toBeNull();
        expect(optionalNat([12n])).toBe(12n);
        expect(normalizeDirectoryNodes([{
            canisterId: { toText: () => 'aaaaa-aa' },
            owner: { toText: () => '2vxsx-fae' },
            isPublic: true,
            username: 'ada',
            cycles: [],
        }])[0].cycles).toBeNull();
    });
});
