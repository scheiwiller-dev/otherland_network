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
}) {
    return {
        khetId,
        khetType,
        name: String(name || '').trim(),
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
