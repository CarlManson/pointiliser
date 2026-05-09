// Pointiliser - Main Application
import { saveState, loadState, clearState } from './state-manager.js';

// Per-cell PRNG — deterministic jitter from cell coordinates, no external seed needed
function mulberry32(seed) {
    return function() {
        seed |= 0; seed = seed + 0x6D2B79F5 | 0;
        let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
        t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
        return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
}
function hashCoords(col, row) {
    let h = Math.imul(0x9E3779B9 ^ col, 0x517CC1B7);
    h = Math.imul(h ^ row, 0x6D2B79F5);
    return h >>> 0;
}

// Bayer 4x4 ordered dither matrix — gives even dot distribution at any density
const BAYER4 = [
    [ 0,  8,  2, 10],
    [12,  4, 14,  6],
    [ 3, 11,  1,  9],
    [15,  7, 13,  5]
];

// --- State ---
let colorMode = 'mono';
let channelColors = {
    mono: '#000000',
    cmyk: ['#00ffff', '#ff00ff', '#ffff00', '#000000']
};
let channelWeights = { mono: 0.8, cmyk: [1.0, 1.0, 1.0, 0.3] };
let globalDist = { scaleMax: 1.0, jitter: 5, sizeJitter: 0 };
let loadedImageAspect = null;
let storedImageDataURL = null;
let sourceFileName = null;

// --- Toast ---
function showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    const id = 'toast-' + Date.now();
    const html = `
        <div id="${id}" class="toast align-items-center text-bg-${type} border-0" role="alert">
            <div class="d-flex">
                <div class="toast-body">${message}</div>
                <button type="button" class="btn-close btn-close-white me-2 m-auto" data-bs-dismiss="toast"></button>
            </div>
        </div>`;
    container.insertAdjacentHTML('beforeend', html);
    const toastEl = document.getElementById(id);
    const toast = new bootstrap.Toast(toastEl, { delay: 3000 });
    toast.show();
    toastEl.addEventListener('hidden.bs.toast', () => toastEl.remove());
}

// --- Colour Mode ---
function getChannelDefs() {
    if (colorMode === 'cmyk') {
        const kv = (r,g,b) => 1 - Math.max(r,g,b) / 255;
        const w = channelWeights.cmyk;
        const wfn = (fn, i) => (r,g,b) => Math.min(1, fn(r,g,b) * w[i]);
        return [
            { color: channelColors.cmyk[0], fn: wfn((r,g,b) => { const k=kv(r,g,b); return k>=1?0:(1-r/255-k)/(1-k); }, 0), bx: 0, by: 0, blend: 'mix-blend-mode:multiply' },
            { color: channelColors.cmyk[1], fn: wfn((r,g,b) => { const k=kv(r,g,b); return k>=1?0:(1-g/255-k)/(1-k); }, 1), bx: 2, by: 0, blend: 'mix-blend-mode:multiply' },
            { color: channelColors.cmyk[2], fn: wfn((r,g,b) => { const k=kv(r,g,b); return k>=1?0:(1-b/255-k)/(1-k); }, 2), bx: 0, by: 2, blend: 'mix-blend-mode:multiply' },
            { color: channelColors.cmyk[3], fn: wfn(kv, 3),                                                                   bx: 2, by: 2, blend: 'mix-blend-mode:multiply' },
        ];
    }
    return [
        { color: channelColors.mono, fn: (r,g,b) => Math.min(1, (1 - (0.2126*r + 0.7152*g + 0.0722*b) / 255) * channelWeights.mono), bx: 0, by: 0, blend: '' },
    ];
}

