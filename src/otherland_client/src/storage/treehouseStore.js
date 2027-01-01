import { applyKhetPoseDefaults } from '../khet/pose.js';

const LOCAL_KHETS_KEY = 'localKhets';
const ENVIRONMENT_KEY = 'treehouseEnvironment';
const PORTALS_KEY = 'treehousePortals';
const SCREENS_KEY = 'treehouseScreens';
const LIFECYCLE_KEY = 'treehouseWorldLifecycle';
const LIGHTS_KEY = 'treehouseLights';
const BEHAVIORS_KEY = 'treehouseBehaviors';
const INTERACTIONS_KEY = 'treehouseInteractions';
const AVATAR_POLICY_KEY = 'treehouseAvatarPolicy';
const STANDARD_AVATARS_KEY = 'treehouseStandardAvatars';
const OUTLINER_FOLDERS_KEY = 'treehouseOutlinerFolders';
const WORLD_STATE_KEY_PREFIX = 'treehouseWorldState';
export const DEFAULT_TREEHOUSE_WORLD_STATE_ID = 'local';

/** localStorage key for one TreeHouse living-world snapshot. */
export function treehouseWorldStateKey(treehouseId = DEFAULT_TREEHOUSE_WORLD_STATE_ID) {
    const id = String(treehouseId || DEFAULT_TREEHOUSE_WORLD_STATE_ID).trim() || DEFAULT_TREEHOUSE_WORLD_STATE_ID;
    return `${WORLD_STATE_KEY_PREFIX}:${id}`;
}

/** Read TreeHouse khet metadata from localStorage. */
export function loadLocalKhets(storage = globalThis.localStorage) {
    if (!storage || typeof storage.getItem !== 'function') return {};
    const saved = storage.getItem(LOCAL_KHETS_KEY);
    if (!saved) return {};
    try {
        const parsed = JSON.parse(saved);
        if (!parsed || typeof parsed !== 'object') return {};
        for (const khet of Object.values(parsed)) {
            applyKhetPoseDefaults(khet);
        }
        return parsed;
    } catch {
        return {};
    }
}

/** Persist TreeHouse khet metadata to localStorage. */
export function saveLocalKhets(localKhets, storage = globalThis.localStorage) {
    if (!storage || typeof storage.setItem !== 'function') return;
    storage.setItem(LOCAL_KHETS_KEY, JSON.stringify(localKhets || {}));
}

/** Read TreeHouse sky, lighting, and fog settings. */
export function loadTreehouseEnvironment(storage = globalThis.localStorage) {
    if (!storage || typeof storage.getItem !== 'function') return {};
    const saved = storage.getItem(ENVIRONMENT_KEY);
    if (!saved) return {};
    try {
        const parsed = JSON.parse(saved);
        return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
        return {};
    }
}

/** Persist TreeHouse sky, lighting, and fog settings. */
export function saveTreehouseEnvironment(environment, storage = globalThis.localStorage) {
    if (!storage || typeof storage.setItem !== 'function') return;
    storage.setItem(ENVIRONMENT_KEY, JSON.stringify(environment || {}));
}

