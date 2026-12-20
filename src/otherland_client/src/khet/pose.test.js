import { describe, expect, it } from 'vitest';
import {
    applyKhetPoseDefaults,
    khetMetadataForCanister,
    normalizeRotation,
    serializeKhetTransform,
} from './pose.js';

describe('khet pose defaults', () => {
    it('treats missing and Candid-null rotation as zeros', () => {
        expect(normalizeRotation(undefined)).toEqual([0, 0, 0]);
        expect(normalizeRotation(null)).toEqual([0, 0, 0]);
        expect(normalizeRotation([])).toEqual([0, 0, 0]);
        expect(normalizeRotation([[0.1, 0.2, 0.3]])).toEqual([0.1, 0.2, 0.3]);
    });

    it('fills rotation on stored TreeHouse khets', () => {
        const khet = applyKhetPoseDefaults({ khetId: 'k1', position: [1, 2, 3], scale: [1, 1, 1] });
        expect(khet.rotation).toEqual([0, 0, 0]);
    });

    it('serializes canister metadata with optional rotation wrapped as opt', () => {
        const metadata = khetMetadataForCanister({
            khetId: 'k1',
            khetType: 'SceneObject',
            position: [1, 0, 0],
            scale: [1, 1, 1],
            rotation: [0, 1.57, 0],
        });
        expect(metadata.rotation).toEqual([[0, 1.57, 0]]);
        expect(serializeKhetTransform({ khetId: 'k1', position: [1, 0, 0], scale: [1, 1, 1] }).rotation)
            .toEqual([0, 0, 0]);
    });
});
