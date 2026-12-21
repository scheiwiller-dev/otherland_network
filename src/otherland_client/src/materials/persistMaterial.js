/**
 * Persist a khet material config without bloating localStorage.
 * TreeHouse keeps JSON in localKhets and image bytes in KhetCache.
 */
import {
    parseMaterialFromTextures,
    restoreTexturesFromCache,
    serializeMaterialToTextures,
    serializeTexturesForPeer,
    treehouseMetadataFromKhet,
} from './materialConfig.js';

export function assignMaterialToKhet(khet, config, albedoBytes = null) {
    if (!khet) return khet;
    khet.textures = serializeMaterialToTextures(config, albedoBytes, khet.textures);
    return khet;
}

export async function persistTreehouseMaterial(khet, {
    nodeSettings,
    saveToCache,
} = {}) {
    if (!khet || !nodeSettings) return null;
    if (typeof saveToCache === 'function') {
        await saveToCache(khet.khetId, khet);
    }
    const metadata = treehouseMetadataFromKhet(khet);
    nodeSettings.localKhets[khet.khetId] = metadata;
    nodeSettings.saveLocalKhets?.();
    return metadata;
}

export async function persistCanisterMaterial(khet, {
    actor,
    khetMetadataForCanister,
    pose,
} = {}) {
    if (!khet || !actor || typeof actor.updateKhetMetadata !== 'function') return false;
    const result = await actor.updateKhetMetadata(
        khet.khetId,
        khetMetadataForCanister(khet, pose),
    );
    if (result && typeof result === 'object' && 'err' in result) {
        return false;
    }
    return true;
}

export function peerMaterialPayload(khet) {
    return {
        khetId: khet?.khetId || '',
        textures: serializeTexturesForPeer(khet?.textures),
    };
}

export function mergeCachedKhetAssets(metadata, cached) {
    const next = { ...(metadata || {}) };
    if (cached?.gltfData) next.gltfData = cached.gltfData;
    next.textures = restoreTexturesFromCache(metadata?.textures, cached?.textures);
    return next;
}

export function materialStateFromKhet(khet) {
    return parseMaterialFromTextures(khet?.textures);
}
