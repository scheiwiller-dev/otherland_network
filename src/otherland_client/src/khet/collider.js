import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';

function shouldSkipColliderMesh(child) {
    return Boolean(child?.userData?.skipCollider);
}

/** Collect a triangle mesh in the khet root's local space. */
export function collectLocalTrimesh(object) {
    object.updateMatrixWorld(true);
    const inverseRoot = new THREE.Matrix4().copy(object.matrixWorld).invert();
    const allVertices = [];
    const allIndices = [];
    let vertexOffset = 0;

    object.traverse((child) => {
        if (!child.isMesh || !child.geometry || shouldSkipColliderMesh(child)) return;
        const geometry = child.geometry;
        const position = geometry.attributes?.position;
        if (!position) return;
        const index = geometry.index;

        for (let i = 0; i < position.count; i++) {
            const vertex = new THREE.Vector3().fromBufferAttribute(position, i);
            vertex.applyMatrix4(child.matrixWorld);
            vertex.applyMatrix4(inverseRoot);
            allVertices.push(vertex.x, vertex.y, vertex.z);
        }

        if (index) {
            for (let i = 0; i < index.count; i++) {
                allIndices.push(index.getX(i) + vertexOffset);
            }
        } else {
            for (let i = 0; i < position.count; i++) {
                allIndices.push(i + vertexOffset);
            }
        }
        vertexOffset += position.count;
    });

    return {
        vertices: new Float32Array(allVertices),
        indices: new Uint32Array(allIndices),
    };
}

export function removeKhetBody(mesh, world) {
    if (!mesh?.userData?.body || !world) return;
    world.removeRigidBody(mesh.userData.body);
    mesh.userData.body = null;
}

function setBodyPose(body, mesh) {
    body.setTranslation({ x: mesh.position.x, y: mesh.position.y, z: mesh.position.z }, true);
    body.setRotation({
        x: mesh.quaternion.x,
        y: mesh.quaternion.y,
        z: mesh.quaternion.z,
        w: mesh.quaternion.w,
    }, true);
}

/** Create or replace the Rapier body so it matches the live mesh transform. */
export function syncKhetCollider(mesh, world) {
    if (!mesh || !world) return null;
    const khetType = mesh.userData?.khetType;
    if (khetType === 'Avatar' || mesh.userData?.isAvatar) return mesh.userData.body ?? null;

    removeKhetBody(mesh, world);
    mesh.updateMatrixWorld(true);

    if (khetType === 'MobileObject') {
        const box = new THREE.Box3().setFromObject(mesh);
        const size = box.getSize(new THREE.Vector3());
        const halfExtents = new THREE.Vector3(
            Math.max(size.x / 2, 0.01),
            Math.max(size.y / 2, 0.01),
            Math.max(size.z / 2, 0.01),
        );
        const rigidBodyDesc = new RAPIER.RigidBodyDesc(RAPIER.RigidBodyType.Dynamic)
            .setTranslation(mesh.position.x, mesh.position.y + halfExtents.y, mesh.position.z);
        const rigidBody = world.createRigidBody(rigidBodyDesc);
        const colliderDesc = new RAPIER.ColliderDesc(new RAPIER.Cuboid(halfExtents.x, halfExtents.y, halfExtents.z))
            .setFriction(0.5)
            .setRestitution(0.3);
        const collider = world.createCollider(colliderDesc, rigidBody);
        rigidBody.userData = { type: 'mobileObject', colliderHandle: collider.handle };
        setBodyPose(rigidBody, mesh);
        mesh.userData.body = rigidBody;
        return rigidBody;
    }

    const { vertices, indices } = collectLocalTrimesh(mesh);
    const rigidBodyDesc = RAPIER.RigidBodyDesc.fixed()
        .setTranslation(mesh.position.x, mesh.position.y, mesh.position.z);
    const rigidBody = world.createRigidBody(rigidBodyDesc);
    if (vertices.length >= 9 && indices.length >= 3) {
        const colliderDesc = RAPIER.ColliderDesc.trimesh(vertices, indices)
            .setFriction(0.8)
            .setRestitution(0.0);
        const collider = world.createCollider(colliderDesc, rigidBody);
        rigidBody.userData = { type: 'sceneObject', colliderHandle: collider.handle };
    } else {
        rigidBody.userData = { type: 'sceneObject' };
    }
    setBodyPose(rigidBody, mesh);
    mesh.userData.body = rigidBody;
    return rigidBody;
}
