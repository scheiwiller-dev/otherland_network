import { describe, expect, it } from 'vitest';
import {
    PEER_ID_GENERATING,
    PEER_ID_UNAVAILABLE,
    PEER_ID_WAITING,
    isCopyablePeerId,
    setPeerIdDisplay,
} from './peerDisplay.js';

describe('peer ID display', () => {
    it('updates the profile label when a peer ID arrives', () => {
        const el = { textContent: PEER_ID_GENERATING };
        const doc = { getElementById: (id) => (id === 'peerid-display' ? el : null) };
        setPeerIdDisplay('peer-123', doc);
        expect(el.textContent).toBe('peer-123');
        expect(isCopyablePeerId(el.textContent)).toBe(true);
    });

    it('does not treat pending or offline labels as copyable IDs', () => {
        expect(isCopyablePeerId(PEER_ID_GENERATING)).toBe(false);
        expect(isCopyablePeerId(PEER_ID_WAITING)).toBe(false);
        expect(isCopyablePeerId(PEER_ID_UNAVAILABLE)).toBe(false);
        expect(isCopyablePeerId('')).toBe(false);
    });
});
