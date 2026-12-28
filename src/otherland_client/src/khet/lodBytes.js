/** Choose GLB bytes for a full or distant LOD load. LOD never falls back to the full asset. */
export function khetBytes(khet, lod) {
    if (lod) return khet?.lodGltfData || null;
    return khet?.gltfData;
}

/** Distant LOD/proxy representations stay visual-only until promotion. */
export function lodSkipsPhysics(lod) {
    return Boolean(lod);
}
