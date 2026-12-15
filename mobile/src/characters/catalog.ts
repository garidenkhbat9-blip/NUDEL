import { CryptoDigestAlgorithm, digest } from 'expo-crypto';
import { createShowroomRepository, packagedTransport, type PackagedSnapshot } from './repository.mjs';

let repository: ReturnType<typeof createShowroomRepository> | undefined;
export function getCharacterRepository() {
  if (!repository) {
    
    const snapshot = require('../../assets/characters/snapshot.json') as PackagedSnapshot;
    repository = createShowroomRepository({
      read: packagedTransport(snapshot),
      sha256: async bytes => Array.from(new Uint8Array(await digest(CryptoDigestAlgorithm.SHA256, Uint8Array.from(bytes))))
        .map(byte => byte.toString(16).padStart(2, '0')).join(''),
    });
  }
  return repository;
}
