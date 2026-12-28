import { beforeAll, describe, expect, it } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import {
    STRAIGHT_STAIRS_RISER,
    STRAIGHT_STAIRS_STEP_COUNT,
    STRAIGHT_STAIRS_TOTAL_RISE,
    WALKABLE_RAMP_RISE,
    WALKABLE_RAMP_RUN,
} from '../library/starter/architecture.js';
import {
    MAX_SLOPE_CLIMB_DEG,
    MAX_STEP_HEIGHT,
    STARTER_STAIR_RISER,
    STEP_SMOOTH_TIME,
    applyGroundedLocomotion,
    canAutoStep,
    configureAvatarCharacterController,
    createStepSmoother,
    isWalkableSlope,
    probeGrounded,
    slopeAngleDegrees,
    smoothStepHeight,
} from './avatarStep.js';

const AVATAR_RADIUS = 0.9;
const DT = 1 / 60;
const WALK_SPEED = 4;

beforeAll(async () => {
    await RAPIER.init({});
});

function createWorld() {
    const world = new RAPIER.World(new RAPIER.Vector3(0, -9.82, 0));
    const ground = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0, -0.05, 0));
    world.createCollider(RAPIER.ColliderDesc.cuboid(30, 0.05, 30).setFriction(0.8), ground);
    const controller = world.createCharacterController(0.01);
    configureAvatarCharacterController(controller);
    return { world, controller, events: new RAPIER.EventQueue(true) };
}

function addBox(world, { x = 0, y, z = 0, hx, hy, hz }) {
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(x, y, z));
    world.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz).setFriction(0.8), body);
}

function addStraightStairs(world) {
    for (let i = 0; i < STRAIGHT_STAIRS_STEP_COUNT; i += 1) {
        addBox(world, {
            y: i * STRAIGHT_STAIRS_RISER + STRAIGHT_STAIRS_RISER / 2,
            z: -2 + (4 / STRAIGHT_STAIRS_STEP_COUNT) / 2 + i * (4 / STRAIGHT_STAIRS_STEP_COUNT),
            hx: 1,
            hy: STRAIGHT_STAIRS_RISER / 2,
            hz: (4 / STRAIGHT_STAIRS_STEP_COUNT) / 2,
        });
    }
}

function addRamp(world, rise, run, z = 0) {
    const angle = Math.atan(rise / run);
    const length = Math.hypot(rise, run);
    const body = world.createRigidBody(
        RAPIER.RigidBodyDesc.fixed()
            .setTranslation(0, rise / 2, z)
            .setRotation({ x: Math.sin(-angle / 2), y: 0, z: 0, w: Math.cos(-angle / 2) }),
    );
    world.createCollider(RAPIER.ColliderDesc.cuboid(1, 0.05, length / 2).setFriction(0.8), body);
}

function spawnAvatar(world, { y = AVATAR_RADIUS + 0.02, z = -3.2 } = {}) {
    const body = world.createRigidBody(
        RAPIER.RigidBodyDesc.dynamic().setTranslation(0, y, z).lockRotations(),
    );
    world.createCollider(RAPIER.ColliderDesc.ball(AVATAR_RADIUS).setFriction(1), body);
    return body;
}

function settle(world, events, frames = 25) {
    for (let i = 0; i < frames; i += 1) world.step(events);
}

function walk(world, controller, events, body, { frames = 120, dirZ = 1 } = {}) {
    const start = { ...body.translation() };
    let groundedFrames = 0;
    const ys = [];
    for (let i = 0; i < frames; i += 1) {
        world.step(events);
        const grounded = probeGrounded(controller, body.collider(0));
        if (grounded) {
            applyGroundedLocomotion({
                world,
                controller,
                body,
                dx: 0,
                dz: dirZ * WALK_SPEED * DT,
            });
            groundedFrames += 1;
        }
        ys.push(body.translation().y);
    }
    const end = body.translation();
    return {
        startY: start.y,
        endY: end.y,
        endZ: end.z,
        dy: end.y - start.y,
        dz: end.z - start.z,
        maxY: Math.max(...ys),
        groundedFrames,
        ys,
    };
}

