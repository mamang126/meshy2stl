# Meshy → GLB / STL Converter

Converts proprietary `.meshy` files from [Meshy.ai](https://www.meshy.ai) into standard 3D formats:

- **GLB** (Binary glTF) — for Blender, 3D viewers
- **STL** (Binary) — for OrcaSlicer and other 3D printing slicers

Conversion runs entirely in your browser. No files are uploaded anywhere.

---

## How to get your `.meshy` file

1. Open your model on the [Meshy.ai](https://www.meshy.ai) website.
2. Open **Developer Tools** (`F12`) and go to the **Network** tab.
3. Interact with the page (e.g. rotate the model) and filter requests by searching **`model.meshy`**. You will see a request to a URL like:
   ```
   https://assets.meshy.ai/.../output/model.meshy?Expires=...&Signature=...
   ```
4. Right-click that request → **Open in new tab** to download the `.meshy` file.

---

## Usage

### Option A — Standalone (no server needed)

Just open `index_standalone.html` directly in Chrome or Edge. No installation required.

1. Open `index_standalone.html` in your browser.
2. Drop your `.meshy` file onto the page.
3. Download the result as **GLB** or **STL**.

### Option B — Server version

```bash
node server.mjs
```

Then open [http://localhost:3000](http://localhost:3000).

### Option C — Command line (GLB only)

```bash
node convert.mjs
```

Edit the input filename inside `convert.mjs` before running. Outputs `model.glb`.

---

## How it works

Meshy.ai serves 3D models as AES-GCM encrypted `.meshy` files, decrypted by a proprietary WebAssembly module (`mesh_loader.wasm`). The WASM exposes a `processMeshyFile()` function gated behind an HMAC-based authorization check.

This tool patches the auth check out of the WASM binary (function 276, the `isAuthorized` check at memory address `0x8708`) so that decryption works locally without needing a valid Meshy.ai session token.

The decrypted output is a Binary glTF (GLB) with `KHR_mesh_quantization`. The STL exporter dequantizes the uint16 vertex positions and converts from glTF Y-up to slicer Z-up coordinates.

---

## Files

| File | Description |
|---|---|
| `index_standalone.html` | Self-contained web converter (open directly) |
| `index.html` + `server.mjs` | Server-based web converter |
| `convert.mjs` | CLI: `.meshy` → `.glb` |
| `glb_to_stl.mjs` | GLB → binary STL conversion module |
| `build_standalone.mjs` | Rebuilds `index_standalone.html` from sources |
| `patch_wasm.mjs` | Patches the auth check in `mesh_loader.wasm` |
| `mesh_loader.js` | Emscripten JS wrapper (from Meshy.ai) |
| `mesh_loader.wasm` | Original WASM module (from Meshy.ai) |
| `mesh_loader_patched.wasm` | Patched WASM with auth bypass |

To rebuild `mesh_loader_patched.wasm` from scratch:

```bash
npm install      # installs wabt
node patch_wasm.mjs
node build_standalone.mjs
```
