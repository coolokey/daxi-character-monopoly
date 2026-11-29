import {defineConfig} from 'vite';
export default defineConfig({base:'./',build:{rollupOptions:{input:{main:'index.html',models:'models.html'},output:{manualChunks:{three:['three','three/addons/controls/OrbitControls.js','three/addons/geometries/RoundedBoxGeometry.js']}}}}});
