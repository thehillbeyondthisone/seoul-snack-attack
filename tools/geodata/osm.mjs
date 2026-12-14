// Small OSM XML extracts -> source-preserving road records in local metres.
// This reader deliberately supports OSM API XML, not arbitrary XML documents.
const unescapeXml = (s) => s.replace(/&(?:quot|apos|lt|gt|amp|#\d+|#x[\da-f]+);/gi, (v) => {
  const named = { '&quot;': '"', '&apos;': "'", '&lt;': '<', '&gt;': '>', '&amp;': '&' };
  return named[v] ?? String.fromCodePoint(v.startsWith('&#x') ? parseInt(v.slice(3), 16) : +v.slice(2, -1));
});
function attributes(s) {
  return Object.fromEntries([...s.matchAll(/([\w:]+)="([^"]*)"/g)].map((m) => [m[1], unescapeXml(m[2])]));
}
function tags(s) {
  return Object.fromEntries([...s.matchAll(/<tag\b([^>]+)\/>/g)].map((m) => {
    const a = attributes(m[1]); return [a.k, a.v];
  }));
}
export function parseOsm(xml) {
  if (!xml.includes('<osm ') || /<!DOCTYPE|<!ENTITY/i.test(xml)) throw new Error('Expected an OSM API XML extract');
  const nodes = new Map();
  for (const m of xml.matchAll(/<node\b([^>]*?)(?:\/>|>([\s\S]*?)<\/node>)/g)) {
    const a = attributes(m[1]); nodes.set(a.id, { id: a.id, lon: +a.lon, lat: +a.lat });
  }
  const ways = [];
  for (const m of xml.matchAll(/<way\b([^>]*)>([\s\S]*?)<\/way>/g)) {
    ways.push({ id: attributes(m[1]).id, tags: tags(m[2]), refs: [...m[2].matchAll(/<nd\b([^>]+)\/>/g)].map((n) => attributes(n[1]).ref) });
  }
  return { nodes, ways };
}
export function projection(bbox) {
  const [west, south, east, north] = bbox, lon = (west + east) / 2, lat = (south + north) / 2;
  const k = Math.PI / 180 * 6371008.8, kx = k * Math.cos(lat * Math.PI / 180);
  return {
    origin: [lon, lat], width: (east - west) * kx, depth: (north - south) * k,
    project: (p) => [(p.lon - lon) * kx, (lat - p.lat) * k],
    unproject: (x, z) => [lon + x / kx, lat - z / k],
  };
}
// Liang-Barsky clipping: complete ways returned by /map must not extend the study.
export function clipSegment(a, b, bounds) {
  let lo = 0, hi = 1;
  for (let axis = 0; axis < 2; axis++) {
    const d = b[axis] - a[axis];
    if (Math.abs(d) < 1e-12) { if (a[axis] < bounds[axis] || a[axis] > bounds[axis + 2]) return null; }
    else {
      const t0 = (bounds[axis] - a[axis]) / d, t1 = (bounds[axis + 2] - a[axis]) / d;
      lo = Math.max(lo, Math.min(t0, t1)); hi = Math.min(hi, Math.max(t0, t1));
      if (lo > hi) return null;
    }
  }
  if (hi - lo < 1e-9) return null;
  return [a.map((v, i) => v + (b[i] - v) * lo), a.map((v, i) => v + (b[i] - v) * hi), lo, hi];
}
export const roadLength = (points) => points.slice(1).reduce((sum, p, i) => sum + Math.hypot(p[0] - points[i][0], p[1] - points[i][1]), 0);
export function importRoads(osm, project) {
  const out = [], bounds = [-project.width / 2, -project.depth / 2, project.width / 2, project.depth / 2];
  const kinds = /^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|service)(?:_link)?$/;
  for (const way of osm.ways) {
    if (!kinds.test(way.tags.highway) || way.tags.area === 'yes') continue;
    let points = [], ids = [], part = 0;
    const flush = () => {
      if (points.length > 1) out.push({ id: `${way.id}:${part++}`, osmId: way.id, tags: way.tags, points, nodeIds: ids });
      points = []; ids = [];
    };
    for (let i = 1; i < way.refs.length; i++) {
      const na = osm.nodes.get(way.refs[i - 1]), nb = osm.nodes.get(way.refs[i]);
      if (!na || !nb) throw new Error(`Missing OSM node in way ${way.id}`);
      const clipped = clipSegment(project.project(na), project.project(nb), bounds);
      if (!clipped) { flush(); continue; }
      const [a, b, lo, hi] = clipped;
      if (points.length && Math.hypot(points.at(-1)[0] - a[0], points.at(-1)[1] - a[1]) > .001) flush();
      if (!points.length) { points.push(a); ids.push(lo === 0 ? na.id : `clip:${way.id}:${i}:a`); }
      points.push(b); ids.push(hi === 1 ? nb.id : `clip:${way.id}:${i}:b`);
      if (hi < 1) flush();
    }
    flush();
  }
  return out;
}
export function isSurfaceRoad(road) {
  const t = road.tags;
  return !/^(motorway|trunk)/.test(t.highway) && !(t.bridge && t.bridge !== 'no') && !(t.tunnel && t.tunnel !== 'no') &&
    !(t.layer && +t.layer !== 0) && !['no', 'private'].includes(t.access) && !['no', 'private'].includes(t.motor_vehicle) && t.motorcar !== 'no';
}
// Find a long continuous chain of one named road. Shared OSM node ids alone
// establish connectivity; lines crossing on the map never imply a junction.
export function namedRoute(roads, name) {
  const selected = roads.filter((r) => isSurfaceRoad(r) && r.tags.name === name);
  const graph = new Map(), coords = new Map(), source = new Map();
  for (const road of selected) for (let i = 0; i < road.points.length; i++) {
    const id = road.nodeIds[i]; coords.set(id, road.points[i]); if (!graph.has(id)) graph.set(id, []);
    if (!i) continue;
    const prev = road.nodeIds[i - 1], d = Math.hypot(...road.points[i].map((v, j) => v - road.points[i - 1][j]));
    if (d < .001) continue;
    graph.get(prev).push({ id, d }); graph.get(id).push({ id: prev, d }); source.set(`${prev}|${id}`, road.osmId); source.set(`${id}|${prev}`, road.osmId);
  }
  function farthest(start) {
    const dist = new Map([[start, 0]]), prev = new Map(), visited = new Set(); let last = start;
    while (true) {
      let current, best = Infinity;
      for (const [id, d] of dist) if (!visited.has(id) && d < best) { current = id; best = d; }
      if (current === undefined) break;
      visited.add(current); last = current;
      for (const edge of graph.get(current)) if (best + edge.d < (dist.get(edge.id) ?? Infinity)) {
        dist.set(edge.id, best + edge.d); prev.set(edge.id, current);
      }
    }
    return { last, dist, prev };
  }
  let best = { length: 0, points: [], osmIds: [] }; const seen = new Set();
  for (const id of graph.keys()) {
    if (seen.has(id)) continue;
    const first = farthest(id); for (const v of first.dist.keys()) seen.add(v);
    const second = farthest(first.last), length = second.dist.get(second.last);
    if (length <= best.length) continue;
    const chain = [second.last]; while (second.prev.has(chain.at(-1))) chain.push(second.prev.get(chain.at(-1)));
    chain.reverse();
    best = { name, length, points: chain.map((v) => coords.get(v)), nodeIds: chain, osmIds: [...new Set(chain.slice(1).map((v, i) => source.get(`${chain[i]}|${v}`)))] };
  }
  return best;
}
