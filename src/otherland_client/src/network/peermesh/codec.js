/**
 * Peer khet payload codec.
 * Canister BigInts and Principals are not JSON-safe, so TreeHouse sync stringifies
 * them on send and restores typed values on receive.
 */
import { Principal } from '@icp-sdk/core/principal';
import { restoreTexturesFromPeer, serializeTexturesForPeer } from '../../materials/materialConfig.js';

export function asUint8Array(data) {
    if (!data) return null;
    if (data instanceof Uint8Array) return data;
    if (data instanceof ArrayBuffer) return new Uint8Array(data);
    if (ArrayBuffer.isView(data)) {
        return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
    }
    if (Array.isArray(data)) return new Uint8Array(data);
    return null;
}

export function prepareForSending(khet) {
    const prepared = { ...khet };
    if (typeof prepared.gltfDataSize === 'bigint') {
        prepared.gltfDataSize = prepared.gltfDataSize.toString();
    }
    if (Array.isArray(prepared.gltfDataRef) && prepared.gltfDataRef.length === 1 &&
        Array.isArray(prepared.gltfDataRef[0]) && prepared.gltfDataRef[0].length === 3) {
        const [principal, blobId, size] = prepared.gltfDataRef[0];
        prepared.gltfDataRef = [[principal.toText(), blobId, size.toString()]];
    }
    if (prepared.textures) {
        prepared.textures = serializeTexturesForPeer(prepared.textures);
    }
    return prepared;
}

export function restoreAfterReceiving(khet) {
    if (typeof khet.gltfDataSize === 'string') {
        khet.gltfDataSize = BigInt(khet.gltfDataSize);
    }
    if (Array.isArray(khet.gltfDataRef) && khet.gltfDataRef.length === 1 &&
        Array.isArray(khet.gltfDataRef[0]) && khet.gltfDataRef[0].length === 3) {
        const [principalText, blobId, sizeStr] = khet.gltfDataRef[0];
        khet.gltfDataRef = [[Principal.fromText(principalText), blobId, BigInt(sizeStr)]];
    }
    if (khet.gltfData instanceof ArrayBuffer) {
        khet.gltfData = new Uint8Array(khet.gltfData);
    }
    if (khet.textures) {
        khet.textures = restoreTexturesFromPeer(khet.textures);
    }
    return khet;
}
