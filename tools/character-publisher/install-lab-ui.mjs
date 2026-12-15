import fs from 'node:fs/promises';
import path from 'node:path';
const lab = process.argv[2];
if (!lab) throw new Error('Usage: install-lab-ui.mjs <original Character Lab directory>');
const mainPath = path.join(path.resolve(lab), 'src/main.ts');
let main = await fs.readFile(mainPath, 'utf8');
if (!main.includes("import './style.css';") || !main.includes("console.info('RunUB Character Lab V2")) throw new Error('Lab source changed; review the UI integration anchors');
await fs.mkdir('dist/character-step3/lab-backup', { recursive: true });
await fs.writeFile('dist/character-step3/lab-backup/main-before-publish.ts.txt', main, { flag: 'wx' }).catch(error => { if (error.code !== 'EEXIST') throw error; });
await fs.copyFile(new URL('./lab-ui/publish-panel.ts.txt', import.meta.url), path.join(lab, 'src/publish-panel.ts'));
await fs.copyFile(new URL('./lab-ui/publish-panel.css', import.meta.url), path.join(lab, 'src/publish-panel.css'));
if (!main.includes("from './publish-panel'")) {
  main = main.replace("import './style.css';", "import './style.css';\nimport { mountPublishPanel } from './publish-panel';");
  main += '\n// Publishing exports a local draft only; no server credentials or upload access.\nmountPublishPanel(() => config, renderer.domElement);\n';
}
if (!main.includes('if (document.hidden) return; // Pause editor rendering')) {
  main = main.replace('  const delta = clock.getDelta();', '  const delta = clock.getDelta();\n  if (document.hidden) return; // Pause editor rendering without changing procedural motions.');
}
await fs.writeFile(mainPath, main);
console.log('Installed the local-only Publish Character panel. Character definitions, geometry and animations are unchanged.');
