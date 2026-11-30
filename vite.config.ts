import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig, loadEnv, type Plugin} from 'vite';
import {createCsChatMiddleware} from './server/csChatMiddleware';
import {createRajaOngkirMiddleware, type RajaOngkirEnvConfig} from './server/rajaOngkirMiddleware';
import {createRegionsMiddleware} from './server/regionsMiddleware';

const UPLOAD_MAX_BYTES = 5 * 1024 * 1024;

function localUploadPlugin(): Plugin {
  const attach = (middlewares: {use: (route: string, fn: (req: any, res: any, next: () => void) => void) => void}) => {
    middlewares.use('/api/upload', (req, res, next) => {
      if (req.method !== 'POST') return next();
      const chunks: Buffer[] = [];
      let total = 0;
      req.on('data', (chunk: Buffer) => {
        total += chunk.length;
        if (total > UPLOAD_MAX_BYTES * 1.4) {
          res.statusCode = 413;
          res.end(JSON.stringify({error: 'Ukuran berkas terlalu besar (maks 5MB).'}));
          req.destroy();
          return;
        }
        chunks.push(chunk);
      });
      req.on('end', () => {
        try {
          const body = JSON.parse(Buffer.concat(chunks).toString('utf8')) as {
            fileName?: string;
            dataBase64?: string;
          };
          const rawName = (body.fileName || 'image.webp').replace(/[^a-zA-Z0-9._-]/g, '-');
          const ext = path.extname(rawName).toLowerCase();
          if (!['.webp', '.jpg', '.jpeg', '.png'].includes(ext)) {
            res.statusCode = 400;
            res.end(JSON.stringify({error: 'Format gambar tidak didukung.'}));
            return;
          }
          const buf = Buffer.from(body.dataBase64 || '', 'base64');
          if (buf.length === 0 || buf.length > UPLOAD_MAX_BYTES) {
            res.statusCode = 400;
            res.end(JSON.stringify({error: 'Data gambar tidak valid atau melebihi 5MB.'}));
            return;
          }
          const outDir = path.resolve(__dirname, 'public/uploads/products');
          fs.mkdirSync(outDir, {recursive: true});
          const uniqueName = `${Date.now()}-${rawName}`;
          fs.writeFileSync(path.join(outDir, uniqueName), buf);
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({url: `/uploads/products/${uniqueName}`}));
        } catch {
          res.statusCode = 400;
          res.end(JSON.stringify({error: 'Gagal memproses unggahan.'}));
        }
      });
    });
  };
  return {
    name: 'local-upload-api',
    configureServer(server) {
      attach(server.middlewares);
    },
    configurePreviewServer(server) {
      attach(server.middlewares);
    },
  };
}

function csChatPlugin(getApiKey: () => string): Plugin {
  const middleware = createCsChatMiddleware(getApiKey);
  return {
    name: 'urbanstore-cs-chat-api',
    configureServer(server) {
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware);
    },
  };
}

function rajaOngkirPlugin(getConfig: () => RajaOngkirEnvConfig): Plugin {
  const middleware = createRajaOngkirMiddleware(getConfig);
  return {
    name: 'urbanstore-rajaongkir-api',
    configureServer(server) {
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware);
    },
  };
}

function regionsPlugin(): Plugin {
  const middleware = createRegionsMiddleware();
  return {
    name: 'urbanstore-regions-api',
    configureServer(server) {
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware);
    },
  };
}

export default defineConfig(({mode}) => {
  // Hanya dua nilai publik Supabase yang diteruskan ke bundle browser. Memakai
  // `define` (bukan envPrefix) agar variabel rahasia lain di .env tidak pernah
  // ikut terekspos. Mendukung nama VITE_* maupun SUPABASE_* di .env.
  const env = loadEnv(mode, process.cwd(), '');
  const supabaseUrl = env.VITE_SUPABASE_URL || env.SUPABASE_PROJECT_URL || '';
  const supabaseKey = env.VITE_SUPABASE_PUBLISHABLE_KEY || env.SUPABASE_PUBLISHABLE_KEY || '';
  const csGeminiApiKey = env.CS_GEMINI_API_KEY || process.env.CS_GEMINI_API_KEY || '';
  const rajaOngkirConfig: RajaOngkirEnvConfig = {
    apiKey: env.RAJAONGKIR_API_KEY || process.env.RAJAONGKIR_API_KEY || '',
    originPostalCode: env.RAJAONGKIR_ORIGIN_POSTAL_CODE || process.env.RAJAONGKIR_ORIGIN_POSTAL_CODE || '12160',
    originId: env.RAJAONGKIR_ORIGIN_ID || process.env.RAJAONGKIR_ORIGIN_ID || '',
    baseUrl: env.RAJAONGKIR_BASE_URL || process.env.RAJAONGKIR_BASE_URL || '',
    couriers: env.RAJAONGKIR_COURIERS || process.env.RAJAONGKIR_COURIERS || 'jne:jnt:sicepat:anteraja',
  };
  return {
    define: {
      __SUPABASE_URL__: JSON.stringify(supabaseUrl),
      __SUPABASE_PUBLISHABLE_KEY__: JSON.stringify(supabaseKey),
    },
    plugins: [
      react(),
      tailwindcss(),
      localUploadPlugin(),
      csChatPlugin(() => csGeminiApiKey),
      rajaOngkirPlugin(() => rajaOngkirConfig),
      regionsPlugin(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
