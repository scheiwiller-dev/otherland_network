/**
 * Session clipboard for Material & Texture copy / paste.
 * Holds a cloned config plus optional albedo bytes; nothing is uploaded.
 */
import {
    cloneMaterialSnapshot,
    materialSnapshotsEqual,
} from './materialConfig.js';

let clipboard = null;

function copySnapshot(config, albedo) {
    const snapshot = cloneMaterialSnapshot(config, albedo);
    return {
        config: snapshot.config,
        albedo: snapshot.albedo ? new Uint8Array(snapshot.albedo) : null,
    };
}

/**
 * Copy material to clipboard.
 * @param {object} config
 * @param {*} albedo
 * @returns {*}
 */
export function copyMaterialToClipboard(config, albedo = null) {
    clipboard = copySnapshot(config, albedo);
    return copySnapshot(clipboard.config, clipboard.albedo);
}

/**
 * Peek material clipboard.
 * @returns {*|null}
 */
export function peekMaterialClipboard() {
    if (!clipboard) return null;
    return copySnapshot(clipboard.config, clipboard.albedo);
}

/**
 * Return whether the value has material clipboard.
 * @returns {boolean}
 */
export function hasMaterialClipboard() {
    return Boolean(clipboard);
}

/**
 * Clear material clipboard.
 * @returns {void}
 */
export function clearMaterialClipboard() {
    clipboard = null;
}

/**
 * Clipboard matches.
 * @param {object} config
 * @param {*} albedo
 * @returns {boolean}
 */
export function clipboardMatches(config, albedo = null) {
    if (!clipboard) return false;
    return materialSnapshotsEqual(clipboard, cloneMaterialSnapshot(config, albedo));
}

/**
 * Similar khet ids.
 * @param {Array} khets
 * @param {string} sourceKhet
 * @returns {boolean}
 */
export function similarKhetIds(khets, sourceKhet) {
    if (!sourceKhet?.khetId) return [];
    const sourceHash = sourceKhet.hash || '';
    const sourceSize = Array.isArray(sourceKhet.originalSize) ? sourceKhet.originalSize : null;
    return Object.values(khets || {})
        .filter((khet) => {
            if (!khet?.khetId || khet.khetId === sourceKhet.khetId) return false;
            if (khet.khetType === 'Avatar') return false;
            if (sourceHash && khet.hash && khet.hash === sourceHash) return true;
            if (!sourceHash && sourceSize && Array.isArray(khet.originalSize)) {
                return sourceSize.every((value, index) => Math.abs(value - khet.originalSize[index]) < 1e-4);
            }
            return false;
        })
        .map((khet) => khet.khetId);
}
