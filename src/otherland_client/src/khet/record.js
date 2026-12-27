/** Assemble a khet record from already-resolved GLB bytes and pose. */

export function assembleKhet({
    khetId,
    khetType,
    gltfData,
    hash,
    position,
    scale,
    rotation = [0, 0, 0],
    originalSize,
    animations = [],
    textures = [],
    code = null,
    colliderMode = 'auto',
    name = '',
    label = '',
    folderId = '',
    starterId = '',
}) {
    const resolvedName = String(name || label || '').trim();
    const resolvedLabel = String(label || name || '').trim();
    return {
        khetId,
        khetType,
        name: resolvedName,
        label: resolvedLabel,
        folderId: String(folderId || '').trim(),
        starterId: String(starterId || '').trim(),
        gltfData,
        gltfDataRef: [],
        gltfDataSize: gltfData.byteLength,
        position,
        originalSize,
        scale,
        rotation,
        textures,
        animations,
        code: code ? [code] : [],
        supportedInteractions: ['editProperty'],
        interactionPoints: [],
        hash,
        colliderMode,
    };
}
