/**
 * Mesh helpers for Starter Kit geometry.
 * Every piece gets world-scale UVs and the finished group is bottom-centered.
 */
import * as THREE from 'three';

const UV_EPS = 1e-6;

/** Assign UVs in meters so a 4 m wall face spans 4 UV units. */
export function applyWorldScaleUVs(geometry, metersPerTile = 1) {
    if (!geometry) return geometry;
    if (!geometry.getAttribute('normal')) geometry.computeVertexNormals();
    const position = geometry.getAttribute('position');
    const normal = geometry.getAttribute('normal');
    if (!position || !normal) return geometry;
    const scale = Number.isFinite(metersPerTile) && metersPerTile > UV_EPS ? metersPerTile : 1;
    const uv = new Float32Array(position.count * 2);
    for (let i = 0; i < position.count; i += 1) {
        const x = position.getX(i);
        const y = position.getY(i);
        const z = position.getZ(i);
        const nx = Math.abs(normal.getX(i));
        const ny = Math.abs(normal.getY(i));
        const nz = Math.abs(normal.getZ(i));
        let u;
        let v;
        if (ny >= nx && ny >= nz) {
            u = x;
            v = z;
        } else if (nx >= nz) {
            u = z;
            v = y;
        } else {
            u = x;
            v = y;
        }
        uv[i * 2] = u / scale;
        uv[i * 2 + 1] = v / scale;
    }
    geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    return geometry;
}

export function finishGeometry(geometry) {
    if (!geometry.getAttribute('normal')) geometry.computeVertexNormals();
    return applyWorldScaleUVs(geometry);
}

export function starterMesh(geometry, material, name = '') {
    const mesh = new THREE.Mesh(finishGeometry(geometry), material);
    if (name) mesh.name = name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
}

export function starterGroup(name = 'starter') {
    const group = new THREE.Group();
    group.name = name;
    return group;
}

/** Box whose local origin stays at the mesh center; caller positions it. */
export function boxMesh(width, height, depth, material, name = '') {
    return starterMesh(new THREE.BoxGeometry(width, height, depth), material, name);
}

export function placeBox(group, {
    width,
    height,
    depth,
    material,
    name = '',
    x = 0,
    y = 0,
    z = 0,
}) {
    const mesh = boxMesh(width, height, depth, material, name);
    mesh.position.set(x, y + height / 2, z);
    if (material?.transparent || (material?.emissiveIntensity ?? 0) > 0.05) {
        mesh.userData.preserveMaterial = true;
    }
    group.add(mesh);
    return mesh;
}

export function cylinderMesh(radiusTop, radiusBottom, height, material, name = '', segments = 16) {
    return starterMesh(
        new THREE.CylinderGeometry(radiusTop, radiusBottom, height, segments),
        material,
        name,
    );
}

export function placeCylinder(group, {
    radius,
    radiusTop,
    radiusBottom,
    height,
    material,
    name = '',
    x = 0,
    y = 0,
    z = 0,
    segments = 16,
}) {
    const top = radiusTop ?? radius;
    const bottom = radiusBottom ?? radius;
    const mesh = cylinderMesh(top, bottom, height, material, name, segments);
    mesh.position.set(x, y + height / 2, z);
    group.add(mesh);
    return mesh;
}

export function sphereMesh(radius, material, name = '', segments = 16) {
    return starterMesh(new THREE.SphereGeometry(radius, segments, Math.max(8, segments - 4)), material, name);
}

export function coneMesh(radius, height, material, name = '', segments = 12) {
    return starterMesh(new THREE.ConeGeometry(radius, height, segments), material, name);
}

export function torusMesh(radius, tube, material, name = '', arc = Math.PI * 2) {
    return starterMesh(new THREE.TorusGeometry(radius, tube, 10, 24, arc), material, name);
}

/** Right-triangular wedge: width X, rise Y, depth Z, bottom on Y = 0. */
export function wedgeGeometry(width, height, depth) {
    const hw = width / 2;
    const hd = depth / 2;
    const positions = new Float32Array([
        // bottom
        -hw, 0, -hd, hw, 0, -hd, hw, 0, hd,
        -hw, 0, -hd, hw, 0, hd, -hw, 0, hd,
        // back (low)
        -hw, 0, -hd, -hw, 0, hd, -hw, height, hd,
        hw, 0, -hd, hw, height, hd, hw, 0, hd,
        // slope
        -hw, 0, -hd, -hw, height, hd, hw, height, hd,
        -hw, 0, -hd, hw, height, hd, hw, 0, -hd,
        // high face
        -hw, 0, hd, hw, 0, hd, hw, height, hd,
        -hw, 0, hd, hw, height, hd, -hw, height, hd,
    ]);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.computeVertexNormals();
    return finishGeometry(geometry);
}

export function wedgeMesh(width, height, depth, material, name = '') {
    return starterMesh(wedgeGeometry(width, height, depth), material, name);
}

/**
 * Shift children so the group bounds sit on Y = 0 and are centered on X/Z.
 * The group origin stays at (0, 0, 0).
 */
export function recenterBottomCenter(root) {
    if (!root) return root;
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root);
    if (box.isEmpty()) return root;
    const center = box.getCenter(new THREE.Vector3());
    const dx = -center.x;
    const dy = -box.min.y;
    const dz = -center.z;
    if (Math.abs(dx) < UV_EPS && Math.abs(dy) < UV_EPS && Math.abs(dz) < UV_EPS) return root;
    for (const child of root.children) {
        child.position.x += dx;
        child.position.y += dy;
        child.position.z += dz;
    }
    root.updateMatrixWorld(true);
    return root;
}

export function measureStarterObject(root) {
    const box = new THREE.Box3();
    if (root) box.setFromObject(root);
    const size = box.isEmpty() ? new THREE.Vector3() : box.getSize(new THREE.Vector3());
    const center = box.isEmpty() ? new THREE.Vector3() : box.getCenter(new THREE.Vector3());
    let meshCount = 0;
    let triangleCount = 0;
    let missingUv = 0;
    let invalidUv = 0;
    if (root) {
        root.traverse((child) => {
            if (!child.isMesh || !child.geometry) return;
            meshCount += 1;
            const geometry = child.geometry;
            const position = geometry.getAttribute('position');
            const uv = geometry.getAttribute('uv');
            const index = geometry.index;
            if (index) triangleCount += Math.floor(index.count / 3);
            else if (position) triangleCount += Math.floor(position.count / 3);
            if (!uv || !position || uv.count !== position.count) {
                missingUv += 1;
                return;
            }
            for (let i = 0; i < uv.count; i += 1) {
                if (!Number.isFinite(uv.getX(i)) || !Number.isFinite(uv.getY(i))) {
                    invalidUv += 1;
                    break;
                }
            }
        });
    }
    return {
        meshCount,
        triangleCount,
        missingUv,
        invalidUv,
        minY: box.isEmpty() ? 0 : box.min.y,
        centerX: center.x,
        centerZ: center.z,
        size: { x: size.x, y: size.y, z: size.z },
    };
}

export function disposeStarterObject(root) {
    if (!root) return;
    root.traverse((child) => {
        if (child.geometry) child.geometry.dispose();
        if (!child.material) return;
        const materials = Array.isArray(child.material) ? child.material : [child.material];
        for (const material of materials) {
            if (material && typeof material.dispose === 'function') material.dispose();
        }
    });
}
