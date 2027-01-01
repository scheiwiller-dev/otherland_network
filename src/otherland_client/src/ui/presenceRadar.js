/**
 * Near-field presence radar HUD (#5).
 * Local player stays centered and yaw-oriented; nearby peers, portals, and
 * autonomous entities plot in radar space.
 */
import { lookState } from '../runtime/cameraController.js';
import { viewerState } from '../runtime/sceneContext.js';
import { avatarState } from '../avatars/avatar.js';

export const DEFAULT_RADAR_RANGE = 25;
export const DEFAULT_RADAR_RADIUS_PX = 72;
export const RADAR_STORAGE_KEY = 'otherland.radar.visible';
export const MINIMAP_OVERLAY_SIZE = 200;

const KIND_STYLE = {
    user: { color: '#3ee0ff', shape: 'dot' },
    friend: { color: '#ff4fd8', shape: 'friend' },
    portal: { color: '#d4a017', shape: 'diamond' },
    replicant: { color: '#35bd00', shape: 'triangle' },
    entity: { color: '#35bd00', shape: 'triangle' },
};

let autonomousEntities = [];
let radarVisible = true;
let radarRange = DEFAULT_RADAR_RANGE;

function asVec3(value) {
    if (!value) return { x: 0, y: 0, z: 0 };
    if (Array.isArray(value)) return { x: value[0] || 0, y: value[1] || 0, z: value[2] || 0 };
    return { x: value.x || 0, y: value.y || 0, z: value.z || 0 };
}

/** Rotate a world XZ offset into camera-yaw radar space. Forward is +forward, right is +right. */
export function projectToRadar(playerPos, playerYaw, targetPos, maxRange = DEFAULT_RADAR_RANGE, radiusPx = DEFAULT_RADAR_RADIUS_PX) {
    const player = asVec3(playerPos);
    const target = asVec3(targetPos);
    const dx = target.x - player.x;
    const dz = target.z - player.z;
    const yaw = Number(playerYaw) || 0;
    const range = Math.max(0.001, Number(maxRange) || DEFAULT_RADAR_RANGE);
    const radius = Math.max(1, Number(radiusPx) || DEFAULT_RADAR_RADIUS_PX);

    const forwardX = -Math.sin(yaw);
    const forwardZ = -Math.cos(yaw);
    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);

    const right = dx * rightX + dz * rightZ;
    const forward = dx * forwardX + dz * forwardZ;
    const distance = Math.hypot(dx, dz);
    const clamped = distance > range;
    const scale = clamped ? range / distance : 1;
    const nx = (right * scale) / range;
    const ny = (forward * scale) / range;

    return {
        x: nx * radius,
        y: -ny * radius,
        distance,
        clamped,
        visible: distance <= range,
        right,
        forward,
    };
}

/** Center a circular radar overlay on the square minimap canvas. */
export function radarOverlayLayout({
    mapSize = MINIMAP_OVERLAY_SIZE,
    padding = 0,
} = {}) {
    const size = Math.max(1, Number(mapSize) || MINIMAP_OVERLAY_SIZE);
    const inset = Math.max(0, Number(padding) || 0);
    const diameter = Math.max(1, size - inset * 2);
    const offset = (size - diameter) / 2;
    return {
        left: offset,
        top: offset,
        width: diameter,
        height: diameter,
        centerX: size / 2,
        centerY: size / 2,
        radius: diameter / 2,
    };
}

/**
 * Filter radar entities.
 * @param {Array} entities
 * @param {Array} playerPos
 * @param {*} maxRange
 * @returns {boolean}
 */
export function filterRadarEntities(entities = [], playerPos, maxRange = DEFAULT_RADAR_RANGE) {
    const player = asVec3(playerPos);
    const range = Math.max(0.001, Number(maxRange) || DEFAULT_RADAR_RANGE);
    return (entities || []).filter((entity) => {
        if (!entity || entity.kind === 'self') return false;
        const pos = asVec3(entity.position);
        const distance = Math.hypot(pos.x - player.x, pos.z - player.z);
        return distance <= range;
    });
}

/**
 * Set autonomous radar entities.
 * @param {Array} entities
 * @returns {void}
 */
export function setAutonomousRadarEntities(entities = []) {
    autonomousEntities = Array.isArray(entities) ? entities : [];
}

/**
 * Return autonomous radar entities.
 * @returns {*}
 */
export function getAutonomousRadarEntities() {
    return autonomousEntities;
}

function readStoredVisible() {
    try {
        const raw = globalThis.localStorage?.getItem(RADAR_STORAGE_KEY);
        if (raw === '0' || raw === 'false') return false;
    } catch { /* ignore */ }
    return true;
}

function persistVisible(visible) {
    try {
        globalThis.localStorage?.setItem(RADAR_STORAGE_KEY, visible ? '1' : '0');
    } catch { /* ignore */ }
}

function radarRoot() {
    return typeof document === 'undefined' ? null : document.getElementById('map');
}

function radarCanvas() {
    return typeof document === 'undefined' ? null : document.getElementById('presence-radar-canvas');
}

