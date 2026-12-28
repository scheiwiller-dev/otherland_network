import { refreshNodeList } from '../nodes/nodeManager.js';
import { updateFriendsList } from '../social/friends.js';
import { updateProfileDisplay } from '../identity/user.js';
import { setLibraryActive } from './libraryPanel.js';
import { refreshLibraryPlace } from './libraryPlace.js';
import { refreshAdminDirectory, refreshAuditLog, refreshAdministratorCycles } from './adminPanel.js';
import { refreshAdminNodeStatus } from './adminWasm.js';

const tabs = document.querySelectorAll('.tab');

/**
 * Show a main-menu tab and refresh tab-specific data.
 * Pass `{ refreshNetwork: false }` to show TreeHouse controls without contacting Administrator.
 */
export function showTab(tabId, options = {}) {
    const refreshNetwork = options.refreshNetwork !== false;
    tabs.forEach(tab => {
        tab.style.display = tab.id === tabId ? 'block' : 'none';
    });
    setLibraryActive(tabId === 'library-tab');
    switch (tabId) {
        case 'otherland-tab':
            import('./worldLists.js').then(({ renderWorldLists }) => renderWorldLists()).catch(() => {});
            if (refreshNetwork) {
                refreshNodeList();
                updateFriendsList();
            }
            break;
        case 'profile-tab':
            updateProfileDisplay();
            updateFriendsList();
            break;
        case 'assets-tab':
            refreshLibraryPlace();
            break;
        case 'settings-tab':
            import('./directorySettings.js').then(({ renderDirectorySettings }) => renderDirectorySettings()).catch(() => {});
            break;
        case 'admin-tab':
            refreshAdministratorCycles();
            refreshAdminNodeStatus();
            refreshAdminDirectory();
            refreshAuditLog();
            break;
    }
}

/** Wire sidebar buttons to tab switching. */
export function initTabs() {
    const menuButtons = document.querySelectorAll('#side-bar-buttons button');
    menuButtons.forEach(button => {
        button.addEventListener('click', () => {
            if (button.classList.contains('future-update') || button.disabled) return;
            const tabId = button.id.replace('-btn', '-tab');
            showTab(tabId);
        });
    });
}
