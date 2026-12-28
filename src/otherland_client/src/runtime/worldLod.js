/**
 * Large-world load plan: 100 m full-resolution radius, distant LOD/proxy,
 * and hysteresis so promotions do not thrash at the boundary.
 */
import { normalizePosition, normalizeScale } from '../khet/pose.js';

export const FULL_RES_RADIUS_M = 100;
export const FULL_RES_HYSTERESIS_M = 8;
export const LARGE_WORLD_SPAN_M = 100;

export const LOAD_FULL = 'full';
export const LOAD_LOD = 'lod';
export const LOAD_PROXY = 'proxy';

function vec3(value, fallback = [0, 0, 0]) {
    if (value && typeof value === 'object' && 'x' in value) {
        return [
            Number(value.x) || 0,
            Number(value.y) || 0,
            Number(value.z) || 0,
        ];
    }
    return normalizePosition(value || fallback);
}

/** World-space AABB for a khet from pose, original size, and scale. */
export function khetWorldBounds(khet) {
    const position = vec3(khet?.position);
    const size = normalizeScale(khet?.originalSize || [1, 1, 1]);
    const scale = normalizeScale(khet?.scale);
    const hx = Math.max(Math.abs(size[0] * scale[0]) / 2, 0.05);
    const hy = Math.max(Math.abs(size[1] * scale[1]) / 2, 0.05);
    const hz = Math.max(Math.abs(size[2] * scale[2]) / 2, 0.05);
    return {
        min: [position[0] - hx, position[1] - hy, position[2] - hz],
        max: [position[0] + hx, position[1] + hy, position[2] + hz],
        center: position,
        size: [hx * 2, hy * 2, hz * 2],
    };
}

/** Longest axis of the khet AABB, in metres. */
export function worldBoundingSpan(khets = []) {
    const list = Array.isArray(khets) ? khets : Object.values(khets || {});
    if (!list.length) return 0;
    let minX = Infinity;
    let minY = Infinity;
    let minZ = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    let maxZ = -Infinity;
    for (const khet of list) {
        if (!khet || khet.khetType === 'Avatar') continue;
        const bounds = khetWorldBounds(khet);
        minX = Math.min(minX, bounds.min[0]);
        minY = Math.min(minY, bounds.min[1]);
        minZ = Math.min(minZ, bounds.min[2]);
        maxX = Math.max(maxX, bounds.max[0]);
        maxY = Math.max(maxY, bounds.max[1]);
        maxZ = Math.max(maxZ, bounds.max[2]);
    }
    if (!Number.isFinite(minX)) return 0;
    return Math.max(maxX - minX, maxY - minY, maxZ - minZ);
}

export function isLargeWorld(khets, threshold = LARGE_WORLD_SPAN_M) {
    return worldBoundingSpan(khets) > Number(threshold);
}

/** Distance from a point to the closest point on the khet AABB. */
export function distanceToKhet(position, khet) {
    const point = vec3(position);
    const bounds = khetWorldBounds(khet);
    const dx = point[0] < bounds.min[0] ? bounds.min[0] - point[0]
        : point[0] > bounds.max[0] ? point[0] - bounds.max[0] : 0;
    const dy = point[1] < bounds.min[1] ? bounds.min[1] - point[1]
        : point[1] > bounds.max[1] ? point[1] - bounds.max[1] : 0;
    const dz = point[2] < bounds.min[2] ? bounds.min[2] - point[2]
        : point[2] > bounds.max[2] ? point[2] - bounds.max[2] : 0;
    return Math.hypot(dx, dy, dz);
}

export function lodAssetRef(khet) {
    if (!khet) return null;
    if (khet.lodGltfData) return { kind: 'bytes' };
    const ref = khet.lodGltfDataRef;
    if (Array.isArray(ref) && ref.length) return { kind: 'ref', ref };
    if (typeof khet.lodHash === 'string' && khet.lodHash.trim()) {
        return { kind: 'hash', hash: khet.lodHash.trim() };
    }
    return null;
}

export function distantRepresentation(khet) {
    return lodAssetRef(khet) ? LOAD_LOD : LOAD_PROXY;
}

