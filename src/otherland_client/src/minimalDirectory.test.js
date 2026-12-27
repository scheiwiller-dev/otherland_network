import { describe, expect, it } from 'vitest';
import {
    administratorOnlyFeatureMessage,
    directorySupports,
    fetchDirectoryInfo,
    listDirectoryNodes,
    MINIMAL_DIRECTORY_CAPABILITIES,
} from './openDirectory.js';

describe('minimal custom directories', () => {
    it('lists nodes from a standard-only directory without administrator methods', async () => {
        const actor = {
            getDirectoryInfo: async () => ({
                name: 'Tiny Atlas',
                description: 'Read-only community directory',
                protocolVersion: '1.0.0',
                capabilities: { ...MINIMAL_DIRECTORY_CAPABILITIES },
            }),
            listNodes: async () => ([{
                canisterId: { toText: () => 'aaaaa-aa' },
                owner: { toText: () => '2vxsx-fae' },
                isPublic: true,
                username: 'guest-host',
                title: [],
            }]),
        };

        const info = await fetchDirectoryInfo(actor);
        expect(info.capabilities).toEqual(MINIMAL_DIRECTORY_CAPABILITIES);
        expect(directorySupports(info.capabilities, 'provisioning')).toBe(false);
        expect(directorySupports(info.capabilities, 'adminManagement')).toBe(false);

        const nodes = await listDirectoryNodes(actor);
        expect(nodes).toHaveLength(1);
        expect(nodes[0].username).toBe('guest-host');
    });

    it('explains administrator-only features without throwing', async () => {
        const actor = {
            getDirectoryInfo: async () => {
                throw new Error('no such method');
            },
        };
        await expect(fetchDirectoryInfo(actor, 'Unknown')).rejects.toThrow(/no such method|Directory/);
        expect(administratorOnlyFeatureMessage('Admin management')).toMatch(/Administrator/);
        expect(() => directorySupports(null, 'provisioning')).not.toThrow();
    });
});
