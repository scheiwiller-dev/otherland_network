import { describe, expect, it } from 'vitest';
import { assembleKhet } from './record.js';
import {
    applyKhetLabelDefaults,
    defaultKhetLabel,
    displayKhetLabel,
    labelRoomPieces,
    normalizeKhetLabel,
    roomPieceLabel,
} from './label.js';
import { getRoomTemplate } from '../library/starter/roomTemplates.js';

describe('custom khet labels', () => {
    it('stores a custom label on new khet records', () => {
        const khet = assembleKhet({
            khetId: 'k1',
            khetType: 'SceneObject',
            gltfData: new Uint8Array([1, 2, 3]),
            hash: 'abc',
            position: [0, 0, 0],
            scale: [1, 1, 1],
            originalSize: [1, 1, 1],
            name: 'Oak Chair',
            label: 'Oak Chair',
            starterId: 'furniture-chair',
        });
        expect(khet.label).toBe('Oak Chair');
        expect(khet.starterId).toBe('furniture-chair');
    });

    it('falls back for existing objects that have no label yet', () => {
        expect(displayKhetLabel({
            khetId: '11111111-1111-4111-8111-111111111111',
            khetType: 'SceneObject',
        })).toBe('Scene Object');
        expect(displayKhetLabel({
            khetId: 'k2',
            starterId: 'furniture-sofa',
            khetType: 'SceneObject',
        })).toBe('Sofa');
        expect(displayKhetLabel({
            khetId: 'k3',
            name: 'Library Lantern',
            khetType: 'SceneObject',
        })).toBe('Library Lantern');
        const legacy = applyKhetLabelDefaults({ khetId: 'k4', name: 'Wall Lamp' });
        expect(legacy.label).toBe('Wall Lamp');
        expect(legacy.folderId).toBe('');
    });

    it('uses starter and library names as default labels', () => {
        expect(defaultKhetLabel({ starterId: 'solid-wall-4x3' })).toBe('Solid Wall');
        expect(defaultKhetLabel({ libraryName: 'Uploaded Bust' })).toBe('Uploaded Bust');
        expect(normalizeKhetLabel('  Brass   Lamp  ')).toBe('Brass Lamp');
    });

    it('gives prefabricated room pieces descriptive labels', () => {
        expect(roomPieceLabel({ starterId: 'wall-doorway-4x3', role: 'wall' })).toBe('Entry Door');
        expect(roomPieceLabel({ starterId: 'floor-slab-8x8', role: 'floor' })).toBe('Large Floor Slab');
        const cozy = labelRoomPieces(getRoomTemplate('cozy-room').pieces);
        expect(cozy.every((piece) => piece.label && piece.label !== 'Scene Object')).toBe(true);
        expect(cozy.some((piece) => piece.label === 'Entry Door')).toBe(true);
        expect(cozy.some((piece) => piece.label === 'Wall Light Switch')).toBe(true);
        expect(cozy.some((piece) => piece.label === 'Floor Lamp')).toBe(true);
        expect(cozy.some((piece) => piece.label === 'Reading Chair')).toBe(true);
        expect(cozy.some((piece) => piece.label === 'Room Plaque')).toBe(true);
        expect(cozy.some((piece) => /Sofa/.test(piece.label))).toBe(true);
        const walls = cozy.filter((piece) => piece.starterId === 'solid-wall-4x3');
        expect(walls.length).toBeGreaterThan(1);
        expect(new Set(walls.map((piece) => piece.label)).size).toBe(walls.length);
    });
});
