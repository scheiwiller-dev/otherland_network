import {
    khetController,
    clearAllKhets,
    updateKhetTable,
    changekhetEditorDrawer,
    saveToCache,
    currentEditingKhetId,
    editFormSnapshot,
    clearCurrentEditingKhetId,
} from '../khet.js';
import { nodeSettings, getUserNodeActor } from '../nodeManager.js';
import { showTab } from './tabs.js';
import { refreshLibraryPlace } from './libraryPlace.js';
import { showNoticeDialog } from './dialogs.js';
import {
    degreesToRadians,
    khetMetadataForCanister,
    normalizeRotation,
    radiansToDegrees,
} from '../khet/pose.js';
import { createLogger } from '../utils/logger.js';

const log = createLogger('ui/nodeAssets');

function readPoseFromForm() {
    const rotX = document.getElementById('rot-x');
    const rotY = document.getElementById('rot-y');
    const rotZ = document.getElementById('rot-z');
    return {
        position: [
            parseFloat(document.getElementById('pos-x').value) || 0,
            parseFloat(document.getElementById('pos-y').value) || 0,
            parseFloat(document.getElementById('pos-z').value) || 0,
        ],
        rotation: degreesToRadians([
            parseFloat(rotX?.value) || 0,
            parseFloat(rotY?.value) || 0,
            parseFloat(rotZ?.value) || 0,
        ]),
        scale: [
            parseFloat(document.getElementById('scale-x').value) || 1,
            parseFloat(document.getElementById('scale-y').value) || 1,
            parseFloat(document.getElementById('scale-z').value) || 1,
        ],
    };
}

function writePoseToForm(position, scale, rotation = [0, 0, 0]) {
    document.getElementById('pos-x').value = position[0];
    document.getElementById('pos-y').value = position[1];
    document.getElementById('pos-z').value = position[2];
    document.getElementById('scale-x').value = scale[0];
    document.getElementById('scale-y').value = scale[1];
    document.getElementById('scale-z').value = scale[2];
    const degrees = radiansToDegrees(normalizeRotation(rotation));
    const rotX = document.getElementById('rot-x');
    const rotY = document.getElementById('rot-y');
    const rotZ = document.getElementById('rot-z');
    if (rotX) rotX.value = degrees[0];
    if (rotY) rotY.value = degrees[1];
    if (rotZ) rotZ.value = degrees[2];
}

/** Edit node/TreeHouse assets and the khet editor save/discard flow. */
export function initNodeAssets() {
    const editNodeBtn = document.getElementById('edit-node-btn');
    if (editNodeBtn) {
        editNodeBtn.addEventListener('click', async () => {
            if (nodeSettings.nodeType == 2) {
                await updateKhetTable();
                document.getElementById('assets-title').innerHTML = 'My Node > Assets';
                showTab('assets-tab');
                await refreshLibraryPlace();
            }
        });
    }

    const clearBtn = document.getElementById('clear-khets-btn');
    if (clearBtn) {
        clearBtn.addEventListener('click', async () => {
            if (nodeSettings.nodeType == 0) {
                await khetController.clearKhet();
                log.info('Khets cleared from treehouse');
            } else if (nodeSettings.nodeType == 2) {
                await clearAllKhets();
                log.info('Khets cleared from node');
            }
            await updateKhetTable();
        });
    }

    const editTreeHouseBtn = document.getElementById('edit-treehouse-btn');
    if (editTreeHouseBtn) {
        editTreeHouseBtn.addEventListener('click', async () => {
            if (nodeSettings.nodeType !== 0) {
                await nodeSettings.changeNode({ type: 0, id: 'TreeHouse' });
            }

            if (nodeSettings.nodeType == 0) {
                await updateKhetTable();
                document.getElementById('assets-title').innerHTML = 'My TreeHouse > Assets';
                showTab('assets-tab');
                await refreshLibraryPlace();
            }
        });
    }

    const discardEditButton = document.getElementById('discard-edit-btn');
    if (discardEditButton) {
        discardEditButton.addEventListener('click', async () => {
            const position = editFormSnapshot?.position ?? [0, 0, 0];
            const scale = editFormSnapshot?.scale ?? [1, 1, 1];
            const rotation = editFormSnapshot?.rotation ?? [0, 0, 0];
            writePoseToForm(position, scale, rotation);

            changekhetEditorDrawer('close');
            document.getElementById('edit-group').style.display = 'none';
            document.getElementById('upload-group').style.display = 'block';

            clearCurrentEditingKhetId();
            await updateKhetTable();
        });
    }

    const saveEditButton = document.getElementById('save-edit-btn');
    if (saveEditButton) {
        saveEditButton.addEventListener('click', async () => {
            if (!currentEditingKhetId) {
                log.error('No Khet selected for editing');
                return;
            }
            const khet = khetController.getKhet(currentEditingKhetId);
            if (!khet) {
                log.error(`Khet ${currentEditingKhetId} not found`);
                return;
            }

            const pose = readPoseFromForm();

            if (nodeSettings.nodeType == 2) {
                const actor = await getUserNodeActor();
                if (!actor) {
                    await showNoticeDialog({ title: 'Node', message: 'Error: Not connected to a node' });
                    return;
                }
                const result = await actor.updateKhetMetadata(
                    khet.khetId,
                    khetMetadataForCanister(khet, pose),
                );
                if (result && typeof result === 'object' && 'err' in result) {
                    await showNoticeDialog({ title: 'Node', message: 'Error: ' + result.err });
                    return;
                }
            }

            khet.position = pose.position;
            khet.rotation = pose.rotation;
            khet.scale = pose.scale;

            if (nodeSettings.nodeType == 0) {
                const { treehouseMetadataFromKhet } = await import('../materials/materialConfig.js');
                const khetMetadata = treehouseMetadataFromKhet(khet);
                nodeSettings.localKhets[khet.khetId] = khetMetadata;
                nodeSettings.saveLocalKhets();

                await saveToCache(khet.khetId, khet);
            }

            khetController.khets[khet.khetId] = khet;

            changekhetEditorDrawer('close');
            document.getElementById('edit-group').style.display = 'none';
            document.getElementById('upload-group').style.display = 'block';
            await updateKhetTable();
            clearCurrentEditingKhetId();
        });
    }
}
