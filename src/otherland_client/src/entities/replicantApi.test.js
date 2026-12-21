import { describe, expect, it } from 'vitest';
import {
    ReplicantRegistry,
    filterPerceivedEntities,
    onReplicantSay,
    stepMoveToward,
} from './replicantApi.js';

describe('replicant API', () => {
    it('filters perceived entities by perception radius', () => {
        const nearby = filterPerceivedEntities(
            { x: 0, y: 0, z: 0 },
            [
                { id: 'near', position: { x: 3, y: 0, z: 0 } },
                { id: 'edge', position: { x: 12, y: 0, z: 0 } },
                { id: 'far', position: { x: 12.5, y: 0, z: 0 } },
            ],
            12,
        );
        expect(nearby.map((entry) => entry.id)).toEqual(['near', 'edge']);
    });

    it('steers toward a moveTo target and arrives', () => {
        const first = stepMoveToward({ x: 0, y: 0, z: 0 }, { x: 4, y: 0, z: 0 }, 2, 1);
        expect(first.position.x).toBeCloseTo(2, 5);
        expect(first.arrived).toBe(false);

        const registry = new ReplicantRegistry();
        const replicant = registry.spawn({
            id: 'mover',
            position: { x: 0, y: 0, z: 0 },
            attachScene: false,
        });
        replicant.moveTo({ x: 3, y: 0, z: 0 }, 2);
        registry.update(1, {});
        expect(replicant.position.x).toBeCloseTo(2, 5);
        registry.update(1, {});
        expect(replicant.position.x).toBeCloseTo(3, 5);
        expect(replicant.moveTarget).toBeNull();
    });

    it('emits say events for local speech', () => {
        const registry = new ReplicantRegistry();
        const replicant = registry.spawn({ id: 'speaker', attachScene: false, name: 'Echo' });
        const heard = [];
        const stop = onReplicantSay((event) => heard.push(event));
        const event = replicant.say('Hello, traveler.');
        expect(event).toMatchObject({ type: 'say', id: 'speaker', text: 'Hello, traveler.' });
        expect(heard).toHaveLength(1);
        stop();
    });

    it('dispatches external bridge actions and perception payloads', () => {
        const sent = [];
        let inbound = null;
        const transport = {
            send: (event) => sent.push(event),
            subscribe: (handler) => {
                inbound = handler;
                return () => { inbound = null; };
            },
        };
        const registry = new ReplicantRegistry();
        const replicant = registry.spawn({
            id: 'bridged',
            position: { x: 0, y: 0, z: 0 },
            perceptionRadius: 12,
            attachScene: false,
        });
        replicant.connectBridge(transport);
        registry.update(0.016, {
            playerState: { position: { x: 2, y: 0, z: 0 } },
        });
        expect(sent[0]).toMatchObject({ type: 'perception', entityId: 'bridged' });

        inbound({ type: 'moveTo', target: { x: 5, y: 0, z: 0 }, speed: 10 });
        registry.update(1, {});
        expect(replicant.position.x).toBeGreaterThan(0);

        inbound({
            type: 'lookAt',
            target: { x: replicant.position.x, y: 0, z: replicant.position.z + 4 },
        });
        expect(replicant.yaw).toBeCloseTo(0, 5);

        inbound({ type: 'say', text: 'Bridge online' });
        expect(replicant.speech.text).toBe('Bridge online');
    });

    it('despawns and clears registry entities', () => {
        const registry = new ReplicantRegistry();
        registry.spawn({ id: 'a', attachScene: false });
        registry.spawn({ id: 'b', attachScene: false });
        expect(registry.list()).toHaveLength(2);
        expect(registry.despawn('a')).toBe(true);
        expect(registry.list().map((entry) => entry.id)).toEqual(['b']);
        registry.clear();
        expect(registry.list()).toEqual([]);
        expect(registry.despawn('missing')).toBe(false);
    });
});
