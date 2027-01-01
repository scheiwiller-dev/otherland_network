/** Deploy or reuse the local replica before Playwright starts. */

import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export default async function globalSetup() {
    const result = spawnSync('bash', [path.join(ROOT, 'scripts/e2e-deploy.sh')], {
        cwd: ROOT,
        stdio: 'inherit',
        env: {
            ...process.env,
            PATH: `${process.env.HOME}/.local/bin:${process.env.PATH}`,
            DO_NOT_TRACK: '1',
        },
    });
    if (result.status !== 0) {
        throw new Error(`e2e-deploy.sh failed with status ${result.status}`);
    }
}
