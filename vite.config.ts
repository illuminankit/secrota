import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { execFile } from 'node:child_process';
import path from 'node:path';

function localEodSyncPlugin(): Plugin {
  return {
    name: 'secrota-local-eod-sync',
    configureServer(server) {
      server.middlewares.use('/api/sync-local', (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: 'Use POST' }));
          return;
        }
        const script = path.resolve(process.cwd(), 'scripts', 'sync-nse-eod.mjs');
        execFile(process.execPath, [script, '--incremental'], { timeout: 60000 }, (err, stdout, stderr) => {
          res.setHeader('Content-Type', 'application/json');
          if (err) {
            res.statusCode = 500;
            res.end(JSON.stringify({ ok: false, error: stderr || err.message }));
            return;
          }
          res.statusCode = 200;
          res.end(JSON.stringify({ ok: true, output: stdout.trim() }));
        });
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), localEodSyncPlugin()],
  server: {
    port: 5173,
    proxy: {
      '/api/stock-eod': {
        target: 'http://localhost:8787',
        changeOrigin: true,
      },
    },
  },
  build: {
    target: 'es2022',
    outDir: 'dist',
    sourcemap: false,
  },
});
