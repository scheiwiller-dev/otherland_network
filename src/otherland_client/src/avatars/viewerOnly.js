/** Viewer-only join: no avatar mesh, first-person fly camera, no missing-avatar warnings. */

import { avatarState } from '../avatar.js';
import { VIEWER_AVATAR_ID } from './policy.js';

export const NO_AVATARS_WARNING = 'No avatars available to select automatically.';

export function applyViewerOnlyState(state = avatarState) {
    state.setAvatarBody(null);
    state.setAvatarMesh(null);
    state.setSelectedAvatarId(VIEWER_AVATAR_ID);
    state.viewerOnly = true;
    if (state.customAvatar?.parent) {
        state.customAvatar.parent.remove(state.customAvatar);
    }
    state.customAvatar = null;
    return state;
}

export function clearViewerOnlyState(state = avatarState) {
    state.viewerOnly = false;
    return state;
}

export function isViewerOnlyActive(state = avatarState) {
    return Boolean(state?.viewerOnly) || state?.selectedAvatarId === VIEWER_AVATAR_ID;
}

export function viewerCameraPose(camera, playerRig) {
    const source = playerRig?.position || camera?.position;
    if (!source) return null;
    return {
        position: { x: source.x, y: source.y, z: source.z },
        quaternion: camera?.quaternion
            ? {
                x: camera.quaternion.x,
                y: camera.quaternion.y,
                z: camera.quaternion.z,
                w: camera.quaternion.w,
            }
            : { x: 0, y: 0, z: 0, w: 1 },
    };
}
