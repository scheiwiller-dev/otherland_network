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

export function getIdentity() {
    return authState.identity;
}

export function setIdentity(nextIdentity) {
    authState.identity = nextIdentity;
}

export function setAuthReady(promise) {
    authState.ready = promise;
}
