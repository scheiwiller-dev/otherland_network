export const NODE_ROLES = ['visitor', 'builder', 'moderator'];

export function roleKey(role) {
    if (!role) return 'visitor';
    if (typeof role === 'string') {
        const key = role.replace(/^#/, '').toLowerCase();
        return NODE_ROLES.includes(key) ? key : 'visitor';
    }
    if (typeof role === 'object') {
        if ('moderator' in role) return 'moderator';
        if ('builder' in role) return 'builder';
        if ('visitor' in role) return 'visitor';
    }
    return 'visitor';
}

export function roleVariant(role) {
    const key = roleKey(role);
    if (key === 'builder') return { builder: null };
    if (key === 'moderator') return { moderator: null };
    return { visitor: null };
}

export function roleLabel(role) {
    const key = roleKey(role);
    if (key === 'builder') return 'Builder';
    if (key === 'moderator') return 'Moderator';
    return 'Visitor';
}

export function roleCanBuild(role) {
    const key = roleKey(role);
    return key === 'builder' || key === 'moderator';
}

export function roleCanModerate(role) {
    return roleKey(role) === 'moderator';
}
