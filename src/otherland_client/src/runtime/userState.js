/** Shared identity accessors. Auth writes here so actor code need not import user.js. */
export const user = {
    userPrincipal: '',
    userName: '',

    setUserPrincipal(newPrincipal) {
        this.userPrincipal = newPrincipal;
    },
    getUserPrincipal() {
        return this.userPrincipal;
    },

    setUserName(newName) {
        this.userName = newName;
    },
    getUserName() {
        return this.userName;
    },
};

export const authState = {
    ready: null,
    identity: null,
};

/**
 * Return identity.
 * @returns {*}
 */
export function getIdentity() {
    return authState.identity;
}

/**
 * Set identity.
 * @param {number} nextIdentity
 * @returns {void}
 */
export function setIdentity(nextIdentity) {
    authState.identity = nextIdentity;
}

/**
 * Set auth ready.
 * @param {*} promise
 * @returns {void}
 */
export function setAuthReady(promise) {
    authState.ready = promise;
}
