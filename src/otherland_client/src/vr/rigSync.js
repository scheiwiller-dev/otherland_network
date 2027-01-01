/**
 * Room-scale avatar / controller sync (#30).
 *
 * The XR camera and controllers stay parented to playerRig, so headset tracking
 * already moves the viewpoint. Walking in the physical room must also move the
 * Rapier body and the networked avatar pose. playerRig itself stays at the
 * play-space origin so controller poses remain aligned with the headset.
 */

export function yawFromQuaternion(quaternion) {
    if (!quaternion) return 0;
    const x = quaternion.x || 0;
    const y = quaternion.y || 0;
    const z = quaternion.z || 0;
    const w = quaternion.w == null ? 1 : quaternion.w;
    const siny = 2 * (w * y + z * x);
    const cosy = 1 - 2 * (y * y + x * x);
    return Math.atan2(siny, cosy);
}

export function normalizeAngle(angle) {
    let value = angle;
    while (value > Math.PI) value -= Math.PI * 2;
    while (value < -Math.PI) value += Math.PI * 2;
    return value;
}

export function lerpAngle(from, to, alpha) {
    const delta = normalizeAngle(to - from);
    return normalizeAngle(from + delta * alpha);
}

/** Rotate a rig-local XZ offset into world space using Three.js Y-up yaw. */
export function rotateLocalXZByYaw(local, yaw) {
    const x = local?.x || 0;
    const z = local?.z || 0;
    const cos = Math.cos(yaw || 0);
    const sin = Math.sin(yaw || 0);
    return {
        x: x * cos + z * sin,
        z: -x * sin + z * cos,
    };
}

export function computeHeadsetLocalDelta(previous, current) {
    if (!previous || !current) {
        return { x: 0, z: 0 };
    }
    return {
        x: (current.x || 0) - (previous.x || 0),
        z: (current.z || 0) - (previous.z || 0),
    };
}

export function localDeltaToWorld(localDelta, yaw) {
    return rotateLocalXZByYaw(localDelta, yaw);
}

export function applyRoomScaleDelta(bodyPosition, localDelta, yaw) {
    const world = localDeltaToWorld(localDelta, yaw);
    return {
        x: (bodyPosition?.x || 0) + world.x,
        y: bodyPosition?.y || 0,
        z: (bodyPosition?.z || 0) + world.z,
        delta: world,
    };
}

export function avatarWorldFromPlayspace(rigPosition, headsetLocal, yaw) {
    const offset = rotateLocalXZByYaw(headsetLocal, yaw);
    return {
        x: (rigPosition?.x || 0) + offset.x,
        y: rigPosition?.y || 0,
        z: (rigPosition?.z || 0) + offset.z,
    };
}

export function playspaceOriginFromAvatar(avatarPosition, headsetLocal, yaw) {
    const offset = rotateLocalXZByYaw(headsetLocal, yaw);
    return {
        x: (avatarPosition?.x || 0) - offset.x,
        y: avatarPosition?.y || 0,
        z: (avatarPosition?.z || 0) - offset.z,
    };
}

export function rotatePositionAroundPoint(position, point, yawDelta) {
    const dx = (position?.x || 0) - (point?.x || 0);
    const dz = (position?.z || 0) - (point?.z || 0);
    const cos = Math.cos(yawDelta || 0);
    const sin = Math.sin(yawDelta || 0);
    return {
        x: (point?.x || 0) + dx * cos + dz * sin,
        y: position?.y || 0,
        z: (point?.z || 0) - dx * sin + dz * cos,
    };
}

export function syncAvatarYaw(currentYaw, headsetYaw, alpha = 1) {
    return lerpAngle(currentYaw || 0, headsetYaw || 0, alpha);
}

export function createRigSyncState() {
    return {
        lastHeadsetLocal: null,
        lastYaw: 0,
    };
}

export function resetRigSyncState(state) {
    if (!state) return createRigSyncState();
    state.lastHeadsetLocal = null;
    state.lastYaw = 0;
    return state;
}

/**
 * Compute the room-scale step for one XR frame.
 * The first sample stores the headset pose and emits a zero delta so a
 * session start does not teleport the avatar by the initial tracking offset.
 */
export function stepRoomScale(state, { headsetLocal, headsetYaw, bodyPosition }) {
    const next = state || createRigSyncState();
    const local = {
        x: headsetLocal?.x || 0,
        z: headsetLocal?.z || 0,
    };
    const yaw = headsetYaw || 0;
    const localDelta = computeHeadsetLocalDelta(next.lastHeadsetLocal, local);
    const applied = applyRoomScaleDelta(bodyPosition || { x: 0, y: 0, z: 0 }, localDelta, yaw);
    const avatarYaw = syncAvatarYaw(next.lastYaw, yaw, 1);

    next.lastHeadsetLocal = local;
    next.lastYaw = avatarYaw;

    return {
        localDelta,
        worldDelta: applied.delta,
        bodyPosition: { x: applied.x, y: applied.y, z: applied.z },
        playspaceOrigin: playspaceOriginFromAvatar(applied, local, yaw),
        avatarLocal: { x: local.x, y: 0, z: local.z },
        avatarYaw,
        headsetWorld: avatarWorldFromPlayspace(
            playspaceOriginFromAvatar(applied, local, yaw),
            local,
            yaw,
        ),
    };
}
