// Datos del juego: equipos, torneos y nombres.
// Equipos según las categorías de la temporada 2025-26. Los nombres de clubes y torneos
// se usan solo para identificarlos: el juego no es oficial y los escudos son diseños propios.
(() => {
'use strict';
// [id, nombre, abreviatura, división, color principal, color secundario, diseño, pantalón, medias, color del dorsal]
// diseño: plain (liso), stripes (rayas verticales), hoops (rayas horizontales), halves (mitades), sash (banda diagonal), band (franja en el pecho)
const T = [
  // Primera División
  ['rma', 'Real Madrid', 'RMA', 1, '#ffffff', '#f2f2f2', 'plain', '#ffffff', '#ffffff', '#1c1c1c'],
  ['fcb', 'FC Barcelona', 'BAR', 1, '#a50044', '#004d98', 'stripes', '#004d98', '#a50044', '#f4c400'],
  ['atm', 'Atlético de Madrid', 'ATM', 1, '#cb3524', '#ffffff', 'stripes', '#272e61', '#cb3524', '#272e61'],
  ['ath', 'Athletic Club', 'ATH', 1, '#ee2523', '#ffffff', 'stripes', '#111111', '#111111', '#111111'],
  ['rso', 'Real Sociedad', 'RSO', 1, '#0067b1', '#ffffff', 'stripes', '#ffffff', '#ffffff', '#0b2a5b'],
  ['bet', 'Real Betis', 'BET', 1, '#00954c', '#ffffff', 'stripes', '#ffffff', '#00954c', '#0b3d22'],
  ['sev', 'Sevilla FC', 'SEV', 1, '#ffffff', '#d2001f', 'plain', '#ffffff', '#ffffff', '#d2001f'],
  ['val', 'Valencia CF', 'VAL', 1, '#ffffff', '#ee7d00', 'plain', '#111111', '#ffffff', '#111111'],
  ['vil', 'Villarreal CF', 'VIL', 1, '#ffe114', '#005187', 'plain', '#ffe114', '#ffe114', '#005187'],
  ['cel', 'RC Celta', 'CEL', 1, '#8ac3ee', '#e30613', 'plain', '#ffffff', '#8ac3ee', '#0b2a5b'],
  ['osa', 'CA Osasuna', 'OSA', 1, '#d91a21', '#0a346f', 'plain', '#0a346f', '#0a346f', '#ffffff'],
  ['get', 'Getafe CF', 'GET', 1, '#005999', '#ffffff', 'plain', '#005999', '#005999', '#ffffff'],
  ['gir', 'Girona FC', 'GIR', 1, '#cd2534', '#ffffff', 'stripes', '#cd2534', '#cd2534', '#1c1c1c'],
  ['ray', 'Rayo Vallecano', 'RAY', 1, '#ffffff', '#e53027', 'sash', '#ffffff', '#ffffff', '#e53027'],
  ['mll', 'RCD Mallorca', 'MLL', 1, '#e20613', '#ffd200', 'plain', '#111111', '#111111', '#ffd200'],
  ['ala', 'Deportivo Alavés', 'ALA', 1, '#0761af', '#ffffff', 'stripes', '#0761af', '#ffffff', '#0b2a5b'],
  ['esp', 'RCD Espanyol', 'ESP', 1, '#007fc8', '#ffffff', 'stripes', '#007fc8', '#007fc8', '#0b2a5b'],
  ['elc', 'Elche CF', 'ELC', 1, '#ffffff', '#05642c', 'band', '#ffffff', '#ffffff', '#05642c'],
  ['lev', 'Levante UD', 'LEV', 1, '#004d98', '#b4053f', 'stripes', '#004d98', '#004d98', '#ffffff'],
  ['ovi', 'Real Oviedo', 'OVI', 1, '#0033a0', '#ffffff', 'plain', '#ffffff', '#0033a0', '#ffffff'],
  // Segunda División
  ['alb', 'Albacete Balompié', 'ALB', 2, '#ffffff', '#c8102e', 'plain', '#ffffff', '#ffffff', '#c8102e'],
  ['alm', 'UD Almería', 'ALM', 2, '#e4002b', '#ffffff', 'stripes', '#e4002b', '#e4002b', '#1c1c1c'],
  ['and', 'FC Andorra', 'AND', 2, '#1b2a5c', '#f6c400', 'plain', '#1b2a5c', '#1b2a5c', '#f6c400'],
  ['bur', 'Burgos CF', 'BUR', 2, '#ffffff', '#111111', 'plain', '#111111', '#ffffff', '#111111'],
  ['cad', 'Cádiz CF', 'CAD', 2, '#fde607', '#0045a7', 'plain', '#0045a7', '#fde607', '#0045a7'],
  ['cas', 'CD Castellón', 'CAS', 2, '#111111', '#ffffff', 'stripes', '#111111', '#111111', '#ffffff'],
  ['ceu', 'AD Ceuta', 'CEU', 2, '#ffffff', '#111111', 'plain', '#111111', '#ffffff', '#111111'],
  ['cor', 'Córdoba CF', 'COR', 2, '#008d36', '#ffffff', 'stripes', '#ffffff', '#008d36', '#0b3d22'],
  ['cul', 'Cultural Leonesa', 'CUL', 2, '#ffffff', '#c8102e', 'plain', '#ffffff', '#ffffff', '#c8102e'],
  ['dep', 'RC Deportivo', 'DEP', 2, '#0061a8', '#ffffff', 'stripes', '#0061a8', '#0061a8', '#0b2a5b'],
  ['eib', 'SD Eibar', 'EIB', 2, '#2b3990', '#c8102e', 'stripes', '#2b3990', '#2b3990', '#ffffff'],
  ['gra', 'Granada CF', 'GRA', 2, '#d6001c', '#ffffff', 'hoops', '#1e3a8a', '#ffffff', '#1e3a8a'],
  ['hue', 'SD Huesca', 'HUE', 2, '#164a9e', '#c70033', 'stripes', '#164a9e', '#164a9e', '#ffffff'],
  ['leg', 'CD Leganés', 'LEG', 2, '#004ea2', '#ffffff', 'stripes', '#004ea2', '#004ea2', '#0b2a5b'],
  ['mal', 'Málaga CF', 'MAL', 2, '#5bb5e8', '#ffffff', 'stripes', '#1f2a6e', '#1f2a6e', '#1f2a6e'],
  ['mir', 'CD Mirandés', 'MIR', 2, '#ca1f2f', '#111111', 'plain', '#111111', '#111111', '#ffffff'],
  ['rac', 'Racing de Santander', 'RAC', 2, '#ffffff', '#007a3d', 'plain', '#111111', '#007a3d', '#007a3d'],
  ['rsb', 'Real Sociedad B', 'RSB', 2, '#0067b1', '#ffffff', 'stripes', '#ffffff', '#ffffff', '#0b2a5b'],
  ['vll', 'Real Valladolid', 'VLL', 2, '#6c2c91', '#ffffff', 'stripes', '#6c2c91', '#6c2c91', '#ffffff'],
  ['zar', 'Real Zaragoza', 'ZAR', 2, '#ffffff', '#0057a5', 'plain', '#0057a5', '#ffffff', '#0057a5'],
  ['spo', 'Real Sporting', 'SPO', 2, '#e30613', '#ffffff', 'stripes', '#002b5c', '#002b5c', '#002b5c'],
  ['lpa', 'UD Las Palmas', 'LPA', 2, '#ffe000', '#005baa', 'plain', '#005baa', '#ffe000', '#005baa'],
  // Primera Federación
  ['ten', 'CD Tenerife', 'TEN', 3, '#ffffff', '#0047ab', 'plain', '#0047ab', '#0047ab', '#0047ab'],
  ['cst', 'Real Madrid Castilla', 'RMC', 3, '#ffffff', '#f2f2f2', 'plain', '#ffffff', '#ffffff', '#1c1c1c'],
  ['fcbb', 'Barça Atlètic', 'BAT', 3, '#a50044', '#004d98', 'stripes', '#004d98', '#a50044', '#f4c400'],
  ['atmb', 'Atlético Madrileño', 'ATB', 3, '#cb3524', '#ffffff', 'stripes', '#272e61', '#cb3524', '#272e61'],
  ['athb', 'Bilbao Athletic', 'BIL', 3, '#ee2523', '#ffffff', 'stripes', '#111111', '#111111', '#111111'],
  ['vilb', 'Villarreal B', 'VIB', 3, '#ffe114', '#005187', 'plain', '#ffe114', '#ffe114', '#005187'],
  ['celb', 'Celta Fortuna', 'CEF', 3, '#8ac3ee', '#e30613', 'plain', '#ffffff', '#8ac3ee', '#0b2a5b'],
  ['osab', 'Osasuna Promesas', 'OSP', 3, '#d91a21', '#0a346f', 'plain', '#0a346f', '#0a346f', '#ffffff'],
  ['betb', 'Betis Deportivo', 'BTD', 3, '#00954c', '#ffffff', 'stripes', '#ffffff', '#00954c', '#0b3d22'],
  ['sevb', 'Sevilla Atlético', 'SVA', 3, '#ffffff', '#d2001f', 'plain', '#ffffff', '#ffffff', '#d2001f'],
  ['pon', 'SD Ponferradina', 'PON', 3, '#00539f', '#ffffff', 'stripes', '#00539f', '#00539f', '#ffffff'],
  ['lug', 'CD Lugo', 'LUG', 3, '#d50032', '#ffffff', 'stripes', '#ffffff', '#d50032', '#1c1c1c'],
  ['uni', 'Unionistas CF', 'UNI', 3, '#ffffff', '#111111', 'plain', '#111111', '#ffffff', '#111111'],
  ['zam', 'Zamora CF', 'ZAM', 3, '#c8102e', '#ffffff', 'stripes', '#ffffff', '#c8102e', '#1c1c1c'],
  ['mur', 'Real Murcia', 'MUR', 3, '#c8102e', '#ffffff', 'plain', '#ffffff', '#c8102e', '#ffffff'],
  ['her', 'Hércules CF', 'HER', 3, '#0047ab', '#ffffff', 'stripes', '#111111', '#111111', '#ffffff'],
  ['alc', 'AD Alcorcón', 'ALC', 3, '#ffd400', '#0b2e8a', 'plain', '#0b2e8a', '#ffd400', '#0b2e8a'],
  ['nas', 'Gimnàstic de Tarragona', 'NAS', 3, '#c8102e', '#ffffff', 'plain', '#111111', '#c8102e', '#ffffff'],
  ['ibi', 'UD Ibiza', 'IBI', 3, '#0099dc', '#ffffff', 'plain', '#ffffff', '#0099dc', '#ffffff'],
  ['sab', 'CE Sabadell', 'SAB', 3, '#0055a4', '#ffffff', 'halves', '#0055a4', '#0055a4', '#ffffff'],
  ['alg', 'Algeciras CF', 'ALG', 3, '#d0021b', '#ffffff', 'stripes', '#0b2e8a', '#0b2e8a', '#0b2e8a'],
  ['ant', 'Antequera CF', 'ANT', 3, '#00843d', '#ffffff', 'stripes', '#ffffff', '#00843d', '#0b3d22'],
  ['mer', 'AD Mérida', 'MER', 3, '#ffffff', '#111111', 'plain', '#111111', '#111111', '#111111'],
  ['cac', 'CP Cacereño', 'CAC', 3, '#00843d', '#ffffff', 'plain', '#ffffff', '#00843d', '#ffffff'],
  ['avi', 'Real Avilés Industrial', 'AVI', 3, '#0057a5', '#ffffff', 'stripes', '#0057a5', '#0057a5', '#ffffff'],
  ['bar', 'Barakaldo CF', 'BKD', 3, '#ffd200', '#111111', 'stripes', '#111111', '#111111', '#111111'],
  ['are', 'Arenas Club', 'ARE', 3, '#c8102e', '#111111', 'halves', '#111111', '#111111', '#ffffff'],
];
const teams = T.map(r => ({ id: r[0], name: r[1], short: r[2], div: r[3], kit: { p: r[4], s: r[5], pat: r[6], shorts: r[7], socks: r[8], num: r[9] } }));
const DIVS = { 1: 'Primera División', 2: 'Segunda División', 3: 'Primera Federación' };

// trofeos: diseños propios inspirados en la forma de cada copa (no son réplicas)
const tournaments = [
  { id: 'rey', name: 'Copa del Rey', trophy: 'rey', metal: 'silver' },
  { id: 'super', name: 'Supercopa de España', trophy: 'super', metal: 'silver' },
  { id: 'asc1', name: 'Playoff de ascenso a Primera', trophy: 'plate', metal: 'silver' },
  { id: 'asc2', name: 'Playoff de ascenso a Segunda', trophy: 'small', metal: 'silver' },
  { id: 'copafed', name: 'Copa Federación', trophy: 'small2', metal: 'gold' },
  { id: 'superfed', name: 'Supercopa de Primera Federación', trophy: 'super2', metal: 'gold' },
  { id: 'carranza', name: 'Trofeo Ramón de Carranza', trophy: 'carranza', metal: 'silver' },
  { id: 'herrera', name: 'Trofeo Teresa Herrera', trophy: 'tower', metal: 'gold' },
  { id: 'gamper', name: 'Trofeo Joan Gamper', trophy: 'gamper', metal: 'gold' },
  { id: 'bernabeu', name: 'Trofeo Santiago Bernabéu', trophy: 'bernabeu', metal: 'silver' },
  { id: 'colombino', name: 'Trofeo Colombino', trophy: 'globe', metal: 'gold' },
  { id: 'vigo', name: 'Trofeo Ciudad de Vigo', trophy: 'cup2', metal: 'silver' },
  { id: 'iberico', name: 'Trofeo Ibérico', trophy: 'cup3', metal: 'gold' },
  { id: 'canarias', name: 'Copa de Canarias', trophy: 'cup2', metal: 'gold' },
];

const FIRST = 'A. B. C. D. E. F. G. H. I. J. L. M. N. O. P. R. S. T. V. Y.'.split(' ');
const SUR = ['García', 'Martínez', 'López', 'Sánchez', 'Pérez', 'Gómez', 'Martín', 'Jiménez', 'Ruiz', 'Hernández', 'Díaz', 'Moreno', 'Muñoz', 'Álvarez', 'Romero', 'Alonso', 'Gutiérrez', 'Navarro', 'Torres', 'Domínguez', 'Vázquez', 'Ramos', 'Gil', 'Ramírez', 'Serrano', 'Blanco', 'Molina', 'Morales', 'Suárez', 'Ortega', 'Delgado', 'Castro', 'Ortiz', 'Rubio', 'Marín', 'Sanz', 'Iglesias', 'Núñez', 'Medina', 'Garrido', 'Cortés', 'Castillo', 'Santos', 'Lozano', 'Guerrero', 'Cano', 'Prieto', 'Méndez', 'Cruz', 'Calvo', 'Gallego', 'Vidal', 'León', 'Herrera', 'Márquez', 'Peña', 'Flores', 'Cabrera', 'Campos', 'Vega', 'Fuentes', 'Carrasco', 'Diez', 'Aguirre', 'Etxeberria', 'Okafor', 'Silva', 'Costa', 'Mendes', 'Diallo', 'Traoré', 'Kader', 'Lindqvist', 'Rossi', 'Ferreira', 'Duarte', 'Bakayoko'];
const POS = ['DF', 'DF', 'DF', 'DF', 'MC', 'MC', 'MC', 'DL', 'DL', 'DL'];
function rng(seed) { let h = 2166136261; for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 100000) / 100000; }; }
// plantilla inventada de 10 jugadores de campo por equipo (nombres genéricos, no reales)
function squad(team) {
  const r = rng(team.id), used = new Set(), nums = new Set([1]), out = [];
  for (let i = 0; i < 10; i++) {
    let s; do { s = SUR[Math.floor(r() * SUR.length)]; } while (used.has(s)); used.add(s);
    let n; do { n = 2 + Math.floor(r() * 22); } while (nums.has(n)); nums.add(n);
    out.push({ name: FIRST[Math.floor(r() * FIRST.length)] + ' ' + s, num: n, pos: POS[i], skill: Math.round(62 + r() * 30) });
  }
  return out;
}
const SKINS = ['#f1c9a5', '#e0b08a', '#c58b62', '#8d5a3b', '#6b4028', '#e8c09a', '#a8714a', '#d9a47c'];
const HAIRS = ['#2a1a10', '#111111', '#d9b25a', '#1d120b', '#0e0e0e', '#5a3a1c', '#1a1a1a', '#3b2412', '#7a4a22'];
const FORMATIONS = ['4-3-3', '4-4-2', '4-2-3-1', '3-5-2', '5-3-2'];
window.PARADA_DATA = { teams, DIVS, tournaments, squad, rng, SKINS, HAIRS, FORMATIONS };
})();
