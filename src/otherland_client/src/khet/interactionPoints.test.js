import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
    attachInteractionPoints,
    DEFAULT_INTERACTION_POINTS,
    ensureKhetInteractionPoints,
    visibleInteractionMarkers,
} from './interactionPoints.js';

describe('hidden interaction-point orbs', () => {
    it('keeps interaction points on the object without adding red marker spheres', () => {
        const object = new THREE.Group();
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial());
        object.add(mesh);
        const khet = { khetId: 'k1', interactionPoints: [] };
        const points = attachInteractionPoints(object, khet);
        expect(points).toHaveLength(DEFAULT_INTERACTION_POINTS.length);
        expect(object.userData.interactionPoints[0].action).toBe('editProperty');
        expect(object.userData.interactionPoints[1].action).toBe('pickupObject');
        expect(object.userData.interactionPoints[1].position).toEqual([1, 1, 1]);
        expect(visibleInteractionMarkers(object)).toEqual([]);
        expect(object.children).toHaveLength(1);
    });

    it('does not invent interaction points for avatars', () => {
        const khet = { khetId: 'avatar-1', khetType: 'Avatar' };
        expect(ensureKhetInteractionPoints(khet, { isAvatar: true })).toEqual([]);
    });

    it('preserves custom interaction points when they already exist', () => {
        const custom = [{ position: [0, 2, 0], type: 'use', content: null, action: 'openDoor' }];
        const khet = { khetId: 'door-1', interactionPoints: custom };
        const object = new THREE.Group();
        attachInteractionPoints(object, khet);
        expect(object.userData.interactionPoints).toBe(custom);
        expect(visibleInteractionMarkers(object)).toEqual([]);
    });
});
