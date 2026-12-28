import { describe, expect, it } from 'vitest';
import { getStarterItem } from './catalog.js';
import { isProceduralPreset } from '../../materials/proceduralTextures.js';
import {
    ROOM_TEMPLATE_IDS,
    getRoomTemplate,
    listRoomTemplates,
    offsetTemplateLights,
    offsetTemplatePieces,
    requiredTrimeshIds,
    roomTemplateViewPose,
    templateInteractionBindings,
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
        expect(cozy.pieces.some((piece) => piece.starterId === 'furniture-chair')).toBe(true);
        expect(cozy.pieces.some((piece) => piece.starterId === 'wall-window-4x3')).toBe(true);
        expect(cozy.pieces.filter((piece) => piece.role === 'ceiling')).toHaveLength(4);
        expect(cozy.lights.length).toBeGreaterThan(0);

        const gallery = getRoomTemplate('gallery-hall');
        expect(gallery.pieces.filter((piece) => String(piece.starterId).includes('picture')).length).toBeGreaterThanOrEqual(6);
        expect(gallery.pieces.some((piece) => piece.starterId === 'archway-4x3')).toBe(true);
        expect(gallery.pieces.some((piece) => piece.starterId === 'furniture-pedestal')).toBe(true);
        expect(gallery.pieces.filter((piece) => String(piece.starterId).includes('sculpture')).length).toBe(4);
        expect(gallery.lights.length).toBeGreaterThan(0);

        const courtyard = getRoomTemplate('courtyard-pavilion');
        expect(courtyard.pieces.some((piece) => piece.starterId === 'low-rise-ramp')).toBe(true);
        expect(courtyard.pieces.some((piece) => piece.starterId === 'low-rise-stairs')).toBe(true);
        expect(courtyard.pieces.some((piece) => piece.starterId === 'railing-4x1')).toBe(true);
        expect(courtyard.pieces.some((piece) => piece.starterId === 'nature-tree')).toBe(true);
        expect(courtyard.pieces.filter((piece) => piece.starterId === 'overhead-beam-4').length).toBeGreaterThan(8);
        expect(courtyard.lights.length).toBeGreaterThan(0);

        const scifi = getRoomTemplate('sci-fi-deck');
        expect(scifi.pieces.some((piece) => piece.starterId === 'glass-wall-4x3')).toBe(true);
        expect(scifi.pieces.some((piece) => piece.material === 'neon')).toBe(true);
        expect(scifi.pieces.some((piece) => piece.starterId === 'raised-platform-4x4')).toBe(true);
        expect(scifi.pieces.some((piece) => piece.starterId === 'low-rise-stairs')).toBe(true);
        expect(scifi.pieces.some((piece) => piece.starterId === 'furniture-console')).toBe(true);
        expect(scifi.pieces.some((piece) => piece.starterId === 'furniture-chair')).toBe(true);
        expect(scifi.pieces.some((piece) => piece.starterId === 'skylight-panel-4x4')).toBe(true);
        expect(scifi.pieces.some((piece) => piece.starterId === 'half-wall-4x1.2')).toBe(false);
        expect(scifi.lights.length).toBeGreaterThan(0);
    });

    it('flags mismatched stairs, blocked pictures, missing lights, and sunken props', () => {
        const courtyard = getRoomTemplate('courtyard-pavilion');
        const brokenStairs = {
            ...courtyard,
            pieces: courtyard.pieces.map((piece) => (
                piece.starterId === 'low-rise-stairs'
                    ? { ...piece, starterId: 'straight-stairs' }
                    : piece
            )),
        };
        expect(validateRoomTemplate(brokenStairs).ok).toBe(false);

        const gallery = getRoomTemplate('gallery-hall');
        const blocked = {
            ...gallery,
            pieces: gallery.pieces.map((piece) => (
                piece.starterId === 'furniture-picture-grove' && piece.position[0] === 6
                    ? { ...piece, position: [-2, 1.55, 4] }
                    : piece
            )),
        };
        expect(validateRoomTemplate(blocked).errors.some((error) => error.includes('window'))).toBe(true);

        const cozy = getRoomTemplate('cozy-room');
        expect(validateRoomTemplate({ ...cozy, lights: [] }).errors.some((error) => error.includes('light'))).toBe(true);

        const sunken = {
            ...courtyard,
            pieces: courtyard.pieces.map((piece) => (
                piece.starterId === 'nature-tree'
                    ? { ...piece, position: [piece.position[0], 0, piece.position[2]] }
                    : piece
            )),
        };
        expect(validateRoomTemplate(sunken).ok).toBe(false);
    });

    it('frames a spawned room from an elevated overview pose', () => {
        const template = getRoomTemplate('cozy-room');
        const pose = roomTemplateViewPose(template, [4, 0, -2]);
        expect(pose.position[1]).toBeGreaterThan(3);
        expect(pose.target[0]).toBeCloseTo(4, 0);
        expect(pose.target[2]).toBeCloseTo(-2, 0);
        const moved = offsetTemplateLights(template.lights, [4, 0, -2]);
        expect(moved[0].position[0]).toBeCloseTo(template.lights[0].position[0] + 4);
    });

    it('offsets every piece from a spawn origin', () => {
        const template = getRoomTemplate('cozy-room');
        const moved = offsetTemplatePieces(template.pieces, [10, 1, -4]);
        expect(moved[0].position[0]).toBeCloseTo(template.pieces[0].position[0] + 10);
        expect(moved[0].position[1]).toBeCloseTo(template.pieces[0].position[1] + 1);
        expect(moved[0].position[2]).toBeCloseTo(template.pieces[0].position[2] - 4);
    });

    it('attaches built-in behaviors and object-to-object emit mechanisms to every room', () => {
        for (const id of ROOM_TEMPLATE_IDS) {
            const template = getRoomTemplate(id);
            const bindings = templateInteractionBindings(template);
            expect(bindings.length, id).toBeGreaterThan(0);
            expect(bindings.some((entry) => entry.point?.action?.kind === 'behavior'), id).toBe(true);
            const emit = bindings.find((entry) => entry.point?.action?.kind === 'emit');
            expect(emit, id).toBeTruthy();
            expect(emit.point.action.event).toBe('toggle_emissive');
            expect(emit.targetPieceKey || emit.point.action.targetPieceKey).toBeTruthy();
            expect(emit.targetPieceIndex).toBeGreaterThanOrEqual(0);
            const target = template.pieces[emit.targetPieceIndex];
            expect(target?.pieceKey).toBe(emit.targetPieceKey);
            const source = template.pieces[emit.index];
            expect(source.starterId).toBe('furniture-wall-switch');
            expect(source.label).toMatch(/Light Switch/);
        }
        const cozy = templateInteractionBindings(getRoomTemplate('cozy-room'));
        expect(cozy.some((entry) => entry.point.label === 'Open door')).toBe(true);
        expect(cozy.some((entry) => entry.point.label === 'Sit down')).toBe(true);
        expect(cozy.some((entry) => entry.point.label === 'Toggle lamp')).toBe(true);
        expect(cozy.some((entry) => entry.point.label === 'Read note')).toBe(true);
        const cozyTemplate = getRoomTemplate('cozy-room');
        expect(cozyTemplate.pieces.some((piece) => piece.label === 'Entry Door')).toBe(true);
        expect(cozyTemplate.pieces.some((piece) => piece.label === 'Floor Lamp')).toBe(true);
        expect(cozyTemplate.pieces.some((piece) => piece.label === 'Reading Chair')).toBe(true);
        expect(cozyTemplate.pieces.some((piece) => piece.label === 'Room Plaque')).toBe(true);
        expect(getRoomTemplate('gallery-hall').pieces.some((piece) => piece.label === 'Gallery Plaque')).toBe(true);
        expect(getRoomTemplate('courtyard-pavilion').pieces.some((piece) => piece.label === 'Pavilion Plaque')).toBe(true);
        expect(getRoomTemplate('sci-fi-deck').pieces.some((piece) => piece.label === 'Deck Console')).toBe(true);
    });

    it('lists room templates in the Quick Library helper', () => {
        const rows = listQuickLibraryRows({ source: QUICK_LIBRARY_TEMPLATES, query: 'gallery' });
        expect(rows).toEqual([
            expect.objectContaining({ id: 'gallery-hall', kind: QUICK_LIBRARY_TEMPLATES }),
        ]);
    });
});
