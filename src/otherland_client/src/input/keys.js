/** Set of currently pressed keys (lowercase). */
export const keys = new Set();

/** Lowercase `event.key`, or empty when Chrome autofill / synthetic events omit it. */
export function eventKey(event) {
    if (!event || typeof event.key !== 'string') return '';
    return event.key.toLowerCase();
}

/**
 * Return whether typing target.
 * @param {*} target
 * @returns {boolean}
 */
export function isTypingTarget(target) {
    if (!target) return false;
    const tag = target.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || Boolean(target.isContentEditable);
}

/**
 * Keyboard listeners. Pass escape/VR handlers from the composition root
 * to avoid a circular import with gameMenu.
 */
export function initKeys({ onEscape, onDebugVr } = {}) {
    document.addEventListener('keydown', event => {
        const key = eventKey(event);
        if (!key) return;

        if (!isTypingTarget(event.target)) {
            keys.add(key);
        }

        if (key === 'escape' && onEscape) {
            if (isTypingTarget(event.target)) {
                if (typeof event.target.blur === 'function') event.target.blur();
                keys.clear();
                return;
            }
            onEscape();
        }

        if (key === 'v' && onDebugVr && !isTypingTarget(event.target)) {
            onDebugVr();
        }
    });

    document.addEventListener('keyup', event => {
        const key = eventKey(event);
        if (!key) return;
        keys.delete(key);
    });

    document.addEventListener('contextmenu', e => {
        e.preventDefault();
    }, false);
}
