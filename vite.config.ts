import {defineConfig} from 'vite'
import {resolve} from 'node:path'
import {renameSync,copyFileSync} from 'node:fs'

export default defineConfig({
  root: resolve('src'), assetsInclude:['**/*.glb'], base: './',
  plugins: [{
    name: 'publish-snowline', apply: 'build',
    writeBundle({dir}) {
      const out=dir??resolve('dist')
      renameSync(resolve(out,'shell.html'),resolve(out,'index.html'))
      copyFileSync(resolve('node_modules/three/LICENSE'),resolve(out,'LICENSE-three.txt'))
    }
  }],
  build: {
    outDir: resolve('dist'), emptyOutDir: true, target:'es2022',
    rollupOptions: {input: resolve('src/shell.html'),
      output:{manualChunks:{three:['three'],samples:[resolve('src/samples.ts')]}}}
  }
})
