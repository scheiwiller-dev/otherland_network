/** Open Directory Standard client helpers and Candid IDL. */
import { Actor, HttpAgent } from '@icp-sdk/core/agent';
import { Principal } from '@icp-sdk/core/principal';
import { isCanisterId } from '../canisterId.js';
import { authState, getIdentity } from '../../runtime/userState.js';
import {
    ADMINISTRATOR_CALL_TIMEOUT_MS,
    httpAgentOptions,
    withTimeout,
} from '../../network/network.js';
import {
    DIRECTORY_PAGE_SIZE,
    fetchAllDirectoryPages,
    isDirectoryPage,
    normalizeDirectoryPage,
} from './directoryPage.js';

export const OPEN_DIRECTORY_PROTOCOL_VERSION = '1.1.0';
export const DIRECTORY_UNREACHABLE = 'Directory is unreachable';

export const MINIMAL_DIRECTORY_CAPABILITIES = Object.freeze({
    provisioning: false,
    wasmRegistry: false,
    adminManagement: false,
});

export const ADMINISTRATOR_DIRECTORY_CAPABILITIES = Object.freeze({
    provisioning: true,
    wasmRegistry: true,
    adminManagement: true,
});

/** IDL for the Open Directory Standard. Extra administrator methods are optional. */
export function openDirectoryIdlFactory({ IDL }) {
    const DirectoryCapabilities = IDL.Record({
        provisioning: IDL.Bool,
        wasmRegistry: IDL.Bool,
        adminManagement: IDL.Bool,
    });
    const DirectoryInfo = IDL.Record({
        name: IDL.Text,
        description: IDL.Text,
        protocolVersion: IDL.Text,
        capabilities: DirectoryCapabilities,
    });
    const DirectoryNode = IDL.Record({
        canisterId: IDL.Principal,
        owner: IDL.Principal,
        isPublic: IDL.Bool,
        username: IDL.Text,
        title: IDL.Opt(IDL.Text),
    });
    const DirectoryPage = IDL.Record({
        items: IDL.Vec(DirectoryNode),
        total: IDL.Nat,
        offset: IDL.Nat,
        limit: IDL.Nat,
        hasMore: IDL.Bool,
    });
    return IDL.Service({
        getDirectoryInfo: IDL.Func([], [DirectoryInfo], ['query']),
        listNodes: IDL.Func([IDL.Nat, IDL.Nat], [DirectoryPage], ['query']),
        getNode: IDL.Func([IDL.Principal], [IDL.Opt(DirectoryNode)], ['query']),
        getAccessibleCanisters: IDL.Func(
            [IDL.Nat, IDL.Nat],
            [IDL.Record({
                items: IDL.Vec(IDL.Tuple(IDL.Principal, IDL.Principal, IDL.Bool)),
                total: IDL.Nat,
                offset: IDL.Nat,
                limit: IDL.Nat,
                hasMore: IDL.Bool,
            })],
            ['query'],
        ),
    });
}

/**
 * Principal text.
 * @param {*} value
 * @returns {string}
 */
export function principalText(value) {
    if (!value) return '';
    if (typeof value === 'string') return value;
    if (typeof value.toText === 'function') return value.toText();
    return String(value);
}

/**
 * Optional text.
 * @param {*} value
 * @returns {string}
 */
export function optionalText(value) {
    if (Array.isArray(value)) return value.length ? String(value[0] ?? '') : '';
    if (value == null) return '';
    return String(value);
}

/** Candid `opt nat` arrives as `[]`, `[n]`, `null`, or a bare number. */
export function optionalNat(value) {
    if (Array.isArray(value)) return value.length ? value[0] : null;
    if (value == null || value === '') return null;
    return value;
}

/**
 * Normalize capabilities.
 * @param {object} raw
 * @returns {object}
 */
