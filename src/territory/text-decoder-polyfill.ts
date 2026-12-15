/**
 * h3-js creates `new TextDecoder('utf-16le')` while it loads. Hermes ships a
 * TextDecoder that only knows UTF-8 and throws on any other label, which would
 * crash the import. Where that happens, wrap the native decoder and decode
 * UTF-16LE by hand; every other label still goes to the native one. Where
 * TextDecoder is missing entirely, h3-js already falls back on its own.
 */

type DecoderConstructor = typeof TextDecoder;
type DecoderInput = ArrayBuffer | ArrayBufferView | null | undefined;

const UTF16_LABELS = new Set(['utf-16le', 'utf-16', 'utf16le', 'utf16']);
const CHUNK = 0x2000;

function supports(Decoder: DecoderConstructor, label: string) {
  try {
    new Decoder(label);
    return true;
  } catch {
    return false;
  }
}

export function decodeUtf16Le(input: DecoderInput): string {
  if (!input) return '';
  const bytes = ArrayBuffer.isView(input)
    ? new Uint8Array(input.buffer, input.byteOffset, input.byteLength)
    : new Uint8Array(input);
  const units = new Array<number>(Math.min(CHUNK, bytes.length >> 1));
  let text = '';
  for (let start = 0; start + 1 < bytes.length; start += CHUNK * 2) {
    const end = Math.min(bytes.length - 1, start + CHUNK * 2);
    units.length = 0;
    for (let index = start; index < end; index += 2) units.push(bytes[index] | (bytes[index + 1] << 8));
    text += String.fromCharCode(...units);
  }
  return text;
}

/** Returns true when it had to install the wrapper. */
export function installTextDecoderPolyfill(target: { TextDecoder?: DecoderConstructor } = globalThis): boolean {
  const Native = target.TextDecoder;
  if (typeof Native !== 'function' || supports(Native, 'utf-16le')) return false;

  class CompatibleTextDecoder {
    readonly encoding: string;
    readonly fatal: boolean;
    readonly ignoreBOM: boolean;
    private readonly native: TextDecoder | null;

    constructor(label = 'utf-8', options?: TextDecoderOptions) {
      if (UTF16_LABELS.has(String(label).trim().toLowerCase())) {
        this.native = null;
        this.encoding = 'utf-16le';
        this.fatal = !!options?.fatal;
        this.ignoreBOM = !!options?.ignoreBOM;
      } else {
        this.native = new Native!(label, options);
        this.encoding = this.native.encoding;
        this.fatal = this.native.fatal;
        this.ignoreBOM = this.native.ignoreBOM;
      }
    }

    decode(input?: DecoderInput, options?: TextDecodeOptions): string {
      if (this.native) return this.native.decode(input ?? undefined, options);
      return decodeUtf16Le(input);
    }
  }

  target.TextDecoder = CompatibleTextDecoder as unknown as DecoderConstructor;
  return true;
}

installTextDecoderPolyfill();
