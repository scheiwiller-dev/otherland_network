/** In-memory join pick and loaded world avatar config for the current session. */

import { VIEWER_AVATAR_ID } from './policy.js';
import { normalizeAvatarPick } from './picker.js';
import { normalizeAvatarPolicy } from './policy.js';
import { normalizeStandardAvatarList } from './standardList.js';

export const avatarSession = {
    pick: null,
    policy: normalizeAvatarPolicy(),
    standardAvatars: [],
    remember: true,

    setWorldConfig({ policy, standardAvatars } = {}) {
        this.policy = normalizeAvatarPolicy(policy);
        this.standardAvatars = normalizeStandardAvatarList(standardAvatars);
    },

    setPick(pick) {
        this.pick = normalizeAvatarPick(pick);
        return this.pick;
    },

    clearPick() {
        this.pick = null;
    },

    isViewerOnly() {
        return this.pick?.kind === 'viewer' || this.pick?.id === VIEWER_AVATAR_ID;
    },
};
