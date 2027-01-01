import { afterEach, describe, expect, it } from 'vitest';
import {
    IDENTITY_PROVIDER_URL,
    INTERNET_IDENTITY_CANISTER_ID,
    LOCAL_IDENTITY_PROVIDER_URL,
    LOCAL_REPLICA,
    authAgentOptions,
    authClientOptions,
    httpAgentOptions,
    identityProvider,
} from './network.js';

const originalNetwork = process.env.ICP_CLI_NETWORK;

afterEach(() => {
    process.env.ICP_CLI_NETWORK = originalNetwork;
});

describe('Internet Identity provider', () => {
    it('names the local authorize URL and canister together', () => {
        process.env.ICP_CLI_NETWORK = 'local';
        expect(identityProvider()).toEqual({
            authorizeUrl: LOCAL_IDENTITY_PROVIDER_URL,
            canisterId: 'rdmx6-jaaaa-aaaaa-aaadq-cai',
        });
        expect(authClientOptions().identityProvider).toEqual(identityProvider());
    });

    it('omits identityProvider on mainnet so Auth 12 uses its defaults', () => {
        process.env.ICP_CLI_NETWORK = 'ic';
        globalThis.window = { location: { origin: 'https://otherland.example' } };
        expect(identityProvider()).toBeUndefined();
        expect(authClientOptions().identityProvider).toBeUndefined();
        expect(IDENTITY_PROVIDER_URL).toBe('https://id.ai/authorize');
    });
});

describe('HttpAgent options', () => {
    it('uses the local replica and fetches a root key only when the cookie has none', () => {
        process.env.ICP_CLI_NETWORK = 'local';
        const identity = { getPrincipal: () => ({ isAnonymous: () => true }) };
        const options = httpAgentOptions(identity);

        expect(options.host).toBe(LOCAL_REPLICA);
        expect(options.identity).toBe(identity);
        expect(options.rootKey).toBeUndefined();
        expect(options.shouldFetchRootKey).toBe(true);
        expect(authAgentOptions()).toEqual({
            host: LOCAL_REPLICA,
            rootKey: undefined,
            shouldFetchRootKey: true,
        });
    });

    it('never fetches a root key on mainnet', () => {
        process.env.ICP_CLI_NETWORK = 'ic';
        globalThis.window = { location: { origin: 'https://otherland.example' } };
        const options = httpAgentOptions(undefined);

        expect(options.host).toBe('https://otherland.example');
        expect(options.rootKey).toBeUndefined();
        expect(options.shouldFetchRootKey).toBe(false);
        expect(authClientOptions().agentOptions.shouldFetchRootKey).toBe(false);
    });
});