export function normalizeCapabilities(raw) {
    const source = raw && typeof raw === 'object' ? raw : {};
    return {
        provisioning: Boolean(source.provisioning),
        wasmRegistry: Boolean(source.wasmRegistry),
        adminManagement: Boolean(source.adminManagement),
    };
}

/**
 * Normalize directory info.
 * @param {object} raw
 * @param {string} fallbackName
 * @returns {object}
 */
export function normalizeDirectoryInfo(raw, fallbackName = '') {
    const info = raw && typeof raw === 'object' ? raw : {};
    const name = String(info.name || fallbackName || '').trim();
    return {
        name: name || fallbackName || 'Directory',
        description: String(info.description || '').trim(),
        protocolVersion: String(info.protocolVersion || OPEN_DIRECTORY_PROTOCOL_VERSION).trim(),
        capabilities: normalizeCapabilities(info.capabilities),
        standard: Boolean(info.name || info.protocolVersion || info.capabilities),
    };
}

/**
 * Normalize directory node.
 * @param {number} entry
 * @returns {object}
 */
export function normalizeDirectoryNode(entry) {
    if (!entry) return null;
    if (Array.isArray(entry)) {
        const canisterId = principalText(entry[0]);
        const owner = principalText(entry[1]);
        if (!canisterId) return null;
        return {
            canisterId,
            owner,
            isPublic: Boolean(entry[2]),
            username: owner,
            cycles: null,
            title: '',
            autoUpgrade: false,
        };
    }
    const canisterId = principalText(entry.canisterId);
    if (!canisterId) return null;
    const owner = principalText(entry.owner);
    return {
        canisterId,
        owner,
        isPublic: Boolean(entry.isPublic),
        username: String(entry.username || owner || ''),
        cycles: optionalNat(entry.cycles),
        title: optionalText(entry.title),
        autoUpgrade: Boolean(entry.autoUpgrade),
    };
}

/**
 * Normalize directory nodes.
 * @param {Array} rows
 * @returns {Array}
 */
export function normalizeDirectoryNodes(rows) {
    if (!Array.isArray(rows)) return [];
    return rows.map(normalizeDirectoryNode).filter(Boolean);
}

async function createDirectoryAgent() {
    await authState.ready;
    const identity = getIdentity();
    const options = httpAgentOptions(identity);
    const agent = options.shouldFetchRootKey
        ? await withTimeout(HttpAgent.create(options), ADMINISTRATOR_CALL_TIMEOUT_MS, DIRECTORY_UNREACHABLE)
        : await HttpAgent.create(options);
    return agent;
}

/**
 * Create open directory actor.
 * @param {boolean} canisterId
 * @returns {Promise<*>}
 */
export async function createOpenDirectoryActor(canisterId) {
    if (!isCanisterId(canisterId)) {
        throw new Error('Enter a valid ICP canister ID.');
    }
    const agent = await createDirectoryAgent();
    return Actor.createActor(openDirectoryIdlFactory, {
        agent,
        canisterId,
    });
}

async function callQuery(actor, method, args = []) {
    if (!actor || typeof actor[method] !== 'function') {
        throw new Error(`Directory does not implement ${method}()`);
    }
    return withTimeout(
        actor[method](...args),
        ADMINISTRATOR_CALL_TIMEOUT_MS,
        DIRECTORY_UNREACHABLE,
    );
}

/**
 * Fetch directory info.
 * @param {*} actor
 * @param {string} fallbackName
 * @returns {Promise<object>}
 */
export async function fetchDirectoryInfo(actor, fallbackName = '') {
    try {
        const info = await callQuery(actor, 'getDirectoryInfo');
        return normalizeDirectoryInfo(info, fallbackName);
    } catch (error) {
        if (typeof actor?.getAccessibleCanisters === 'function') {
            try {
                await callQuery(actor, 'getAccessibleCanisters', [0, 20]);
            } catch {
                await callQuery(actor, 'getAccessibleCanisters');
            }
            return {
                name: fallbackName || 'Directory',
                description: '',
                protocolVersion: '',
                capabilities: { ...MINIMAL_DIRECTORY_CAPABILITIES },
                standard: false,
            };
        }
        throw error;
    }
}

