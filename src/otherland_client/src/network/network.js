/** Replica URLs, Internet Identity options, timeouts, and unreachable-directory copy. */

import { safeGetCanisterEnv } from '@icp-sdk/core/agent/canister-env';

export const LOCAL_REPLICA = 'http://localhost:8000';
export const LOCAL_IDENTITY_PROVIDER_URL = 'http://id.ai.localhost:8000/authorize';
export const IDENTITY_PROVIDER_URL = 'https://id.ai/authorize';
/** Internet Identity backend that mints delegations. The frontend canister is separate. */
export const INTERNET_IDENTITY_CANISTER_ID = 'rdmx6-jaaaa-aaaaa-aaadq-cai';

/**
 * Return whether local network.
 * @returns {boolean}
 */
export function isLocalNetwork() {
  return process.env.ICP_CLI_NETWORK !== 'ic';
}

/**
 * Agent host.
 * @returns {*}
 */
export function agentHost() {
  return isLocalNetwork() ? LOCAL_REPLICA : window.location.origin;
}

/**
 * Auth 12 names a provider by authorize URL and minting canister together.
 * Mainnet omits the option so the client uses Internet Identity defaults.
 */
export function identityProvider() {
  if (!isLocalNetwork()) return undefined;
  return {
    authorizeUrl: LOCAL_IDENTITY_PROVIDER_URL,
    canisterId: INTERNET_IDENTITY_CANISTER_ID,
  };
}

/** Bound Administrator calls so an unreachable replica cannot stall the client. */
export const ADMINISTRATOR_CALL_TIMEOUT_MS = 4000;
export const ADMINISTRATOR_UNREACHABLE = 'Administrator is unreachable';
export const DIRECTORY_CALL_TIMEOUT_MS = ADMINISTRATOR_CALL_TIMEOUT_MS;
export const DIRECTORY_UNREACHABLE = 'Directory is unreachable';

/**
 * With timeout.
 * @param {*} promise
 * @param {Array} ms
 * @param {string} message
 * @returns {*}
 */
export function withTimeout(promise, ms, message) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(message)), ms);
    promise.then((value) => {
      clearTimeout(timer);
      resolve(value);
    }, (error) => {
      clearTimeout(timer);
      reject(error);
    });
  });
}

function localRootKey() {
  return isLocalNetwork() ? safeGetCanisterEnv()?.IC_ROOT_KEY : undefined;
}

/** Agent options for the current network. Local agents use the asset canister's root key. */
export function httpAgentOptions(identity) {
  const local = isLocalNetwork();
  const rootKey = localRootKey();
  return {
    host: agentHost(),
    identity,
    rootKey,
    // Fetch only on a local replica when the frontend cookie did not supply a key.
    // Mainnet must keep the built-in IC root key and never fetch one at runtime.
    shouldFetchRootKey: local && !rootKey,
  };
}

/** Options for the AuthClient agent that mints and revokes Internet Identity sessions. */
export function authAgentOptions() {
  const { host, rootKey, shouldFetchRootKey } = httpAgentOptions(undefined);
  return { host, rootKey, shouldFetchRootKey };
}

/** AuthClient create options for the current network. */
export function authClientOptions() {
  const provider = identityProvider();
  return {
    ...(provider ? { identityProvider: provider } : {}),
    agentOptions: authAgentOptions(),
  };
}
