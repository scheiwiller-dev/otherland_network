/**
 * Target-object picker labels for Object-to-Object interaction actions.
 * Custom labels from the scene outliner win; otherwise a readable name
 * plus a short id keeps raw UUIDs out of the editor.
 */
import { displayKhetLabel, normalizeKhetLabel } from '../khet/label.js';

/**
 * Short object id.
 * @param {string} id
 * @returns {string}
 */
export function shortObjectId(id) {
    const text = String(id || '').trim();
    if (!text) return '';
    return text.length <= 8 ? text : text.slice(0, 8);
}

/**
 * Format target picker label.
 * @param {*} object
 * @param {object} options Fields: duplicate.
 * @returns {void}
 */
export function formatTargetPickerLabel(object = {}, { duplicate = false } = {}) {
    const custom = normalizeKhetLabel(object.label || object.customLabel);
    const shortId = shortObjectId(object.khetId || object.lightId || object.id);
    if (custom) return duplicate && shortId ? `${custom} (${shortId})` : custom;
    const readable = displayKhetLabel({
        ...object,
        khetId: object.khetId || object.lightId || object.id,
        name: object.name || object.fixture || '',
    });
    if (readable && shortId) return `${readable} (${shortId})`;
    return readable || shortId || 'Scene Object';
}

/**
 * List target picker options.
 * @param {object} options Fields: khets, lights.
 * @returns {void}
 */
export function listTargetPickerOptions({ khets = {}, lights = [] } = {}) {
    const raw = [];
    for (const khet of Object.values(khets || {})) {
        if (!khet?.khetId || khet.khetType === 'Avatar') continue;
        raw.push({
            id: khet.khetId,
            kind: 'khet',
            source: khet,
        });
    }
    for (const light of Array.isArray(lights) ? lights : []) {
        if (!light?.lightId) continue;
        raw.push({
            id: light.lightId,
            kind: 'light',
            source: {
                lightId: light.lightId,
                khetId: light.lightId,
                label: light.label || '',
                name: light.fixture || (light.kind === 'spot' ? 'Spotlight' : 'Light'),
                khetType: 'SceneObject',
            },
        });
    }
    const counts = new Map();
    for (const item of raw) {
        const custom = normalizeKhetLabel(item.source.label || item.source.customLabel);
        const key = custom || formatTargetPickerLabel(item.source);
        counts.set(key, (counts.get(key) || 0) + 1);
    }
    return raw
        .map((item) => {
            const custom = normalizeKhetLabel(item.source.label || item.source.customLabel);
            const key = custom || formatTargetPickerLabel(item.source);
            return {
                id: item.id,
                kind: item.kind,
                label: formatTargetPickerLabel(item.source, { duplicate: (counts.get(key) || 0) > 1 }),
            };
        })
        .sort((a, b) => a.label.localeCompare(b.label) || a.id.localeCompare(b.id));
}