function renderChannel(imageData, w, h, dy, levels, ch) {
    const blendAttr = ch.blend ? ` style="${ch.blend}"` : '';
    let out = `<g fill="${ch.color}"${blendAttr}>`;
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            const idx = (y * w + x) * 4;
            const channelVal = ch.fn(imageData[idx], imageData[idx+1], imageData[idx+2]);
            const levelIndex = Math.min(Math.floor(channelVal * levels), levels - 1);
            if (levelIndex === 0) continue;
            const density = Math.pow(16, (levelIndex - (levels-1)) / Math.max(1, levels-2));
            if (density <= BAYER4[(y + ch.by) % 4][(x + ch.bx) % 4] / 16) continue;
            const rng = mulberry32(hashCoords(x, y));
            const offsetX = (y % 2 !== 0) ? 5 : 0;
            const cellX = x * 10 + offsetX + (rng() - 0.5) * 2 * globalDist.jitter;
            const cellY = y * dy + (rng() - 0.5) * 2 * globalDist.jitter;
            const scale = Math.max(0.01, globalDist.scaleMax + (rng() - 0.5) * 2 * globalDist.sizeJitter);
            const radius = Math.round(4 * scale * 1000) / 1000;
            out += `<circle cx="${Math.round(cellX*10)/10}" cy="${Math.round(cellY*10)/10}" r="${radius}"/>`;
        }
    }
    return out + `</g>`;
}

function buildColorControls() {
    const row = document.getElementById('channelColorsRow');
    row.innerHTML = '';
    document.getElementById('bgColorRow').classList.toggle('d-none', colorMode !== 'mono');

    const labels = colorMode === 'cmyk' ? ['C','M','Y','K'] : ['Colour'];
    const colors = colorMode === 'cmyk' ? channelColors.cmyk : [channelColors.mono];

    const weights = colorMode === 'cmyk' ? channelWeights.cmyk : [channelWeights.mono];
    labels.forEach((label, i) => {
        const weightVal = weights[i];
        const col = document.createElement('div');
        col.className = 'col-auto';
        col.innerHTML = `
            <label class="form-label fw-semibold">${label}</label>
            <div class="d-flex align-items-center gap-2">
                <input type="color" class="form-control form-control-color" id="ch-${i}" value="${colors[i]}">
            </div>
            <div class="mt-1 d-flex align-items-center gap-1">
                <input type="range" class="form-range form-range-sm" id="cw-${i}" min="0" max="2" step="0.05" value="${weightVal}" style="width:70px;">
                <span class="form-hint mb-0" id="cwv-${i}" style="min-width:2.5rem;">${Math.round(weightVal*100)}%</span>
            </div>`;
        row.appendChild(col);

        const colorInput = col.querySelector('input[type="color"]');
        const onColorChange = function() {
            if (colorMode === 'cmyk') channelColors.cmyk[i] = this.value;
            else channelColors.mono = this.value;
            persistState(); autoGen();
        };
        colorInput.addEventListener('input', onColorChange);
        colorInput.addEventListener('change', onColorChange);

        col.querySelector(`#cw-${i}`).addEventListener('input', function() {
            if (colorMode === 'cmyk') channelWeights.cmyk[i] = parseFloat(this.value);
            else channelWeights.mono = parseFloat(this.value);
            document.getElementById(`cwv-${i}`).textContent = Math.round(this.value * 100) + '%';
            persistState(); autoGen();
        });
    });
}

// --- Image Handling ---
function updateHeightInfo() {
    const info = document.getElementById('heightInfo');
    if (loadedImageAspect === null) {
        info.textContent = 'Height: --';
    } else {
        const w = Math.max(1, Math.min(500, parseInt(document.getElementById('outputWidth').value) || 100));
        const h = Math.round((loadedImageAspect * w * 10) / 8.66);
        info.textContent = `Height: ${h} shapes`;
    }
}

function showImage(dataURL, fromUpload) {
    const preview = document.getElementById('image-preview');
    const dropText = document.getElementById('drop-text');
    storedImageDataURL = dataURL;
    preview.src = dataURL;
    preview.style.display = 'block';
    if (dropText) dropText.style.display = 'none';
    const adjustments = document.getElementById('image-adjustments');
    if (adjustments) adjustments.classList.remove('d-none');
    const img = new Image();
    img.onload = function() {
        loadedImageAspect = img.height / img.width;
        updateHeightInfo();
    };
    img.src = dataURL;
}