async function listNodesPage(actor, offset, limit) {
    try {
        return await callQuery(actor, 'listNodes', [offset, limit]);
    } catch (paginatedError) {
        try {
            return await callQuery(actor, 'listNodes');
        } catch {
            throw paginatedError;
        }
    }
}

/**
 * List nodes from a directory actor.
 * Prefers Open Directory Standard `listNodes()`, then administrator-compatible queries.
 * Walks every page so search and owned-node lookup still see the full directory.
 */
export async function listDirectoryNodes(actor) {
    if (typeof actor?.listNodes === 'function') {
        try {
            const rows = await fetchAllDirectoryPages((offset, limit) => listNodesPage(actor, offset, limit));
            return normalizeDirectoryNodes(isDirectoryPage(rows) ? rows.items : rows);
        } catch (error) {
            if (typeof actor.getAccessibleCanisters !== 'function'
                && typeof actor.getAccessibleCanistersWithDetails !== 'function') {
                throw error;
            }
        }
    }
    if (typeof actor?.getAccessibleCanistersWithDetails === 'function') {
        const rows = await fetchAllDirectoryPages((offset, limit) => (
            callQuery(actor, 'getAccessibleCanistersWithDetails', [offset, limit])
        ));
        return normalizeDirectoryNodes(isDirectoryPage(rows) ? rows.items : rows);
    }
    if (typeof actor?.getAccessibleCanisters === 'function') {
        try {
            const rows = await fetchAllDirectoryPages((offset, limit) => (
                callQuery(actor, 'getAccessibleCanisters', [offset, limit])
            ));
            return normalizeDirectoryNodes(isDirectoryPage(rows) ? rows.items : rows);
        } catch {
            return normalizeDirectoryNodes(await callQuery(actor, 'getAccessibleCanisters'));
        }
    }
    throw new Error('This canister does not implement the Open Directory Standard.');
}

/**
 * List directory nodes page.
 * @param {*} actor
 * @param {number} offset
 * @param {number} limit
 * @returns {Promise<object>}
 */
export async function listDirectoryNodesPage(actor, offset = 0, limit = DIRECTORY_PAGE_SIZE) {
    if (typeof actor?.listNodes === 'function') {
        const raw = await listNodesPage(actor, offset, limit);
        const page = normalizeDirectoryPage(raw, { offset, limit });
        return { ...page, items: normalizeDirectoryNodes(page.items) };
    }
    const all = await listDirectoryNodes(actor);
    const page = normalizeDirectoryPage(all, { offset, limit });
    return { ...page, items: page.items };
}

/**
 * Inspect directory node.
 * @param {*} actor
 * @param {boolean} canisterId
 * @returns {Promise<*|null>}
 */
export async function inspectDirectoryNode(actor, canisterId) {
    if (!isCanisterId(canisterId) || typeof actor?.getNode !== 'function') return null;
    const principal = Principal.fromText(canisterId);
    const node = await callQuery(actor, 'getNode', [principal]);
    const value = Array.isArray(node) ? node[0] : node;
    return value ? normalizeDirectoryNode(value) : null;
}

/**
 * Directory supports.
 * @param {Array} capabilities
 * @param {*} feature
 * @returns {boolean}
 */
export function directorySupports(capabilities, feature) {
    return Boolean(capabilities && capabilities[feature]);
}

/**
 * Administrator only feature message.
 * @param {string} featureLabel
 * @returns {*}
 */
export function administratorOnlyFeatureMessage(featureLabel) {
    return `${featureLabel} is available on the built-in Otherland directory. This custom directory implements the Open Directory Standard for listing nodes, and does not offer Administrator provisioning or admin management.`;
}
