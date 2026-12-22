import * as THREE from 'three';

export function createPortalGunMesh() {
    const gun = new THREE.Group();
    gun.name = 'portal-gun';
    const metal = new THREE.MeshStandardMaterial({
        color: 0x1a242c,
        metalness: 0.82,
        roughness: 0.28,
    });
    const glow = new THREE.MeshStandardMaterial({
        color: 0x7af0ff,
        emissive: 0x39d6ff,
        emissiveIntensity: 1.6,
        metalness: 0.2,
        roughness: 0.35,
    });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, 0.28), metal);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, 0.06), metal);
    grip.position.set(0, -0.1, 0.06);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.032, 0.22, 12), metal);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.02, -0.22);
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 10), glow);
    core.position.set(0, 0.03, -0.02);
    const muzzle = new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.008, 8, 16), glow);
    muzzle.position.set(0, 0.02, -0.33);
    gun.add(body, grip, barrel, core, muzzle);
    gun.userData.muzzle = muzzle;
    gun.userData.core = core;
    gun.traverse((child) => {
        child.userData.isPortalGun = true;
    });
    return gun;
}

export function createPortalBeam(from, to) {
    const direction = new THREE.Vector3().subVectors(to, from);
    const length = Math.max(0.05, direction.length());
    const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.015, 0.03, length, 8),
        new THREE.MeshBasicMaterial({ color: 0x7af0ff, transparent: true, opacity: 0.85 }),
    );
    beam.position.copy(from).add(to).multiplyScalar(0.5);
    beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
    beam.userData.portalBeam = true;
    return beam;
}

export function disposePortalGunMesh(gun) {
    if (!gun) return;
    gun.traverse((child) => {
        child.geometry?.dispose?.();
        child.material?.dispose?.();
    });
    gun.parent?.remove(gun);
}
