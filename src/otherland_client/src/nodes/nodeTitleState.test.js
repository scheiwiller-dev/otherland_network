import { describe, expect, it } from 'vitest';
import { applySavedNodeTitle } from './nodeTitleState.js';
import { nodeHeading } from './nodeListLabel.js';

describe('node title rename', () => {
    it('updates the local title and directory entry immediately', () => {
        const settings = {
            nodeId: 'aaaaa-aa',
            nodeTitle: '',
            availableNodes: [{ canisterId: 'aaaaa-aa', title: '' }],
        };
        expect(applySavedNodeTitle(settings, '  Otherland E2E Plaza  ')).toBe('Otherland E2E Plaza');
        expect(settings.nodeTitle).toBe('Otherland E2E Plaza');
        expect(nodeHeading(settings.availableNodes[0])).toBe('Otherland E2E Plaza');
    });
});
