import { describe, expect, it } from 'vitest';
import {
    assignableRolesFor,
    roleCanAdmin,
    roleCanAssignAdmin,
    roleCanBuild,
    roleCanInteract,
    roleCanModerate,
    roleKey,
    roleLabel,
    roleVariant,
} from './nodeRoles.js';

describe('node roles', () => {
    it('normalizes Candid role variants and legacy tags', () => {
        expect(roleKey({ builder: null })).toBe('builder');
        expect(roleKey({ admin: null })).toBe('admin');
        expect(roleKey({ moderator: null })).toBe('admin');
        expect(roleKey({ visitor: null })).toBe('user');
        expect(roleKey('visitor')).toBe('user');
        expect(roleLabel('guest')).toBe('Guest');
        expect(roleVariant('admin')).toEqual({ admin: null });
        expect(roleVariant('user')).toEqual({ user: null });
    });

    it('maps the 5-tier permission set', () => {
        expect(roleCanBuild('user')).toBe(false);
        expect(roleCanBuild('guest')).toBe(false);
        expect(roleCanBuild('builder')).toBe(true);
        expect(roleCanBuild('admin')).toBe(true);
        expect(roleCanModerate('builder')).toBe(false);
        expect(roleCanModerate('admin')).toBe(true);
        expect(roleCanAdmin('owner')).toBe(true);
        expect(roleCanAssignAdmin('admin')).toBe(false);
        expect(roleCanAssignAdmin('owner')).toBe(true);
        expect(roleCanInteract('user')).toBe(true);
        expect(roleCanInteract('guest')).toBe(false);
    });

    it('lets only the owner assign Administrator', () => {
        expect(assignableRolesFor('owner')).toEqual(['admin', 'builder', 'user', 'guest']);
        expect(assignableRolesFor('admin')).toEqual(['builder', 'user', 'guest']);
        expect(assignableRolesFor('builder')).toEqual([]);
    });
});
