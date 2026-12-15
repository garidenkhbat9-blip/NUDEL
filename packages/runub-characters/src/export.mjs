import { createCharacter } from './renderer.mjs';
import { parseCharacterState } from './index.mjs';

/** Browser/offline tooling only. A canonical idle pose; deliberately no baked clips. */
export async function exportStaticGlb(candidate) {
  const state = parseCharacterState(candidate);
  if (!state) throw new TypeError('Invalid character state');
  const { GLTFExporter } = await import('three/addons/exporters/GLTFExporter.js');
  const rig = createCharacter(state);
  try {
    rig.root.userData = { character: { ...state, animation: 'idle' }, staticPose: true };
    const data = await new GLTFExporter().parseAsync(rig.root, {
      binary: true, onlyVisible: true, trs: true,
    });
    if (!(data instanceof ArrayBuffer)) throw new Error('Expected binary GLB');
    return data;
  } finally { rig.dispose(); }
}
