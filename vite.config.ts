import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: './',
  optimizeDeps: { entries: ['index.html','demo-floating-voice.html','demo-success-pill.html'] },
  server: { watch: {ignored:['**/android/**','**/native/**','**/desktop-release/**','**/release/**']} },
  plugins: [react()],
});
