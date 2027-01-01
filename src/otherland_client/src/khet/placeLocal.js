/**
 * TreeHouse placement. Bytes stay in KhetCache under a new khet id.
 * The Library catalogue is not written here and is not stored in KhetCache.
 */
import { treehouseMetadataFromKhet } from '../materials/materialConfig.js';

/**
 * Save treehouse khet.
 * @param {string} khet
 * @param {object} options Fields: saveToCache, nodeSettings, khetController.
 * @returns {Promise<void>}
 * Side effect: Reads or writes IndexedDB.
 */
export async function saveTreehouseKhet(khet, { saveToCache, nodeSettings, khetController }) {
    await saveToCache(khet.khetId, khet);
    const metadata = treehouseMetadataFromKhet(khet);
    nodeSettings.localKhets[khet.khetId] = metadata;
    nodeSettings.saveLocalKhets();
    khetController.khets[khet.khetId] = khet;
    return metadata;
}
