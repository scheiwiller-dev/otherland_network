/** Grounded avatar locomotion: auto-step, slopes, snap-to-ground, and smoothed visual Y. */
import RAPIER from '@dimforge/rapier3d-compat';

/** Starter Kit Straight Stairs use 3 m / 12 = 0.25 m risers. */
export const STARTER_STAIR_RISER = 0.25;
export const MAX_STEP_HEIGHT = 0.38;
export const MIN_STEP_WIDTH = 0.15;
export const MAX_SLOPE_CLIMB_DEG = 45;
export const MIN_SLOPE_SLIDE_DEG = 45;
export const SNAP_TO_GROUND_DISTANCE = 0.35;
/** Small downward bias so snap-to-ground engages without digging into floors. */
export const GROUND_MOVE_DOWN = 0.001;
export const STEP_SMOOTH_TIME = 0.11;
export const STEP_SNAP_DISTANCE = 0.85;
export const CHARACTER_CONTROLLER_OFFSET = 0.01;

const STEP_HEIGHT_EPSILON = 0.025;
const PROBE_AHEAD_PAD = 0.1;

/**
 * Return the slope angle in degrees from rise over run.
 * @param {number} rise Vertical change.
 * @param {number} run Horizontal change.
 * @returns {number} Angle in degrees, or 90 when the inputs are unusable.
 */
export function slopeAngleDegrees(rise, run) {
    if (!Number.isFinite(rise) || !Number.isFinite(run) || run === 0) return 90;
    return Math.abs(Math.atan(rise / run) * 180 / Math.PI);
}

/**
 * Return whether a slope angle is within the climb limit.
 * @param {number} angleDeg Slope angle in degrees.
 * @param {number} maxClimbDeg Maximum walkable angle.
 * @returns {boolean}
 */
export function isWalkableSlope(angleDeg, maxClimbDeg = MAX_SLOPE_CLIMB_DEG) {
    return Number.isFinite(angleDeg) && angleDeg <= maxClimbDeg + 1e-6;
}

/**
 * Return whether an obstacle is short enough to auto-step and has headroom.
 * @param {object} options Fields: obstacleHeight, maxStepHeight, headroom, requiredHeadroom.
 * @returns {boolean}
 */
export function canAutoStep({
    obstacleHeight,
    maxStepHeight = MAX_STEP_HEIGHT,
    headroom = Infinity,
    requiredHeadroom = 0,
} = {}) {
    if (!Number.isFinite(obstacleHeight) || obstacleHeight <= 0) return false;
    if (obstacleHeight > maxStepHeight + 1e-6) return false;
    if (Number.isFinite(requiredHeadroom) && requiredHeadroom > 0 && headroom + 1e-6 < requiredHeadroom) {
        return false;
    }
    return true;
}

/**
 * Configure avatar character controller.
 * @param {*} controller
 * @returns {*}
 */
export function configureAvatarCharacterController(controller) {
    if (!controller) return controller;
    controller.setMaxSlopeClimbAngle((MAX_SLOPE_CLIMB_DEG * Math.PI) / 180);
    controller.setMinSlopeSlideAngle((MIN_SLOPE_SLIDE_DEG * Math.PI) / 180);
    controller.enableAutostep(MAX_STEP_HEIGHT, MIN_STEP_WIDTH, true);
    controller.enableSnapToGround(SNAP_TO_GROUND_DISTANCE);
    return controller;
}

/**
 * Collider support radius.
 * @param {*} collider
 * @returns {number}
 */
export function colliderSupportRadius(collider) {
    if (!collider) return 0.5;
    if (typeof collider.radius === 'function') {
        const radius = collider.radius();
        if (Number.isFinite(radius) && radius > 0) {
            let halfHeight = 0;
            if (typeof collider.halfHeight === 'function') {
                try {
                    halfHeight = collider.halfHeight() || 0;
                } catch {
                    halfHeight = 0;
                }
            }
            return radius + (Number.isFinite(halfHeight) ? halfHeight : 0);
        }
    }
    return 0.5;
}

