import { readFileSync, writeFileSync } from 'fs';
import wabt from 'wabt';

const wabtModule = await wabt();

// Read the WAT file and patch function 276 to always return 1 (authorized)
let wat = readFileSync('mesh_loader.wat', 'utf8');
const lines = wat.split('\n');

// Find func 276 boundaries
const func276Start = lines.findIndex(l => l.includes('(func (;276;)'));
const func277Start = lines.findIndex(l => l.includes('(func (;277;)'));

console.log('func 276 starts at line:', func276Start + 1);
console.log('func 277 starts at line:', func277Start + 1);

// Replace func 276 body with a simple "return 1"
const newFunc276 = `  (func (;276;) (type 15) (result i32)
    i32.const 1)`;

const patchedLines = [
  ...lines.slice(0, func276Start),
  ...newFunc276.split('\n'),
  ...lines.slice(func277Start),
];

const patchedWat = patchedLines.join('\n');
console.log('Writing patched WAT to mesh_loader_patched.wat...');
writeFileSync('mesh_loader_patched.wat', patchedWat);
console.log(`Original: ${lines.length} lines, Patched: ${patchedLines.length} lines`);

// Compile patched WAT back to WASM
console.log('Compiling patched WAT to WASM...');
try {
  const mod = wabtModule.parseWat('mesh_loader_patched.wat', patchedWat);
  const { buffer } = mod.toBinary({});
  writeFileSync('mesh_loader_patched.wasm', Buffer.from(buffer));
  console.log('Written mesh_loader_patched.wasm (' + buffer.byteLength + ' bytes)');
} catch(e) {
  console.log('Compile error:', e.message || String(e));
}
