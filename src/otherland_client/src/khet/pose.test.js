import { describe, expect, it } from 'vitest';
import { IDL } from '@icp-sdk/core/candid';
import {
    applyKhetPoseDefaults,
    candidOptGltfDataRef,
    candidOptText,
    candidOptVec,
    khetMetadataForCanister,
    normalizeRotation,
    serializeKhetTransform,
} from './pose.js';

const TexturesIdl = IDL.Opt(IDL.Vec(IDL.Tuple(IDL.Text, IDL.Vec(IDL.Nat8))));
const AnimationsIdl = IDL.Opt(IDL.Vec(IDL.Text));
const CodeIdl = IDL.Opt(IDL.Text);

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

describe('khetMetadataForCanister Candid opt wrapping', () => {
    const materialBytes = new Uint8Array([123, 125]);
    const rawTextures = [['__otherland_material__.json', materialBytes]];

    it('wraps material-preset textures as opt vec record { text; vec nat8 }', () => {
        const metadata = khetMetadataForCanister({
            khetId: 'lib-1',
            khetType: 'SceneObject',
            position: [0, 0, 0],
            scale: [1, 1, 1],
            textures: rawTextures,
        });

        expect(metadata.textures).toHaveLength(1);
        expect(metadata.textures[0][0][0]).toBe('__otherland_material__.json');
        expect(metadata.textures[0][0][1]).toBeInstanceOf(Uint8Array);

        const encoded = IDL.encode([TexturesIdl], [metadata.textures]);
        const [decoded] = IDL.decode([TexturesIdl], encoded);
        expect(decoded).toHaveLength(1);
        expect(decoded[0][0][0]).toBe('__otherland_material__.json');
        expect(Array.from(decoded[0][0][1])).toEqual([123, 125]);
    });

    it('keeps already-wrapped textures and empty textures valid for Candid', () => {
        const wrapped = khetMetadataForCanister({
            khetId: 'lib-2',
            khetType: 'SceneObject',
            textures: [rawTextures],
        });
        expect(() => IDL.encode([TexturesIdl], [wrapped.textures])).not.toThrow();

        const empty = khetMetadataForCanister({
            khetId: 'lib-3',
            khetType: 'SceneObject',
            textures: [],
        });
        expect(empty.textures).toEqual([]);
        expect(() => IDL.encode([TexturesIdl], [empty.textures])).not.toThrow();
    });

    it('wraps animations, code, and gltfDataRef whether raw or already optional', () => {
        expect(candidOptVec(['idle', 'walk'], (item) => typeof item === 'string')).toEqual([['idle', 'walk']]);
        expect(candidOptVec([['idle']], (item) => typeof item === 'string')).toEqual([['idle']]);
        expect(candidOptText('print(1)')).toEqual(['print(1)']);
        expect(candidOptText(['print(1)'])).toEqual(['print(1)']);
        expect(candidOptText([])).toEqual([]);
        expect(candidOptGltfDataRef(['aaaaa-aa', 'blob', 12n])).toEqual([['aaaaa-aa', 'blob', 12n]]);
        expect(candidOptGltfDataRef([['aaaaa-aa', 'blob', 12n]])).toEqual([['aaaaa-aa', 'blob', 12n]]);

        const metadata = khetMetadataForCanister({
            khetId: 'lib-4',
            khetType: 'SceneObject',
            animations: ['idle'],
            code: ['loop()'],
            gltfDataRef: [],
        });
        expect(metadata.animations).toEqual([['idle']]);
        expect(metadata.code).toEqual(['loop()']);
        expect(metadata.gltfDataRef).toEqual([]);
        expect(() => IDL.encode([AnimationsIdl], [metadata.animations])).not.toThrow();
        expect(() => IDL.encode([CodeIdl], [metadata.code])).not.toThrow();
    });
});
