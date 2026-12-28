import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
    attachInteractionPoints,
    DEFAULT_INTERACTION_POINTS,
    ensureKhetInteractionPoints,
    visibleInteractionMarkers,
} from './interactionPoints.js';

describe('interaction points on placed objects', () => {
    it('starts newly placed objects with zero interaction points and no marker spheres', () => {
        const object = new THREE.Group();
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial());
        object.add(mesh);
        const khet = { khetId: 'k1', interactionPoints: [] };
        const points = attachInteractionPoints(object, khet);
        expect(DEFAULT_INTERACTION_POINTS).toEqual([]);
        expect(points).toHaveLength(0);
        expect(object.userData.interactionPoints).toEqual([]);
        expect(visibleInteractionMarkers(object)).toEqual([]);
        expect(object.children).toHaveLength(1);
    });

    it('does not invent interaction points for avatars', () => {
        const khet = { khetId: 'avatar-1', khetType: 'Avatar' };
        expect(ensureKhetInteractionPoints(khet, { isAvatar: true })).toEqual([]);
    });

    it('preserves custom interaction points when they already exist', () => {
        const custom = [{
            id: 'ip-door',
            khetId: 'door-1',
            label: 'Open door',
            localOffset: [0, 1, 0.2],
            range: 2,
            trigger: 'use',
            action: { kind: 'behavior', behaviorType: 'door' },
        }];
        const khet = { khetId: 'door-1', interactionPoints: custom };
        const object = new THREE.Group();
        attachInteractionPoints(object, khet);
        expect(object.userData.interactionPoints).toHaveLength(1);
        expect(object.userData.interactionPoints[0].label).toBe('Open door');
        expect(visibleInteractionMarkers(object)).toEqual([]);
    });
});
