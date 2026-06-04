/**
 * glbToStl(glbBytes) → Uint8Array  (binary STL)
 *
 * Handles KHR_mesh_quantization: dequantizes uint16 positions using the
 * node's scale + translation, then writes a binary STL (OrcaSlicer-ready).
 *
 * Coordinate system: glTF is Y-up; converts to Z-up for slicer compatibility:
 *   slicer (x, y, z) = gltf (x, -z, y)
 */
export function glbToStl(glbBytes) {
  // ── 1. Parse GLB ──────────────────────────────────────────────────────────
  const view = new DataView(glbBytes.buffer, glbBytes.byteOffset, glbBytes.byteLength);
  const magic = view.getUint32(0, true);
  if (magic !== 0x46546C67) throw new Error('Not a GLB file');

  const jsonChunkLen  = view.getUint32(12, true);
  const jsonChunkType = view.getUint32(16, true);
  if (jsonChunkType !== 0x4E4F534A) throw new Error('Expected JSON chunk');

  const jsonText = new TextDecoder().decode(glbBytes.slice(20, 20 + jsonChunkLen));
  const json = JSON.parse(jsonText);

  const binChunkOffset = 20 + jsonChunkLen;
  const binChunkLen    = view.getUint32(binChunkOffset, true);
  const binData        = glbBytes.slice(binChunkOffset + 8, binChunkOffset + 8 + binChunkLen);

  // ── 2. Get first mesh primitive ───────────────────────────────────────────
  const prim = json.meshes[0].primitives[0];

  // Node transform (scale + translation)
  const node = json.nodes[0];
  const sc = node.scale ? node.scale[0] : 1.0;          // uniform scale
  const tx = node.translation ? node.translation[0] : 0;
  const ty = node.translation ? node.translation[1] : 0;
  const tz = node.translation ? node.translation[2] : 0;

  // ── 3. Read position buffer (uint16, byteStride=8) ────────────────────────
  const posAcc = json.accessors[prim.attributes.POSITION];
  const posBV  = json.bufferViews[posAcc.bufferView];
  const posCount   = posAcc.count;
  const posStride  = posBV.byteStride || 6;      // 8 in this file (2 bytes padding)
  const posStart   = posBV.byteOffset || 0;

  // ── 4. Read index buffer (uint32) ─────────────────────────────────────────
  const idxAcc = json.accessors[prim.indices];
  const idxBV  = json.bufferViews[idxAcc.bufferView];
  const idxCount = idxAcc.count;
  const idxStart = idxBV.byteOffset || 0;
  const idxView  = new Uint32Array(binData.buffer, binData.byteOffset + idxStart, idxCount);

  const triCount = idxCount / 3;

  // ── 5. Decode positions into Float32Array ─────────────────────────────────
  // Each vertex: raw uint16 → float = raw * scale + translation
  // Convert Y-up (glTF) → Z-up (slicer): (x, y, z)_gltf → (x, -z, y)_slicer
  const px = new Float32Array(posCount);
  const py = new Float32Array(posCount);
  const pz = new Float32Array(posCount);

  const binDV = new DataView(binData.buffer, binData.byteOffset);
  for (let i = 0; i < posCount; i++) {
    const off = posStart + i * posStride;
    const rx = binDV.getUint16(off + 0, true);
    const ry = binDV.getUint16(off + 2, true);
    const rz = binDV.getUint16(off + 4, true);
    // dequantize
    const gx = rx * sc + tx;
    const gy = ry * sc + ty;
    const gz = rz * sc + tz;
    // Y-up → Z-up: slicer_x=gx, slicer_y=-gz, slicer_z=gy
    px[i] =  gx;
    py[i] = -gz;
    pz[i] =  gy;
  }

  // ── 6. Write binary STL ───────────────────────────────────────────────────
  // Format: 80-byte header | uint32 triCount | (12+36+2) bytes per triangle
  const stlSize = 84 + triCount * 50;
  const stl = new Uint8Array(stlSize);
  const stlDV = new DataView(stl.buffer);

  // Header: ASCII "Meshy GLB Export"
  const header = new TextEncoder().encode('Meshy GLB to STL export');
  stl.set(header, 0);

  stlDV.setUint32(80, triCount, true);

  let offset = 84;
  for (let t = 0; t < triCount; t++) {
    const i0 = idxView[t * 3 + 0];
    const i1 = idxView[t * 3 + 1];
    const i2 = idxView[t * 3 + 2];

    const ax = px[i0], ay = py[i0], az = pz[i0];
    const bx = px[i1], by = py[i1], bz = pz[i1];
    const cx = px[i2], cy = py[i2], cz = pz[i2];

    // Normal = (B-A) × (C-A), normalized
    const ux = bx - ax, uy = by - ay, uz = bz - az;
    const vx = cx - ax, vy = cy - ay, vz = cz - az;
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.sqrt(nx*nx + ny*ny + nz*nz);
    if (len > 0) { nx /= len; ny /= len; nz /= len; }

    // Normal
    stlDV.setFloat32(offset,      nx, true); offset += 4;
    stlDV.setFloat32(offset,      ny, true); offset += 4;
    stlDV.setFloat32(offset,      nz, true); offset += 4;
    // Vertex A
    stlDV.setFloat32(offset, ax, true); offset += 4;
    stlDV.setFloat32(offset, ay, true); offset += 4;
    stlDV.setFloat32(offset, az, true); offset += 4;
    // Vertex B
    stlDV.setFloat32(offset, bx, true); offset += 4;
    stlDV.setFloat32(offset, by, true); offset += 4;
    stlDV.setFloat32(offset, bz, true); offset += 4;
    // Vertex C
    stlDV.setFloat32(offset, cx, true); offset += 4;
    stlDV.setFloat32(offset, cy, true); offset += 4;
    stlDV.setFloat32(offset, cz, true); offset += 4;
    // Attribute byte count
    stlDV.setUint16(offset, 0, true); offset += 2;
  }

  return stl;
}
