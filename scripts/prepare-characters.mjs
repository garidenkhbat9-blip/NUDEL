// Re-extract only the reusable core. Never writes to the Character Lab or map.
import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import ts from 'typescript';

const lab = process.argv[2];
if (!lab) throw new Error('Usage: node scripts/prepare-characters.mjs <Character Lab directory>');
const target = new URL('../packages/runub-characters/', import.meta.url);
const hash = value => createHash('sha256').update(value).digest('hex');
await fs.mkdir(new URL('src/', target), { recursive: true });
const files = {};
for (const name of ['characters', 'model']) {
  const source = await fs.readFile(path.join(lab, 'src', `${name}.ts`));
  const output = ts.transpileModule(source.toString('utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  }).outputText;
  await fs.writeFile(new URL(`src/${name}.mjs`, target), output);
  files[`src/${name}.ts`] = { sourceSha256: hash(source), outputSha256: hash(output), sourceBytes: source.length };
}
// Generate declarations with the Lab's own type resolution, without changing its files.
const program = ts.createProgram(['characters', 'model'].map(name => path.join(lab, 'src', `${name}.ts`)), {
  declaration: true, emitDeclarationOnly: true, skipLibCheck: true,
  target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
});
const declarations = [];
const result = program.emit(undefined, (file, contents) => {
  const name = path.basename(file).replace('.d.ts', '.d.mts');
  declarations.push(fs.writeFile(new URL(`src/${name}`, target), contents.replace("'./characters'", "'./characters.mjs'")));
});
if (result.emitSkipped || ts.getPreEmitDiagnostics(program).length) {
  throw new Error(ts.formatDiagnosticsWithColorAndContext(ts.getPreEmitDiagnostics(program), {
    getCurrentDirectory: () => process.cwd(), getCanonicalFileName: f => f, getNewLine: () => '\n',
  }));
}
await Promise.all(declarations);
const labPackage = JSON.parse(await fs.readFile(path.join(lab, 'node_modules/three/package.json'), 'utf8'));
await fs.writeFile(new URL('provenance.json', target), JSON.stringify({
  source: 'RunUB_Character_Lab/runub-character-lab',
  sourceThreeVersion: labPackage.version,
  extraction: 'TypeScript type erasure only; no appearance or animation edits. No editor UI copied.',
  typescriptVersion: ts.version, files,
}, null, 2) + '\n');
console.log('Extracted character definitions, model builder, declarations and provenance.');
