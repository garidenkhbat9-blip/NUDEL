import fs from 'node:fs/promises';
import { build } from 'esbuild';
import { pathToFileURL } from 'node:url';
const { chromium } = await import(pathToFileURL('C:/Users/DELL/Documents/NUDEL-map/node_modules/playwright/index.mjs'));
const snapshot = JSON.parse(await fs.readFile('assets/characters/snapshot.json','utf8'));
const json = ref => JSON.parse(snapshot.objects[ref.path].data);
const catalog = json(snapshot.pointer.catalog);
const entries = catalog.pages.flatMap(ref => json(ref).characters);
const configs = entries.flatMap(entry => {
  const manifest = json(entry.manifest);
  return manifest.outfits.map(outfit => ({ key: `${entry.assetVersion}/${outfit.outfitId}`, config: json(outfit.model) }));
});
const source = `import * as THREE from 'three'; import { buildCharacter } from './packages/runub-characters/src/model.mjs';
window.renderOutfits = configs => {
 const renderer = new THREE.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true}); renderer.setSize(112,140); renderer.setPixelRatio(1);
 renderer.outputColorSpace=THREE.SRGBColorSpace; renderer.toneMapping=THREE.ACESFilmicToneMapping; renderer.toneMappingExposure=1.08;
 const scene = new THREE.Scene(); scene.add(new THREE.HemisphereLight('#ffffff','#b0a5d3',2.4));
 const light=new THREE.DirectionalLight('#fff6eb',3); light.position.set(-3,7,7); scene.add(light);
 const camera=new THREE.OrthographicCamera(-1.9,1.9,2.4,-2.4,.1,30);camera.position.set(3.4,3.1,8);camera.lookAt(0,1.95,0);
 const images={};
 try { for (const {key,config} of configs) { const rig=buildCharacter(config);scene.add(rig.root);camera.zoom=1;camera.updateProjectionMatrix();camera.updateMatrixWorld();
 const box=new THREE.Box3().setFromObject(rig.root);let extent=0;for(const x of [box.min.x,box.max.x])for(const y of [box.min.y,box.max.y])for(const z of [box.min.z,box.max.z]){const p=new THREE.Vector3(x,y,z).project(camera);extent=Math.max(extent,Math.abs(p.x),Math.abs(p.y));}
 if(extent>.94){camera.zoom=.94/extent;camera.updateProjectionMatrix();}renderer.render(scene,camera);images[key]=renderer.domElement.toDataURL('image/webp',.75);scene.remove(rig.root);rig.dispose();renderer.renderLists.dispose();
 } } finally {renderer.dispose();renderer.forceContextLoss();}return images;
};`;
const bundled = await build({ stdin: { contents: source, resolveDir: process.cwd() }, bundle:true, format:'iife', write:false, minify:true });
const browser=await chromium.launch({headless:true,executablePath:'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe'});
try {
 const page=await browser.newPage();await page.setContent('<html><body></body></html>');await page.addScriptTag({content:bundled.outputFiles[0].text});
 const images=await page.evaluate(configs=>window.renderOutfits(configs),configs);
 await fs.mkdir('assets/characters',{recursive:true});await fs.writeFile('assets/characters/outfits.json',JSON.stringify(images));
 console.log(JSON.stringify({images:Object.keys(images).length,bytes:Buffer.byteLength(JSON.stringify(images)),source:catalog.releaseId}));
}finally{await browser.close();}
