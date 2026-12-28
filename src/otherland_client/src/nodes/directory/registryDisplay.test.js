import { afterEach, describe, expect, it } from 'vitest';
import {
    DEFAULT_REGISTRY_NAME,
    formatRegistryStatus,
    formatTopbarIdentity,
    getActiveRegistryName,
    registryDisplayName,
    setActiveRegistryName,
} from './registryDisplay.js';

describe('registry top-bar formatting', () => {
    afterEach(() => {
        setActiveRegistryName(DEFAULT_REGISTRY_NAME);
    });

    it('defaults the registry name to Otherland', () => {
        expect(registryDisplayName()).toBe('Otherland');
        expect(registryDisplayName('')).toBe('Otherland');
        expect(formatRegistryStatus({ reachable: true }).title).toBe('Registry: Otherland');
        expect(formatRegistryStatus({ reachable: true }).status).toBe('online');
    });

    it('uses a parameterized registry name for custom or federated directories', () => {
        expect(formatRegistryStatus({ reachable: true, registryName: 'North Hub' }).title)
            .toBe('Registry: North Hub');
        setActiveRegistryName('Federated Atlas');
        expect(getActiveRegistryName()).toBe('Federated Atlas');
        expect(formatRegistryStatus({ reachable: true, registryName: getActiveRegistryName() }).title)
            .toBe('Registry: Federated Atlas');
    });

    it('shows Registry: Not connected when the directory is unreachable', () => {
        const status = formatRegistryStatus({ reachable: false, registryName: 'Otherland' });
        expect(status.title).toBe('Registry: Not connected');
        expect(status.status).toBe('offline');
        expect(status.connected).toBe(false);
    });

    it('keeps a connected world title instead of the registry label', () => {
        expect(formatTopbarIdentity({
            worldConnected: true,
            worldTitle: 'My TreeHouse',
        })).toEqual({ title: 'My TreeHouse', mode: 'world' });
        expect(formatTopbarIdentity({
            worldConnected: false,
            registryReachable: true,
            registryName: 'Otherland',
        }).title).toBe('Registry: Otherland');
        expect(formatTopbarIdentity({
            worldConnected: false,
            registryReachable: false,
        }).title).toBe('Registry: Not connected');
    });
});
