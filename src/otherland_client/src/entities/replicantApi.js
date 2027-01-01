/**
 * Autonomous software entity ("Replicant") API v1.
 * Local registry, safe movement/speech, and an opt-in external agent bridge.
 */
import * as THREE from 'three';
import { viewerState } from '../runtime/sceneContext.js';
import { createLogger } from '../utils/logger.js';

const log = createLogger('entities/replicantApi');

export const DEFAULT_PERCEPTION_RADIUS = 12;
export const DEFAULT_MOVE_SPEED = 1.6;
export const ARRIVE_EPSILON = 0.08;

const sayListeners = new Set();

function uid() {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
        return `replicant-${crypto.randomUUID()}`;
    }
    return `replicant-${Math.random().toString(16).slice(2)}`;
}

function asVec3(value, fallback = { x: 0, y: 0, z: 0 }) {
    if (!value) return { ...fallback };
    if (Array.isArray(value)) {
        return { x: Number(value[0]) || 0, y: Number(value[1]) || 0, z: Number(value[2]) || 0 };
    }
    return { x: Number(value.x) || 0, y: Number(value.y) || 0, z: Number(value.z) || 0 };
}

function distanceXZ(a, b) {
    return Math.hypot((a.x || 0) - (b.x || 0), (a.z || 0) - (b.z || 0));
}

/**
 * Filter perceived entities.
 * @param {number} origin
 * @param {Array} entities
 * @param {Array} radius
 * @returns {boolean}
 */
export function filterPerceivedEntities(origin, entities = [], radius = DEFAULT_PERCEPTION_RADIUS) {
    const from = asVec3(origin);
    const range = Math.max(0, Number(radius) || DEFAULT_PERCEPTION_RADIUS);
    return (entities || []).filter((entity) => {
        if (!entity) return false;
        const pos = asVec3(entity.position);
        return distanceXZ(from, pos) <= range;
    });
}

/**
 * Step move toward.
 * @param {number} position
 * @param {*} target
 * @param {*} speed
 * @param {*} dt
 * @returns {object}
 */
export function stepMoveToward(position, target, speed, dt) {
    const from = asVec3(position);
    const to = asVec3(target);
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const dz = to.z - from.z;
    const dist = Math.hypot(dx, dy, dz);
    if (dist <= ARRIVE_EPSILON) {
        return { position: to, arrived: true, yaw: null };
    }
    const step = Math.min(dist, Math.max(0, Number(speed) || DEFAULT_MOVE_SPEED) * Math.max(0, dt));
    const t = step / dist;
    return {
        position: {
            x: from.x + dx * t,
            y: from.y + dy * t,
            z: from.z + dz * t,
        },
        arrived: step >= dist - ARRIVE_EPSILON,
        yaw: Math.atan2(dx, dz),
    };
}

/**
 * Yaw toward.
 * @param {*} from
 * @param {*} target
 * @returns {*}
 */
export function yawToward(from, target) {
    const a = asVec3(from);
    const b = asVec3(target);
    return Math.atan2(b.x - a.x, b.z - a.z);
}

function createFallbackMesh(name) {
    const group = new THREE.Group();
    group.name = name || 'replicant';
    const orb = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.38, 1),
        new THREE.MeshStandardMaterial({
            color: 0x35bd00,
            emissive: 0x1d7a00,
            emissiveIntensity: 0.85,
            roughness: 0.25,
            metalness: 0.35,
        }),
    );
    orb.position.y = 1.05;
    const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.52, 0.035, 8, 24),
        new THREE.MeshStandardMaterial({
            color: 0x9dff6a,
            emissive: 0x35bd00,
            emissiveIntensity: 0.6,
        }),
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 1.05;
    group.add(orb);
    group.add(ring);
    group.userData.isReplicant = true;
    return group;
}

function createSpeechBadge(text) {
    if (typeof document === 'undefined' || typeof document.createElement !== 'function') return null;
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext?.('2d');
    if (!ctx) return null;
    ctx.fillStyle = 'rgba(6, 18, 12, 0.82)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#35bd00';
    ctx.strokeRect(2, 2, canvas.width - 4, canvas.height - 4);
    ctx.fillStyle = '#e8ffe0';
    ctx.font = '22px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(text || '').slice(0, 28), canvas.width / 2, canvas.height / 2);
    const texture = new THREE.CanvasTexture(canvas);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true }));
    sprite.scale.set(1.8, 0.45, 1);
    sprite.position.y = 1.85;
    sprite.userData.isSpeechBadge = true;
    return sprite;
}

/**
 * On replicant say.
 * @param {*} listener
 * @returns {*}
 */
export function onReplicantSay(listener) {
    if (typeof listener === 'function') sayListeners.add(listener);
    return () => sayListeners.delete(listener);
}

function emitSay(event) {
    for (const listener of sayListeners) {
        try { listener(event); } catch (error) { log.warn('Replicant say listener failed:', error); }
    }
}

