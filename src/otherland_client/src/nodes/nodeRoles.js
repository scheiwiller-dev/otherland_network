/** User-node roles and legacy role-name mapping. */

export const NODE_ROLES = ['owner', 'admin', 'builder', 'user', 'guest'];
export const ASSIGNABLE_NODE_ROLES = ['admin', 'builder', 'user', 'guest'];

const LEGACY_ROLE_MAP = {
    visitor: 'user',
    moderator: 'admin',
};

export function roleKey(role) {
    if (!role) return 'user';
    if (typeof role === 'string') {
        const raw = role.replace(/^#/, '').toLowerCase();
        const key = LEGACY_ROLE_MAP[raw] || raw;
        return NODE_ROLES.includes(key) ? key : 'user';
    }
    if (typeof role === 'object') {
        if ('owner' in role) return 'owner';
        if ('admin' in role || 'moderator' in role) return 'admin';
        if ('builder' in role) return 'builder';
        if ('guest' in role) return 'guest';
        if ('user' in role || 'visitor' in role) return 'user';
    }
    return 'user';
}

export function roleVariant(role) {
    const key = roleKey(role);
    if (key === 'owner') return { owner: null };
    if (key === 'admin') return { admin: null };
    if (key === 'builder') return { builder: null };
    if (key === 'guest') return { guest: null };
    return { user: null };
}

export function roleLabel(role) {
    const key = roleKey(role);
    if (key === 'owner') return 'Owner';
    if (key === 'admin') return 'Administrator';
    if (key === 'builder') return 'Builder';
    if (key === 'guest') return 'Guest';
    return 'User';
}

export function roleCanBuild(role) {
    const key = roleKey(role);
    return key === 'owner' || key === 'admin' || key === 'builder';
}

export function roleCanModerate(role) {
    const key = roleKey(role);
    return key === 'owner' || key === 'admin';
}

export function roleCanAdmin(role) {
    return roleCanModerate(role);
}

export function roleCanAssignAdmin(role) {
    return roleKey(role) === 'owner';
}

export function roleCanAssignRoles(role) {
    return roleCanModerate(role);
}

export function roleCanManageWorld(role) {
    return roleCanModerate(role);
}

export function roleCanChangeSettings(role) {
    return roleCanModerate(role);
}

export function roleCanInteract(role) {
    return roleKey(role) !== 'guest';
}

export function assignableRolesFor(actorRole) {
    if (roleCanAssignAdmin(actorRole)) return [...ASSIGNABLE_NODE_ROLES];
    if (roleCanAssignRoles(actorRole)) return ['builder', 'user', 'guest'];
    return [];
}
