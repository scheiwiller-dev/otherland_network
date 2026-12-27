/** Shared scene/runtime objects. Keep this module free of feature imports. */
export const viewerState = {
    canvas: typeof document === 'undefined' ? null : document.getElementById('canvas'),
    renderer: null,
    scene: null,
    world: null,
    camera: null,
    controls: null,
    eventQueue: null,
    cameraController: null,
    characterController: null,
    miniMapCamera: null,
    miniMapRenderer: null,
    playerIndicator: null,
    playerRig: null,
    ready: null,
    sceneEditorActive: false,
    editorFrameHook: null,
    ambientLight: null,
    sunLight: null,
    hemisphereLight: null,
    environment: null,
};

export const sceneObjects = [];
export const animationMixers = [];
export const khetState = {
    executors: [],
};