function inWorldHud() {
    if (typeof document === 'undefined') return false;
    const guiLayer = document.getElementById('guiLayer');
    return Boolean(guiLayer && guiLayer.style.display !== 'none');
}

/**
 * Set radar visible.
 * @param {boolean} visible
 * @returns {*}
 * Side effect: Touches the DOM.
 */
export function setRadarVisible(visible) {
    radarVisible = Boolean(visible);
    persistVisible(radarVisible);
    const overlay = radarCanvas();
    const show = radarVisible && inWorldHud();
    if (overlay) {
        overlay.classList.toggle('hidden', !show);
        overlay.style.display = show ? 'block' : 'none';
        syncRadarOverlayLayout(overlay);
    }
    const toggle = typeof document === 'undefined' ? null : document.getElementById('toggle-radar');
    if (toggle) toggle.checked = radarVisible;
    const button = typeof document === 'undefined' ? null : document.getElementById('presence-radar-toggle');
    if (button) button.classList.toggle('is-active', radarVisible);
    return radarVisible;
}

/**
 * Return whether radar visible.
 * @returns {boolean}
 */
export function isRadarVisible() {
    return radarVisible;
}

/**
 * Set radar range.
 * @param {*} range
 * @returns {*}
 */
export function setRadarRange(range) {
    const next = Number(range);
    radarRange = Number.isFinite(next) && next > 0 ? next : DEFAULT_RADAR_RANGE;
    return radarRange;
}

function worldPositionOf(object) {
    if (!object) return null;
    if (typeof object.getWorldPosition === 'function') {
        object.updateMatrixWorld?.(true);
        const scratch = {
            x: 0,
            y: 0,
            z: 0,
            setFromMatrixPosition(matrix) {
                const e = matrix?.elements || [];
                this.x = e[12] || 0;
                this.y = e[13] || 0;
                this.z = e[14] || 0;
                return this;
            },
        };
        object.getWorldPosition(scratch);
        return scratch;
    }
    return object.position || null;
}

function localPlayerPose() {
    const position = worldPositionOf(viewerState.playerRig)
        || worldPositionOf(avatarState.avatarMesh)
        || viewerState.camera?.position;
    return {
        position: asVec3(position),
        yaw: lookState.yaw || 0,
    };
}

/**
 * Collect radar entities.
 * @returns {Promise<*>}
 */
export async function collectRadarEntities() {
    const entities = [];
    try {
        const { online } = await import('../network/peermesh.js');
        const friendKind = (peerId) => {
            const principal = online.peerPrincipals?.get(peerId) || peerId;
            return online.friendPrincipals?.has(principal) ? 'friend' : 'user';
        };
        for (const [peerId, remote] of online.remoteAvatars.entries()) {
            const meshPos = remote?.mesh?.position;
            const latest = online.latestPositions.get(peerId);
            const position = meshPos || latest?.position;
            if (!position) continue;
            entities.push({ id: peerId, kind: friendKind(peerId), position: asVec3(position) });
        }
        for (const [peerId, latest] of online.latestPositions.entries()) {
            if (online.remoteAvatars.has(peerId) || !latest?.position) continue;
            entities.push({ id: peerId, kind: friendKind(peerId), position: asVec3(latest.position) });
        }
    } catch { /* radar can still draw portals */ }

    try {
        const { portalRuntime } = await import('../runtime/portals.js');
        for (const portal of portalRuntime.manager?.definitions?.() || []) {
            entities.push({
                id: portal.id,
                kind: 'portal',
                position: asVec3(portal.position),
            });
        }
    } catch { /* ignore */ }

    for (const entity of autonomousEntities) {
        entities.push({
            id: entity.id,
            kind: entity.kind === 'replicant' ? 'replicant' : 'entity',
            position: asVec3(entity.position),
        });
    }
    try {
        const { replicantRuntime } = await import('../entities/replicantApi.js');
        for (const entity of replicantRuntime.radarEntities()) {
            if (entities.some((entry) => entry.id === entity.id)) continue;
            entities.push(entity);
        }
    } catch { /* radar still draws peers and portals */ }
    return entities;
}

function syncRadarOverlayLayout(canvas = radarCanvas()) {
    if (!canvas) return radarOverlayLayout();
    const mapCanvas = typeof document === 'undefined' ? null : document.getElementById('mini-map-canvas');
    const mapSize = mapCanvas?.clientWidth || MINIMAP_OVERLAY_SIZE;
    const layout = radarOverlayLayout({ mapSize });
    canvas.style.left = `${layout.left}px`;
    canvas.style.top = `${layout.top}px`;
    canvas.style.width = `${layout.width}px`;
    canvas.style.height = `${layout.height}px`;
    const buffer = Math.max(64, Math.round(layout.width));
    if (canvas.width !== buffer) canvas.width = buffer;
    if (canvas.height !== buffer) canvas.height = buffer;
    return layout;
}