function previewImage(input) {
    if (input.files && input.files[0]) {
        sourceFileName = input.files[0].name.replace(/\.[^.]+$/, '');
        const reader = new FileReader();
        reader.onload = function(e) {
            showImage(e.target.result, true);
            persistState();
        };
        reader.readAsDataURL(input.files[0]);
    } else {
        const preview = document.getElementById('image-preview');
        const dropText = document.getElementById('drop-text');
        preview.style.display = 'none';
        if (dropText) dropText.style.display = 'block';
        storedImageDataURL = null;
        loadedImageAspect = null;
        updateHeightInfo();
    }
}

// --- Image Preview Filters ---
let filterTimeout = null;
function updateImageFilters() {
    if (filterTimeout) clearTimeout(filterTimeout);
    filterTimeout = setTimeout(_applyImageFilters, 80);
}

function _applyImageFilters() {
    const preview = document.getElementById('image-preview');
    if (!preview || !storedImageDataURL) return;

    const brightness = parseInt(document.getElementById('adjustBrightness').value) || 0;
    const contrast = parseInt(document.getElementById('adjustContrast').value) || 0;
    const gamma = parseFloat(document.getElementById('adjustGamma').value) || 1.0;
    const blur = parseInt(document.getElementById('adjustBlur').value) || 0;

    if (brightness === 0 && contrast === 0 && gamma === 1.0 && blur === 0) {
        preview.src = storedImageDataURL;
        return;
    }

    const img = new Image();
    img.onload = function() {
        const c = document.createElement('canvas');
        const w = Math.min(img.width, 400);
        const h = Math.round(img.height * (w / img.width));
        c.width = w;
        c.height = h;
        const ctx = c.getContext('2d');

        ctx.filter = blur > 0 ? `blur(${blur}px)` : 'none';
        ctx.drawImage(img, 0, 0, w, h);
        ctx.filter = 'none';

        if (brightness !== 0 || contrast !== 0 || gamma !== 1.0) {
            const imgData = ctx.getImageData(0, 0, w, h);
            const data = imgData.data;
            const contrastFactor = (259 * (contrast + 255)) / (255 * (259 - contrast));
            const gammaInv = 1 / gamma;
            for (let p = 0; p < data.length; p += 4) {
                for (let ch = 0; ch < 3; ch++) {
                    let v = data[p + ch];
                    v = v + brightness;
                    v = contrastFactor * (v - 128) + 128;
                    v = Math.max(0, Math.min(255, v));
                    v = 255 * Math.pow(v / 255, gammaInv);
                    data[p + ch] = Math.max(0, Math.min(255, Math.round(v)));
                }
            }
            ctx.putImageData(imgData, 0, 0);
        }

        preview.src = c.toDataURL();
    };
    img.src = storedImageDataURL;
}

