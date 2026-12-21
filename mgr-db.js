// Base de datos del modo Manager: jugadores con atributos (POR, DEF, MED, DEL), edad, nacionalidad, potencial,
// valor, pierna buena, altura, posición, sueldo y contrato. Los nombres de las plantillas son reales; la edad,
// los atributos y el resto de datos son una estimación propia del juego (no son datos oficiales).
(() => {
'use strict';
const D = window.PARADA_DATA;
const POS = ['POR', 'LD', 'DFC', 'LI', 'MCD', 'MC', 'MCO', 'ED', 'EI', 'DC'];
const POSN = { POR: 'Portero', LD: 'Lateral derecho', DFC: 'Central', LI: 'Lateral izquierdo', MCD: 'Mediocentro defensivo', MC: 'Mediocentro', MCO: 'Mediapunta', ED: 'Extremo derecho', EI: 'Extremo izquierdo', DC: 'Delantero centro' };
const GROUP = { POR: 'POR', LD: 'DEF', DFC: 'DEF', LI: 'DEF', MCD: 'MED', MC: 'MED', MCO: 'MED', ED: 'DEL', EI: 'DEL', DC: 'DEL' };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// valoración en una posición a partir de los cuatro atributos [por, def, med, del]
function ratingAt(at, pos) {
  const [p, d, m, a] = at;
  switch (pos) {
    case 'POR': return p;
    case 'DFC': return d;
    case 'LD': case 'LI': return Math.round(d * 0.72 + m * 0.28);
    case 'MCD': return Math.round(d * 0.4 + m * 0.6);
    case 'MC': return m;
    case 'MCO': return Math.round(m * 0.6 + a * 0.4);
    case 'ED': case 'EI': return Math.round(m * 0.35 + a * 0.65);
    default: return a;
  }
}
const ovr = p => ratingAt(p.at, p.pos);
// en una posición que no es la suya rinde algo menos aunque los atributos encajen
function fitAt(p, pos) {
  if (p.pos === pos) return ovr(p);
  const r = ratingAt(p.at, pos), same = GROUP[p.pos] === GROUP[pos];
  return Math.max(20, r - (same ? 2 : pos === 'POR' || p.pos === 'POR' ? 30 : 6));
}
function valueOf(p) { // en millones de euros
  const o = ovr(p), a = p.age;
  const af = a < 20 ? 1.6 : a < 23 ? 1.45 : a < 26 ? 1.2 : a < 29 ? 1 : a < 31 ? 0.75 : a < 33 ? 0.45 : 0.22;
  const pf = 1 + Math.max(0, p.pot - o) * 0.035;
  const v = 0.05 * Math.pow(1.24, o - 55) * af * pf;
  return v < 1 ? Math.round(v * 100) / 100 : v < 10 ? Math.round(v * 10) / 10 : Math.round(v);
}
const wageOf = p => Math.max(1, Math.round(Math.pow(valueOf(p), 0.82) * 9 + (ovr(p) - 55) * 0.3)); // miles de € por semana

// nacionalidades: los convocados con su selección tienen la suya; el resto, la del país de su liga
const NATN = {}, BYNAME = {};
for (const t of D.teams) if (t.div === 20) NATN[t.short] = t.name;
Object.assign(NATN, { UKR: 'Ucrania', SVK: 'Eslovaquia', AZE: 'Azerbaiyán', ESP: 'España' });
for (const t of D.teams) if (t.div === 20) for (const p of D.PLAYERS[t.id] || []) BYNAME[p[0]] = t.short;
const CLUBNAT = { psg: 'FRA', bay: 'GER', int: 'ITA', bvb: 'GER', rom: 'ITA', scp: 'POR', fcp: 'POR', bru: 'BEL', psv: 'NED', fey: 'NED', lil: 'FRA', bod: 'NOR', nap: 'ITA', rbl: 'GER', fen: 'TUR', sha: 'UKR', gal: 'TUR', sla: 'CZE', slo: 'SVK', vfb: 'GER', aek: 'GRE', las: 'AUT', com: 'ITA', len: 'FRA', vik: 'NOR', sbh: 'AZE' };
const leagueNat = t => t.div <= 3 ? 'ESP' : t.div === 10 ? 'ENG' : CLUBNAT[t.id] || 'ESP';
// si no va convocado con su selección, una pista por la forma de escribir el nombre (aproximado)
function guessNat(name, t) {
  if (/[ãõç]|João|Rúben|Gonçalo|Diogo/.test(name)) return t.div <= 3 ? 'BRA' : 'POR';
  if (/[øåæ]/.test(name)) return 'NOR';
  if (/[ğşı]|İ/.test(name)) return 'TUR';
  if (/[ěřů]/.test(name)) return 'CZE';
  if (/[ćđ]/.test(name)) return 'CRO';
  if (/ß|ü|ö/.test(name) && t.div > 3) return 'GER';
  if (/ñ/.test(name)) return 'ESP';
  return leagueNat(t);
}
const FLAG = { ESP: '🇪🇸', ARG: '🇦🇷', BRA: '🇧🇷', FRA: '🇫🇷', ENG: '🏴', GER: '🇩🇪', ITA: '🇮🇹', POR: '🇵🇹', NED: '🇳🇱', BEL: '🇧🇪', URU: '🇺🇾', COL: '🇨🇴', MAR: '🇲🇦', CRO: '🇭🇷', MEX: '🇲🇽', USA: '🇺🇸', JPN: '🇯🇵', KOR: '🇰🇷', SEN: '🇸🇳', NOR: '🇳🇴', DEN: '🇩🇰', SUI: '🇨🇭', SWE: '🇸🇪', TUR: '🇹🇷', GRE: '🇬🇷', AUT: '🇦🇹', CZE: '🇨🇿', POL: '🇵🇱', SRB: '🇷🇸', UKR: '🇺🇦', SVK: '🇸🇰', AZE: '🇦🇿', NGA: '🇳🇬', GHA: '🇬🇭', CIV: '🇨🇮', CMR: '🇨🇲', ALG: '🇩🇿', EGY: '🇪🇬', TUN: '🇹🇳', ECU: '🇪🇨', PAR: '🇵🇾', CAN: '🇨🇦', AUS: '🇦🇺', SCO: '🏴', WAL: '🏴' };
const flag = c => FLAG[c] || '🏳️';

// nombres para canteranos y jugadores nuevos
const NAMES = {
  ESP: [['Hugo', 'Pablo', 'Álvaro', 'Mario', 'Daniel', 'Adrián', 'Diego', 'Marcos', 'Iker', 'Javier', 'Sergio', 'Rubén', 'Unai', 'Aitor', 'Nico', 'Raúl', 'Marc', 'Pol', 'Gonzalo', 'Izan', 'Leo', 'Martín', 'Jorge', 'Óscar', 'Asier', 'Gorka', 'Jon', 'Carlos', 'Iván', 'Lucas', 'Manu', 'Álex', 'Rodrigo', 'Bruno', 'Eric', 'Jan', 'Aleix', 'Samu', 'Dani', 'Fran'],
    ['García', 'Fernández', 'González', 'Rodríguez', 'López', 'Martínez', 'Sánchez', 'Pérez', 'Gómez', 'Martín', 'Jiménez', 'Ruiz', 'Hernández', 'Díaz', 'Moreno', 'Muñoz', 'Álvarez', 'Romero', 'Alonso', 'Gutiérrez', 'Navarro', 'Torres', 'Domínguez', 'Vázquez', 'Ramos', 'Gil', 'Serrano', 'Blanco', 'Molina', 'Morales', 'Suárez', 'Ortega', 'Delgado', 'Castro', 'Ortiz', 'Rubio', 'Marín', 'Sanz', 'Iglesias', 'Medina', 'Garrido', 'Cortés', 'Castillo', 'Lozano', 'Guerrero', 'Cano', 'Prieto', 'Méndez', 'Cruz', 'Calvo', 'Aguirre', 'Etxeberria', 'Zubizarreta', 'Puig', 'Ferrer', 'Vidal', 'Soler']],
  ARG: [['Thiago', 'Mateo', 'Benjamín', 'Valentín', 'Lautaro', 'Franco', 'Joaquín', 'Santino', 'Tomás', 'Facundo', 'Agustín', 'Nahuel'], ['Gómez', 'Fernández', 'Acosta', 'Benítez', 'Romero', 'Paz', 'Medina', 'Ledesma', 'Coronel', 'Ojeda', 'Sosa', 'Quiroga']],
  BRA: [['Gabriel', 'Vitor', 'Matheus', 'Rafael', 'Igor', 'Lucas', 'Kaio', 'Vinícius', 'Wesley', 'Endrick', 'Caio'], ['Silva', 'Souza', 'Oliveira', 'Santos', 'Lima', 'Costa', 'Pereira', 'Almeida', 'Ribeiro', 'Carvalho', 'Moura']],
  FRA: [['Lucas', 'Théo', 'Hugo', 'Enzo', 'Nathan', 'Mathis', 'Rayan', 'Kylian', 'Yanis', 'Noah', 'Malo'], ['Martin', 'Bernard', 'Dubois', 'Moreau', 'Laurent', 'Lefebvre', 'Fofana', 'Diallo', 'Camara', 'Traoré', 'Mendy']],
  POR: [['João', 'Diogo', 'Rodrigo', 'Tiago', 'Rafael', 'Gonçalo', 'Duarte', 'Afonso'], ['Silva', 'Santos', 'Ferreira', 'Pereira', 'Oliveira', 'Costa', 'Rodrigues', 'Martins', 'Sousa']],
  ENG: [['Jack', 'Harry', 'Oliver', 'George', 'Charlie', 'Alfie', 'Freddie', 'Archie', 'Mason', 'Kobbie'], ['Smith', 'Jones', 'Taylor', 'Brown', 'Walker', 'Wright', 'Robinson', 'Hughes', 'Clarke', 'Mainoo']],
  GER: [['Leon', 'Paul', 'Jonas', 'Felix', 'Luca', 'Finn', 'Maximilian', 'Jamal'], ['Müller', 'Schmidt', 'Schneider', 'Fischer', 'Weber', 'Wagner', 'Becker', 'Hoffmann', 'Koch']],
  ITA: [['Francesco', 'Alessandro', 'Lorenzo', 'Matteo', 'Andrea', 'Federico', 'Davide'], ['Rossi', 'Russo', 'Ferrari', 'Esposito', 'Bianchi', 'Romano', 'Colombo', 'Ricci']],
  MAR: [['Youssef', 'Achraf', 'Hakim', 'Bilal', 'Ilias', 'Ayoub', 'Amine'], ['El Amrani', 'Benali', 'Ziyech', 'Bounou', 'El Idrissi', 'Haddad', 'Tahiri']],
  URU: [['Facundo', 'Rodrigo', 'Federico', 'Nicolás', 'Maximiliano'], ['Araújo', 'Olivera', 'Pereira', 'Cáceres', 'Vecino', 'Rodríguez']],
  COL: [['Juan', 'Luis', 'Jhon', 'Yerry', 'Davinson', 'Jhon Jader'], ['Díaz', 'Arias', 'Mina', 'Cuadrado', 'Muriel', 'Durán']],
  NED: [['Daan', 'Sem', 'Milan', 'Jurriën', 'Xavi', 'Joey'], ['de Jong', 'Jansen', 'de Vries', 'van Dijk', 'Bakker', 'Visser']],
};
const NATPOOL = ['ESP', 'ESP', 'ESP', 'ESP', 'ESP', 'ESP', 'ESP', 'ARG', 'BRA', 'FRA', 'POR', 'MAR', 'URU', 'COL', 'NED', 'GER', 'ITA', 'ENG'];
const pick = (a, r) => a[Math.floor(r() * a.length) % a.length];
function genName(nat, r) { const L = NAMES[nat] || NAMES.ESP; return pick(L[0], r) + ' ' + pick(L[1], r); }

const teamBase = t => D.STRENGTH[t.id] || ({ 1: 76, 2: 69, 3: 63 }[t.div] || 72) + Math.round((D.rng(t.id + 'b')() - 0.5) * 4);
function subPos(group, r, left) {
  const q = r();
  if (group === 'POR') return 'POR';
  if (group === 'DEF') return left ? 'LI' : q < 0.55 ? 'DFC' : q < 0.78 ? 'LD' : 'LI';
  if (group === 'MED') return q < 0.3 ? 'MCD' : q < 0.7 ? 'MC' : 'MCO';
  return left ? 'EI' : q < 0.5 ? 'DC' : q < 0.75 ? 'ED' : 'EI';
}
function makeAttrs(pos, o, r) {
  const v = k => Math.round((r() - 0.5) * 2 * k), g = GROUP[pos];
  let at;
  if (g === 'POR') at = [o, 22 + v(8), 25 + v(8), 15 + v(6)];
  else if (g === 'DEF') { const m = pos === 'DFC' ? o - 10 + v(6) : o - 3 + v(4); at = [12 + v(4), pos === 'DFC' ? o : Math.round((o - m * 0.28) / 0.72), m, o - 22 + v(8)]; }
  else if (g === 'MED') { const d = pos === 'MCD' ? o + 2 + v(3) : o - 12 + v(8), a = pos === 'MCO' ? o + 2 + v(3) : o - 10 + v(8); at = [12 + v(4), d, pos === 'MC' ? o : pos === 'MCD' ? Math.round((o - d * 0.4) / 0.6) : Math.round((o - a * 0.4) / 0.6), a]; }
  else { const m = pos === 'DC' ? o - 12 + v(6) : o - 4 + v(4); at = [10 + v(4), o - 32 + v(8), m, pos === 'DC' ? o : Math.round((o - m * 0.35) / 0.65)]; }
  return at.map(x => clamp(x, 8, 96));
}
function heightOf(pos, r) { return Math.round(pos === 'POR' ? 184 + r() * 15 : pos === 'DFC' ? 180 + r() * 15 : 167 + r() * 20); }
let NEXT = 1;
function makePlayer(o) { // o: {name, age, nat, pos, ovr, pot, team, num, year, r}
  const r = o.r, left = o.left != null ? o.left : r() < 0.24;
  const pos = o.pos, at = makeAttrs(pos, o.ovr, r);
  const p = { id: NEXT++, n: o.name, age: o.age, nat: o.nat, pos, at, pot: 0, ft: left || pos === 'LI' || pos === 'EI' ? (r() < 0.75 ? 'Zurda' : 'Diestra') : (r() < 0.9 ? 'Diestra' : 'Zurda'), h: heightOf(pos, r), t: o.team || null, num: o.num || 0,
    c: o.year + 1 + Math.floor(r() * 4), w: 0, fit: 100, mor: 70, inj: 0, injT: '', sus: 0, yc: 0, flim: 3 + Math.floor(r() * 4), s: { pj: 0, g: 0, as: 0, yc: 0, rc: 0, rt: 0 }, car: [], peak: 0, tg: 0, tpj: 0, yo: !!o.youth };
  const real = ovr(p);
  p.pot = clamp(o.pot || (p.age <= 20 ? real + 8 + Math.floor(r() * 16) : p.age <= 23 ? real + 3 + Math.floor(r() * 9) : p.age <= 27 ? real + Math.floor(r() * 4) : real), real, 95);
  p.w = wageOf(p); p.peak = real;
  return p;
}
// crea el mundo: plantillas reales de Primera, Segunda, Primera Federación, Premier y clubes europeos
function buildWorld(year) {
  NEXT = 1;
  const P = {}, TM = {};
  for (const t of D.teams) {
    if (t.div === 20) continue;
    const r = D.rng('mgr' + t.id), B = teamBase(t), list = D.PLAYERS[t.id] || [];
    TM[t.id] = { id: t.id, name: t.name, short: t.short, div: t.div, kit: t.kit, rep: B, money: Math.round((t.div === 1 ? 25 : t.div === 2 ? 5 : t.div === 3 ? 1.2 : 60) * (0.6 + (B - 60) / 40)), stad: t.div === 1 ? 3 : t.div === 2 ? 2 : 1 };
    const sq = [], nums = new Set();
    list.forEach((x, i) => {
      const age = 18 + Math.floor((r() + r()) / 2 * 17), key = x[1] && x[1] <= 11;
      let o = B - 2 + (key ? 2 : -3) + Math.round((r() - 0.5) * 7) - (age < 21 ? 4 : 0) - (age > 33 ? 2 : 0);
      if (i === 0 && x[2] === 'POR') o += 2;
      const nat = BYNAME[x[0]] || guessNat(x[0], t);
      const p = makePlayer({ name: x[0], age, nat, pos: subPos(x[2], r), ovr: clamp(o, 45, 93), team: t.id, num: x[1] || 0, year, r });
      P[p.id] = p; sq.push(p); if (p.num) nums.add(p.num);
    });
    // completa la plantilla hasta 22 jugadores con al menos 2 porteros
    const need = [['POR', 2], ['DEF', 7], ['MED', 7], ['DEL', 4]];
    for (const [g, n] of need) {
      let have = sq.filter(p => GROUP[p.pos] === g).length;
      while (have < n || (g === 'DEL' && sq.length < 22)) {
        const nat = t.div <= 3 ? pick(NATPOOL, r) : leagueNat(t);
        const age = 18 + Math.floor((r() + r()) / 2 * 15);
        const p = makePlayer({ name: genName(NAMES[nat] ? nat : 'ESP', r), age, nat, pos: subPos(g, r), ovr: clamp(B - 7 + Math.round((r() - 0.5) * 8), 42, 88), team: t.id, year, r });
        P[p.id] = p; sq.push(p); have++;
      }
    }
    for (const p of sq) if (!p.num) { let n = 2; while (nums.has(n)) n++; nums.add(n); p.num = n; }
  }
  return { P, TM, next: NEXT };
}
// jugador nuevo: canteranos y "regens" que sustituyen a los retirados
function newgen(o) { // o: {team, year, q (calidad media), nat?, pos?, age?, seed, youth}
  const r = D.rng(o.seed || String(Math.random()));
  const nat = o.nat || pick(NATPOOL, r), group = o.pos || pick(['POR', 'DEF', 'DEF', 'DEF', 'MED', 'MED', 'MED', 'DEL', 'DEL'], r);
  const age = o.age || 16 + Math.floor(r() * 3), base = o.q || 55;
  const gem = r() < (o.gem || 0.05);
  const pot = clamp(Math.round(base + 12 + r() * 18 + (gem ? 10 : 0)), 50, 95);
  return makePlayer({ name: genName(NAMES[nat] ? nat : 'ESP', r), age, nat, pos: subPos(group, r), ovr: clamp(Math.round(base - 6 + r() * 10 + (gem ? 4 : 0)), 38, 80), pot, team: o.team, year: o.year, r, youth: o.youth });
}
window.MGRDB = { POS, POSN, GROUP, NATN, flag, ratingAt, ovr, fitAt, valueOf, wageOf, buildWorld, newgen, genName, NAMES, teamBase, setNext: n => { NEXT = n; }, get next() { return NEXT; } };
})();
