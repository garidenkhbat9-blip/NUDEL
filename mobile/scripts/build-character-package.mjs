import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';

const [lab, map] = process.argv.slice(2);
if (!lab || !map) throw new Error('Usage: node scripts/build-character-package.mjs <lab> <map>');
const output = path.resolve('dist/character-step1');
await fs.mkdir(output, { recursive: true });
const { default: labTs } = await import(pathToFileURL(path.join(lab, 'node_modules/typescript/lib/typescript.js')));
const labConfig = labTs.readConfigFile(path.join(lab, 'tsconfig.json'), labTs.sys.readFile);
if (labConfig.error) throw new Error(labTs.flattenDiagnosticMessageText(labConfig.error.messageText, '\n'));
const parsedLabConfig = labTs.parseJsonConfigFileContent(labConfig.config, labTs.sys, lab);
const labProgram = labTs.createProgram(parsedLabConfig.fileNames, parsedLabConfig.options);
const labDiagnostics = [...parsedLabConfig.errors, ...labTs.getPreEmitDiagnostics(labProgram)];
if (labDiagnostics.length) throw new Error(labTs.formatDiagnosticsWithColorAndContext(labDiagnostics, {
  getCurrentDirectory: () => process.cwd(), getCanonicalFileName: f => f, getNewLine: () => '\n',
}));
// Verify both entry-point declarations against the actual map Three.js types.
const consumer = path.join(output, 'type-consumer.mts');
await fs.writeFile(consumer, `import { createCharacterState, type CharacterId } from '../../packages/runub-characters/src/index.mjs';
import { createCharacter } from '../../packages/runub-characters/src/renderer.mjs';
import { createCatalogSelection, type CharacterManifest, type CharacterSummary } from '../../packages/runub-characters/src/catalog.mjs';
import { createCatalogClient } from '../../packages/runub-characters/src/catalog-client.mjs';
declare const manifest: CharacterManifest;
declare const summary: CharacterSummary;
createCatalogSelection(summary, manifest);
createCatalogClient({ read: async () => new Uint8Array(), sha256: async () => '', supportedProfiles: ['runub-procedural-v1'] });
const id: CharacterId = 'city';
const rig = createCharacter(createCharacterState(id));
rig.update(1 / 60, 'run'); rig.root.position.set(0, 0, 0); rig.dispose();
// @ts-expect-error unknown identities cannot cross the bridge
createCharacterState('invented');
// @ts-expect-error animation names are the actual Lab motion IDs
rig.update(0, 'party');
`);
const program = ts.createProgram([consumer], {
  strict: true, noEmit: true, skipLibCheck: false, types: [],
  target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.NodeNext,
  moduleResolution: ts.ModuleResolutionKind.NodeNext,
  paths: { three: [path.join(map, 'node_modules/@types/three/index.d.ts')] },
});
const diagnostics = ts.getPreEmitDiagnostics(program);
if (diagnostics.length) throw new Error(ts.formatDiagnosticsWithColorAndContext(diagnostics, {
  getCurrentDirectory: () => process.cwd(), getCanonicalFileName: f => f, getNewLine: () => '\n',
}));
const { build } = await import(pathToFileURL(path.join(lab, 'node_modules/vite/dist/node/index.js')));
await build({
  configFile: false,
  build: {
    outDir: path.join(output, 'module-build'),
    lib: { entry: {
      index: path.resolve('packages/runub-characters/src/index.mjs'),
      renderer: path.resolve('packages/runub-characters/src/renderer.mjs'),
      export: path.resolve('packages/runub-characters/src/export.mjs'),
      catalog: path.resolve('packages/runub-characters/src/catalog.mjs'),
      'catalog-client': path.resolve('packages/runub-characters/src/catalog-client.mjs'),
      'catalog-renderer': path.resolve('packages/runub-characters/src/catalog-renderer.mjs'),
    }, formats: ['es'], fileName: (_format, entry) => `${entry}.mjs` },
    rolldownOptions: { external: [/^three(?:\/|$)/] },
  },
});
console.log('Shared ESM build and consumer declaration checks passed; Three.js is external.');
await build({ root: lab, configFile: false, build: { outDir: path.join(output, 'lab-build') } });
console.log('Original Lab typecheck and production build passed; output is in NUDEL-mobile only.');