describe('avatar step helpers', () => {
    it('matches the Starter Kit Straight Stairs 0.25 m riser', () => {
        expect(STRAIGHT_STAIRS_RISER).toBeCloseTo(0.25, 8);
        expect(STRAIGHT_STAIRS_TOTAL_RISE / STRAIGHT_STAIRS_STEP_COUNT).toBeCloseTo(STARTER_STAIR_RISER, 8);
        expect(STARTER_STAIR_RISER).toBeLessThan(MAX_STEP_HEIGHT);
        expect(MAX_STEP_HEIGHT).toBeGreaterThanOrEqual(0.35);
        expect(MAX_STEP_HEIGHT).toBeLessThanOrEqual(0.40);
    });

    it('treats the Starter Kit ramp as walkable and steep slopes as blocked', () => {
        const rampAngle = slopeAngleDegrees(WALKABLE_RAMP_RISE, WALKABLE_RAMP_RUN);
        expect(rampAngle).toBeGreaterThan(13);
        expect(rampAngle).toBeLessThan(16);
        expect(isWalkableSlope(rampAngle)).toBe(true);
        expect(isWalkableSlope(40)).toBe(true);
        expect(isWalkableSlope(MAX_SLOPE_CLIMB_DEG)).toBe(true);
        expect(isWalkableSlope(50)).toBe(false);
        expect(isWalkableSlope(55)).toBe(false);
    });

    it('allows steps within the height cap and rejects tall obstacles or low ceilings', () => {
        expect(canAutoStep({ obstacleHeight: STARTER_STAIR_RISER })).toBe(true);
        expect(canAutoStep({ obstacleHeight: 0.35 })).toBe(true);
        expect(canAutoStep({ obstacleHeight: 0.50 })).toBe(false);
        expect(canAutoStep({ obstacleHeight: 0.80 })).toBe(false);
        expect(canAutoStep({ obstacleHeight: 1.20 })).toBe(false);
        expect(canAutoStep({
            obstacleHeight: STARTER_STAIR_RISER,
            headroom: 1.7,
            requiredHeadroom: 1.8,
        })).toBe(false);
        expect(canAutoStep({
            obstacleHeight: STARTER_STAIR_RISER,
            headroom: 2.2,
            requiredHeadroom: 1.8,
        })).toBe(true);
    });

    it('smooths a 0.25 m step-up over several frames instead of teleporting', () => {
        const smoother = createStepSmoother(0.9);
        const physicsY = 1.15;
        const samples = [];
        for (let i = 0; i < 24; i += 1) {
            smoothStepHeight(smoother, {
                physicsY,
                dt: DT,
                grounded: true,
                airborne: false,
            });
            samples.push(smoother.visualY);
        }
        expect(samples[0]).toBeGreaterThan(0.9);
        expect(samples[0]).toBeLessThan(physicsY - 0.05);
        expect(samples[0]).not.toBeCloseTo(physicsY, 3);
        expect(smoother.visualY).toBeGreaterThan(1.14);
        expect(smoother.visualY).toBeLessThanOrEqual(physicsY);
        const mid = samples[Math.round(STEP_SMOOTH_TIME / DT) - 1];
        expect(mid).toBeGreaterThan(0.9);
        expect(mid).toBeLessThan(physicsY);
    });

    it('snaps visual height while airborne so jumping is not lagged', () => {
        const smoother = createStepSmoother(0.9);
        smoothStepHeight(smoother, { physicsY: 1.4, dt: DT, grounded: false, airborne: true });
        expect(smoother.visualY).toBeCloseTo(1.4, 8);
    });
});