// --- SVG Generation ---
function processImage(silent = false) {
    if (!storedImageDataURL) {
        if (!silent) showToast('Please upload an image first.', 'warning');
        return;
    }

    const levels = parseInt(document.getElementById('levelCount').value) || 10;
    const badge = document.getElementById('processing-badge');
    if (badge) badge.classList.remove('d-none');

    const img = new Image();
    img.onload = function() {
        const canvas = document.getElementById('canvas');
        const ctx = canvas.getContext('2d', { willReadFrequently: true });

        const dy = 8.66;
        const w = Math.max(1, Math.min(500, parseInt(document.getElementById('outputWidth').value) || 100));
        const h = Math.round((img.height / img.width * w * 10) / dy);

        canvas.width = w;
        canvas.height = h;
        const blur = parseInt(document.getElementById('adjustBlur').value) || 0;
        ctx.filter = blur > 0 ? `blur(${blur}px)` : 'none';
        ctx.drawImage(img, 0, 0, w, h);
        ctx.filter = 'none';

        const imgData = ctx.getImageData(0, 0, w, h);
        const imageData = imgData.data;

        // Apply image adjustments
        const brightness = parseInt(document.getElementById('adjustBrightness').value) || 0;
        const contrast = parseInt(document.getElementById('adjustContrast').value) || 0;
        const gamma = parseFloat(document.getElementById('adjustGamma').value) || 1.0;

        if (brightness !== 0 || contrast !== 0 || gamma !== 1.0) {
            const contrastFactor = (259 * (contrast + 255)) / (255 * (259 - contrast));
            const gammaInv = 1 / gamma;
            for (let p = 0; p < imageData.length; p += 4) {
                for (let c = 0; c < 3; c++) {
                    let v = imageData[p + c];
                    v = v + brightness;
                    v = contrastFactor * (v - 128) + 128;
                    v = Math.max(0, Math.min(255, v));
                    v = 255 * Math.pow(v / 255, gammaInv);
                    imageData[p + c] = Math.max(0, Math.min(255, Math.round(v)));
                }
            }
        }

        const svgW = w * 10 + 5;
        const svgH = h * dy;
        const isMultiChannel = colorMode !== 'mono';

        let svgContent = '';
        document.getElementById('svg-preview').setAttribute('viewBox', `0 0 ${svgW} ${svgH}`);
        svgContent += `<defs><clipPath id="bounds"><rect width="${svgW}" height="${svgH}"/></clipPath></defs>`;

        if (colorMode === 'cmyk') {
            // isolation:isolate keeps multiply blending scoped to this group (against white, not the page)
            svgContent += `<g style="isolation:isolate">`;
            svgContent += `<rect width="${svgW}" height="${svgH}" fill="white"/>`;
            svgContent += `<g clip-path="url(#bounds)">`;
            for (const ch of getChannelDefs()) {
                svgContent += renderChannel(imageData, w, h, dy, levels, ch);
            }
            svgContent += `</g></g>`;
        } else {
            const bgEnabled = document.getElementById('bgEnabled').checked;
            const bgColor = bgEnabled ? document.getElementById('bgColor').value : null;
            if (bgColor) svgContent += `<rect width="${svgW}" height="${svgH}" fill="${bgColor}"/>`;
            svgContent += `<g clip-path="url(#bounds)">`;
            svgContent += renderChannel(imageData, w, h, dy, levels, getChannelDefs()[0]);
            svgContent += `</g>`;
        }

        const svgElement = document.getElementById('svg-preview');
        svgElement.innerHTML = svgContent;
        svgElement.classList.remove('d-none');
        document.getElementById('downloadBtn').classList.remove('d-none');
        document.getElementById('emptyOutput').classList.add('d-none');
        if (badge) badge.classList.add('d-none');
        if (!silent) showToast(`Generated ${w}x${h} pointillist image.`, 'success');
        persistState();
    };
    img.src = storedImageDataURL;
}

// --- Download ---
function downloadSVG() {
    const svgEl = document.getElementById('svg-preview');
    const svgData = `<?xml version="1.0" encoding="UTF-8"?>\n${svgEl.outerHTML}`;
    const blob = new Blob([svgData], {type: 'image/svg+xml;charset=utf-8'});
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const now = new Date();
    const dt = now.getFullYear().toString() +
        (now.getMonth() + 1).toString().padStart(2, '0') +
        now.getDate().toString().padStart(2, '0') + '_' +
        now.getHours().toString().padStart(2, '0') +
        now.getMinutes().toString().padStart(2, '0') +
        now.getSeconds().toString().padStart(2, '0');
    const base = sourceFileName || 'image';
    link.download = `${base}_pointilised_${dt}.svg`;
    link.click();
    URL.revokeObjectURL(url);
    if (!localStorage.getItem('pt_donated')) {
        const modal = document.getElementById('downloadModal');
        if (modal) bootstrap.Modal.getOrCreateInstance(modal).show();
    }
}

// --- State Persistence ---
function readGlobalDistFromUI() {
    globalDist.scaleMax = parseFloat(document.getElementById('gScaleMax').value);
    globalDist.jitter = parseFloat(document.getElementById('gJitter').value);
    globalDist.sizeJitter = parseFloat(document.getElementById('gSizeJitter').value);
}

