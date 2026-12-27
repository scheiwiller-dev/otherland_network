/** Mobile portal gun placement: wall snap within 2m, otherwise ground-snapped and facing the user. */

export const PORTAL_GUN_WALL_RANGE = 2;
export const PORTAL_GUN_WALL_OFFSET = 0.04;
export const PORTAL_GUN_AIR_DISTANCE = 2.2;
export const DEFAULT_WINDOW_WIDTH = 1.2;
export const DEFAULT_WINDOW_HEIGHT = 2.2;

function vec(value, fallback = [0, 0, 0]) {
    if (Array.isArray(value) && value.length >= 3) {
        return [Number(value[0]) || 0, Number(value[1]) || 0, Number(value[2]) || 0];
    }
    return [...fallback];
}

function normalize(value) {
    const [x, y, z] = vec(value);
    const length = Math.hypot(x, y, z) || 1;
    return [x / length, y / length, z / length];
}

/** Euler XYZ that aims local +Z along the surface normal, kept upright on walls. */
export function rotationFromNormal(normal) {
    const n = normalize(normal);
    const yaw = Math.atan2(n[0], n[2]);
    const pitch = Math.atan2(-n[1], Math.hypot(n[0], n[2]));
    return [pitch, yaw, 0];
}

export function facingUserRotation(portalPosition, playerPosition) {
    const dx = (playerPosition?.[0] || 0) - (portalPosition?.[0] || 0);
    const dz = (playerPosition?.[2] || 0) - (portalPosition?.[2] || 0);
    return [0, Math.atan2(dx, dz), 0];
}

export function placePortalGunShot({
    hit = null,
    playerPosition = [0, 0, 0],
    forward = [0, 0, -1],
    groundY = 0,
    height = DEFAULT_WINDOW_HEIGHT,
} = {}) {
    const player = vec(playerPosition);
    const wallNormal = hit?.normal ? normalize(hit.normal) : null;
    const uprightWall = wallNormal && Math.abs(wallNormal[1]) < 0.55;
    if (hit && uprightWall && Number(hit.distance) <= PORTAL_GUN_WALL_RANGE) {
        const normal = normalize(hit.normal || [0, 0, 1]);
        const point = vec(hit.point);
        return {
            mode: 'wall',
            position: [
                point[0] + normal[0] * PORTAL_GUN_WALL_OFFSET,
                point[1] + normal[1] * PORTAL_GUN_WALL_OFFSET,
                point[2] + normal[2] * PORTAL_GUN_WALL_OFFSET,
            ],
            rotation: rotationFromNormal(normal),
        };
    }
    const flat = normalize([forward[0] || 0, 0, forward[2] || -1]);
    const position = [
        player[0] + flat[0] * PORTAL_GUN_AIR_DISTANCE,
        (Number(groundY) || 0) + height / 2,
        player[2] + flat[2] * PORTAL_GUN_AIR_DISTANCE,
    ];
    return {
        mode: 'air',
        position,
        rotation: facingUserRotation(position, player),
    };
}

export function normalizePortalWindow(raw = {}, fallback = {}) {
    const width = Number(raw.windowWidth ?? raw.width ?? fallback.windowWidth);
    const height = Number(raw.windowHeight ?? raw.height ?? fallback.windowHeight);
    return {
        windowWidth: width > 0 ? width : DEFAULT_WINDOW_WIDTH,
        windowHeight: height > 0 ? height : DEFAULT_WINDOW_HEIGHT,
        windowOffset: vec(raw.windowOffset, [
            Number(raw.windowOffsetX) || 0,
            Number(raw.windowOffsetY) || 0,
            Number(raw.windowOffsetZ) || 0,
        ]),
    };
}

/** Place a mobile portal from the active camera, not the player rig. */
export function computeMobilePortalPlacement({
    cameraPosition = [0, 1, -2.5],
    forward = [0, 0, -1],
    groundY = 0,
    hit = null,
    height = DEFAULT_WINDOW_HEIGHT,
} = {}) {
    return placePortalGunShot({
        hit,
        playerPosition: cameraPosition,
        forward,
        groundY,
        height,
    });
}

export function portalWindowWorldPosition(definition = {}) {
    const position = vec(definition.position);
    const offset = vec(definition.windowOffset);
    return [
        position[0] + offset[0],
        position[1] + offset[1],
        position[2] + offset[2],
    ];
}
