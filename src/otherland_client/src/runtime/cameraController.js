import * as THREE from 'three';
import { sceneObjects, viewerState } from './sceneContext.js';

const maxPitch = (85 * Math.PI) / 180;
const minPitch = (-85 * Math.PI) / 180;

export const lookState = {
    pitch: 0,
    yaw: 0,
    maxPitch,
    minPitch,
};

/**
 * Camera Controller helper.
 */
export class CameraController {
    constructor(camera, targetMesh) {
        this.camera = camera;
        this.target = targetMesh;
        this.maxDistance = 2.5;
        this.minDistance = 0.1;
        this.zoomSpeed = 0.1;
        this.scrollFactor = 1.0;
        this.raycaster = new THREE.Raycaster();
        document.addEventListener('wheel', this.handleScroll.bind(this));
    }

    handleScroll(event) {
        if (!this.target || !viewerState.controls.isLocked) return;
        const zoomDelta = event.deltaY > 0 ? -this.zoomSpeed : this.zoomSpeed;
        this.scrollFactor = (this.scrollFactor || 1.0) + zoomDelta;
        this.scrollFactor = Math.max(0.5, Math.min(1.5, this.scrollFactor));
    }

    update() {
        if (!this.target) return;

        const box = new THREE.Box3().setFromObject(this.target);
        const center = box.getCenter(new THREE.Vector3());
        this.minDistance = box.max.y - box.min.y;

        const camDirection = new THREE.Vector3();
        this.camera.getWorldDirection(camDirection);
        camDirection.normalize();
        const pitch = Math.asin(Math.max(-1, Math.min(1, camDirection.y)));
        const factor = Math.abs(pitch) / (Math.PI / 2);
        camDirection.y = 0;
        camDirection.normalize();

        const aheadOffset = new THREE.Vector3(0, 1, 2.5);
        const downOffset = new THREE.Vector3(0, 3, 0);
        const upOffset = new THREE.Vector3(0, -1, 1);
        let cameraOffset = (pitch < 0) ? aheadOffset.clone().lerp(downOffset, factor) : aheadOffset.clone().lerp(upOffset, factor);

        const horizontalOffset = camDirection.clone().multiplyScalar(-cameraOffset.z);
        const finalOffset = new THREE.Vector3(horizontalOffset.x, cameraOffset.y, horizontalOffset.z);
        const idealPos = center.clone().add(finalOffset);

        const directionToFinal = idealPos.clone().sub(center);
        const baseDistance = directionToFinal.length();
        const scrollFactor = this.scrollFactor || 1.0;
        const adjustedDistance = Math.max(baseDistance * scrollFactor, this.minDistance);
        const adjustedPos = center.clone().add(directionToFinal.normalize().multiplyScalar(adjustedDistance));

        const rayOriginOffset = new THREE.Vector3(0, this.minDistance * 0.5, 0);
        const rayOrigin = center.clone().add(rayOriginOffset);
        const rayDir = adjustedPos.clone().sub(center).normalize();
        this.raycaster.set(rayOrigin, rayDir);

        const objectsToCheck = sceneObjects.filter(obj => obj !== this.target);
        const intersects = this.raycaster.intersectObjects(objectsToCheck, true);
        let finalPos = adjustedPos;

        if (intersects.length > 0 && intersects[0].distance < idealPos.distanceTo(rayOrigin)) {
            const newDist = Math.max(intersects[0].distance * 0.9, this.minDistance);
            finalPos = center.clone().add(rayDir.multiplyScalar(newDist));
        } else if (idealPos.distanceTo(center) < this.minDistance) {
            finalPos = center.clone().add(rayDir.multiplyScalar(this.minDistance));
        }
        this.camera.position.copy(finalPos);
    }

    setTarget(mesh) {
        this.target = mesh;
        if (mesh) {
            const box = new THREE.Box3().setFromObject(mesh);
            this.minDistance = box.max.y - box.min.y;
            const center = box.getCenter(new THREE.Vector3());

            const direction = new THREE.Vector3(0, 0, -1);
            const initialOffset = direction.multiplyScalar(this.maxDistance);
            this.camera.position.copy(center.clone().add(initialOffset));
            this.camera.lookAt(center);

            const euler = new THREE.Euler().setFromQuaternion(this.camera.quaternion, 'YXZ');
            lookState.yaw = euler.y;
            lookState.pitch = euler.x;
        }
    }
}
