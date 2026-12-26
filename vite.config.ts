import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { defineConfig } from 'vite';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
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
          const distDir = path.resolve(import.meta.dirname, 'dist');
          const srcAssets = path.resolve(import.meta.dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, { recursive: true, force: true });
          }
        },
      },
    ],
    build: {
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              {
                name: 'react',
                test: /node_modules[\\/](?:react|react-dom|scheduler)[\\/]/,
                priority: 30,
              },
              {
                name: 'pdf-fonts',
                test: /node_modules[\\/](?:fontkit|brotli|unicode-properties|unicode-trie|linebreak|restructure)[\\/]/,
                priority: 25,
              },
              {
                name: 'pdf-layout',
                test: /node_modules[\\/](?:yoga-layout|@react-pdf[\\/](?:layout|textkit|stylesheet|fns|types))[\\/]/,
                priority: 20,
              },
              {
                name: 'pdf-writer',
                test: /node_modules[\\/](?:@react-pdf[\\/]pdfkit|pdfkit|png-js|pako)[\\/]/,
                priority: 18,
              },
              { name: 'translations', test: /src[\\/]shared[\\/].*i18n\.ts/i, priority: 15 },
              {
                name: 'profile',
                test: /src[\\/]components[\\/](GraduateProfileEditor|StructuredSectionEditors|ProfileFormControls)/,
                priority: 10,
              },
              {
                name: 'interfaces',
                test: /src[\\/]components[\\/](CareerCentrePortal|EmployerPortal|GraduatePortal|recruitment)/,
                priority: 8,
              },
            ],
          },
        },
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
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
