/**
 * Custom scene-object labels. Existing khets without a label fall back to
 * starter names, library names, or a type label.
 */
import { getStarterItem, STARTER_ITEMS } from '../library/starter/catalog.js';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const MAX_KHET_LABEL = 80;

/**
 * Normalize khet label.
 * @param {*} value
 * @returns {string}
 */
export function normalizeKhetLabel(value) {
    const text = String(value || '').trim().replace(/\s+/g, ' ');
    if (!text || UUID_RE.test(text)) return '';
    return text.slice(0, MAX_KHET_LABEL);
}

/**
 * Starter display name.
 * @param {string} starterId
 * @returns {*}
 */
export function starterDisplayName(starterId) {
    const starter = getStarterItem(starterId);
    return starter?.name ? normalizeKhetLabel(starter.name) : '';
}

/**
 * Infer starter id.
 * @param {string} khet
 * @returns {void}
 */
export function inferStarterId(khet = {}) {
    if (khet.starterId && getStarterItem(khet.starterId)) return khet.starterId;
    const haystack = `${khet.khetId || ''} ${khet.hash || ''} ${khet.name || ''}`.toLowerCase();
    const catalogHit = STARTER_ITEMS.find((item) => (
        haystack.includes(item.id) || haystack.includes(item.name.toLowerCase())
    ));
    return catalogHit?.id || '';
}

/** Default label for a newly placed object. */
export function defaultKhetLabel({
    label,
    name,
    starterId,
    libraryName,
    khetType,
} = {}) {
    const custom = normalizeKhetLabel(label);
    if (custom) return custom;
    const named = normalizeKhetLabel(name);
    if (named) return named;
    const starter = starterDisplayName(starterId);
    if (starter) return starter;
    const library = normalizeKhetLabel(libraryName);
    if (library) return library;
    if (khetType === 'InteractiveObject') return 'Interactive Object';
    if (khetType === 'MobileObject') return 'Mobile Object';
    if (khetType === 'Avatar') return 'Avatar';
    return 'Scene Object';
}

/** Display label with fallback for worlds saved before custom labels. */
export function displayKhetLabel(khet = {}) {
    const custom = normalizeKhetLabel(khet.label);
    if (custom) return custom;
    return defaultKhetLabel({
        name: khet.name,
        starterId: inferStarterId(khet),
        libraryName: khet.libraryName,
        khetType: khet.khetType,
    });
}

/**
 * Apply khet label defaults.
 * @param {string} khet
 * @returns {*}
 */
export function applyKhetLabelDefaults(khet) {
    if (!khet || typeof khet !== 'object') return khet;
    khet.label = normalizeKhetLabel(khet.label) || normalizeKhetLabel(khet.name);
    khet.folderId = String(khet.folderId || '').trim().slice(0, 80);
    return khet;
}

const ROLE_PREFIX = {
    wall: 'Wall',
    floor: 'Floor',
    ceiling: 'Ceiling',
    furniture: 'Furniture',
    art: 'Art',
    light: 'Light',
    structure: 'Structure',
    nature: 'Nature',
    prop: 'Prop',
};

/** Descriptive label for a prefabricated room piece. */
export function roomPieceLabel(piece = {}, { index = 1, total = 1 } = {}) {
    const catalogName = starterDisplayName(piece.starterId) || normalizeKhetLabel(piece.starterId) || 'Prop';
    const role = String(piece.role || 'prop');
    const prefix = ROLE_PREFIX[role];
    let base = catalogName;
    if (prefix && !catalogName.toLowerCase().includes(prefix.toLowerCase()) && role !== 'prop') {
        if (role === 'wall' && /door|window|arch/i.test(catalogName)) {
            base = catalogName;
        } else {
            base = `${prefix} · ${catalogName}`;
        }
    }
    if (piece.starterId === 'wall-doorway-4x3') base = 'Entry Door';
    if (piece.starterId === 'wall-window-4x3') base = 'Window Wall';
    if (piece.starterId === 'furniture-wall-switch') base = 'Wall Light Switch';
    if (piece.starterId === 'furniture-lamp-post') base = 'Floor Lamp';
    if (piece.starterId === 'ceiling-light') base = 'Ceiling Light';
    if (total > 1) return normalizeKhetLabel(`${base} ${index}`);
    return normalizeKhetLabel(base);
}

/**
 * Label room pieces.
 * @param {Array} pieces
 * @returns {object}
 */
export function labelRoomPieces(pieces = []) {
    const totals = new Map();
    for (const piece of pieces) {
        const custom = normalizeKhetLabel(piece.label);
        const key = custom || `${piece.starterId || ''}::${piece.role || ''}`;
        totals.set(key, (totals.get(key) || 0) + 1);
    }
    const seen = new Map();
    return pieces.map((piece) => {
        const custom = normalizeKhetLabel(piece.label);
        const key = custom || `${piece.starterId || ''}::${piece.role || ''}`;
        const index = (seen.get(key) || 0) + 1;
        seen.set(key, index);
        const total = totals.get(key) || 1;
        const base = custom || roomPieceLabel(piece, { index: 1, total: 1 });
        return {
            ...piece,
            label: total > 1 ? normalizeKhetLabel(`${base} ${index}`) : normalizeKhetLabel(base),
        };
    });
}
