import {defineConfig} from 'vite';
import {readFileSync,existsSync} from 'node:fs';
export default defineConfig({
  base:'./',build:{target:'esnext',chunkSizeWarningLimit:2500},
  plugins:[{name:'offline-notices',generateBundle(){
    const licenses=['pdfjs-dist','react','react-dom','scheduler','pdf-lib','@pdf-lib/standard-fonts','@pdf-lib/upng','pako','tslib'].map(name=>{
      const path=['LICENSE','LICENSE.md','LICENSE.txt'].map(file=>`node_modules/${name}/${file}`).find(path=>existsSync(path));
      if(!path) throw Error(`Missing license: ${name}`);
      return name+'\n'+readFileSync(path,'utf8');
    });
    // Vite supplies dist/icon.png from public/icon.png.
    this.emitFile({type:'asset',fileName:'THIRD-PARTY-NOTICES.txt',source:'PDF.js 5.4.624 — Copyright 2024 Mozilla Foundation. Code and text layer styles adapted, bundled and minified for WorkPDF.\n\n'+licenses.join('\n\n')});
  }}]
});
