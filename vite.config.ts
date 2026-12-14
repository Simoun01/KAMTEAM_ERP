import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    // Relative asset paths, so the built site works in any folder (e.g. localhost/KAMTEAM_ERP/erp/ceo/).
    base: './',
    // Built into the ERP so it shares the ERP login session: /erp/ceo/ (index, assets, api/, data/).
    build: { outDir: 'erp/ceo', emptyOutDir: true },
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into the build folder (erp/ceo/) so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'erp/ceo');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
      // Vercel only: the API is /api/*.js (Supabase), so leave out the PHP source, internal files and
      // sample numbers, and add the sign-in page. The XAMPP build is not changed.
      {
        name: 'vercel-output',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error || !process.env.VERCEL) {
            return;
          }
          const out = path.resolve(__dirname, 'erp/ceo');
          for (const p of ['api', 'data', 'assets/aistudio']) {
            fs.rmSync(path.join(out, p), {recursive: true, force: true});
          }
          fs.mkdirSync(path.join(out, 'auth'), {recursive: true});
          fs.copyFileSync(path.resolve(__dirname, 'vercel/login.html'), path.join(out, 'auth/index.html'));
          fs.copyFileSync(path.resolve(__dirname, 'vercel/login.js'), path.join(out, 'auth/login.js'));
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
