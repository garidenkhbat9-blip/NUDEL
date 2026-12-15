// QA resolver: borrow an explicitly selected installed Three.js, without installing
// dependencies into Expo or changing either external project.
import { registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
const root = process.env.RUNUB_THREE_ROOT;
if (!root) throw new Error('Set RUNUB_THREE_ROOT to the installed three package directory');
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === 'three') return { url: pathToFileURL(path.join(root, 'build/three.module.js')).href, shortCircuit: true };
    if (specifier.startsWith('three/addons/')) return { url: pathToFileURL(path.join(root, 'examples/jsm', specifier.slice(13))).href, shortCircuit: true };
    return nextResolve(specifier, context);
  },
});
