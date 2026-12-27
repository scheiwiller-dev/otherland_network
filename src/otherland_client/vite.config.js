import { defineConfig } from 'vite';
import environment from 'vite-plugin-environment';
import dotenv from 'dotenv';
import { viteStaticCopy } from 'vite-plugin-static-copy';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

dotenv.config({ path: '../../.env' });

const clientRoot = path.dirname(fileURLToPath(import.meta.url));

/** Custom II derivation origin, or empty so II verifies the page's own origin. */
export function iiDerivationOriginFromEnv(env = process.env) {
  return String(env.ICP_II_DERIVATION_ORIGIN || '').trim();
}

function writeIiDerivationOrigin(outDir, origin) {
  const dir = path.join(outDir, '.well-known');
  const file = path.join(dir, 'ii-derivation-origin');
  if (!origin) {
    if (fs.existsSync(file)) fs.unlinkSync(file);
    return;
  }
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(file, origin);
}

function serveIiDerivationOrigin(req, res, next) {
  if (req.url && req.url.split('?')[0] === '/.well-known/ii-derivation-origin') {
    const origin = iiDerivationOriginFromEnv();
    if (!origin) {
      res.statusCode = 404;
      res.end();
      return;
    }
    res.statusCode = 200;
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.end(origin);
    return;
  }
  next();
}

export default defineConfig({
  build: {
    emptyOutDir: true,
  },
  optimizeDeps: {
    // Keep three/webgpu prebundled when experimenting with WebGPU; define globals via rolldown.
    include: ['three/webgpu'],
    rolldownOptions: {
      transform: {
        define: {
          global: 'globalThis',
        },
      },
    },
  },
  server: {
    // proxy: {
    //  "/api": {
    //    target: "http://127.0.0.1:8000",
    //    changeOrigin: true,
    //  },
    //},
  },
  publicDir: "assets",
  plugins: [
    {
      name: 'ii-derivation-origin',
      configureServer(server) {
        server.middlewares.use(serveIiDerivationOrigin);
      },
      configurePreviewServer(server) {
        server.middlewares.use(serveIiDerivationOrigin);
      },
      closeBundle() {
        writeIiDerivationOrigin(path.join(clientRoot, 'dist'), iiDerivationOriginFromEnv());
      },
    },
    environment("all", { prefix: "ICP_" }),
    viteStaticCopy({
      targets: [
        {
          src: '.ic-assets.json5',
          dest: '.'
        },
        {
          src: 'public/*',
          dest: '.'
        },
        {
          src: 'manifest.json',
          dest: '.'
        }
      ]
    })
  ],
  define: {
    'process.env.ICP_CLI_NETWORK': JSON.stringify(process.env.ICP_CLI_NETWORK || 'local'),
    'process.env.ICP_CLI_CID_USER_NODE': JSON.stringify(process.env.ICP_CLI_CID_USER_NODE || ''),
    'process.env.ICP_CLI_CID_ADMINISTRATOR': JSON.stringify(process.env.ICP_CLI_CID_ADMINISTRATOR || ''),
    'process.env.ICP_CLI_CID_OTHERLAND_CLIENT': JSON.stringify(process.env.ICP_CLI_CID_OTHERLAND_CLIENT || ''),
  },
  resolve: {
    dedupe: ['@icp-sdk/core'],
  },
});