function getState() {
    readGlobalDistFromUI();
    const svgEl = document.getElementById('svg-preview');
    return {
        outputWidth: document.getElementById('outputWidth').value,
        levelCount: parseInt(document.getElementById('levelCount').value) || 10,
        colorMode,
        channelColors,
        channelWeights,
        bgColor: document.getElementById('bgColor').value,
        bgEnabled: document.getElementById('bgEnabled').checked,
        adjustBrightness: document.getElementById('adjustBrightness').value,
        adjustContrast: document.getElementById('adjustContrast').value,
        adjustGamma: document.getElementById('adjustGamma').value,
        adjustBlur: document.getElementById('adjustBlur').value,
        globalDist,
        imageDataURL: storedImageDataURL,
        sourceFileName
    };
}

function persistState() {
    saveState(getState);
}

function restoreState() {
    const state = loadState();
    if (!state) return;

    if (state.outputWidth) {
        document.getElementById('outputWidth').value = state.outputWidth;
        document.getElementById('outputWidthVal').textContent = state.outputWidth;
    }
    if (state.levelCount) {
        document.getElementById('levelCount').value = state.levelCount;
    }
    if (state.colorMode) colorMode = state.colorMode;
    if (state.channelColors) {
        if (state.channelColors.mono) channelColors.mono = state.channelColors.mono;
        if (state.channelColors.cmyk) channelColors.cmyk = state.channelColors.cmyk;
    }
    if (state.channelWeights) {
        if (state.channelWeights.mono !== undefined) channelWeights.mono = state.channelWeights.mono;
        if (state.channelWeights.cmyk) channelWeights.cmyk = state.channelWeights.cmyk;
    }
    document.querySelectorAll('input[name="colorMode"]').forEach(r => { r.checked = r.value === colorMode; });
    if (state.bgColor) {
        document.getElementById('bgColor').value = state.bgColor;
    }
    if (state.bgEnabled) {
        document.getElementById('bgEnabled').checked = true;
        document.getElementById('bgColor').disabled = false;
        document.getElementById('bgColorVal').textContent = state.bgColor || '#ffffff';
    }
    if (state.adjustBrightness !== undefined) {
        document.getElementById('adjustBrightness').value = state.adjustBrightness;
        document.getElementById('brightnessVal').textContent = state.adjustBrightness;
    }
    if (state.adjustContrast !== undefined) {
        document.getElementById('adjustContrast').value = state.adjustContrast;
        document.getElementById('contrastVal').textContent = state.adjustContrast;
    }
    if (state.adjustGamma !== undefined) {
        document.getElementById('adjustGamma').value = state.adjustGamma;
        document.getElementById('gammaVal').textContent = parseFloat(state.adjustGamma).toFixed(1);
    }
    if (state.adjustBlur !== undefined) {
        document.getElementById('adjustBlur').value = state.adjustBlur;
        document.getElementById('blurVal').textContent = state.adjustBlur;
    }
    if (state.globalDist) {
        globalDist = state.globalDist;
        document.getElementById('gScaleMax').value = globalDist.scaleMax;
        document.getElementById('gScaleMaxVal').textContent = globalDist.scaleMax;
        document.getElementById('gJitter').value = globalDist.jitter;
        document.getElementById('gJitterVal').textContent = globalDist.jitter;
        document.getElementById('gSizeJitter').value = globalDist.sizeJitter;
        document.getElementById('gSizeJitterVal').textContent = globalDist.sizeJitter;
    }
    if (state.sourceFileName) sourceFileName = state.sourceFileName;
    if (state.imageDataURL) showImage(state.imageDataURL);

    buildColorControls();
    updateImageFilters();

    if (state.imageDataURL) autoGen(true);
}

// --- Drag & Drop ---
function setupDragDrop() {
    const zone = document.getElementById('upload-zone');
    if (!zone) return;
    const input = document.getElementById('imageLoader');

    zone.addEventListener('dragover', (e) => { e.preventDefault(); zone.classList.add('dragover'); });
    zone.addEventListener('dragleave', () => zone.classList.remove('dragover'));
    zone.addEventListener('drop', (e) => {
        e.preventDefault();
        zone.classList.remove('dragover');
        if (e.dataTransfer.files.length) {
            input.files = e.dataTransfer.files;
            previewImage(input);
        }
    });
}

