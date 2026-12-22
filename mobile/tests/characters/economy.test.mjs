import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { itemState, purchaseReadiness } from '../../src/economy/contracts.mjs';

test('development access is free without inventing ownership; equipped is separate',()=>{
 assert.equal(itemState(), 'free');
 assert.equal(itemState({equipped:true}), 'equipped');
 assert.equal(itemState({access:'catalog',owned:true}), 'owned');
 assert.equal(itemState({access:'catalog',price:500}), 'buy');
 assert.equal(itemState({access:'catalog',price:500,equipped:true}), 'buy');
 assert.equal(itemState({access:'catalog',price:0}), 'free');
 assert.equal(itemState({locked:true}), 'locked');
 assert.equal(itemState({access:'catalog',price:-1}), 'locked');
});
test('unconnected and fixture wallets cannot produce a purchase confirmation',()=>{
 for(const balance of [null,undefined,NaN,-1,500])assert.equal(purchaseReadiness({price:500,balance,connected:false,fixture:false}),'unavailable');
 assert.equal(purchaseReadiness({price:500,balance:1000,connected:true,fixture:true}),'unavailable');
 assert.equal(purchaseReadiness({price:500,balance:100,connected:true,fixture:false}),'insufficient');
 assert.equal(purchaseReadiness({price:500,balance:500,connected:true,fixture:false}),'confirm');
 assert.equal(purchaseReadiness({price:1.5,balance:500,connected:true,fixture:false}),'unavailable');
});
test('outfit previews cover the exact 48 versioned catalog configurations',async()=>{
 const snapshot=JSON.parse(await fs.readFile(new URL('../../assets/characters/snapshot.json',import.meta.url)));
 const images=JSON.parse(await fs.readFile(new URL('../../assets/characters/outfits.json',import.meta.url)));
 const json=ref=>JSON.parse(snapshot.objects[ref.path].data);
 const entries=json(snapshot.pointer.catalog).pages.flatMap(ref=>json(ref).characters);
 const keys=entries.flatMap(entry=>json(entry.manifest).outfits.map(outfit=>`${entry.assetVersion}/${outfit.outfitId}`));
 assert.equal(keys.length,48);assert.deepEqual(Object.keys(images).sort(),keys.sort());
 for(const uri of Object.values(images)){assert.ok(uri.startsWith('data:image/webp;base64,'));assert.ok(Buffer.from(uri.split(',')[1],'base64').length<8192);}
});
