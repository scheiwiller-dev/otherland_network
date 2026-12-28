import { describe, expect, it } from 'vitest';
import { formatTargetPickerLabel, listTargetPickerOptions } from './targetPicker.js';

describe('target object picker labels', () => {
    it('prefers the custom outliner label', () => {
        expect(formatTargetPickerLabel({
            khetId: '11111111-1111-4111-8111-111111111111',
            label: 'Floor Lamp',
            name: 'Lamp',
        })).toBe('Floor Lamp');
    });

    it('falls back to a readable name plus a short id', () => {
        expect(formatTargetPickerLabel({
            khetId: 'abcdef12-3456-4789-8abc-def123456789',
            name: 'Library Lantern',
            khetType: 'SceneObject',
        })).toBe('Library Lantern (abcdef12)');
        expect(formatTargetPickerLabel({
            khetId: 'k2',
            starterId: 'furniture-sofa',
            khetType: 'SceneObject',
        })).toBe('Sofa (k2)');
    });

    it('lists placed objects and lights without avatars', () => {
        const options = listTargetPickerOptions({
            khets: {
                lamp: { khetId: 'lamp', label: 'Floor Lamp', khetType: 'SceneObject' },
                avatar: { khetId: 'avatar', label: 'Guest', khetType: 'Avatar' },
            },
            lights: [{ lightId: 'light-99', fixture: 'warm-lamp' }],
        });
        expect(options.map((item) => item.label)).toEqual(['Floor Lamp', 'warm-lamp (light-99)']);
        expect(options.some((item) => item.id === 'avatar')).toBe(false);
    });
});
