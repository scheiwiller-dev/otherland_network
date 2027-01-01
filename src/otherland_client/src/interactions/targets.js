/**
 * Resolve Object-to-Object emit targets by khet id, folder, tag, or light group.
 */

function text(value, max = 80) {
    return String(value || '').trim().slice(0, max);
}

export function khetTags(khet = {}) {
    if (Array.isArray(khet.tags)) {
        return khet.tags.map((tag) => text(tag, 40)).filter(Boolean);
    }
    if (typeof khet.tags === 'string') {
        return khet.tags.split(',').map((tag) => text(tag, 40)).filter(Boolean);
    }
    return [];
}

function folderMatches(folder, group) {
    if (!folder || !group) return false;
    return folder.folderId === group || folder.name === group;
}

export function khetMatchesGroup(khet, group, folders = []) {
    const key = text(group, 40);
    if (!khet?.khetId || !key) return false;
    if (text(khet.folderId, 80) === key) return true;
    if (text(khet.group, 40) === key || text(khet.targetGroup, 40) === key) return true;
    if (khetTags(khet).includes(key)) return true;
    const folder = (Array.isArray(folders) ? folders : []).find((entry) => folderMatches(entry, key));
    return Boolean(folder && text(khet.folderId, 80) === folder.folderId);
}

export function resolveEmitTargets({
    targetKhetId = '',
    targetGroup = '',
    khets = {},
    folders = [],
    lights = [],
} = {}) {
    const khetId = text(targetKhetId, 80);
    const group = text(targetGroup, 40);
    const lightList = Array.isArray(lights) ? lights : [];
    if (khetId) {
        const lightHit = lightList.some((light) => light?.lightId === khetId);
        return {
            khetIds: lightHit && !khets?.[khetId] ? [] : [khetId],
            lightIds: lightHit ? [khetId] : [],
        };
    }
    if (!group) return { khetIds: [], lightIds: [] };
    const khetIds = [];
    for (const khet of Object.values(khets || {})) {
        if (!khet?.khetId || khet.khetType === 'Avatar') continue;
        if (khetMatchesGroup(khet, group, folders)) khetIds.push(khet.khetId);
    }
    const lightIds = lightList
        .filter((light) => light?.lightId && (light.group === group || light.lightId === group))
        .map((light) => light.lightId);
    return { khetIds, lightIds };
}