/**
 * Sample support height.
 * @param {*} world
 * @param {*} collider
 * @param {number} x
 * @param {number} z
 * @param {number} fromY
 * @param {number} maxDistance
 * @returns {*|null}
 */
export function sampleSupportHeight(world, collider, x, z, fromY, maxDistance = 4) {
    if (!world || typeof world.castRay !== 'function') return null;
    const ray = new RAPIER.Ray({ x, y: fromY, z }, { x: 0, y: -1, z: 0 });
    const hit = world.castRay(
        ray,
        maxDistance,
        true,
        undefined,
        undefined,
        collider || undefined,
    );
    if (!hit) return null;
    return fromY - hit.timeOfImpact;
}

/**
 * Sphere colliders can roll onto obstacles a little taller than Rapier's
 * autostep cap. Probe the support just ahead and keep autostep only when
 * that rise is within MAX_STEP_HEIGHT.
 */
export function obstacleRiseAhead({
    world,
    collider,
    position,
    dx,
    dz,
    radius,
} = {}) {
    const horiz = Math.hypot(dx || 0, dz || 0);
    if (!world || !position || horiz < 1e-6) return 0;
    const supportRadius = Number.isFinite(radius) ? radius : colliderSupportRadius(collider);
    const nx = dx / horiz;
    const nz = dz / horiz;
    const feetY = position.y - supportRadius;
    const fromY = position.y + supportRadius + MAX_STEP_HEIGHT + 0.25;
    // Sample under the footprint, not just the center: a sphere perched on a
    // stair nose still has its origin over the previous tread or floor.
    const footprint = [0, 0.45, 0.8].map((scale) => sampleSupportHeight(
        world,
        collider,
        position.x + nx * supportRadius * scale,
        position.z + nz * supportRadius * scale,
        fromY,
    )).filter((value) => value != null);
    const here = footprint.length ? Math.max(...footprint) : null;

    // Probe just past the collider's leading edge so a 0.9 m sphere does not
    // look two stair treads ahead and mistake the flight for a tall wall.
    let aheadX = position.x + nx * (supportRadius + PROBE_AHEAD_PAD);
    let aheadZ = position.z + nz * (supportRadius + PROBE_AHEAD_PAD);
    const ray = new RAPIER.Ray(
        { x: position.x, y: feetY + 0.06, z: position.z },
        { x: nx, y: 0, z: nz },
    );
    const hit = world.castRay(
        ray,
        supportRadius + 0.22,
        true,
        undefined,
        undefined,
        collider || undefined,
    );
    if (hit) {
        const reach = hit.timeOfImpact + PROBE_AHEAD_PAD;
        aheadX = position.x + nx * reach;
        aheadZ = position.z + nz * reach;
    }

    const ahead = sampleSupportHeight(world, collider, aheadX, aheadZ, fromY);
    if (here == null || ahead == null) return 0;
    return ahead - here;
}

/**
 * Return whether allow autostep.
 * @param {number} rise
 * @param {number} maxStepHeight
 * @returns {boolean}
 */
export function shouldAllowAutostep(rise, maxStepHeight = MAX_STEP_HEIGHT) {
    return !Number.isFinite(rise) || rise <= maxStepHeight + STEP_HEIGHT_EPSILON;
}

/**
 * Probe grounded.
 * @param {*} controller
 * @param {*} collider
 * @param {number} down
 * @returns {boolean}
 */
export function probeGrounded(controller, collider, down = 0.01) {
    if (!controller || !collider) return false;
    controller.computeColliderMovement(collider, new RAPIER.Vector3(0, -Math.abs(down), 0));
    if (typeof controller.computedGrounded === 'function') {
        return controller.computedGrounded();
    }
    for (let i = 0; i < controller.numComputedCollisions(); i += 1) {
        if (controller.computedCollision(i)) return true;
    }
    return false;
}

function applyComputedTranslation(body, movement, { zeroVerticalVelocity = true } = {}) {
    const position = body.translation();
    body.setTranslation({
        x: position.x + movement.x,
        y: position.y + movement.y,
        z: position.z + movement.z,
    }, true);
    if (typeof body.setLinvel === 'function') {
        const velocity = typeof body.linvel === 'function' ? body.linvel() : { x: 0, y: 0, z: 0 };
        body.setLinvel({
            x: 0,
            y: zeroVerticalVelocity ? 0 : velocity.y,
            z: 0,
        }, true);
    }
    body.wakeUp?.();
}

