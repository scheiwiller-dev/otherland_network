import { describe, expect, it, vi } from 'vitest';

vi.mock('../../runtime/nodeState.js', () => ({ nodeSettings: { nodeType: 3 } }));
vi.mock('../../nodes/nodeManager.js', () => ({ getUserNodeActor: vi.fn() }));
vi.mock('../../runtime/sceneContext.js', () => ({ sceneObjects: [], viewerState: {} }));
vi.mock('../../khet/controller.js', () => ({ khetController: { khets: {} } }));
vi.mock('../../ui/menuEvents.js', () => ({ userIsInWorld: false }));
vi.mock('../../storage/idbCache.js', () => ({ getFromCache: vi.fn() }));
vi.mock('../../materials/materialConfig.js', () => ({
    restoreTexturesFromCache: vi.fn(),
    restoreTexturesFromPeer: vi.fn(),
}));
vi.mock('../../materials/applyMaterial.js', () => ({ applyKhetMaterials: vi.fn() }));
vi.mock('../../ui/topBarStatus.js', () => ({ showTopBarError: vi.fn() }));

import { shouldShowTreehouseJoinRejected } from './messages.js';

describe('shouldShowTreehouseJoinRejected', () => {
    it('shows the notice only for TreeHouse guests', () => {
        expect(shouldShowTreehouseJoinRejected({ nodeType: 1, isJoined: true })).toBe(true);
        expect(shouldShowTreehouseJoinRejected({ nodeType: 3, isJoined: true })).toBe(false);
        expect(shouldShowTreehouseJoinRejected({ nodeType: 2, isJoined: false })).toBe(false);
        expect(shouldShowTreehouseJoinRejected({ nodeType: 1, isJoined: false })).toBe(false);
    });
});
