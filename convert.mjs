import { readFileSync, writeFileSync } from 'fs';
import { join } from 'path';

const cwd = process.cwd();

const moduleObj = {
  locateFile: (p) => {
    // Use the patched WASM file
    if (p === 'mesh_loader.wasm') {
      return join(cwd, 'mesh_loader_patched.wasm');
    }
    return join(cwd, p);
  },
  noExitRuntime: true,
};

console.log('Loading mesh_loader.js with patched WASM...');
const m = await import('./mesh_loader.js');
const instance = await m.default(moduleObj);

console.log('Module loaded');
console.log('isAuthorized:', instance.isAuthorized());

console.log('Processing model.meshy...');
const meshData = readFileSync('model.meshy');
const meshUint8 = new Uint8Array(meshData.buffer, meshData.byteOffset, meshData.length);

try {
  const result = instance.processMeshyFile(meshUint8);
  console.log('SUCCESS! Result type:', typeof result);
  if (result) {
    const keys = Object.keys(result);
    console.log('Result keys:', keys);
    console.log('Result:', JSON.stringify(result).substring(0, 500));
    
    // If result is a Uint8Array or has a data property that's binary, save as GLB
    if (result instanceof Uint8Array) {
      writeFileSync('model.glb', Buffer.from(result));
      console.log('Saved as model.glb');
    } else if (result.data instanceof Uint8Array) {
      writeFileSync('model.glb', Buffer.from(result.data));
      console.log('Saved result.data as model.glb');
    } else {
      // Save as JSON for inspection
      writeFileSync('result_output.json', JSON.stringify(result, (key, val) => {
        if (val instanceof Uint8Array || val instanceof Float32Array || val instanceof Int32Array) {
          return Array.from(val.slice(0, 20)) + '...(length=' + val.length + ')';
        }
        return val;
      }, 2));
      console.log('Saved result as result_output.json');
    }
  }
} catch(e) {
  console.log('ERROR:', e.message || String(e));
  if (e.stack) console.log(e.stack);
}
