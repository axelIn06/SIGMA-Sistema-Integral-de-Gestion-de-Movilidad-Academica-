import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'vendor-supabase', test: /node_modules\/@supabase\// },
            { name: 'vendor-particles', test: /node_modules\/@tsparticles\// },
            { name: 'vendor-pdf', test: /node_modules\/pdfjs-dist\// },
            { name: 'vendor-office', test: /node_modules\/(jszip|read-excel-file)\// },
          ],
        },
      },
    },
  },
});