function drawShape(ctx, shape, x, y, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    if (shape === 'diamond') {
        ctx.moveTo(x, y - 5);
        ctx.lineTo(x + 4.5, y);
        ctx.lineTo(x, y + 5);
        ctx.lineTo(x - 4.5, y);
        ctx.closePath();
    } else if (shape === 'triangle') {
        ctx.moveTo(x, y - 5);
        ctx.lineTo(x + 4.5, y + 4);
        ctx.lineTo(x - 4.5, y + 4);
        ctx.closePath();
    } else {
        ctx.arc(x, y, shape === 'friend' ? 4.4 : 3.4, 0, Math.PI * 2);
    }
    ctx.fill();
    if (shape === 'friend') {
        ctx.strokeStyle = '#ffe56a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(x, y, 7, 0, Math.PI * 2);
        ctx.stroke();
    }
}

/**
 * Draw radar.
 * @param {Array} entities
 * @param {object} options Fields: playerPos, playerYaw, maxRange, canvas.
 * @returns {void}
 */
export function drawRadar(entities, {
    playerPos,
    playerYaw,
    maxRange = radarRange,
    canvas = radarCanvas(),
} = {}) {
    if (!canvas || typeof canvas.getContext !== 'function') return;
    syncRadarOverlayLayout(canvas);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const size = canvas.width;
    const radius = Math.min(size, canvas.height) / 2 - 8;
    const cx = size / 2;
    const cy = canvas.height / 2;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = 'rgba(6, 14, 18, 0.28)';
    ctx.beginPath();
    ctx.arc(cx, cy, radius + 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0, 212, 255, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.5, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(0, 212, 255, 0.22)';
    ctx.stroke();

    ctx.fillStyle = 'rgba(232, 255, 248, 0.9)';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 14);
    ctx.lineTo(cx + 6, cy + 4);
    ctx.lineTo(cx, cy + 1);
    ctx.lineTo(cx - 6, cy + 4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#e8fff8';
    ctx.beginPath();
    ctx.arc(cx, cy, 3.2, 0, Math.PI * 2);
    ctx.fill();

    const visible = filterRadarEntities(entities, playerPos, maxRange);
    for (const entity of visible) {
        const projected = projectToRadar(playerPos, playerYaw, entity.position, maxRange, radius);
        const style = KIND_STYLE[entity.kind] || KIND_STYLE.user;
        drawShape(ctx, style.shape, cx + projected.x, cy + projected.y, style.color);
    }
}

/**
 * Update presence radar.
 * @returns {Promise<*>}
 * Side effect: Touches the DOM.
 */
export async function updatePresenceRadar() {
    setRadarVisible(radarVisible);
    if (!radarVisible || !inWorldHud()) return;
    syncRadarOverlayLayout();
    const pose = localPlayerPose();
    const entities = await collectRadarEntities();
    drawRadar(entities, { playerPos: pose.position, playerYaw: pose.yaw, maxRange: radarRange });
    const pill = typeof document === 'undefined' ? null : document.getElementById('presence-voice-pill');
    if (pill) {
        const { spatialAudio } = await import('../runtime/spatialAudio.js');
        pill.classList.toggle('hidden', !spatialAudio.voiceAvailable && !spatialAudio.micEnabled);
        pill.textContent = spatialAudio.micEnabled
            ? (spatialAudio.muted ? 'Mic muted' : 'Mic live')
            : 'Enable mic';
        pill.classList.toggle('is-muted', spatialAudio.muted || !spatialAudio.micEnabled);
    }
}

function bindRadarChrome() {
    if (typeof document === 'undefined') return;
    const toggle = document.getElementById('presence-radar-toggle');
    if (toggle && toggle.dataset.bound !== '1') {
        toggle.dataset.bound = '1';
        toggle.addEventListener('click', () => setRadarVisible(!radarVisible));
    }
    const settings = document.getElementById('toggle-radar');
    if (settings && settings.dataset.bound !== '1') {
        settings.dataset.bound = '1';
        settings.addEventListener('change', () => setRadarVisible(settings.checked));
    }
    const pill = document.getElementById('presence-voice-pill');
    if (pill && pill.dataset.bound !== '1') {
        pill.dataset.bound = '1';
        pill.addEventListener('click', async () => {
            const { spatialAudio } = await import('../runtime/spatialAudio.js');
            const { peerSync } = await import('../runtime/peerSync.js');
            if (!spatialAudio.micEnabled) {
                await peerSync.enableVoice();
            } else {
                spatialAudio.toggleMute();
            }
        });
    }
    const voiceSetting = document.getElementById('toggle-voice');
    if (voiceSetting && voiceSetting.dataset.bound !== '1') {
        voiceSetting.dataset.bound = '1';
        voiceSetting.addEventListener('change', async () => {
            const { peerSync } = await import('../runtime/peerSync.js');
            if (voiceSetting.checked) await peerSync.enableVoice();
            else peerSync.disableVoice();
        });
    }
}

/**
 * Initialize presence radar.
 * @returns {void}
 */
export function initPresenceRadar() {
    radarVisible = readStoredVisible();
    bindRadarChrome();
    setRadarVisible(radarVisible);
}

export const presenceRadar = {
    init: initPresenceRadar,
    update: updatePresenceRadar,
    setVisible: setRadarVisible,
    setRange: setRadarRange,
    setAutonomousEntities: setAutonomousRadarEntities,
};