/** Read TreeHouse portal-plane definitions. */
export function loadTreehousePortals(storage = globalThis.localStorage) {
    if (!storage || typeof storage.getItem !== 'function') return [];
    const saved = storage.getItem(PORTALS_KEY);
    if (!saved) return [];
    try {
        const parsed = JSON.parse(saved);
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
}

/** Persist TreeHouse portal-plane definitions. */
export function saveTreehousePortals(portals, storage = globalThis.localStorage) {
    if (!storage || typeof storage.setItem !== 'function') return;
    storage.setItem(PORTALS_KEY, JSON.stringify(Array.isArray(portals) ? portals : []));
}

/** Read TreeHouse in-world screen / billboard definitions. */
export function loadTreehouseScreens(storage = globalThis.localStorage) {
    if (!storage || typeof storage.getItem !== 'function') return [];
    const saved = storage.getItem(SCREENS_KEY);
    if (!saved) return [];
    try {
        const parsed = JSON.parse(saved);
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
}

/** Persist TreeHouse in-world screen / billboard definitions. */
export function saveTreehouseScreens(screens, storage = globalThis.localStorage) {
    if (!storage || typeof storage.setItem !== 'function') return;
    storage.setItem(SCREENS_KEY, JSON.stringify(Array.isArray(screens) ? screens : []));
}

/** Read TreeHouse live / ejecting / editing lifecycle. */
export function loadTreehouseLifecycle(storage = globalThis.localStorage) {
    if (!storage || typeof storage.getItem !== 'function') return { phase: 'live', ejectAt: 0 };
    const saved = storage.getItem(LIFECYCLE_KEY);
    if (!saved) return { phase: 'live', ejectAt: 0 };
    try {
        const parsed = JSON.parse(saved);
        return parsed && typeof parsed === 'object' ? parsed : { phase: 'live', ejectAt: 0 };
    } catch {
        return { phase: 'live', ejectAt: 0 };
    }
}

/** Persist TreeHouse live / ejecting / editing lifecycle. */
export function saveTreehouseLifecycle(lifecycle, storage = globalThis.localStorage) {
    if (!storage || typeof storage.setItem !== 'function') return;
    storage.setItem(LIFECYCLE_KEY, JSON.stringify(lifecycle || { phase: 'live', ejectAt: 0 }));
}

/** Read TreeHouse placeable light metadata. */
export function loadTreehouseLights(storage = globalThis.localStorage) {
    if (!storage || typeof storage.getItem !== 'function') return [];
    const saved = storage.getItem(LIGHTS_KEY);
    if (!saved) return [];
    try {
        const parsed = JSON.parse(saved);
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
}

/** Persist TreeHouse placeable light metadata. */
export function saveTreehouseLights(lights, storage = globalThis.localStorage) {
    if (!storage || typeof storage.setItem !== 'function') return;
    storage.setItem(LIGHTS_KEY, JSON.stringify(Array.isArray(lights) ? lights : []));
}

/** Read TreeHouse interactive behavior metadata. */
export function loadTreehouseBehaviors(storage = globalThis.localStorage) {
    if (!storage || typeof storage.getItem !== 'function') return [];
    const saved = storage.getItem(BEHAVIORS_KEY);
    if (!saved) return [];
    try {
        const parsed = JSON.parse(saved);
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
}

/** Persist TreeHouse interactive behavior metadata. */
export function saveTreehouseBehaviors(behaviors, storage = globalThis.localStorage) {
    if (!storage || typeof storage.setItem !== 'function') return;
    storage.setItem(BEHAVIORS_KEY, JSON.stringify(Array.isArray(behaviors) ? behaviors : []));
}

/** Read TreeHouse unified interaction-point metadata. */
export function loadTreehouseInteractions(storage = globalThis.localStorage) {
    if (!storage || typeof storage.getItem !== 'function') return [];
    const saved = storage.getItem(INTERACTIONS_KEY);
    if (!saved) return [];
    try {
        const parsed = JSON.parse(saved);
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
}

/** Persist TreeHouse unified interaction-point metadata. */
export function saveTreehouseInteractions(points, storage = globalThis.localStorage) {
    if (!storage || typeof storage.setItem !== 'function') return;
    storage.setItem(INTERACTIONS_KEY, JSON.stringify(Array.isArray(points) ? points : []));
}

/** Read TreeHouse avatar policy. Missing values use allow_custom + viewer-only. */
export function loadTreehouseAvatarPolicy(storage = globalThis.localStorage) {
    if (!storage || typeof storage.getItem !== 'function') return null;
    const saved = storage.getItem(AVATAR_POLICY_KEY);
    if (!saved) return null;
    try {
        const parsed = JSON.parse(saved);
        return parsed && typeof parsed === 'object' ? parsed : null;
    } catch {
        return null;
    }
}

/** Persist TreeHouse avatar policy. */
export function saveTreehouseAvatarPolicy(policy, storage = globalThis.localStorage) {
    if (!storage || typeof storage.setItem !== 'function') return;
    storage.setItem(AVATAR_POLICY_KEY, JSON.stringify(policy || {}));
}

/** Read TreeHouse standard avatar list. */
export function loadTreehouseStandardAvatars(storage = globalThis.localStorage) {
    if (!storage || typeof storage.getItem !== 'function') return [];
    const saved = storage.getItem(STANDARD_AVATARS_KEY);
    if (!saved) return [];
    try {
        const parsed = JSON.parse(saved);
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
}

/** Persist TreeHouse standard avatar list. */
export function saveTreehouseStandardAvatars(avatars, storage = globalThis.localStorage) {
    if (!storage || typeof storage.setItem !== 'function') return;
    storage.setItem(STANDARD_AVATARS_KEY, JSON.stringify(Array.isArray(avatars) ? avatars : []));
}

/** Read TreeHouse Scene Outliner folder definitions. Missing key means no folders. */
export function loadTreehouseOutlinerFolders(storage = globalThis.localStorage) {
    if (!storage || typeof storage.getItem !== 'function') return [];
    const saved = storage.getItem(OUTLINER_FOLDERS_KEY);
    if (!saved) return [];
    try {
        const parsed = JSON.parse(saved);
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
}

/** Persist TreeHouse Scene Outliner folder definitions. */
export function saveTreehouseOutlinerFolders(folders, storage = globalThis.localStorage) {
    if (!storage || typeof storage.setItem !== 'function') return;
    storage.setItem(OUTLINER_FOLDERS_KEY, JSON.stringify(Array.isArray(folders) ? folders : []));
}

/** Read persisted TreeHouse interaction state. Missing key means the authored defaults. */
export function loadTreehouseWorldState(storage = globalThis.localStorage, treehouseId = DEFAULT_TREEHOUSE_WORLD_STATE_ID) {
    if (!storage || typeof storage.getItem !== 'function') return [];
    const saved = storage.getItem(treehouseWorldStateKey(treehouseId));
    if (!saved) return [];
    try {
        const parsed = JSON.parse(saved);
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
}

/** Persist TreeHouse interaction state so a later browser boot restores the living world. */
export function saveTreehouseWorldState(entries, storage = globalThis.localStorage, treehouseId = DEFAULT_TREEHOUSE_WORLD_STATE_ID) {
    if (!storage || typeof storage.setItem !== 'function') return;
    storage.setItem(
        treehouseWorldStateKey(treehouseId),
        JSON.stringify(Array.isArray(entries) ? entries : []),
    );
}
