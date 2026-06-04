// Bundles mesh_loader.js + mesh_loader_patched.wasm into a single standalone index.html
import { readFileSync, writeFileSync } from 'fs';

const wasmB64 = readFileSync('mesh_loader_patched.wasm').toString('base64');
// Escape backticks/backslashes so the JS source can be embedded in a template literal
const loaderJs = readFileSync('mesh_loader.js', 'utf8')
  .replace(/\\/g, '\\\\')
  .replace(/`/g, '\\`')
  .replace(/\$\{/g, '\\${');

// Read the glbToStl conversion logic (strip the export keyword for inline use)
const glbToStlSrc = readFileSync('glb_to_stl.mjs', 'utf8')
  .replace(/^export\s+/m, '');

const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Meshy Converter</title>
  <style>
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: system-ui, -apple-system, sans-serif;
      background: #0f0f11; color: #e8e8e8;
      min-height: 100vh; display: flex; flex-direction: column;
      align-items: center; justify-content: center; gap: 24px; padding: 24px;
    }
    h1 { font-size: 1.6rem; font-weight: 600; letter-spacing: -0.02em; }
    h1 span { color: #7c6af7; }
    #drop-zone {
      width: 100%; max-width: 480px; border: 2px dashed #333; border-radius: 16px;
      padding: 48px 32px; text-align: center; cursor: pointer;
      transition: border-color 0.2s, background 0.2s; background: #17171a;
    }
    #drop-zone.over { border-color: #7c6af7; background: #1e1b30; }
    #drop-zone svg { display: block; margin: 0 auto 16px; opacity: 0.5; }
    #drop-zone p { color: #888; font-size: 0.9rem; margin-top: 6px; }
    #drop-zone strong { color: #ccc; }
    #file-input { display: none; }
    #status-box {
      width: 100%; max-width: 480px; background: #17171a;
      border-radius: 12px; padding: 20px 24px; font-size: 0.88rem; display: none;
    }
    #status-box.visible { display: block; }
    #status-label { font-weight: 600; margin-bottom: 10px; display: flex; align-items: center; gap: 8px; }
    .dot { width: 8px; height: 8px; border-radius: 50%; background: #7c6af7; animation: pulse 1s infinite alternate; }
    @keyframes pulse { to { opacity: 0.2; } }
    .dot.done { background: #4caf7d; animation: none; }
    .dot.error { background: #e05252; animation: none; }
    #progress-bar-wrap { background: #2a2a2e; border-radius: 99px; height: 6px; overflow: hidden; margin-bottom: 12px; }
    #progress-bar { height: 100%; width: 0%; background: linear-gradient(90deg,#7c6af7,#a78bfa); transition: width 0.3s ease; border-radius: 99px; }
    #log { color: #666; font-family: monospace; font-size: 0.8rem; line-height: 1.6; max-height: 120px; overflow-y: auto; }
    #buttons { display: none; width: 100%; max-width: 480px; gap: 12px; flex-direction: column; }
    #buttons.visible { display: flex; }
    .dl-btn {
      width: 100%; padding: 14px; border: none; border-radius: 12px;
      font-size: 1rem; font-weight: 600; cursor: pointer; transition: background 0.2s;
    }
    #btn-glb { background: #7c6af7; color: #fff; }
    #btn-glb:hover { background: #6b5ce6; }
    #btn-stl { background: #1e3a2f; color: #4caf7d; border: 1px solid #2d5c45; }
    #btn-stl:hover { background: #254a3a; }
    #btn-stl.loading { opacity: 0.6; cursor: wait; }
    footer { color: #444; font-size: 0.78rem; }
  </style>
</head>
<body>
  <h1>Meshy → <span>GLB / STL</span> Converter</h1>

  <div id="drop-zone">
    <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
      <polyline points="17 8 12 3 7 8"/>
      <line x1="12" y1="3" x2="12" y2="15"/>
    </svg>
    <strong>Drop a .meshy file here</strong>
    <p>or click to browse</p>
    <input type="file" id="file-input" accept=".meshy" />
  </div>

  <div id="status-box">
    <div id="status-label"><span class="dot" id="dot"></span><span id="status-text">Loading…</span></div>
    <div id="progress-bar-wrap"><div id="progress-bar"></div></div>
    <div id="log"></div>
  </div>

  <div id="buttons">
    <button class="dl-btn" id="btn-glb">⬇ Download model.glb &nbsp;<span style="opacity:.5;font-weight:400;font-size:.85em">(Blender / viewers)</span></button>
    <button class="dl-btn" id="btn-stl">⬇ Download model.stl &nbsp;<span style="opacity:.5;font-weight:400;font-size:.85em">(OrcaSlicer / 3D printing)</span></button>
  </div>

  <footer>Conversion runs entirely in your browser — no files are uploaded.</footer>

  <!-- GLB → STL converter (inline) -->
  <script>
${glbToStlSrc}
  </script>

  <script type="module">
    const WASM_B64 = "${wasmB64}";
    const LOADER_SRC = \`${loaderJs}\`;

    const wasmBytes   = Uint8Array.from(atob(WASM_B64), c => c.charCodeAt(0));
    const wasmBlobUrl = URL.createObjectURL(new Blob([wasmBytes], { type: 'application/wasm' }));
    const loaderUrl   = URL.createObjectURL(new Blob([LOADER_SRC], { type: 'text/javascript' }));
    const { default: MeshyModule } = await import(loaderUrl);
    URL.revokeObjectURL(loaderUrl);

    const dropZone    = document.getElementById('drop-zone');
    const fileInput   = document.getElementById('file-input');
    const statusBox   = document.getElementById('status-box');
    const statusText  = document.getElementById('status-text');
    const dot         = document.getElementById('dot');
    const progressBar = document.getElementById('progress-bar');
    const logEl       = document.getElementById('log');
    const buttons     = document.getElementById('buttons');
    const btnGlb      = document.getElementById('btn-glb');
    const btnStl      = document.getElementById('btn-stl');

    let glbBytes = null;
    let baseName  = 'model';

    const log         = msg => { logEl.textContent += msg + '\\n'; logEl.scrollTop = logEl.scrollHeight; };
    const setProgress = p   => { progressBar.style.width = p + '%'; };
    const setStatus   = (text, state = 'working') => {
      statusText.textContent = text;
      dot.className = 'dot' + (state === 'done' ? ' done' : state === 'error' ? ' error' : '');
    };

    dropZone.addEventListener('click', () => fileInput.click());
    dropZone.addEventListener('dragover', e => { e.preventDefault(); dropZone.classList.add('over'); });
    dropZone.addEventListener('dragleave', () => dropZone.classList.remove('over'));
    dropZone.addEventListener('drop', e => { e.preventDefault(); dropZone.classList.remove('over'); if (e.dataTransfer.files[0]) handleFile(e.dataTransfer.files[0]); });
    fileInput.addEventListener('change', () => { if (fileInput.files[0]) handleFile(fileInput.files[0]); });

    btnGlb.addEventListener('click', () => {
      if (!glbBytes) return;
      trigger(new Blob([glbBytes], { type: 'model/gltf-binary' }), baseName + '.glb');
    });

    btnStl.addEventListener('click', () => {
      if (!glbBytes) return;
      btnStl.textContent = 'Converting to STL…';
      btnStl.classList.add('loading');
      // yield to let the UI update before blocking work
      setTimeout(() => {
        try {
          const stl = glbToStl(glbBytes);
          trigger(new Blob([stl], { type: 'application/octet-stream' }), baseName + '.stl');
          log('STL: ' + (stl.length / 1024 / 1024).toFixed(1) + ' MB — ready for OrcaSlicer');
        } catch(e) {
          log('STL error: ' + e.message);
        }
        btnStl.innerHTML = '⬇ Download ' + baseName + '.stl &nbsp;<span style="opacity:.5;font-weight:400;font-size:.85em">(OrcaSlicer / 3D printing)</span>';
        btnStl.classList.remove('loading');
      }, 30);
    });

    function trigger(blob, filename) {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = filename;
      a.click();
      URL.revokeObjectURL(a.href);
    }

    async function handleFile(file) {
      glbBytes = null;
      buttons.classList.remove('visible');
      logEl.textContent = '';
      statusBox.classList.add('visible');
      baseName = file.name.replace(/\\.meshy$/i, '');
      setStatus('Reading file…'); setProgress(5);

      let meshBytes;
      try {
        meshBytes = new Uint8Array(await file.arrayBuffer());
        log('File: ' + file.name + ' (' + (meshBytes.length / 1024 / 1024).toFixed(2) + ' MB)');
      } catch(e) { setStatus('Failed to read file.', 'error'); log('Error: ' + e.message); return; }

      setStatus('Initialising WASM…'); setProgress(20);
      let instance;
      try {
        instance = await MeshyModule({ locateFile: p => p.endsWith('.wasm') ? wasmBlobUrl : p, noExitRuntime: true, printErr: () => {} });
        log('WASM ready.');
      } catch(e) { setStatus('Failed to load WASM.', 'error'); log('Error: ' + e.message); return; }

      setStatus('Decrypting mesh…'); setProgress(55);
      try {
        const result = instance.processMeshyFile(meshBytes);
        if (!result || !result.success) throw new Error('processMeshyFile returned failure');
        const raw = result.data;
        const len = Object.keys(raw).length;
        glbBytes = new Uint8Array(len);
        for (let i = 0; i < len; i++) glbBytes[i] = raw[i];
        if (glbBytes[0] !== 0x67 || glbBytes[1] !== 0x6C || glbBytes[2] !== 0x54 || glbBytes[3] !== 0x46)
          throw new Error('Output is not a valid GLB');
        setProgress(100);
        log('GLB ready: ' + (glbBytes.length / 1024 / 1024).toFixed(2) + ' MB');
        setStatus('Done!', 'done');
        btnGlb.innerHTML = '⬇ Download ' + baseName + '.glb &nbsp;<span style="opacity:.5;font-weight:400;font-size:.85em">(Blender / viewers)</span>';
        btnStl.innerHTML = '⬇ Download ' + baseName + '.stl &nbsp;<span style="opacity:.5;font-weight:400;font-size:.85em">(OrcaSlicer / 3D printing)</span>';
        buttons.classList.add('visible');
      } catch(e) { setStatus('Conversion failed.', 'error'); log('Error: ' + (e.message || String(e))); }
    }
  </script>
</body>
</html>`;

writeFileSync('index_standalone.html', html);
const size = (html.length / 1024).toFixed(0);
console.log('Written index_standalone.html (' + size + ' KB)');
