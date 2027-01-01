// Bootstrap the client. Scene state lives in runtime modules so feature code
// does not import this entry point.
document.getElementById('main-menu').style.display = 'none';
document.getElementById('username-screen').style.display = 'none';

import './menu.js';
import { reportAdministratorUnavailable } from './network/networkStatus.js';
import { registerPwa } from './runtime/pwa.js';
import { installE2eBridge } from './e2e/bridge.js';

registerPwa();
installE2eBridge();

window.addEventListener('unhandledrejection', event => {
    const message = event.reason && event.reason.message ? event.reason.message : '';
    if (
        message.includes('TrustError')
        || message.includes('Certificate verification')
        || message.includes('Administrator is unreachable')
        || message.includes('Directory is unreachable')
    ) {
        event.preventDefault();
        reportAdministratorUnavailable(event.reason);
    }
});