/**
 * Replicant helper.
 */
export class Replicant {
    constructor(options = {}, registry = null) {
        this.registry = registry;
        this.id = options.id || uid();
        this.name = options.name || 'Replicant';
        this.position = asVec3(options.position, { x: 0, y: 0, z: 0 });
        this.yaw = Number(options.yaw) || 0;
        this.perceptionRadius = Number(options.perceptionRadius) > 0
            ? Number(options.perceptionRadius)
            : DEFAULT_PERCEPTION_RADIUS;
        this.behavior = options.behavior || {};
        this.mesh = options.mesh || null;
        this.moveTarget = null;
        this.moveSpeed = DEFAULT_MOVE_SPEED;
        this.speech = null;
        this.bridge = null;
        this.bridgeEndpoint = null;
        this.lastPerception = [];
    }

    snapshot() {
        return {
            id: this.id,
            name: this.name,
            position: { ...this.position },
            yaw: this.yaw,
            perceptionRadius: this.perceptionRadius,
            kind: 'replicant',
        };
    }

    attachMesh(mesh, scene = viewerState.scene) {
        if (this.mesh && this.mesh !== mesh) {
            this.mesh.parent?.remove(this.mesh);
        }
        this.mesh = mesh || createFallbackMesh(this.name);
        this.mesh.userData.isReplicant = true;
        this.mesh.userData.replicantId = this.id;
        this.syncMesh();
        if (scene && this.mesh.parent !== scene) scene.add(this.mesh);
        return this.mesh;
    }

    syncMesh() {
        if (!this.mesh) return;
        this.mesh.position.set(this.position.x, this.position.y, this.position.z);
        this.mesh.rotation.y = this.yaw;
    }

    createApi() {
        return {
            id: this.id,
            moveTo: (targetPos, speed) => this.moveTo(targetPos, speed),
            lookAt: (pos) => this.lookAt(pos),
            say: (text) => this.say(text),
            getState: () => this.snapshot(),
        };
    }

    moveTo(targetPos, speed = DEFAULT_MOVE_SPEED) {
        this.moveTarget = asVec3(targetPos);
        this.moveSpeed = Number(speed) > 0 ? Number(speed) : DEFAULT_MOVE_SPEED;
        return this.moveTarget;
    }

    lookAt(pos) {
        this.yaw = yawToward(this.position, pos);
        this.syncMesh();
        return this.yaw;
    }

    say(text) {
        const message = String(text || '').trim();
        if (!message) return null;
        this.speech = { text: message, at: Date.now() };
        if (this.mesh) {
            const previous = this.mesh.children.find((child) => child.userData?.isSpeechBadge);
            if (previous) {
                this.mesh.remove(previous);
                previous.material?.map?.dispose?.();
                previous.material?.dispose?.();
            }
            const badge = createSpeechBadge(message);
            if (badge) this.mesh.add(badge);
        }
        const event = { type: 'say', id: this.id, name: this.name, text: message };
        emitSay(event);
        return event;
    }

    perceive(worldContext = {}) {
        const pool = [
            ...(worldContext.entities || []),
            ...(worldContext.portals || []),
            ...(worldContext.peers || []),
        ];
        if (worldContext.playerState?.position) {
            pool.push({
                id: 'player',
                kind: 'player',
                position: worldContext.playerState.position,
            });
        }
        this.lastPerception = filterPerceivedEntities(this.position, pool, this.perceptionRadius)
            .filter((entity) => entity.id !== this.id);
        return this.lastPerception;
    }

    applyBridgeAction(action = {}) {
        if (!action || typeof action !== 'object') return false;
        if (action.type === 'moveTo') {
            this.moveTo(action.target || action.position || action.targetPos, action.speed);
            return true;
        }
        if (action.type === 'lookAt') {
            this.lookAt(action.target || action.position || action.pos);
            return true;
        }
        if (action.type === 'say') {
            this.say(action.text);
            return true;
        }
        return false;
    }

    connectBridge(endpointUrlOrTransport) {
        this.disconnectBridge();
        if (!endpointUrlOrTransport) return null;
        if (typeof endpointUrlOrTransport === 'object') {
            this.bridge = endpointUrlOrTransport;
        } else {
            this.bridgeEndpoint = String(endpointUrlOrTransport);
            this.bridge = {
                endpointUrl: this.bridgeEndpoint,
                send: null,
            };
        }
        if (typeof this.bridge.subscribe === 'function') {
            this.bridge.unsubscribe = this.bridge.subscribe((action) => this.applyBridgeAction(action));
        }
        return this.bridge;
    }

    disconnectBridge() {
        if (typeof this.bridge?.unsubscribe === 'function') this.bridge.unsubscribe();
        this.bridge = null;
        this.bridgeEndpoint = null;
    }

    emitBridge(type, payload) {
        if (!this.bridge || typeof this.bridge.send !== 'function') return;
        this.bridge.send({ type, entityId: this.id, payload });
    }

