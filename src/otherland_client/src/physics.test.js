import { describe, expect, it } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';

describe('Rapier physics', () => {
    it('initializes a world, steps a body, and runs the character controller', async () => {
        await RAPIER.init({});
        const world = new RAPIER.World(new RAPIER.Vector3(0, -9.82, 0));
        const eventQueue = new RAPIER.EventQueue(true);

        const body = world.createRigidBody(
            RAPIER.RigidBodyDesc.dynamic().setTranslation(0, 2, 0),
        );
        world.createCollider(RAPIER.ColliderDesc.ball(0.5), body);

        world.step(eventQueue);
        expect(body.translation().y).toBeLessThan(2);

        const controller = world.createCharacterController(0.01);
        controller.setMaxSlopeClimbAngle((45 * Math.PI) / 180);
        controller.setMinSlopeSlideAngle((45 * Math.PI) / 180);
        controller.enableAutostep(0.38, 0.15, true);
        controller.enableSnapToGround(0.35);
        controller.computeColliderMovement(
            body.collider(0),
            new RAPIER.Vector3(0, -0.01, 0),
        );

        expect(controller.numComputedCollisions()).toBeGreaterThanOrEqual(0);
        expect(controller.computedMovement().y).toBeCloseTo(-0.01, 5);
    });
});