// --- Init ---
let processTimeout = null;
const autoGen = (silent = true) => {
    if (processTimeout) clearTimeout(processTimeout);
    processTimeout = setTimeout(() => processImage(silent), 50);
};

function init() {
    buildColorControls();
    restoreState();
    setupDragDrop();

    // Colour mode
    document.querySelectorAll('input[name="colorMode"]').forEach(radio => {
        radio.addEventListener('change', function() {
            colorMode = this.value;
            buildColorControls();
            persistState();
            autoGen();
        });
    });

    // Output width
    document.getElementById('outputWidth').addEventListener('input', function() {
        document.getElementById('outputWidthVal').textContent = this.value;
        document.getElementById('widthWarning').classList.toggle('d-none', parseInt(this.value) <= 300);
        updateHeightInfo();
        persistState();
        autoGen();
    });

    // Level count
    document.getElementById('levelCount').addEventListener('change', function() {
        const count = Math.max(2, Math.min(20, parseInt(this.value) || 10));
        this.value = count;
        persistState();
        autoGen();
    });

    // Image loader
    document.getElementById('imageLoader').addEventListener('change', function() {
        previewImage(this);
        setTimeout(() => autoGen(false), 200);
    });

    // Download
    document.getElementById('downloadBtn').addEventListener('click', downloadSVG);

    // Image adjustments
    const adjSliders = [
        ['adjustBrightness', 'brightnessVal'],
        ['adjustContrast', 'contrastVal'],
    ];
    adjSliders.forEach(([id, valId]) => {
        document.getElementById(id).addEventListener('input', function() {
            document.getElementById(valId).textContent = this.value;
            updateImageFilters();
            persistState();
            autoGen();
        });
    });
    document.getElementById('adjustGamma').addEventListener('input', function() {
        document.getElementById('gammaVal').textContent = parseFloat(this.value).toFixed(1);
        updateImageFilters();
        persistState();
        autoGen();
    });
    document.getElementById('adjustBlur').addEventListener('input', function() {
        document.getElementById('blurVal').textContent = this.value;
        updateImageFilters();
        persistState();
        autoGen();
    });
    document.getElementById('resetAdjustments').addEventListener('click', () => {
        document.getElementById('adjustBrightness').value = 0;
        document.getElementById('brightnessVal').textContent = '0';
        document.getElementById('adjustContrast').value = 0;
        document.getElementById('contrastVal').textContent = '0';
        document.getElementById('adjustGamma').value = 1.0;
        document.getElementById('gammaVal').textContent = '1.0';
        document.getElementById('adjustBlur').value = 0;
        document.getElementById('blurVal').textContent = '0';
        updateImageFilters();
        persistState();
        autoGen();
    });

    // Background colour
    const onBgChange = function() {
        document.getElementById('bgColorVal').textContent = this.value;
        persistState();
        autoGen();
    };
    document.getElementById('bgColor').addEventListener('input', onBgChange);
    document.getElementById('bgColor').addEventListener('change', onBgChange);

    document.getElementById('bgEnabled').addEventListener('change', function() {
        const picker = document.getElementById('bgColor');
        const label = document.getElementById('bgColorVal');
        picker.disabled = !this.checked;
        label.textContent = this.checked ? picker.value : 'Transparent';
        persistState();
        autoGen();
    });

    // Distribution sliders
    [['gScaleMax', 'gScaleMaxVal'], ['gJitter', 'gJitterVal'], ['gSizeJitter', 'gSizeJitterVal']].forEach(([id, valId]) => {
        document.getElementById(id).addEventListener('input', function() {
            document.getElementById(valId).textContent = this.value;
            readGlobalDistFromUI();
            persistState();
            autoGen();
        });
    });

    // Start over
    document.getElementById('startOverBtn').addEventListener('click', () => {
        if (!confirm('Start over? This will clear your image, shapes, and all settings.')) return;
        clearState();
        location.reload();
    });
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
} else {
    init();
}
