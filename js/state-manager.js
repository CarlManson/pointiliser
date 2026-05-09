// State Manager - localStorage persistence

const STORAGE_KEY = 'pointiliser';

export function saveState(getState) {
    const state = getState();
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
        // Quota exceeded — retry without the generated SVG
        try {
            state.generatedSVG = null;
            state.generatedViewBox = null;
            localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
        } catch (e2) {
            // Still too large — retry without image too
            state.imageDataURL = null;
            try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch(e3) {}
        }
    }
}

export function loadState() {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    try {
        return JSON.parse(raw);
    } catch(e) {
        return null;
    }
}

export function clearState() {
    localStorage.removeItem(STORAGE_KEY);
}
