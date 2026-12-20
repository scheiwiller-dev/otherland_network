// Bootstrap the client. Scene state lives in runtime modules so feature code
// does not import this entry point.
document.getElementById('main-menu').style.display = 'none';
document.getElementById('username-screen').style.display = 'none';

import './menu.js';
import { reportCardinalUnavailable } from './networkStatus.js';
import { registerPwa } from './runtime/pwa.js';

registerPwa();

window.addEventListener('unhandledrejection', event => {
    const message = event.reason && event.reason.message ? event.reason.message : '';
    if (
        message.includes('TrustError')
        || message.includes('Certificate verification')
        || message.includes('Cardinal is unreachable')
    ) {
        event.preventDefault();
        reportCardinalUnavailable(event.reason);
    }
});
