/**
 * Pure Quick Library list helpers so 3D Edit Mode can show My Library
 * and Starter Kit items without a second placement pipeline.
 */
import { filterLibraryEntries, sourceLabel } from '../model.js';
import { filterStarterItems, STARTER_ALL_CATEGORIES } from './catalog.js';
import { listRoomTemplates } from './roomTemplates.js';

export const QUICK_LIBRARY_MINE = 'mine';
export const QUICK_LIBRARY_STARTER = 'starter';
export const QUICK_LIBRARY_TEMPLATES = 'templates';

/**
 * List quick library rows.
 * @param {object} options Fields: source, libraryEntries, query, category.
 * @returns {void}
 */
export function listQuickLibraryRows({
    source = QUICK_LIBRARY_MINE,
    libraryEntries = [],
    query = '',
    category = STARTER_ALL_CATEGORIES,
} = {}) {
    if (source === QUICK_LIBRARY_TEMPLATES) {
        const needle = String(query || '').trim().toLowerCase();
        return listRoomTemplates()
            .filter((template) => {
                if (!needle) return true;
                return [template.name, template.id, template.summary, template.size]
                    .join(' ')
                    .toLowerCase()
                    .includes(needle);
            })
            .map((template) => ({
                id: template.id,
                kind: QUICK_LIBRARY_TEMPLATES,
                label: template.name,
                detail: `${template.size} · Spawn Room`,
            }));
    }
    if (source === QUICK_LIBRARY_STARTER) {
        return filterStarterItems(undefined, { query, category }).map((item) => ({
            id: item.id,
            kind: QUICK_LIBRARY_STARTER,
            label: item.name,
            detail: item.dimensions,
        }));
    }
    return filterLibraryEntries(libraryEntries, { query }).map((entry) => ({
        id: entry.id,
        kind: QUICK_LIBRARY_MINE,
        label: `${entry.name} (${sourceLabel(entry)})`,
        detail: entry.folder || '',
    }));
}
