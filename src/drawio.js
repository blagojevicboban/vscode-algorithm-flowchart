/**
 * The algorithm as a draw.io file (one page per function): boxes with their text, arrows between them.
 * The layout is the one of the panel, so the picture looks the same; the file opens again with the importer.
 *
 * @license GPL-3.0-or-later
 */
import {layoutFunction} from '../../moodle-tiny_algorithm/amd/src/layout.js';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const FILL = {rect: '#dbeafe', para: '#dcfce7', diamond: '#fef3c7', hexagon: '#fae8ff', oval: '#e5e7eb', note: '#fff7ed',
    turtle: '#ecfccb', file: '#e0f2fe'};
const SHAPE = {
    oval: 'shape=mxgraph.flowchart.terminator',
    para: 'shape=parallelogram;perimeter=parallelogramPerimeter',
    diamond: 'rhombus',
    hexagon: 'shape=hexagon;perimeter=hexagonPerimeter2',
    note: 'rounded=0;dashed=1',
    turtle: 'rounded=1',
    file: 'rounded=1',
};

/** The text of a box as html: one line per line, escaped twice (XML, then html). */
// The start box says Start (the name of the function is the name of the page): a header in a box reads as a call.
const label = (it) => it.type === 'start' ? 'Start' : (it.lines && it.lines.length > 1 ? it.lines : [it.text]).map((l) => esc(esc(l))).join('&lt;br&gt;');

const vertex = (it, id) => {
    const style = `${SHAPE[it.shape] || 'rounded=0'};whiteSpace=wrap;html=1;fillColor=${FILL[it.shape] || '#ffffff'};` +
        'strokeColor=#1f2937;fontColor=#111827;';
    return `<mxCell id="${id}" value="${label(it)}" style="${style}" vertex="1" parent="1">` +
        `<mxGeometry x="${it.x}" y="${it.y}" width="${it.w}" height="${it.h}" as="geometry"/></mxCell>`;
};

const same = (p, q) => Math.abs(p[0] - q[0]) < 0.5 && Math.abs(p[1] - q[1]) < 0.5;

/** Where a point is: on the border of a box (distance to the outline), else null. */
const boxAt = (boxes, p, slack = 2) => boxes.find((b) => {
    const inX = p[0] >= b.x - slack && p[0] <= b.x + b.w + slack;
    const inY = p[1] >= b.y - slack && p[1] <= b.y + b.h + slack;
    const onX = Math.abs(p[0] - b.x) <= slack || Math.abs(p[0] - b.x - b.w) <= slack;
    const onY = Math.abs(p[1] - b.y) <= slack || Math.abs(p[1] - b.y - b.h) <= slack;
    return inX && inY && (onX || onY);
});

/** Does the point lie on a segment of the line? */
const onLine = (pts, p) => pts.slice(1).some((q, i) => {
    const a = pts[i];
    return p[0] >= Math.min(a[0], q[0]) - 1 && p[0] <= Math.max(a[0], q[0]) + 1 &&
        p[1] >= Math.min(a[1], q[1]) - 1 && p[1] <= Math.max(a[1], q[1]) + 1 &&
        (Math.abs(p[0] - a[0]) <= 1 && Math.abs(q[0] - a[0]) <= 1 || Math.abs(p[1] - a[1]) <= 1 && Math.abs(q[1] - a[1]) <= 1);
});

/**
 * The box at the end of a line. An arrow that joins another arrow (the way back of a loop, the end of a branch) ends where
 * that arrow ends.
 */
const endOf = (lines, boxes, line, atEnd, seen = new Set()) => {
    const p = atEnd ? line.pts[line.pts.length - 1] : line.pts[0];
    const box = boxAt(boxes, p);
    if (box || seen.has(line)) {
        return box;
    }
    seen.add(line);
    const carrier = lines.find((o) => o !== line && onLine(o.pts, p) && !same(o.pts[o.pts.length - 1], p));
    return carrier ? endOf(lines, boxes, carrier, atEnd, seen) : undefined;
};

const edge = (it, id, boxes, lines) => {
    const pts = it.pts;
    const from = endOf(lines, boxes, it, false);
    const to = endOf(lines, boxes, it, true);
    if (!from) {
        return ''; // Starts at a join of other arrows, which already end at the box it leads to.
    }
    const style = `edgeStyle=none;html=1;rounded=0;strokeColor=#1f2937;endArrow=${it.arrow ? 'classic' : 'none'};` +
        `${it.jump ? 'dashed=1;' : ''}`;
    const ends = (from ? ` source="${from.cell}"` : '') + (to ? ` target="${to.cell}"` : '');
    const first = pts[0];
    const last = pts[pts.length - 1];
    const mid = pts.slice(1, -1).map((p) => `<mxPoint x="${p[0]}" y="${p[1]}"/>`).join('');
    return `<mxCell id="${id}" value="${it.label ? esc(esc(it.label.text)) : ''}" style="${style}" edge="1" parent="1"${ends}>` +
        '<mxGeometry relative="1" as="geometry">' +
        (from ? '' : `<mxPoint x="${first[0]}" y="${first[1]}" as="sourcePoint"/>`) +
        (to ? '' : `<mxPoint x="${last[0]}" y="${last[1]}" as="targetPoint"/>`) +
        (mid ? `<Array as="points">${mid}</Array>` : '') + '</mxGeometry></mxCell>';
};

/**
 * The layout draws one arrow in pieces (a stub with the T/F label, the part before a join, the arrowhead part). Pieces
 * that follow each other, a piece without an arrowhead and the one that starts where it ends, become one arrow.
 */
const joinPieces = (lines) => {
    const list = lines.map((l) => ({...l, pts: l.pts.slice()}));
    for (let i = 0; i < list.length; i++) {
        const a = list[i];
        const end = a.pts[a.pts.length - 1];
        const j = a.arrow ? -1 : list.findIndex((b, k) => k !== i && same(b.pts[0], end));
        if (j >= 0) {
            const b = list[j];
            a.pts = a.pts.concat(b.pts.slice(1));
            a.arrow = b.arrow;
            a.label = a.label || b.label;
            a.jump = a.jump || b.jump;
            list.splice(j, 1);
            i = -1;
        }
    }
    return list.map((l) => ({...l, pts: l.pts.filter((p, i) => !i || !same(p, l.pts[i - 1]))})).filter((l) => l.pts.length > 1);
};

const page = (fn, n) => {
    const {items, width, height} = layoutFunction(fn);
    const shapes = items.filter((it) => it.t === 'shape');
    const boxes = shapes.map((it, i) => ({x: it.x, y: it.y, w: it.w, h: it.h, cell: `f${n}b${i}`}));
    let cells = '<mxCell id="0"/><mxCell id="1" parent="0"/>';
    shapes.forEach((it, i) => {
        cells += vertex(it, boxes[i].cell);
    });
    const lines = joinPieces(items.filter((it) => it.t === 'line'));
    lines.forEach((it, i) => {
        cells += edge(it, `f${n}e${i}`, boxes, lines);
    });
    return `<diagram id="f${n}" name="${esc(fn.name)}"><mxGraphModel dx="${width}" dy="${height}" grid="1" gridSize="10" ` +
        `page="0" pageWidth="${width}" pageHeight="${height}"><root>${cells}</root></mxGraphModel></diagram>`;
};

/**
 * The program as the text of a .drawio file.
 *
 * @param {object} program the algorithm
 * @returns {string}
 */
export const exportDrawio = (program) =>
    `<mxfile host="vscode-algorithm-flowchart">${program.functions.map((fn, i) => page(fn, i)).join('')}</mxfile>\n`;
