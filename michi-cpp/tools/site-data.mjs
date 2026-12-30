// The website's tables (vehicles, maps, lessons, fines) come from the game itself: node tools/site-data.mjs
import fs from 'node:fs';
const D = new URL('../assets/data/', import.meta.url), read = (f) => JSON.parse(fs.readFileSync(new URL(f, D), 'utf8'));
const g = read('map.json');
const maps = ['map.json', 'map_town.json', 'map_country.json', 'map_city.json', 'map_old.json'].map((f) => {
  const m = read(f), p = {};
  for (const x of m.props) p[x.kind] = (p[x.kind] ?? 0) + 1;
  return { id: m.map.id, roads: m.roads.length, buildings: m.buildings.length, signals: m.intersections.filter((i) => i.def?.control === 'signal' || i.control === 'signal').length, crossings: (m.map.railCrossings ?? []).length };
});
const kinds = ['car', 'motorcycle', 'scooter', 'bicycle'];
const fine = (code, k) => (k === 'car' ? g.rules[code].fineJpy : code in (g.fines[k] ?? {}) ? g.fines[k][code] : k === 'bicycle' ? -1 : g.rules[code].fineJpy) ?? null; // null: a criminal case; -1: no such offence
const out = {
  vehicles: g.vehicles.map((v) => ({ id: v.id, name: v.name, nameJa: v.nameJa, category: v.category, categoryJa: v.categoryJa, description: v.description, descriptionJa: v.descriptionJa, kind: v.kind ?? v.params.kind ?? 'car', engine: v.specs.engine, power: v.specs.power, mass: v.specs.mass, size: v.specs.size, grip: v.params.tyreFriction })),
  maps,
  lessons: [...g.lessons.LESSONS, ...g.lessons.TOURS].map((l) => ({ id: l.id, title: l.title, titleJa: l.titleJa, stage: l.stage, summary: l.summary, summaryJa: l.summaryJa })),
  rules: Object.values(g.rules).map((r) => ({ code: r.code, name: r.nameEn, nameJa: r.nameJa, points: r.points, fines: kinds.map((k) => fine(r.code, k)) })),
};
const to = new URL('../../frontend/src/data/game.json', import.meta.url);
fs.mkdirSync(new URL('.', to), { recursive: true });
fs.writeFileSync(to, JSON.stringify(out, null, 1) + '\n');
console.log(out.vehicles.length, 'vehicles', out.lessons.length, 'lessons', out.rules.length, 'rules', JSON.stringify(maps));

// The makers of the 3-D models, as plain text: their licences ask for it.
const credits = fs.readFileSync(new URL('../assets/credits.txt', import.meta.url), 'utf8').split('3-D MODELS')[1].split(/\n\n/)[0].split('\n').slice(1);
const makers = [...new Set(credits.map((l) => l.split(' — ')).filter((p) => p.length > 2).map((p) => `${p.slice(1, -1).join(' — ')} (${p.at(-1)})`))];
fs.writeFileSync(new URL('../../frontend/src/data/makers.json', import.meta.url), JSON.stringify(makers, null, 1) + '\n');
