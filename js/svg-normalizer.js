// SVG Normalizer - scales SVG coordinates from source viewBox to 0-10 space

export function normalizeSVG(svgElement) {
    const viewBox = svgElement.getAttribute('viewBox');
    const w = svgElement.getAttribute('width');
    const h = svgElement.getAttribute('height');

    let srcW = 10, srcH = 10, ox = 0, oy = 0;
    if (viewBox) {
        const parts = viewBox.split(/\s+/).map(Number);
        ox = parts[0]; oy = parts[1]; srcW = parts[2]; srcH = parts[3];
    } else if (w && h) {
        srcW = parseFloat(w); srcH = parseFloat(h);
    }

    const sx = 10 / srcW;
    const sy = 10 / srcH;

    if (sx === 1 && sy === 1 && ox === 0 && oy === 0) return svgElement.innerHTML.trim();

    const xAttrs = ['x', 'x1', 'x2', 'cx', 'width', 'rx'];
    const yAttrs = ['y', 'y1', 'y2', 'cy', 'height', 'ry'];

    function scaleNum(v, s, offset) { return parseFloat(((v - offset) * s).toFixed(4)); }

    function scaleTransform(str) {
        return str.replace(/(\w+)\(([^)]+)\)/g, function(m, fn, args) {
            const nums = args.split(/[\s,]+/).map(Number);
            if (fn === 'translate') return `translate(${scaleNum(nums[0],sx,ox)}, ${scaleNum(nums[1]||0,sy,oy)})`;
            if (fn === 'rotate' && nums.length >= 3) return `rotate(${nums[0]}, ${scaleNum(nums[1],sx,ox)}, ${scaleNum(nums[2],sy,oy)})`;
            return m;
        });
    }

    function scalePath(d) {
        const cmds = d.match(/[MmLlHhVvCcSsQqTtAaZz][^MmLlHhVvCcSsQqTtAaZz]*/g);
        if (!cmds) return d;
        return cmds.map(function(seg) {
            const cmd = seg[0];
            if (cmd === 'Z' || cmd === 'z') return cmd;
            const nums = seg.slice(1).trim().match(/-?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/g);
            if (!nums) return cmd;
            const parsed = nums.map(Number);
            const abs = cmd === cmd.toUpperCase();
            const offX = abs ? ox : 0;
            const offY = abs ? oy : 0;
            let scaled;
            if (cmd === 'H' || cmd === 'h') {
                scaled = parsed.map(function(n) { return scaleNum(n, sx, offX); });
            } else if (cmd === 'V' || cmd === 'v') {
                scaled = parsed.map(function(n) { return scaleNum(n, sy, offY); });
            } else if (cmd === 'A' || cmd === 'a') {
                scaled = [];
                for (let i = 0; i < parsed.length; i += 7) {
                    scaled.push(scaleNum(parsed[i], sx, 0), scaleNum(parsed[i+1], sy, 0),
                                parsed[i+2], parsed[i+3], parsed[i+4],
                                scaleNum(parsed[i+5], sx, offX), scaleNum(parsed[i+6], sy, offY));
                }
            } else {
                scaled = parsed.map(function(n, j) { return j % 2 === 0 ? scaleNum(n, sx, offX) : scaleNum(n, sy, offY); });
            }
            return cmd + scaled.join(' ');
        }).join('');
    }

    function scalePoints(pts) {
        const nums = pts.trim().split(/[\s,]+/).map(Number);
        return nums.map(function(n, j) { return j % 2 === 0 ? scaleNum(n, sx, ox) : scaleNum(n, sy, oy); }).join(' ');
    }

    function scaleElement(el) {
        xAttrs.forEach(function(attr) {
            if (el.hasAttribute(attr)) el.setAttribute(attr, scaleNum(parseFloat(el.getAttribute(attr)), sx, attr === 'width' || attr === 'rx' ? 0 : ox));
        });
        yAttrs.forEach(function(attr) {
            if (el.hasAttribute(attr)) el.setAttribute(attr, scaleNum(parseFloat(el.getAttribute(attr)), sy, attr === 'height' || attr === 'ry' ? 0 : oy));
        });
        if (el.hasAttribute('r')) el.setAttribute('r', parseFloat((parseFloat(el.getAttribute('r')) * Math.min(sx, sy)).toFixed(4)));
        if (el.hasAttribute('transform')) el.setAttribute('transform', scaleTransform(el.getAttribute('transform')));
        if (el.hasAttribute('d')) el.setAttribute('d', scalePath(el.getAttribute('d')));
        if (el.hasAttribute('points')) el.setAttribute('points', scalePoints(el.getAttribute('points')));
        if (el.hasAttribute('stroke-width')) el.setAttribute('stroke-width', parseFloat((parseFloat(el.getAttribute('stroke-width')) * Math.min(sx, sy)).toFixed(4)));
        for (const child of el.children) scaleElement(child);
    }

    const parser = new DOMParser();
    const doc = parser.parseFromString(`<svg xmlns="http://www.w3.org/2000/svg">${svgElement.innerHTML}</svg>`, 'image/svg+xml');
    const root = doc.querySelector('svg');
    for (const child of root.children) scaleElement(child);

    const s = new XMLSerializer();
    let result = '';
    for (const child of root.children) result += s.serializeToString(child);
    return result;
}
