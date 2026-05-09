// Built-in shape definitions — single canonical SVG per shape type
// All shapes in 10x10 coordinate space, centred at (5,5), ~80% of cell size

const r2 = v => Math.round(v * 100) / 100;

function starPoints(cx, cy, outerR, innerR, numPoints) {
    const pts = [];
    for (let i = 0; i < numPoints; i++) {
        const aOuter = (Math.PI / 2) + (i * 2 * Math.PI / numPoints);
        const aInner = aOuter + Math.PI / numPoints;
        pts.push(`${r2(cx + outerR * Math.cos(aOuter))},${r2(cy - outerR * Math.sin(aOuter))}`);
        pts.push(`${r2(cx + innerR * Math.cos(aInner))},${r2(cy - innerR * Math.sin(aInner))}`);
    }
    return pts.join(' ');
}

function hexPoints(cx, cy, r) {
    const pts = [];
    for (let p = 0; p < 6; p++) {
        const angle = Math.PI / 6 + p * Math.PI / 3;
        pts.push(`${r2(cx + r * Math.cos(angle))},${r2(cy - r * Math.sin(angle))}`);
    }
    return pts.join(' ');
}

export const builtinShapes = [
    { id: 'circle',   name: 'Circle',   svg: '<circle cx="5" cy="5" r="4" fill="black"/>' },
    { id: 'square',   name: 'Square',   svg: '<rect x="1" y="1" width="8" height="8" fill="black"/>' },
    { id: 'diamond',  name: 'Diamond',  svg: '<polygon points="5,1 9,5 5,9 1,5" fill="black"/>' },
    { id: 'triangle', name: 'Triangle', svg: '<polygon points="5,1 9.5,8.5 0.5,8.5" fill="black"/>' },
    { id: 'hexagon',  name: 'Hexagon',  svg: `<polygon points="${hexPoints(5, 5, 4)}" fill="black"/>` },
    { id: 'star5',    name: '5-Star',   svg: `<polygon points="${starPoints(5, 5, 4, 1.6, 5)}" fill="black"/>` },
    { id: 'star6',    name: '6-Star',   svg: `<polygon points="${starPoints(5, 5, 4, 2, 6)}" fill="black"/>` },
    { id: 'cross',    name: 'Cross',    svg: '<rect x="3.5" y="1" width="3" height="8" fill="black"/><rect x="1" y="3.5" width="8" height="3" fill="black"/>' },
    { id: 'line',     name: 'Line',     svg: '<rect x="1" y="3.5" width="8" height="3" fill="black"/>' },
    { id: 'ring',     name: 'Ring',     svg: '<circle cx="5" cy="5" r="3.5" fill="none" stroke="black" stroke-width="1.5"/>' },
];