/**
 * Nearby stays full-res inside the radius. Already-full assets keep that
 * level until they leave radius + hysteresis.
 */
export function wantsFullResolution(distance, {
    radius = FULL_RES_RADIUS_M,
    hysteresis = FULL_RES_HYSTERESIS_M,
    currentlyFull = false,
} = {}) {
    const dist = Number(distance) || 0;
    if (currentlyFull) return dist <= radius + hysteresis;
    return dist <= radius;
}

export function partitionKhetsForLoad(khets, playerPosition, {
    largeWorld = false,
    radius = FULL_RES_RADIUS_M,
} = {}) {
    const list = (Array.isArray(khets) ? khets : Object.values(khets || {}))
        .filter((khet) => khet && khet.khetType !== 'Avatar');
    if (!largeWorld) {
        return {
            nearby: list.map((khet) => ({ khet, distance: distanceToKhet(playerPosition, khet), level: LOAD_FULL })),
            distant: [],
        };
    }
    const nearby = [];
    const distant = [];
    for (const khet of list) {
        const distance = distanceToKhet(playerPosition, khet);
        if (distance <= radius) nearby.push({ khet, distance, level: LOAD_FULL });
        else distant.push({ khet, distance, level: distantRepresentation(khet) });
    }
    nearby.sort((a, b) => a.distance - b.distance);
    distant.sort((a, b) => a.distance - b.distance);
    return { nearby, distant };
}

export function playerLoadPosition(source) {
    if (!source) return [0, 0, 0];
    if (source.position) return vec3(source.position);
    return vec3(source);
}

/**
 * Tracks per-khet resolution for one world generation.
 * Callers inject load/unload so tests can run without Three.js or the canister.
 */
export class WorldLodStreamer {
    constructor({
        loadFull,
        showDistant,
        unload,
        radius = FULL_RES_RADIUS_M,
        hysteresis = FULL_RES_HYSTERESIS_M,
        onProgress = null,
    } = {}) {
        this.loadFull = loadFull;
        this.showDistant = showDistant;
        this.unload = unload;
        this.radius = radius;
        this.hysteresis = hysteresis;
        this.onProgress = onProgress;
        this.generation = 0;
        this.aborted = false;
        this.largeWorld = false;
        this.entries = new Map();
        this.promoting = new Set();
        this.demoting = new Set();
        this.khets = {};
    }

    stale(generation) {
        return this.aborted || generation !== this.generation;
    }

    abort() {
        this.aborted = true;
        this.generation += 1;
        this.promoting.clear();
        this.demoting.clear();
        this.entries.clear();
        this.khets = {};
        this.largeWorld = false;
    }

    snapshot() {
        return {
            generation: this.generation,
            largeWorld: this.largeWorld,
            aborted: this.aborted,
            entries: [...this.entries.entries()].map(([khetId, entry]) => ({ khetId, ...entry })),
        };
    }

    async begin({
        khets = {},
        playerPosition = [0, 0, 0],
        generation = this.generation + 1,
        forceFull = false,
    } = {}) {
        this.aborted = false;
        const incoming = Number(generation);
        this.generation = Number.isFinite(incoming) && incoming > this.generation
            ? incoming
            : this.generation + 1;
        generation = this.generation;
        this.khets = khets || {};
        this.entries.clear();
        this.promoting.clear();
        this.demoting.clear();
        const list = Object.values(this.khets).filter((khet) => khet && khet.khetType !== 'Avatar');
        this.largeWorld = isLargeWorld(list);
        const plan = partitionKhetsForLoad(list, playerPosition, {
            largeWorld: this.largeWorld && !forceFull,
            radius: this.radius,
        });

        const nearbyTotal = plan.nearby.length;
        let nearbyDone = 0;
        this.report('nearby', nearbyDone, nearbyTotal);
        for (const item of plan.nearby) {
            if (this.stale(generation)) return this.snapshot();
            await this.loadFull?.(item.khet.khetId, { generation });
            if (this.stale(generation)) return this.snapshot();
            this.entries.set(item.khet.khetId, { level: LOAD_FULL, distance: item.distance });
            nearbyDone += 1;
            this.report('nearby', nearbyDone, nearbyTotal);
        }

        const distantTotal = plan.distant.length;
        let distantDone = 0;
        this.report('distant', distantDone, distantTotal);
        for (const item of plan.distant) {
            if (this.stale(generation)) return this.snapshot();
            await this.showDistant?.(item.khet.khetId, { generation, level: item.level });
            if (this.stale(generation)) return this.snapshot();
            this.entries.set(item.khet.khetId, { level: item.level, distance: item.distance });
            distantDone += 1;
            this.report('distant', distantDone, distantTotal);
        }
        return this.snapshot();
    }

