import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import test from 'node:test';
import { build } from 'esbuild';

// Runs in its own process (node --test), so replacing the global is safe here.
const NativeTextDecoder = globalThis.TextDecoder;

/** Like Hermes: a TextDecoder that only accepts UTF-8. */
class Utf8OnlyDecoder {
  constructor(label = 'utf-8') {
    if (!['utf-8', 'utf8'].includes(String(label).toLowerCase())) throw new RangeError(`Unknown encoding: ${label}`);
    this.encoding = 'utf-8'; this.fatal = false; this.ignoreBOM = false;
  }
  decode(input) { return new NativeTextDecoder().decode(input); }
}

async function load(contents) {
  const bundle = await build({
    stdin: { contents, resolveDir: process.cwd(), loader: 'ts' },
    // The browser build is the one Metro picks for React Native.
    bundle: true, write: false, platform: 'browser', format: 'esm',
  });
  return import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`);
}

test('h3-js alone fails to load under a UTF-8-only TextDecoder', async () => {
  globalThis.TextDecoder = Utf8OnlyDecoder;
  try {
    await assert.rejects(load('export * from "h3-js";'), /Unknown encoding: utf-16le/);
  } finally {
    globalThis.TextDecoder = NativeTextDecoder;
  }
});

test('the territory module loads and works under a UTF-8-only TextDecoder', async () => {
  globalThis.TextDecoder = Utf8OnlyDecoder;
  try {
    const { routeToCells } = await load('export * from "./src/territory/cells";');
    const cells = routeToCells([
      { latitude: 47.9189, longitude: 106.9176 },
      // ~300 m: inside the gap-fill limit at resolution 12.
      { latitude: 47.9189, longitude: 106.9216 },
    ]);
    assert.ok(cells.length > 2);
    assert.ok(cells.every(cell => /^8c[0-9a-f]{13}$/.test(cell)));
  } finally {
    globalThis.TextDecoder = NativeTextDecoder;
  }
});
