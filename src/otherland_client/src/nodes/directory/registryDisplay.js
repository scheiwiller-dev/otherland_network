/** Parameterized registry label for the idle top bar. */

export const DEFAULT_REGISTRY_NAME = 'Otherland';

let activeRegistryName = DEFAULT_REGISTRY_NAME;

/**
 * Registry display name.
 * @param {string} name
 * @returns {*}
 */
export function registryDisplayName(name = activeRegistryName) {
    const text = String(name ?? '').trim();
    return text || DEFAULT_REGISTRY_NAME;
}

/**
 * Return active registry name.
 * @returns {*}
 */
export function getActiveRegistryName() {
    return registryDisplayName(activeRegistryName);
}

/** Future custom or federated directory canisters set their own display name here. */
export function setActiveRegistryName(name) {
    activeRegistryName = registryDisplayName(name);
    return activeRegistryName;
}

/**
 * Format registry status.
 * @param {object} options Fields: reachable, registryName.
 * @returns {void}
 */
export function formatRegistryStatus({ reachable = true, registryName } = {}) {
    if (!reachable) {
        return {
            title: 'Registry: Not connected',
            status: 'offline',
            connected: false,
        };
    }
    return {
        title: `Registry: ${registryDisplayName(registryName)}`,
        status: 'online',
        connected: true,
    };
}

/**
 * Format topbar identity.
 * @param {object} options Fields: worldConnected, worldTitle, registryReachable, registryName.
 * @returns {void}
 */
export function formatTopbarIdentity({
    worldConnected = false,
    worldTitle = '',
    registryReachable = true,
    registryName,
} = {}) {
    if (worldConnected) {
        return {
            title: String(worldTitle || '').trim() || 'World',
            mode: 'world',
        };
    }
    const registry = formatRegistryStatus({ reachable: registryReachable, registryName });
    return {
        title: registry.title,
        mode: 'registry',
        status: registry.status,
    };
}
