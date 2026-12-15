// Investigation only; not an approved runtime replacement or publication path.
import { AnimationClip, QuaternionKeyframeTrack, VectorKeyframeTrack } from 'three';
import { buildCharacter } from '../../packages/runub-characters/src/model.mjs';
import { validateProceduralConfig } from '../../packages/runub-characters/src/catalog.mjs';

// Full common periods of the existing limb/head/actor/accessory frequencies.
// Using short gait cycles alone would cause head-motion seams.
export const motionPeriods = { idle: 10 * Math.PI, walk: 20 * Math.PI, run: 10 * Math.PI, celebrate: 10 * Math.PI };
export function nameExportNodes(root) {
  let index = 0;
  root.traverse(node => { node.userData.originalName = node.name; node.name = `runub_node_${index++}`; });
}

export function bakeCharacterClips(config, fps = 60) {
  validateProceduralConfig(config);
  if (!Number.isInteger(fps) || fps < 30 || fps > 120) throw new Error('Baking sample rate must be 30–120 FPS');
  const rig = buildCharacter(config); nameExportNodes(rig.root);
  const rest = new Map();
  rig.root.traverse(node => { if (node.isGroup) rest.set(node.name, { position: node.position.toArray(), quaternion: node.quaternion.toArray() }); });
  const dynamic = new Set(), samples = [];
  try {
    for (const [motion, duration] of Object.entries(motionPeriods)) {
      const sampleRig = buildCharacter(config); nameExportNodes(sampleRig.root);
      try {
        const nodes = []; sampleRig.root.traverse(node => { if (node.isGroup) nodes.push(node); });
        const frameCount = Math.ceil(duration * fps), step = duration / frameCount;
        const times = new Float32Array(frameCount + 1), channels = new Map();
        for (const node of nodes) for (const property of ['position', 'quaternion']) channels.set(`${node.name}.${property}`, []);
        for (let frame = 0; frame <= frameCount; frame++) {
          sampleRig.update(frame === 0 ? 0 : step, motion); times[frame] = frame * step;
          for (const node of nodes) for (const property of ['position', 'quaternion']) {
            const key = `${node.name}.${property}`, values = node[property].toArray();
            channels.get(key).push(...values);
            if (values.some((value, i) => Math.abs(value - rest.get(node.name)[property][i]) > 1e-10)) dynamic.add(key);
          }
        }
        samples.push({ motion, times, channels });
      } finally { sampleRig.dispose(); }
    }
    // Use the union of channels in every clip, so a constant rest pose still
    // resets a channel animated by another clip (for example celebration lean).
    const clips = samples.map(({ motion, times, channels }) => new AnimationClip(motion, times[times.length - 1],
      [...dynamic].map(key => key.endsWith('.quaternion')
        ? new QuaternionKeyframeTrack(key, times, channels.get(key))
        : new VectorKeyframeTrack(key, times, channels.get(key)))));
    return { rig, clips };
  } catch (error) { rig.dispose(); throw error; }
}
