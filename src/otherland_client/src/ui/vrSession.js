import { viewerState } from '../runtime/sceneContext.js';
import { showNoticeDialog } from './dialogs.js';
import { createLogger } from '../utils/logger.js';

const log = createLogger('ui/vrSession');

async function enterVR() {
    if (!navigator.xr) {
        await showNoticeDialog({ title: 'VR', message: 'WebXR is not supported on this device/browser' });
        return;
    }

    const isVRAvailable = await navigator.xr.isSessionSupported('immersive-vr');
    if (!isVRAvailable) {
        await showNoticeDialog({ title: 'VR', message: 'VR is not available on this device' });
        return;
    }

    try {
        const sessionInit = {
            requiredFeatures: ['local-floor'],
            optionalFeatures: ['bounded-floor', 'local', 'viewer']
        };

        log.info('Requesting immersive-vr session with features:', sessionInit);

        const session = await navigator.xr.requestSession('immersive-vr', sessionInit);
        log.info('VR session created successfully');

        await viewerState.renderer.xr.setSession(session);
        log.info('XR session set on renderer successfully');

        if (viewerState.controls && viewerState.controls.isLocked) {
            viewerState.controls.unlock();
        }

        const gameMenu = document.getElementById('game-menu');
        if (gameMenu) {
            gameMenu.style.display = 'none';
        }

        session.addEventListener('end', () => {
            log.info('VR session ended');

            if (viewerState.renderer && viewerState.renderer.xr) {
                viewerState.renderer.xr.enabled = false;
            }
            if (gameMenu) {
                gameMenu.style.display = 'block';
            }
        });

        log.info('VR session started successfully - SteamVR should now be active');
    } catch (error) {
        log.error('Failed to start VR session:', error);
        log.error('Error name:', error.name);
        log.error('Error message:', error.message);

        let errorMessage = 'Failed to start VR session: ';
        if (error.name === 'NotSupportedError') {
            errorMessage += 'Reference space not supported. Try different VR features.';
        } else if (error.name === 'InvalidStateError') {
            errorMessage += 'Invalid XR state. Please refresh the page.';
        } else {
            errorMessage += error.message;
        }

        await showNoticeDialog({ title: 'VR', message: errorMessage });
    }
}

/** Wire Enter VR button and WebXR availability checks. */
export function initVrSession() {
    const vrBtn = document.getElementById('vr-btn');
    if (!vrBtn) return;

    if (navigator.xr) {
        navigator.xr.isSessionSupported('immersive-vr').then(supported => {
            vrBtn.disabled = !supported;
            if (!supported) {
                vrBtn.textContent = 'VR Not Available';
            }
        });
    } else {
        vrBtn.disabled = true;
        vrBtn.textContent = 'VR Not Supported';
    }

    vrBtn.addEventListener('click', async () => {
        if (!vrBtn.disabled) {
            vrBtn.disabled = true;
            vrBtn.textContent = 'Starting VR...';
            await enterVR();
            setTimeout(() => {
                if (vrBtn.textContent.includes('Starting')) {
                    vrBtn.disabled = false;
                    vrBtn.textContent = 'Enter VR';
                }
            }, 3000);
        }
    });
}
