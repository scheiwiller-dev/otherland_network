/**
 * Runtime object-to-object event bus for interaction points.
 * Phase C Khet scripts can subscribe with onEvent() and emit without
 * changing this API. Hop depth stops two objects from looping forever.
 */

export const MAX_EVENT_HOP_DEPTH = 8;
export const EVENT_WILDCARD = '*';
const MAX_SEEN_EVENT_IDS = 128;

function clonePayload(payload) {
    if (payload == null) return null;
    if (typeof payload !== 'object') return payload;
    try {
        return JSON.parse(JSON.stringify(payload));
    } catch {
        return Array.isArray(payload) ? [...payload] : { ...payload };
    }
}

export function createEventId() {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
        return `ie-${crypto.randomUUID().slice(0, 8)}`;
    }
    return `ie-${Math.random().toString(36).slice(2, 10)}`;
}

export function normalizeBusEvent(input = {}) {
    const hopDepth = Number(input.hopDepth);
    return {
        sourceKhetId: String(input.sourceKhetId || ''),
        targetKhetId: String(input.targetKhetId || ''),
        targetGroup: String(input.targetGroup || ''),
        event: String(input.event || ''),
        payload: clonePayload(input.payload),
        fromRemote: Boolean(input.fromRemote),
        hopDepth: Number.isFinite(hopDepth) && hopDepth > 0 ? hopDepth : 0,
        eventId: String(input.eventId || ''),
    };
}

export class InteractionEventBus {
    constructor({ maxHopDepth = MAX_EVENT_HOP_DEPTH } = {}) {
        this.maxHopDepth = Math.max(1, Number(maxHopDepth) || MAX_EVENT_HOP_DEPTH);
        this.listeners = new Map();
        this.depth = 0;
        this.seenIds = [];
    }

    /**
     * Subscribe to events aimed at one khet, a group key, or '*'.
     * Returns an unsubscribe function.
     */
    onEvent(khetIdOrWildcard, handler) {
        if (typeof handler !== 'function') return () => {};
        const key = String(khetIdOrWildcard || EVENT_WILDCARD);
        const list = this.listeners.get(key) || [];
        list.push(handler);
        this.listeners.set(key, list);
        return () => {
            const current = this.listeners.get(key) || [];
            this.listeners.set(key, current.filter((fn) => fn !== handler));
        };
    }

    listenerCount(khetIdOrWildcard = EVENT_WILDCARD) {
        return (this.listeners.get(String(khetIdOrWildcard || EVENT_WILDCARD)) || []).length;
    }

    emit(input = {}) {
        const event = normalizeBusEvent(input);
        const depth = Math.max(this.depth, event.hopDepth);
        if (depth >= this.maxHopDepth) {
            return { ok: false, dropped: true, reason: 'hop', event };
        }
        if (event.eventId && this.seenIds.includes(event.eventId)) {
            return { ok: false, dropped: true, reason: 'duplicate', event };
        }
        if (event.eventId) {
            this.seenIds.push(event.eventId);
            if (this.seenIds.length > MAX_SEEN_EVENT_IDS) this.seenIds.shift();
        }

        this.depth = depth + 1;
        const nextEvent = { ...event, hopDepth: this.depth };
        try {
            const keys = new Set([EVENT_WILDCARD]);
            if (event.targetKhetId) keys.add(event.targetKhetId);
            if (event.targetGroup) keys.add(event.targetGroup);
            for (const key of keys) {
                for (const handler of [...(this.listeners.get(key) || [])]) {
                    try {
                        handler(nextEvent);
                    } catch {
                        // Listener errors must not break the rest of the bus.
                    }
                }
            }
        } finally {
            this.depth = depth;
        }
        return { ok: true, dropped: false, event: nextEvent };
    }

    reset({ keepListeners = false } = {}) {
        if (!keepListeners) this.listeners.clear();
        this.depth = 0;
        this.seenIds = [];
    }
}

export const interactionEventBus = new InteractionEventBus();
