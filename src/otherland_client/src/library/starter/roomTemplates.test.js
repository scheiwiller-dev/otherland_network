import { describe, expect, it } from 'vitest';
import { getStarterItem } from './catalog.js';
import { isProceduralPreset } from '../../materials/proceduralTextures.js';
import {
    ROOM_TEMPLATE_IDS,
    getRoomTemplate,
    listRoomTemplates,
    offsetTemplatePieces,
    requiredTrimeshIds,
    validateRoomTemplate,
} from './roomTemplates.js';
import { listQuickLibraryRows, QUICK_LIBRARY_TEMPLATES } from './quickLibrary.js';

describe('starter room templates', () => {
    it('lists four named templates with pieces', () => {
        const listed = listRoomTemplates();
        expect(listed.map((entry) => entry.id)).toEqual(ROOM_TEMPLATE_IDS);
        expect(listed).toHaveLength(4);
        for (const entry of listed) {
            expect(entry.name).toBeTruthy();
            expect(entry.summary).toBeTruthy();
            expect(entry.pieceCount).toBeGreaterThan(8);
        }
    });

    it('uses valid starter ids, poses, procedural materials, and trimesh openings', () => {
        for (const id of ROOM_TEMPLATE_IDS) {
            const template = getRoomTemplate(id);
            const result = validateRoomTemplate(template);
            expect(result.errors, id).toEqual([]);
            expect(result.ok, id).toBe(true);
            for (const piece of template.pieces) {
                const item = getStarterItem(piece.starterId);
                expect(item, piece.starterId).toBeTruthy();
                expect(piece.position).toHaveLength(3);
                expect(piece.rotation).toHaveLength(3);
                expect(piece.scale).toEqual([1, 1, 1]);
                if (piece.material) expect(isProceduralPreset(piece.material)).toBe(true);
            }
            for (const trimeshId of requiredTrimeshIds(template)) {
                expect(getStarterItem(trimeshId).colliderMode).toBe('trimesh');
            }
        }
    });

    it('keeps cozy, gallery, courtyard, and sci-fi layouts walkable and furnished', () => {
        const cozy = getRoomTemplate('cozy-room');
        expect(cozy.pieces.some((piece) => piece.starterId === 'floor-slab-8x8')).toBe(true);
        expect(cozy.pieces.some((piece) => piece.starterId === 'wall-doorway-4x3')).toBe(true);
        expect(cozy.pieces.some((piece) => piece.starterId === 'wall-window-4x3')).toBe(true);
        expect(cozy.pieces.some((piece) => piece.starterId === 'furniture-sofa')).toBe(true);
        expect(cozy.pieces.some((piece) => piece.starterId === 'furniture-picture-frame')).toBe(true);
        expect(cozy.pieces.filter((piece) => piece.role === 'ceiling')).toHaveLength(4);

        const gallery = getRoomTemplate('gallery-hall');
        expect(gallery.pieces.filter((piece) => piece.starterId === 'furniture-picture-frame').length).toBeGreaterThanOrEqual(6);
        expect(gallery.pieces.some((piece) => piece.starterId === 'archway-4x3')).toBe(true);
        expect(gallery.pieces.some((piece) => piece.starterId === 'furniture-pedestal')).toBe(true);

        const courtyard = getRoomTemplate('courtyard-pavilion');
        expect(courtyard.pieces.some((piece) => piece.starterId === 'walkable-ramp')).toBe(true);
        expect(courtyard.pieces.some((piece) => piece.starterId === 'straight-stairs')).toBe(true);
        expect(courtyard.pieces.some((piece) => piece.starterId === 'railing-4x1')).toBe(true);
        expect(courtyard.pieces.some((piece) => piece.starterId === 'nature-tree')).toBe(true);

        const scifi = getRoomTemplate('sci-fi-deck');
        expect(scifi.pieces.some((piece) => piece.starterId === 'glass-wall-4x3')).toBe(true);
        expect(scifi.pieces.some((piece) => piece.material === 'neon')).toBe(true);
        expect(scifi.pieces.some((piece) => piece.starterId === 'raised-platform-4x4')).toBe(true);
    });

    it('offsets every piece from a spawn origin', () => {
        const template = getRoomTemplate('cozy-room');
        const moved = offsetTemplatePieces(template.pieces, [10, 1, -4]);
        expect(moved[0].position[0]).toBeCloseTo(template.pieces[0].position[0] + 10);
        expect(moved[0].position[1]).toBeCloseTo(template.pieces[0].position[1] + 1);
        expect(moved[0].position[2]).toBeCloseTo(template.pieces[0].position[2] - 4);
    });

    it('lists room templates in the Quick Library helper', () => {
        const rows = listQuickLibraryRows({ source: QUICK_LIBRARY_TEMPLATES, query: 'gallery' });
        expect(rows).toEqual([
            expect.objectContaining({ id: 'gallery-hall', kind: QUICK_LIBRARY_TEMPLATES }),
        ]);
    });
});
