/** Mutable khet editor selection state (shared by khet table + asset UI). */
export let currentEditingKhetId = null;
export let editFormSnapshot = null;

/**
 * Set current editing khet id.
 * @param {string} id
 * @param {*} snapshot
 * @returns {void}
 */
export function setCurrentEditingKhetId(id, snapshot = null) {
    currentEditingKhetId = id;
    editFormSnapshot = snapshot;
}

/**
 * Clear current editing khet id.
 * @returns {void}
 */
export function clearCurrentEditingKhetId() {
    currentEditingKhetId = null;
    editFormSnapshot = null;
}