/**
 * Move a grounded avatar with the character controller, applying X/Y/Z so
 * autostep, slopes, and snap-to-ground actually change height.
 */
export function applyGroundedLocomotion({
    world,
    controller,
    body,
    dx = 0,
    dz = 0,
    down = GROUND_MOVE_DOWN,
} = {}) {
    if (!controller || !body) {
        return { x: 0, y: 0, z: 0, grounded: false, stepped: false };
    }
    const collider = body.collider(0);
    const position = body.translation();
    const rise = obstacleRiseAhead({
        world,
        collider,
        position,
        dx,
        dz,
        radius: colliderSupportRadius(collider),
    });
    const allowStep = shouldAllowAutostep(rise);
    if (!allowStep && typeof controller.disableAutostep === 'function') {
        controller.disableAutostep();
    }

    const downBias = Math.abs(down);
    controller.computeColliderMovement(
        collider,
        new RAPIER.Vector3(dx, -downBias, dz),
    );
    let movement = controller.computedMovement();
    const wantedHoriz = Math.hypot(dx, dz);
    const gotHoriz = Math.hypot(movement.x, movement.z);
    // A downward snap bias can wedge a sphere against a wall or floor edge.
    // If we asked to walk but got no horizontal motion, retry without the bias.
    if (wantedHoriz > 1e-5 && gotHoriz < wantedHoriz * 0.05 && downBias > 0) {
        controller.computeColliderMovement(
            collider,
            new RAPIER.Vector3(dx, 0, dz),
        );
        movement = controller.computedMovement();
    }
    applyComputedTranslation(body, movement, { zeroVerticalVelocity: true });

    if (!allowStep) {
        configureAvatarCharacterController(controller);
    }

    return {
        x: movement.x,
        y: movement.y,
        z: movement.z,
        grounded: typeof controller.computedGrounded === 'function'
            ? controller.computedGrounded()
            : true,
        stepped: movement.y > 0.01,
        rise,
        allowStep,
    };
}

/**
 * Create step smoother.
 * @param {number} initialY
 * @returns {object}
 */
export function createStepSmoother(initialY = 0) {
    return {
        visualY: initialY,
        velocity: 0,
        initialized: Number.isFinite(initialY),
    };
}

/**
 * Critically damped vertical follow. Snaps when airborne, jumping, or when
 * the physics body teleports farther than a single step.
 */
export function smoothStepHeight(state, {
    physicsY,
    dt = 1 / 60,
    grounded = true,
    airborne = false,
    snapDistance = STEP_SNAP_DISTANCE,
    smoothTime = STEP_SMOOTH_TIME,
} = {}) {
    const next = state || createStepSmoother(physicsY);
    if (!Number.isFinite(physicsY)) return next;

    const delta = Number.isFinite(dt) && dt > 0 ? dt : 1 / 60;
    if (
        !next.initialized
        || !grounded
        || airborne
        || Math.abs(physicsY - next.visualY) > snapDistance
    ) {
        next.visualY = physicsY;
        next.velocity = 0;
        next.initialized = true;
        return next;
    }

    const time = Math.max(0.0001, smoothTime);
    const omega = 2 / time;
    const x = omega * delta;
    const exp = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
    const change = next.visualY - physicsY;
    const temp = (next.velocity + omega * change) * delta;
    next.velocity = (next.velocity - omega * temp) * exp;
    let output = physicsY + (change + temp) * exp;
    if ((physicsY - next.visualY > 0) === (output > physicsY)) {
        output = physicsY;
        next.velocity = 0;
    }
    next.visualY = output;
    return next;
}

/**
 * Visual avatar Y.
 * @param {object} state
 * @param {number} physicsY
 * @returns {*}
 */
export function visualAvatarY(state, physicsY) {
    if (state && state.initialized && Number.isFinite(state.visualY)) {
        return state.visualY;
    }
    return physicsY;
}