describe('Rapier auto-step and slopes', () => {
    it('climbs a Starter Kit stair riser and a full Straight Stairs flight', () => {
        const riserWorld = createWorld();
        addBox(riserWorld.world, {
            y: STRAIGHT_STAIRS_RISER / 2,
            z: 0,
            hx: 2,
            hy: STRAIGHT_STAIRS_RISER / 2,
            hz: 2,
        });
        const riserBody = spawnAvatar(riserWorld.world);
        settle(riserWorld.world, riserWorld.events);
        const riser = walk(riserWorld.world, riserWorld.controller, riserWorld.events, riserBody, { frames: 90 });
        expect(riser.maxY).toBeGreaterThan(AVATAR_RADIUS + STRAIGHT_STAIRS_RISER - 0.05);
        expect(riser.endZ).toBeGreaterThan(0.5);

        const stairsWorld = createWorld();
        addStraightStairs(stairsWorld.world);
        const stairsBody = spawnAvatar(stairsWorld.world);
        settle(stairsWorld.world, stairsWorld.events);
        const stairs = walk(stairsWorld.world, stairsWorld.controller, stairsWorld.events, stairsBody, { frames: 160 });
        expect(stairs.maxY).toBeGreaterThan(AVATAR_RADIUS + STRAIGHT_STAIRS_TOTAL_RISE - 0.15);
        expect(stairs.endZ).toBeGreaterThan(1.5);
    });

    it('blocks crates, tables, half-walls, and the 0.5 m raised platform', () => {
        const cases = [
            { name: 'over-cap curb', height: 0.45, hx: 2, hz: 2 },
            { name: 'platform', height: 0.5, hx: 2, hz: 2 },
            { name: 'crate', height: 0.8, hx: 0.4, hz: 0.4 },
            { name: 'table', height: 0.8, hx: 0.8, hz: 0.45 },
            { name: 'half-wall', height: 1.2, hx: 2, hz: 0.125 },
        ];
        for (const obstacle of cases) {
            const { world, controller, events } = createWorld();
            addBox(world, {
                y: obstacle.height / 2,
                z: 0,
                hx: obstacle.hx,
                hy: obstacle.height / 2,
                hz: obstacle.hz,
            });
            const body = spawnAvatar(world);
            settle(world, events);
            const result = walk(world, controller, events, body, { frames: 90 });
            expect(result.maxY, obstacle.name).toBeLessThan(AVATAR_RADIUS + 0.08);
            expect(result.endZ, obstacle.name).toBeLessThan(0);

            const blocked = { ...body.translation() };
            for (let i = 0; i < 30; i += 1) {
                world.step(events);
                if (probeGrounded(controller, body.collider(0))) {
                    applyGroundedLocomotion({
                        world,
                        controller,
                        body,
                        dx: 0,
                        dz: -WALK_SPEED * DT,
                    });
                }
            }
            expect(body.translation().z, `${obstacle.name} leave`).toBeLessThan(blocked.z - 0.4);
        }
    });

    it('refuses to step up when headroom is too low', () => {
        const { world, controller, events } = createWorld();
        addBox(world, {
            y: STRAIGHT_STAIRS_RISER / 2,
            z: 0,
            hx: 2,
            hy: STRAIGHT_STAIRS_RISER / 2,
            hz: 2,
        });
        addBox(world, {
            y: AVATAR_RADIUS * 2 + 0.08,
            z: 0.4,
            hx: 3,
            hy: 0.05,
            hz: 3,
        });
        const body = spawnAvatar(world);
        settle(world, events);
        const result = walk(world, controller, events, body, { frames: 90 });
        expect(result.maxY).toBeLessThan(AVATAR_RADIUS + 0.08);
        expect(result.endZ).toBeLessThan(0);
    });

    it('climbs the walkable ramp and stays planted when standing still', () => {
        const { world, controller, events } = createWorld();
        addRamp(world, WALKABLE_RAMP_RISE, WALKABLE_RAMP_RUN);
        const body = spawnAvatar(world, { z: -3.0 });
        settle(world, events);
        const climbed = walk(world, controller, events, body, { frames: 110 });
        expect(climbed.maxY).toBeGreaterThan(AVATAR_RADIUS + 0.7);
        expect(climbed.endZ).toBeGreaterThan(1.0);

        const stand = spawnAvatar(world, { y: AVATAR_RADIUS + 0.6, z: 0 });
        settle(world, events, 20);
        const start = { ...stand.translation() };
        for (let i = 0; i < 90; i += 1) {
            world.step(events);
            if (probeGrounded(controller, stand.collider(0))) {
                applyGroundedLocomotion({ world, controller, body: stand, dx: 0, dz: 0 });
            }
        }
        const end = stand.translation();
        expect(Math.abs(end.z - start.z)).toBeLessThan(0.05);
        expect(Math.abs(end.y - start.y)).toBeLessThan(0.05);
    });

    it('blocks slopes steeper than the walkable climb angle', () => {
        const rise = Math.tan((50 * Math.PI) / 180) * 2.2;
        const { world, controller, events } = createWorld();
        addRamp(world, rise, 2.2);
        const body = spawnAvatar(world, { z: -2.4 });
        settle(world, events);
        const result = walk(world, controller, events, body, { frames: 100 });
        expect(result.maxY).toBeLessThan(AVATAR_RADIUS + 0.12);
        expect(result.endZ).toBeLessThan(0);
    });

    it('keeps walking on a thin floor slab instead of sticking after a short slide', () => {
        const { world, controller, events } = createWorld();
        const slab = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0, -0.075, 0));
        world.createCollider(RAPIER.ColliderDesc.cuboid(8, 0.075, 8).setFriction(0.8), slab);
        const body = spawnAvatar(world, { z: -6 });
        settle(world, events);
        const start = { ...body.translation() };
        for (let i = 0; i < 90; i += 1) {
            world.step(events);
            if (probeGrounded(controller, body.collider(0))) {
                applyGroundedLocomotion({
                    world,
                    controller,
                    body,
                    dx: 0,
                    dz: WALK_SPEED * DT,
                });
            }
        }
        expect(body.translation().z).toBeGreaterThan(start.z + 3);
    });

    it('walks down stairs while remaining grounded and still allows a jump impulse', () => {
        const { world, controller, events } = createWorld();
        addStraightStairs(world);
        addBox(world, { y: 1.5, z: 3.2, hx: 1.2, hy: 1.5, hz: 1.2 });
        const body = spawnAvatar(world, { y: 3 + AVATAR_RADIUS + 0.02, z: 3.0 });
        settle(world, events, 40);
        const down = walk(world, controller, events, body, { frames: 180, dirZ: -1 });
        expect(down.endY).toBeLessThan(AVATAR_RADIUS + 0.15);
        expect(down.groundedFrames).toBeGreaterThan(150);

        const jumpWorld = createWorld();
        const jumper = spawnAvatar(jumpWorld.world, { z: 0 });
        settle(jumpWorld.world, jumpWorld.events);
        expect(probeGrounded(jumpWorld.controller, jumper.collider(0))).toBe(true);
        jumper.setLinvel({ x: 0, y: 7, z: 0 }, true);
        let maxY = jumper.translation().y;
        for (let i = 0; i < 20; i += 1) {
            jumpWorld.world.step(jumpWorld.events);
            maxY = Math.max(maxY, jumper.translation().y);
        }
        expect(maxY).toBeGreaterThan(AVATAR_RADIUS + 0.8);
        expect(probeGrounded(jumpWorld.controller, jumper.collider(0))).toBe(false);
    });
});