    async update(playerPosition, { generation = this.generation, forceFull = false } = {}) {
        if (this.stale(generation) || !this.largeWorld) return this.snapshot();
        const promotions = [];
        const demotions = [];
        for (const [khetId, entry] of this.entries) {
            const khet = this.khets[khetId];
            if (!khet) continue;
            const distance = distanceToKhet(playerPosition, khet);
            entry.distance = distance;
            const currentlyFull = entry.level === LOAD_FULL;
            const wantFull = forceFull || wantsFullResolution(distance, {
                radius: this.radius,
                hysteresis: this.hysteresis,
                currentlyFull,
            });
            if (wantFull && !currentlyFull && !this.promoting.has(khetId)) {
                promotions.push(khetId);
            } else if (!wantFull && currentlyFull && !forceFull && !this.demoting.has(khetId)) {
                demotions.push(khetId);
            }
        }
        for (const khetId of promotions) {
            if (this.stale(generation)) return this.snapshot();
            await this.promote(khetId, generation);
        }
        for (const khetId of demotions) {
            if (this.stale(generation)) return this.snapshot();
            await this.demote(khetId, generation);
        }
        return this.snapshot();
    }

    loadedMesh(result) {
        return Boolean(result && result.mesh);
    }

    async promote(khetId, generation = this.generation) {
        if (this.stale(generation) || this.promoting.has(khetId) || this.demoting.has(khetId)) return false;
        const entry = this.entries.get(khetId);
        if (!entry || entry.level === LOAD_FULL) return false;
        this.promoting.add(khetId);
        this.report('promote', 0, 1, khetId);
        try {
            let loaded = null;
            try {
                loaded = await this.loadFull?.(khetId, { generation });
            } catch {
                loaded = null;
            }
            if (this.stale(generation)) {
                if (this.loadedMesh(loaded)) {
                    await this.unload?.(khetId, { generation, keepCatalogue: true });
                }
                return false;
            }
            if (!this.loadedMesh(loaded)) {
                return false;
            }
            this.entries.set(khetId, { level: LOAD_FULL, distance: entry.distance });
            this.report('promote', 1, 1, khetId);
            return true;
        } finally {
            this.promoting.delete(khetId);
        }
    }

    async demote(khetId, generation = this.generation) {
        if (this.stale(generation) || this.demoting.has(khetId) || this.promoting.has(khetId)) return false;
        const entry = this.entries.get(khetId);
        if (!entry || entry.level !== LOAD_FULL) return false;
        const khet = this.khets[khetId];
        if (!khet) return false;
        const level = distantRepresentation(khet);
        this.demoting.add(khetId);
        this.report('demote', 0, 1, khetId);
        try {
            await this.unload?.(khetId, { generation, keepCatalogue: true });
            if (this.stale(generation)) return false;
            let shown = null;
            try {
                shown = await this.showDistant?.(khetId, { generation, level });
            } catch {
                shown = null;
            }
            if (this.stale(generation)) return false;
            this.entries.set(khetId, { level, distance: entry.distance });
            this.report('demote', 1, 1, khetId);
            return Boolean(shown?.mesh) || shown == null;
        } finally {
            this.demoting.delete(khetId);
        }
    }

    report(phase, current, total, khetId = '') {
        if (typeof this.onProgress === 'function') {
            this.onProgress({ phase, current, total, khetId, largeWorld: this.largeWorld });
        }
    }
}
