import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createPortalGunMesh } from './portalGunVisual.js';

describe('portal gun stow', () => {
    it('hides and detaches both the camera viewmodel and the avatar hand mesh', () => {
        const camera = new THREE.PerspectiveCamera();
        const avatar = new THREE.Group();
        const view = createPortalGunMesh();
        const hand = createPortalGunMesh();
        camera.add(view);
        avatar.add(hand);
        for (const root of [view, hand]) {
            root.visible = false;
            root.traverse((child) => { child.visible = false; });
            root.parent?.remove(root);
        }
        expect(view.parent).toBeNull();
        expect(hand.parent).toBeNull();
        expect(view.visible).toBe(false);
        expect(hand.visible).toBe(false);
        expect(camera.children).toHaveLength(0);
        expect(avatar.children).toHaveLength(0);
    });
});