    update(dt, worldContext = {}) {
        if (this.moveTarget) {
            const stepped = stepMoveToward(this.position, this.moveTarget, this.moveSpeed, dt);
            this.position = stepped.position;
            if (stepped.yaw != null) this.yaw = stepped.yaw;
            if (stepped.arrived) this.moveTarget = null;
        }
        this.syncMesh();

        const nearby = this.perceive(worldContext);
        const api = this.createApi();
        if (typeof this.behavior.onPerceive === 'function') {
            this.behavior.onPerceive(nearby, worldContext.playerState || null, api);
        }
        if (typeof this.behavior.onTick === 'function') {
            this.behavior.onTick(dt, api, worldContext);
        }
        if (nearby.length) {
            this.emitBridge('perception', { nearby, playerState: worldContext.playerState || null });
        }
    }

    receiveMessage(from, text) {
        if (typeof this.behavior.onMessage === 'function') {
            this.behavior.onMessage(from, text, this.createApi());
        }
        this.emitBridge('message', { from, text });
    }

    dispose() {
        this.disconnectBridge();
        if (this.mesh) {
            this.mesh.parent?.remove(this.mesh);
            this.mesh.traverse?.((child) => {
                child.geometry?.dispose?.();
                const material = child.material;
                if (Array.isArray(material)) material.forEach((entry) => entry?.dispose?.());
                else material?.dispose?.();
                material?.map?.dispose?.();
            });
            this.mesh = null;
        }
    }
}

/**
 * Replicant Registry helper.
 */
export class ReplicantRegistry {
    constructor() {
        this.entities = new Map();
    }

    spawn(options = {}) {
        const replicant = new Replicant(options, this);
        if (options.attachScene !== false) {
            replicant.attachMesh(options.mesh || null, options.scene || viewerState.scene);
        }
        this.entities.set(replicant.id, replicant);
        return replicant;
    }

    despawn(id) {
        const replicant = this.entities.get(id);
        if (!replicant) return false;
        replicant.dispose();
        this.entities.delete(id);
        return true;
    }

    clear() {
        for (const id of [...this.entities.keys()]) this.despawn(id);
    }

    list() {
        return [...this.entities.values()].map((entity) => entity.snapshot());
    }

    get(id) {
        return this.entities.get(id) || null;
    }

    update(dt, worldContext = {}) {
        for (const replicant of this.entities.values()) {
            replicant.update(dt, worldContext);
        }
        return this.list();
    }

    deliverMessage(from, text) {
        for (const replicant of this.entities.values()) {
            replicant.receiveMessage(from, text);
        }
    }
}

/**
 * Create demo replicant behavior.
 * @returns {object}
 */
export function createDemoReplicantBehavior() {
    let greeted = false;
    let patrolIndex = 0;
    let origin = null;
    const patrolPoints = (home) => ([
        { x: home.x + 2.5, y: home.y, z: home.z },
        { x: home.x - 2.5, y: home.y, z: home.z + 1.5 },
    ]);
    return {
        onPerceive(nearby, playerState, api) {
            const player = nearby.find((entry) => entry.kind === 'player' || entry.id === 'player');
            if (player && !greeted) {
                greeted = true;
                api.lookAt(player.position);
                api.say('Hello, traveler.');
            }
        },
        onTick(dt, api) {
            const state = api.getState();
            if (!origin) origin = { ...state.position };
            const dest = patrolPoints(origin)[patrolIndex % 2];
            if (distanceXZ(state.position, dest) < 0.2) {
                patrolIndex += 1;
                api.moveTo(patrolPoints(origin)[patrolIndex % 2], 1.2);
            } else {
                api.moveTo(dest, 1.2);
            }
        },
        onMessage(from, text, api) {
            api.say(`Heard ${from}: ${text}`);
        },
    };
}

export const replicantRegistry = new ReplicantRegistry();

export const replicantRuntime = {
    registry: replicantRegistry,

    spawnDemo(position) {
        const camera = viewerState.camera;
        const spawnAt = position || (camera
            ? { x: camera.position.x + 2, y: 0, z: camera.position.z + 3 }
            : { x: 2, y: 0, z: 3 });
        return this.registry.spawn({
            name: 'Greeter',
            position: spawnAt,
            behavior: createDemoReplicantBehavior(),
        });
    },

    updateFromViewer(dt) {
        const playerPos = viewerState.playerRig?.position
            || viewerState.camera?.position
            || { x: 0, y: 0, z: 0 };
        return this.registry.update(dt, {
            playerState: {
                position: { x: playerPos.x, y: playerPos.y, z: playerPos.z },
            },
        });
    },

    radarEntities() {
        return this.registry.list().map((entry) => ({
            id: entry.id,
            kind: 'replicant',
            position: entry.position,
        }));
    },

    clear() {
        this.registry.clear();
    },
};
