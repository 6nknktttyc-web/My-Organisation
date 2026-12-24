/* Mon Organisation — appli perso (BUT GEA, trading MNQ, muscu).
   Données synchronisées via Supabase (config.js) ; sans configuration, elles restent sur l'appareil. */
(() => {
'use strict';

/* =========================================================
   Utilitaires
   ========================================================= */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const uid = () => Date.now().toString(36).slice(-5) + Math.random().toString(36).slice(2, 8);
// N'accepte que les liens web : bloque javascript:, data:… venus d'un flux externe
const safeUrl = (u) => (/^https?:\/\//i.test(String(u || '')) ? String(u) : '');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = (n) => String(n).padStart(2, '0');
const sum = (a) => a.reduce((s, x) => s + (Number(x) || 0), 0);
const clone = (o) => (o == null ? o : JSON.parse(JSON.stringify(o)));
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const DAYS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];
const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const lsGet = (k) => { try { return localStorage.getItem('mo-' + k); } catch (e) { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem('mo-' + k, v); } catch (e) {} };

const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseIso = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const mondayOf = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const dayIndex = (d) => (d.getDay() + 6) % 7;
const toMin = (t) => { if (!t) return 0; const [h, m] = t.split(':').map(Number); return h * 60 + m; };
const hm = (ts) => { const d = new Date(ts); return pad(d.getHours()) + ':' + pad(d.getMinutes()); };
const fmtH = (min) => { min = Math.round(min); const h = Math.floor(min / 60), m = min % 60; if (!h) return `${m} min`; return m ? `${h}h${pad(m)}` : `${h}h`; };
const fmtD = (d, o = { weekday: 'short', day: 'numeric', month: 'short' }) => d.toLocaleDateString('fr-FR', o);
const num = (v, dec = 2) => (Math.round(v * 10 ** dec) / 10 ** dec).toLocaleString('fr-FR');
const fmtR = (r) => { const v = Math.round((r || 0) * 100) / 100; if (v === 0) return '0 R'; return (v > 0 ? '+' : '−') + Math.abs(v).toLocaleString('fr-FR') + ' R'; };
const pct = (x) => (x == null || isNaN(x) ? '–' : Math.round(x * 100) + ' %');
const rCls = (v) => (v > 0.0001 ? 'pos-t' : v < -0.0001 ? 'neg-t' : '');
const fmtKg = (k) => num(k, 2);
const mmss = (ms) => { const s = Math.max(0, Math.round(ms / 1000)); return `${Math.floor(s / 60)}:${pad(s % 60)}`; };
const hms = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)); return [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60].map(pad).join(':'); };
const daysUntil = (dateIso) => { const t = new Date(); t.setHours(0, 0, 0, 0); return Math.round((parseIso(dateIso) - t) / 864e5); };

let DEVICE = lsGet('device');
if (!DEVICE) { DEVICE = uid(); lsSet('device', DEVICE); }

/* =========================================================
   Configuration par défaut
   ========================================================= */
/* Qualité du setup : chaque confluence cochée rapporte des points ; la note sur 10 donne le grade A+ / A / B / C. */
const DEFAULT_CONFLUENCES = () => [
  { id: 'c-liq', name: 'Prise de liquidité nette (plus haut / plus bas, equal highs…)', pts: 3 },
  { id: 'c-mss', name: 'Cassure de structure après la prise (BOS / CHoCH)', pts: 2 },
  { id: 'c-poi', name: 'Entrée sur une zone (FVG, order block)', pts: 2 },
  { id: 'c-trend', name: 'Dans le sens de la tendance de fond', pts: 2 },
  { id: 'c-kz', name: 'Pendant tes horaires (ouverture Londres ou US)', pts: 1 },
  { id: 'c-htf', name: 'Sur un niveau important du daily ou du weekly', pts: 1 },
  { id: 'c-news', name: 'Aucune annonce forte dans les 20 minutes', pts: 1 },
];
/* Barème (comme TradeFlow) : note sur 10 = score ÷ « score pour 10/10 » × 10, arrondie ; trade valide dès la note `trade`. */
const SCALE0 = { max: 0, ap: 9, a: 7, b: 5, c: 0, trade: 0 };
const scale = () => ({ ...SCALE0, ...(cfg().gradeScale || {}) });
const gradesList = () => { const k = scale(); return [['A+', k.ap], ['A', k.a], ['B', k.b], ['C', k.c], ...(k.c > 0 ? [['D', 0]] : [])]; };
const GRADE_CLS = { 'A+': 'pos', A: 'pos', B: 'warn', C: 'neg', D: 'neg' };
const confList = () => cfg().confluences || DEFAULT_CONFLUENCES();
function gradeOf(t) {
  if (!t || !Array.isArray(t.conf)) return null;
  const L = confList(), k = scale(), max = Number(k.max) || sum(L.map((c) => Number(c.pts) || 0)); if (!max) return null;
  const score = sum(L.filter((c) => t.conf.includes(c.id)).map((c) => Number(c.pts) || 0));
  const note = Math.min(10, Math.round((score / max) * 10));
  return { note, score, g: gradesList().find(([, m]) => note >= m)[0], ok: !k.trade || note >= k.trade };
}
const gradeChip = (t) => { const g = gradeOf(t); return g ? `<span class="chip ${GRADE_CLS[g.g]}" title="Note du setup : ${g.note}/10">${g.g}</span>` : ''; };
const TRENDS = [['contre', 'Contre-tendance'], ['neutre', 'Tendance neutre'], ['normale', 'Tendance normale'], ['convergente', 'Tendance + convergente']];
const TREND_L = Object.fromEntries(TRENDS);
const EMOTIONS = ['Calme', 'Confiant', 'Impatient', 'Stressé', 'FOMO', 'Frustré'];
const ASSETS = { MNQ: { name: 'Micro Nasdaq 100', pt: 2 }, MES: { name: 'Micro S&P 500', pt: 5 }, MYM: { name: 'Micro Dow Jones', pt: 0.5 } };
const assetOf = (t) => (ASSETS[t.asset] ? t.asset : 'MNQ');
const SCORES = ['3-0', '3-1', '3-2', '2-3', '1-3', '0-3'];

const DEFAULT_SETUPS = () => [{ id: 'liquidite', name: 'Prise de liquidité', rules: '' }];
/* Comptes de prop firm : en évaluation (25 000 $ → objectif 26 250 $), puis funded avec retraits */
const ACC_DEFAULTS = () => ({ phase: 'eval', size: 25000, target: 26250, payouts: [] });
const DEFAULT_ACCOUNTS = () => [{ id: 'main', name: 'Compte principal', balance: null, riskMode: 'usd', risk: 100, ...ACC_DEFAULTS() }];
/* Programmes Lower et Upper */
const EXOS_V8 = [
  { id: 'leg-ext', name: 'Leg extension', group: 'Quadriceps' }, { id: 'leg-press', name: 'Leg press', group: 'Quadriceps', note: 'Cran n° 5' },
  { id: 'leg-curl', name: 'Seated leg curl', group: 'Ischio-jambiers' }, { id: 'calf', name: 'Seated calf', group: 'Mollets', repMin: 10, repMax: 15 },
  { id: 'adducteurs', name: 'Adducteurs (intérieur des cuisses)', group: 'Adducteurs', repMin: 10, repMax: 15 },
  { id: 'rev-fly-banc', name: 'Reverse pec fly sur banc', group: 'Épaules', repMin: 10, repMax: 15, step: 1 }, { id: 'rev-fly', name: 'Reverse pec fly (machine)', group: 'Épaules', repMin: 10, repMax: 15 },
  { id: 'row-machine', name: 'Tirage horizontal sur machine', group: 'Dos' }, { id: 'pupitre', name: 'Curl sur pupitre', group: 'Biceps' },
  { id: 'bench-incl', name: 'Bench incliné', group: 'Pectoraux' }, { id: 'dips', name: 'Dips', group: 'Triceps' },
  { id: 'lombaires', name: 'Extension lombaires', group: 'Dos' }, { id: 'curl-pron', name: 'Curl pronation barre droite', group: 'Avant-bras', repMin: 15, repMax: 20 },
].map((e) => ({ repMin: 8, repMax: 12, step: 2.5, ...e }));
const TPLS_V8 = [
  { id: 'lower', name: 'Lower', exIds: ['leg-ext', 'leg-press', 'leg-curl', 'calf', 'adducteurs'] },
  { id: 'upper', name: 'Upper', exIds: ['pecdeck', 'rev-fly-banc', 'rev-fly', 'row-machine', 'pupitre', 'tri-uni', 'bench-incl', 'dips', 'lombaires', 'curl-pron'] },
];
const OLD_SETUP_IDS = ['cassure', 'pullback', 'retournement', 'range'];
const DEFAULT_MISTAKES = () => [
  { id: 'tot', name: 'Entrée trop tôt' }, { id: 'tard', name: 'Entrée en retard (FOMO)' }, { id: 'stop', name: 'Stop déplacé' },
  { id: 'sortie', name: 'Sortie trop tôt' }, { id: 'taille', name: 'Taille trop grosse' }, { id: 'revenge', name: 'Revenge trade' }, { id: 'horsplan', name: 'Hors plan' },
];
const DEFAULT_SESSIONS = () => [{ name: 'Matin', start: '09:00', end: '11:00' }, { name: 'Session NY', start: '15:30', end: '18:00' }];
/* Journée type pendant les vacances, du lundi au vendredi */
const DEFAULT_VAC_BLOCKS = (blocks) => vacMuscuFrom(blocks || []).concat([0, 1, 2, 3, 4].flatMap((day) => [
  { id: 'v-reveil-' + day, activityId: 'routine', day, start: '08:30', end: '09:00', title: 'Réveil' },
  { id: 'v-matin-' + day, activityId: 'trading', day, start: '09:00', end: '09:45', title: 'Marchés du matin' },
  { id: 'v-prep-' + day, activityId: 'trading', day, start: '15:15', end: '15:30', title: 'Préparation session NY' },
  { id: 'v-ny-' + day, activityId: 'trading', day, start: '15:30', end: '18:00', title: 'Ouverture NY + lives YouTube' },
]));
const vacMuscuFrom = (blocks) => blocks.filter((b) => b.activityId === 'muscu').map((b) => ({ id: 'v-mu-' + b.id, activityId: 'muscu', day: b.day, start: '10:00', end: '12:00', title: b.title }));
/* Vacances scolaires zone A (académie de Poitiers) : premier et dernier jour sans cours */
const VACANCES = [
  ['2026-10-17', '2026-11-01', 'Vacances de la Toussaint'], ['2026-12-19', '2027-01-03', 'Vacances de Noël'],
  ['2027-02-13', '2027-02-28', 'Vacances d’hiver'], ['2027-04-10', '2027-04-25', 'Vacances de printemps'],
  ['2027-05-06', '2027-05-09', 'Pont de l’Ascension'], ['2027-07-03', '2027-08-31', 'Vacances d’été'],
];
function vacOf(date) {
  const mode = cfg().planMode || 'auto';
  if (mode === 'normal') return null;
  if (mode === 'vacances') return 'Planning vacances';
  const d = typeof date === 'string' ? date : iso(date), v = VACANCES.find(([a, b]) => d >= a && d <= b);
  return v ? v[2] : null;
}
const planKey = (date) => (vacOf(date) ? 'vacBlocks' : 'blocks');
const planBlocks = (date) => cfg()[planKey(date)] || [];
const findBlock = (id) => (cfg().blocks || []).find((b) => b.id === id) || (cfg().vacBlocks || []).find((b) => b.id === id);
const sessionsOf = () => cfg().rules.sessions || [{ name: 'Session', start: cfg().rules.start, end: cfg().rules.end }];
const windowsTxt = () => sessionsOf().map((x) => `${x.start}–${x.end}`).join(' et ');
const sessionOf = (time) => { const x = sessionsOf().find((w) => time >= w.start && time <= w.end); return x ? x.name : 'Hors horaires'; };
function defaultConfig() {
  const b = (activityId, day, start, end, title = '') => ({ id: uid(), activityId, day, start, end, title });
  const ex = (id, name, group, o = {}) => ({ id, name, group, repMin: 8, repMax: 12, step: 2.5, ...o });
  const sub = (id, name) => ({ id, name, coefs: {} });
  const out = {
    version: 8,
    activities: [
      { id: 'cours', name: 'Cours BUT GEA', color: '#64748b', target: 0 },
      { id: 'revis', name: 'Révisions / GC2F', color: '#3b63e0', target: 6 },
      { id: 'muscu', name: 'Musculation', color: '#d9363e', target: 6 },
      { id: 'trading', name: 'Trading', color: '#1f9d61', target: 5 },
      { id: 'routine', name: 'Routine', color: '#94a3b8', target: 0 },
    ],
    blocks: [
      b('muscu', 0, '18:00', '19:30', 'Push'), b('muscu', 2, '18:00', '19:30', 'Pull'),
      b('muscu', 4, '18:00', '19:30', 'Lower'), b('muscu', 5, '10:00', '11:30', 'Upper'),
      b('trading', 0, '15:30', '17:00', 'Session US — MNQ'), b('trading', 2, '15:30', '17:00', 'Session US — MNQ'),
      b('trading', 4, '15:30', '17:00', 'Session US — MNQ'), b('trading', 6, '18:00', '19:30', 'Revue du journal + plan'),
      b('revis', 1, '17:00', '18:30', 'Compta / contrôle de gestion'), b('revis', 3, '17:30', '18:30', 'Espagnol + fiches'),
      b('revis', 6, '14:00', '16:00', 'Préparer la semaine'),
    ],
    questions: [
      { id: 'q1', text: 'Le setup faisait-il partie de ton plan de trading ?' },
      { id: 'q2', text: 'As-tu attendu ta confirmation avant d’entrer ?' },
      { id: 'q3', text: 'Ton stop était-il placé dès l’entrée, sans le reculer ?' },
      { id: 'q4', text: 'As-tu respecté ta taille de position (risque prévu) ?' },
      { id: 'q5', text: 'Es-tu sorti selon ton plan (TP / SL), sans couper par émotion ?' },
      { id: 'q6', text: 'Le trade était-il dans tes horaires de trading ?' },
      { id: 'q7', text: 'Était-ce un trade réfléchi (pas de revenge trading ni de FOMO) ?' },
    ],
    rules: { maxTrades: 3, maxLossR: 2, start: '15:30', end: '18:00', sessions: DEFAULT_SESSIONS() },
    exercises: [
      ex('bench', 'Bench press', 'Pectoraux', { repMin: 6, repMax: 12 }), ex('chest', 'Chest press', 'Pectoraux'), ex('pecdeck', 'Pec deck', 'Pectoraux'),
      ex('elev', 'Élévations latérales', 'Épaules', { repMin: 10, repMax: 15, step: 1 }), ex('dm', 'Développé militaire', 'Épaules'),
      ex('tri-oh', 'Tirage au-dessus de la tête', 'Triceps'), ex('tri-uni', 'Tirage unilatéral (dégressive)', 'Triceps'),
      ex('pullover', 'Pull-over assis', 'Dos'), ex('row-uni', 'Tirage horizontal unilatéral', 'Dos'), ex('lat-uni', 'Tirage vertical unilatéral', 'Dos'),
      ex('ez', 'Curl barre EZ', 'Biceps', { sets: 3, repMin: 5, repMax: 7 }), ex('bayes', 'Bayesian curl', 'Biceps'), ex('marteau', 'Curl marteau (dégressive)', 'Biceps'),
      ...clone(EXOS_V8),
    ],
    templates: [
      { id: 'push', name: 'Push', exIds: ['bench', 'chest', 'pecdeck', 'elev', 'dm', 'tri-oh', 'tri-uni'] },
      { id: 'pull', name: 'Pull', exIds: ['pullover', 'row-uni', 'lat-uni', 'ez', 'bayes', 'marteau'] },
      ...clone(TPLS_V8),
    ],
    rest: 90,
    ues: [{ id: 'ue1', name: 'UE 3.1' }, { id: 'ue2', name: 'UE 3.2' }, { id: 'ue3', name: 'UE 3.3' }, { id: 'ue4', name: 'UE 3.4' }],
    subjects: [
      sub('r301', 'R3.01/R3.03 Économie – Management'), sub('r302', 'R3.02 Droit du travail'), sub('r304', 'R3.04 Fiscalité'),
      sub('r305', 'R3.05 Traitement numérique des données'), sub('r306', 'R3.06 Contrôle de gestion'), sub('r307', 'R3.07 Finance'),
      sub('r308', 'R3.08 Expression – Communication'), sub('r309', 'R3.09 LV1 Anglais'), sub('r311', 'R3.11 LV2 Espagnol'),
      sub('gc11', 'R3.GC2F.11 Fiscalité'), sub('gc12', 'R3.GC2F.12 Comptabilité approfondie'), sub('gc13', 'R3.GC2F.13 Finance'),
      sub('sae', 'SAÉ S3 Parcours GC2F'),
    ],
    edtHide: 'Allemand, Italien, TPA',
    vacBlocks: null,
    planMode: 'auto',
    setups: DEFAULT_SETUPS(),
    accounts: DEFAULT_ACCOUNTS(),
    bodyGoal: 70,
    mistakes: DEFAULT_MISTAKES(),
    timer: null,
  };
  out.vacBlocks = DEFAULT_VAC_BLOCKS(out.blocks);
  return out;
}
/* Complète une ancienne configuration avec les nouveaux champs, sans rien écraser. */
function upgradeConfig(c) {
  const d = defaultConfig(), out = clone(c);
  ['rest', 'ues', 'subjects', 'edtHide', 'rules', 'questions', 'templates', 'exercises', 'activities', 'blocks'].forEach((k) => { if (out[k] == null) out[k] = d[k]; });
  out.exercises = out.exercises.map((e) => ({ repMin: e.reps ? Math.max(1, e.reps - 2) : 8, repMax: e.reps || 12, step: 2.5, ...e }));
  // v5 : un seul setup (prise de liquidité) si les 4 setups d'exemple n'ont jamais été modifiés
  const untouched = !out.setups || (out.setups.length === 4 && out.setups.every((x) => OLD_SETUP_IDS.includes(x.id) && !x.rules));
  if (untouched) out.setups = DEFAULT_SETUPS();
  if (!out.accounts) out.accounts = DEFAULT_ACCOUNTS();
  if (out.bodyGoal == null) out.bodyGoal = 70;
  // v6 : plus de ping-pong
  out.activities = out.activities.filter((a) => a.id !== 'ping');
  out.blocks = out.blocks.filter((b) => b.activityId !== 'ping');
  delete out.ping;
  // v7 : deux fenêtres de trading (matin + New York) et planning des vacances
  if (!out.rules.sessions) out.rules.sessions = [{ name: 'Matin', start: '09:00', end: '11:00' }, { name: 'Session NY', start: out.rules.start || '15:30', end: out.rules.end || '18:00' }];
  if (!out.vacBlocks) out.vacBlocks = DEFAULT_VAC_BLOCKS(out.blocks);
  if (!out.planMode) out.planMode = 'auto';
  if (!out.activities.some((a) => a.id === 'routine')) out.activities.push({ id: 'routine', name: 'Routine', color: '#94a3b8', target: 0 });
  if (!out.mistakes) out.mistakes = DEFAULT_MISTAKES();
  if (!out.exercises.some((e) => e.id === 'bench')) out.exercises.unshift({ id: 'bench', name: 'Bench press', group: 'Pectoraux', repMin: 6, repMax: 12, step: 2.5 });
  const push = out.templates.find((t) => t.id === 'push');
  if (push && !push.exIds.includes('bench')) push.exIds.unshift('bench');
  // v8 : comptes de prop firm (évaluation → funded → retraits), programmes Lower et Upper
  out.accounts = out.accounts.map((a) => ({ ...ACC_DEFAULTS(), ...a }));
  EXOS_V8.forEach((e) => { if (!out.exercises.some((x) => x.id === e.id)) out.exercises.push(clone(e)); });
  TPLS_V8.forEach((t) => { if (!out.templates.some((x) => x.id === t.id || (x.name || '').trim().toLowerCase() === t.name.toLowerCase())) out.templates.push(clone(t)); });
  const tu = out.exercises.find((x) => x.id === 'tri-uni');
  if (tu && !tu.note) tu.note = 'En Upper : 1re série à 12,5 kg la prochaine fois';
  out.version = 8;
  return out;
}
const FALLBACK = defaultConfig();

/* =========================================================
   Stockage : Supabase (synchro) ou cet appareil
   ========================================================= */
const APP = window.APP_CONFIG || {};
const COLLS = ['config', 'trades', 'workouts', 'tasks', 'weeks', 'edt', 'notes', 'matches', 'reviews', 'tjournal', 'body'];
const emptyS = () => Object.fromEntries(COLLS.map((c) => [c, {}]));
let S = emptyS();
let sb = null, user = null, mode = 'loading', loaded = false;
let edtAuto = {}, edtFetchedAt = null, edtError = '';
try { const c = JSON.parse(lsGet('edt-cache') || 'null'); if (c && c.weeks) { edtAuto = c.weeks; edtFetchedAt = c.at; } } catch (e) {}
const queue = {};
let pend = {}; // modifications pas encore confirmées par Supabase, gardées sur l'appareil : { 'coll/id': { c, id, d, at } }
const savePend = () => lsSet('pend-' + user.id, JSON.stringify(pend));
const loadPend = () => { try { pend = JSON.parse(lsGet('pend-' + user.id)) || {}; } catch (e) { pend = {}; } };

const cfg = () => S.config.main || FALLBACK;
const cacheKey = () => 'cache-' + (user ? user.id : 'local');
// Copie locale écrite au plus toutes les 400 ms (et tout de suite quand l'appli passe en arrière-plan).
let saveT = 0, saveK = '';
function saveCache() { if (saveT) return; saveK = cacheKey(); saveT = setTimeout(saveNow, 400); }
function saveNow() { if (!saveT) return; clearTimeout(saveT); saveT = 0; lsSet(saveK, JSON.stringify(S)); }
addEventListener('pagehide', saveNow);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') saveNow(); });
function loadCache() {
  S = emptyS();
  try { const d = JSON.parse(lsGet(cacheKey())); if (d && d.config) COLLS.forEach((c) => { S[c] = d[c] || {}; }); } catch (e) {}
}

function put(c, id, data) {
  S[c] = { ...S[c], [id]: data };
  saveCache(); scheduleRender(); send(c, id, data);
}
function del(c, id) {
  const n = { ...S[c] }; delete n[id]; S[c] = n;
  saveCache(); scheduleRender(); send(c, id, null);
}
function send(c, id, d) {
  if (!user) return;
  pend[c + '/' + id] = { c, id, d, at: Date.now() }; savePend();
  if (sb) enqueue(c, id, d);
}
function enqueue(c, id, data) {
  const k = c + '/' + id, e = queue[k] || (queue[k] = { busy: false, next: undefined });
  e.next = data;
  if (!e.busy) flush(k, c, id);
}
async function flush(k, c, id) {
  const e = queue[k]; e.busy = true;
  while (e.next !== undefined) {
    const d = e.next; e.next = undefined;
    const res = d === null
      ? await sb.from('docs').delete().match({ user_id: user.id, coll: c, id })
      : await sb.from('docs').upsert({ user_id: user.id, coll: c, id, data: d, updated_at: new Date().toISOString() });
    if (res.error) { setSync('offline'); continue; }
    if (!user) break;
    if (pend[k] && e.next === undefined) { delete pend[k]; savePend(); }
    if (mode === 'offline' && !Object.keys(pend).length) setSync('sync');
  }
  e.busy = false;
}
/* Renvoie ce qui n'est pas parti. Si un autre appareil a modifié la même fiche plus tard, c'est sa version qui gagne. */
async function retryPend() {
  const l = Object.values(pend); if (!sb || !user || !l.length) return;
  const { data: au } = await sb.auth.getSession(); if (!au.session) return;
  const { data, error } = await sb.from('docs').select('coll,id,updated_at').in('id', [...new Set(l.map((p) => p.id))]);
  if (error || !user) return;
  const newer = Object.fromEntries(data.map((x) => [x.coll + '/' + x.id, Date.parse(x.updated_at)]));
  let dropped = false;
  l.forEach((p) => {
    const k = p.c + '/' + p.id, e = queue[k];
    if (pend[k] !== p || (e && e.busy)) return;
    if (newer[k] > p.at) { delete pend[k]; dropped = true; return; }
    enqueue(p.c, p.id, p.d); if (p.c === 'tasks') syncReminder(p.id, p.d);
  });
  if (dropped) { savePend(); if (sessionLoaded) loadAll(); }
}
const reconnect = () => { if (!sb || !user || !navigator.onLine) return; if (mode === 'offline' && !sessionLoaded) openSession(); else retryPend(); };
addEventListener('online', reconnect);
setInterval(reconnect, 30000);
function setCfg(mut) {
  // Sans la vraie configuration (premier lancement hors connexion), on n'écrit rien : elle serait remplacée par celle par défaut.
  if (!S.config.main && mode !== 'local') { toast('Reconnecte-toi à Internet pour faire cette modification.'); return; }
  const c = clone(cfg()); mut(c); put('config', 'main', c);
}

async function initStore() {
  if (!APP.supabaseUrl || !APP.supabaseKey) { mode = 'local'; loadCache(); afterLoad(); return; }
  // Affichage immédiat de la dernière copie connue, pendant que Supabase se charge.
  const last0 = lsGet('last-user');
  if (last0) { user = { id: last0 }; loadPend(); loadCache(); if (S.config.main) { loaded = true; render(); } }
  if (!window.supabase) await new Promise((res) => {
    const s = document.getElementById('sb-js'); if (!s) { res(); return; }
    s.addEventListener('load', res); s.addEventListener('error', res); setTimeout(res, 10000);
  });
  if (!window.supabase) {
    // Hors connexion au démarrage : on affiche la dernière copie connue.
    mode = 'offline'; afterLoad(); return;
  }
  sb = window.supabase.createClient(APP.supabaseUrl, APP.supabaseKey, { auth: { persistSession: true, autoRefreshToken: true } });
  await openSession();
}
async function openSession() {
  const { data, error } = await sb.auth.getSession();
  if (data.session) { await startSession(data.session.user); return; }
  // Pas de réseau pour renouveler la connexion : on garde les données de l'appareil au lieu de l'écran de connexion.
  if (user && (!navigator.onLine || (error && error.name === 'AuthRetryableFetchError'))) { mode = 'offline'; afterLoad(); return; }
  user = null; loaded = false; S = emptyS(); pend = {}; showLogin();
}
async function startSession(u) {
  const pre = loaded && user && user.id === u.id; // déjà affiché depuis la copie locale
  user = u; lsSet('last-user', u.id);
  if (!pre) { loadPend(); loadCache(); }
  mode = 'sync'; setSync(); if (S.config.main) { loaded = true; render(); }
  await retryPend();
  await loadAll();
  subscribe();
  loadEdt(); loadGcal();
}
async function loadAll() {
  const fresh = emptyS(), step = 1000, before = { ...pend };
  for (let from = 0; ; from += step) {
    const { data, error } = await sb.from('docs').select('coll,id,data').range(from, from + step - 1);
    if (error) { setSync('offline'); toast('Connexion impossible : affichage des données enregistrées sur cet appareil.'); afterLoad(); return; }
    data.forEach((r) => { if (fresh[r.coll]) fresh[r.coll][r.id] = r.data; });
    if (data.length < step) break;
  }
  // Une écriture encore en route vers Supabase garde sa valeur locale (sinon elle reviendrait à l'ancienne valeur).
  Object.values({ ...before, ...pend }).forEach(({ c, id, d }) => { if (!fresh[c]) return; if (d === null) delete fresh[c][id]; else fresh[c][id] = d; });
  lastLoad = Date.now();
  const same = loaded && JSON.stringify(fresh) === JSON.stringify(S);
  S = fresh;
  if (same && sessionLoaded) { setSync(); return; }
  sessionLoaded = true; saveCache(); afterLoad();
}
let lastLoad = 0, sessionLoaded = false;
function afterLoad() {
  const live = mode === 'sync' || mode === 'local'; // jamais de configuration par défaut écrite hors connexion
  if (!S.config.main) { if (live) put('config', 'main', defaultConfig()); }
  else if ((S.config.main.version || 0) < 8) put('config', 'main', upgradeConfig(S.config.main));
  loaded = true; setSync(); render(); if (S.config.main) autoTasks();
  if (live) { addBench1210(); tagLiquidite(); addPoids62(); backtestAvant20(); vacMuscu(); addLowerUpper(); fixSigns(); syncCpi(); }
}
/* Bench press de la séance Push du 12 octobre 2026 (35 kg × 12, 40 × 6, 40 × 4), ajouté une seule fois. */
function addBench1210() {
  if ((cfg().done || []).includes('bench-2026-10-12')) return;
  const sets = [{ reps: 12, kg: 35 }, { reps: 6, kg: 40 }, { reps: 4, kg: 40 }];
  const found = Object.entries(S.workouts).find(([, w]) => w.date === '2026-10-12');
  if (found) {
    const [id, w] = found;
    if (!(w.exercises || []).some((e) => e.exId === 'bench')) put('workouts', id, { ...w, exercises: [{ exId: 'bench', sets }, ...(w.exercises || [])] });
  } else if (!S.workouts['w20261012push']) {
    put('workouts', 'w20261012push', { name: 'Push', date: '2026-10-12', startedAt: null, duration: 0, exercises: [{ exId: 'bench', sets }], note: 'Ajouté par Claude : bench press de la séance Push.' });
  }
  setCfg((c) => { c.done = (c.done || []).concat('bench-2026-10-12'); });
}
/* Les trades d'avant le 20 octobre 2026 sont du backtest (seuls les suivants sont réels), une seule fois. */
function backtestAvant20() {
  if ((cfg().done || []).includes('backtest-avant-1020')) return;
  Object.entries(S.trades).forEach(([id, t]) => { if (t.date < '2026-10-20' && t.source !== 'backtest') put('trades', id, { ...t, source: 'backtest' }); });
  setCfg((c) => { c.done = (c.done || []).concat('backtest-avant-1020'); });
}
/* Planning vacances : reprend tes séances de muscu (Push, Pull…) de ton planning normal, de 10h à 12h, une seule fois. */
function vacMuscu() {
  if ((cfg().done || []).includes('vac-muscu')) return;
  setCfg((c) => {
    const mine = (c.blocks || []).filter((b) => b.activityId === 'muscu');
    if (mine.length) c.vacBlocks = (c.vacBlocks || []).filter((b) => !/^v-salle-/.test(b.id))
      .concat(mine.map((b) => ({ id: 'v-mu-' + b.id, activityId: 'muscu', day: b.day, start: '10:00', end: '12:00', title: b.title })));
    c.done = (c.done || []).concat('vac-muscu');
  });
}
/* Séances Lower (dimanche 8 novembre 2026, 1h15) et Upper (mardi 10 novembre 2026) notées hors de l'appli, ajoutées une seule fois. */
function addLowerUpper() {
  if ((cfg().done || []).includes('lower-upper-1108')) return;
  const s = (...a) => a.map(([reps, kg]) => ({ reps, kg }));
  if (!S.workouts.w20261108lower) put('workouts', 'w20261108lower', { name: 'Lower', date: '2026-11-08', startedAt: null, duration: 75, note: 'Leg press : cran n° 5.', exercises: [
    { exId: 'leg-ext', sets: s([10, 66], [10, 66], [9, 66]) }, { exId: 'leg-press', sets: s([12, 59], [12, 66], [12, 66]) },
    { exId: 'leg-curl', sets: s([10, 45], [10, 52], [8, 54.5]) }, { exId: 'calf', sets: s([12, 20], [9, 21.5], [15, 21.5]) }] });
  if (!S.workouts.w20261110upper) put('workouts', 'w20261110upper', { name: 'Upper', date: '2026-11-10', startedAt: null, duration: 0, note: '', exercises: [
    { exId: 'pecdeck', sets: s([10, 35], [10, 35], [8, 35]) }, { exId: 'rev-fly-banc', sets: s([12, 8], [12, 8], [12, 8]) },
    { exId: 'row-machine', sets: s([12, 60], [12, 65], [12, 70]) }, { exId: 'pupitre', sets: s([12, 25], [5, 30], [4, 30]) },
    { exId: 'tri-uni', sets: s([10, 10], [10, 12.5], [10, 12.5]) }, { exId: 'bench-incl', sets: s([12, 30], [10, 30], [8, 30]) },
    { exId: 'lombaires', sets: s([12, 30], [12, 30], [12, 30]) }, { exId: 'curl-pron', sets: s([20, 25], [20, 25], [20, 25]) }] });
  if (cfg().activities.some((a) => a.id === 'muscu') && !(weekDoc('2026-11-02').sessions || []).some((x) => x.date === '2026-11-08' && x.activityId === 'muscu')) addSession({ activityId: 'muscu', date: '2026-11-08', minutes: 75, src: 'workout' });
  setCfg((c) => { c.done = (c.done || []).concat('lower-upper-1108'); });
}
/* Le signe d'un montant suit le résultat du trade : inutile de taper le « − », absent du clavier numérique de l'iPhone. */
const signFor = (v, result) => { if (v === '' || v == null || isNaN(Number(v))) return ''; const n = Number(v); return result === 'Perte' ? -Math.abs(n) : result === 'Gain' ? Math.abs(n) : n; };
function fixSigns() {
  Object.entries(S.trades).forEach(([id, t]) => {
    const rr = Number(t.rr) || 0, fr = signFor(rr, t.result);
    const hasP = t.pnl != null && t.pnl !== '' && !isNaN(Number(t.pnl)), fp = hasP ? signFor(t.pnl, t.result) : t.pnl;
    if (fr !== rr || (hasP && fp !== Number(t.pnl))) put('trades', id, { ...t, rr: fr, pnl: fp });
  });
}
/* Première pesée : 62 kg le 15 octobre 2026, ajoutée une seule fois. */
function addPoids62() {
  if ((cfg().done || []).includes('poids-62')) return;
  if (!S.body['2026-10-15']) put('body', '2026-10-15', { kg: 62 });
  setCfg((c) => { c.done = (c.done || []).concat('poids-62'); });
}
/* Tous les trades déjà saisis sont des prises de liquidité (setup unique), une seule fois. */
function tagLiquidite() {
  if ((cfg().done || []).includes('setup-liquidite') || !(cfg().setups || []).some((x) => x.id === 'liquidite')) return;
  Object.entries(S.trades).forEach(([id, t]) => { if (!t.setup || OLD_SETUP_IDS.includes(t.setup)) put('trades', id, { ...t, setup: 'liquidite' }); });
  setCfg((c) => { c.done = (c.done || []).concat('setup-liquidite'); });
}
function subscribe() {
  if (subscribe.on === user.id) return; subscribe.on = user.id;
  const apply = (p) => {
    if (p.eventType === 'DELETE') {
      const o = p.old || {};
      if (o.user_id && o.user_id !== user.id) return;
      if (S[o.coll] && S[o.coll][o.id] !== undefined) { const n = { ...S[o.coll] }; delete n[o.id]; S[o.coll] = n; }
    } else {
      const r = p.new; if (!r || !S[r.coll]) return;
      if (queue[r.coll + '/' + r.id] && queue[r.coll + '/' + r.id].busy) return; // notre propre écriture en cours
      S[r.coll] = { ...S[r.coll], [r.id]: r.data };
    }
    saveCache(); scheduleRender();
  };
  sb.channel('docs-' + user.id)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'docs', filter: 'user_id=eq.' + user.id }, apply)
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'docs', filter: 'user_id=eq.' + user.id }, apply)
    .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'docs' }, apply)
    .subscribe();
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && user && sessionLoaded && Date.now() - lastLoad > 30e3) { loadAll(); loadEdt(); loadGcal(); } });
}
function setSync(m) {
  if (m) mode = m;
  const el = $('#sync');
  el.className = 'sync ' + (mode === 'sync' ? 'ok' : mode === 'local' || mode === 'offline' ? 'local' : '');
  el.textContent = { sync: 'Synchronisé', local: 'Sur cet appareil', offline: 'Hors connexion', loading: 'Chargement…' }[mode] || '';
}

/* ---- Connexion ---- */
function showLogin(err) {
  mode = 'loading'; setSync(); $('#sync').textContent = '';
  $('#nav').hidden = true;
  $('#view').innerHTML = `<div class="login"><div><p class="eyebrow">Mon Organisation</p><h1>Connexion</h1><p class="muted">Connecte-toi pour retrouver tes données sur ton téléphone et ton ordinateur.</p></div>
    <form class="panel" id="login-form"><label>E-mail<input id="lg-email" type="email" autocomplete="username" required></label>
      <label>Mot de passe<input id="lg-pass" type="password" autocomplete="current-password" minlength="6" required></label>
      <p class="err" id="lg-err">${esc(err || '')}</p>
      <button class="btn primary block" type="submit">Se connecter</button></form></div>`;
}
async function doAuth() {
  const email = $('#lg-email').value.trim(), password = $('#lg-pass').value;
  if (!email || password.length < 6) { $('#lg-err').textContent = 'Indique ton e-mail et un mot de passe de 6 caractères minimum.'; return; }
  $('#lg-err').textContent = 'Connexion…';
  const { data, error } = await sb.auth.signInWithPassword({ email, password });
  if (error) {
    const m = /invalid login/i.test(error.message) ? 'E-mail ou mot de passe incorrect.' : /not confirmed/i.test(error.message) ? 'Confirme d’abord ton e-mail (lien reçu par mail).' : /signups not allowed/i.test(error.message) ? 'La création de comptes est désactivée.' : error.message;
    $('#lg-err').textContent = m; return;
  }
  if (!data.session) { $('#lg-err').textContent = 'Compte créé : clique sur le lien reçu par e-mail, puis connecte-toi.'; return; }
  $('#nav').hidden = false;
  await startSession(data.session.user);
}

/* =========================================================
   Emploi du temps (UPPlanning / ADE)
   ========================================================= */
function icsDate(v) {
  const m = v.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?/);
  if (!m) return null;
  const [, y, mo, d, h = '0', mi = '0', s = '0', z] = m;
  return z ? Date.UTC(+y, mo - 1, +d, +h, +mi, +s) : new Date(+y, mo - 1, +d, +h, +mi, +s).getTime();
}
function parseICS(text) {
  const lines = text.replace(/\r?\n[ \t]/g, '').split(/\r?\n/);
  const out = []; let cur = null;
  for (const l of lines) {
    if (l === 'BEGIN:VEVENT') cur = {};
    else if (l === 'END:VEVENT') { if (cur && cur.start && cur.end) out.push(cur); cur = null; }
    else if (cur) {
      const i = l.indexOf(':'); if (i < 0) continue;
      const key = l.slice(0, i).split(';')[0], val = l.slice(i + 1).replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1');
      if (key === 'DTSTART') cur.start = icsDate(val); else if (key === 'DTEND') cur.end = icsDate(val);
      else if (key === 'SUMMARY') cur.title = val.trim(); else if (key === 'LOCATION') cur.loc = val.trim(); else if (key === 'DESCRIPTION') cur.desc = val;
    }
  }
  return out;
}
const cleanDesc = (s = '') => s.split('\n').map((x) => x.trim()).filter((x) => x && !/^\((export|updated)/i.test(x)).join(' · ');
function icsToWeeks(text, stamp) {
  const evs = parseICS(text), byWeek = {};
  evs.forEach((e) => { const k = iso(mondayOf(new Date(e.start))); (byWeek[k] = byWeek[k] || []).push({ start: e.start, end: e.end, title: e.title || 'Cours', loc: e.loc || '', desc: cleanDesc(e.desc) }); });
  const keys = Object.keys(byWeek).sort(), out = {};
  if (!keys.length) return out;
  const last = parseIso(keys[keys.length - 1]);
  for (let d = parseIso(keys[0]); d <= last; d = addDays(d, 7)) { const k = iso(d); out[k] = { events: (byWeek[k] || []).sort((a, b) => a.start - b.start), importedAt: stamp }; }
  return out;
}
async function loadEdt() {
  if (!sb) return;
  // Range la dernière réponse d'UPPlanning reçue par Supabase (sécurité si la tâche planifiée a raté)
  const st = await sb.rpc('edt_store');
  edtError = st.error ? st.error.message : '';
  // On ne retélécharge l'emploi du temps que s'il a changé depuis la dernière fois.
  const head = await sb.from('edt_raw').select('fetched_at').eq('id', 1).maybeSingle();
  if (head.error || !head.data) return;
  if (Date.parse(head.data.fetched_at) === edtFetchedAt && Object.keys(edtAuto).length) { autoTasks(); return; }
  const { data, error } = await sb.from('edt_raw').select('body,fetched_at').eq('id', 1).maybeSingle();
  if (error || !data) return;
  edtFetchedAt = Date.parse(data.fetched_at);
  // UPPlanning n'envoie que les semaines à venir : on garde les deux derniers mois déjà passés.
  const prev = edtAuto, fresh = icsToWeeks(data.body, edtFetchedAt), first = Object.keys(fresh).sort()[0] || '9999', old = iso(addDays(new Date(), -63));
  Object.keys(prev).forEach((k) => { if (!fresh[k] && k < first && k >= old) fresh[k] = prev[k]; });
  edtAuto = fresh;
  lsSet('edt-cache', JSON.stringify({ at: edtFetchedAt, weeks: edtAuto }));
  scheduleRender(); autoTasks();
}
async function refreshEdt() {
  if (!sb) { toast('La mise à jour automatique nécessite la synchronisation.'); return; }
  toast('Mise à jour de l’emploi du temps…');
  const a = await sb.rpc('edt_fetch');
  if (a.error) { toast('Mise à jour impossible : ' + a.error.message); return; }
  setTimeout(async () => { await sb.rpc('edt_store'); await loadEdt(); toast('Emploi du temps à jour.'); }, 8000);
}
function importICS(text) {
  const weeks = icsToWeeks(text, Date.now()), keys = Object.keys(weeks);
  if (!keys.length) { toast('Aucun cours trouvé dans ce fichier.'); return; }
  keys.forEach((k) => put('edt', k, weeks[k]));
  toast(`${sum(keys.map((k) => weeks[k].events.length))} cours importés sur ${keys.length} semaines.`);
  autoTasks();
}
const edtDoc = (k) => edtAuto[k] || S.edt[k] || null;
function edtHidden(e) {
  const kws = (cfg().edtHide || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
  const txt = (e.title + ' ' + (e.desc || '')).toLowerCase();
  return kws.some((k) => txt.includes(k));
}
function edtWeek(monday) { const d = edtDoc(iso(monday)); return d ? (d.events || []).filter((e) => !edtHidden(e)) : null; }
function edtOn(date) { const d = iso(date); return (edtWeek(mondayOf(date)) || []).filter((e) => iso(new Date(e.start)) === d); }
function edtMinutes(monday, untilNow) {
  const now = Date.now();
  return sum((edtWeek(monday) || []).filter((e) => !untilNow || e.end <= now).map((e) => (e.end - e.start) / 60000));
}
function edtInfo() {
  const keys = [...new Set([...Object.keys(S.edt), ...Object.keys(edtAuto)])].sort();
  if (!keys.length) return null;
  return { from: keys[0], to: keys[keys.length - 1], last: edtFetchedAt || Math.max(...keys.map((k) => (edtDoc(k).importedAt || 0))), count: sum(keys.map((k) => (edtDoc(k).events || []).length)), auto: !!edtFetchedAt };
}
function allEvents() { return [...new Set([...Object.keys(S.edt), ...Object.keys(edtAuto)])].flatMap((k) => (edtDoc(k).events || [])).filter((e) => !edtHidden(e)); }
const isExam = (e) => /^devoir/i.test(e.title);
const examSubject = (e) => e.title.replace(/^devoir\s*/i, '').split(' - ')[0].trim();
function upcomingExams(days) {
  const now = Date.now(), lim = now + days * 864e5;
  return allEvents().filter((e) => isExam(e) && e.end > now && e.start < lim).sort((a, b) => a.start - b.start);
}
/* =========================================================
   Google Agenda / Notion Calendar
   - sens agenda → appli uniquement (l'utilisateur ne veut pas ses cours dans Google/Notion) : « adresse secrète au format iCal » de Google, relue chaque heure par Supabase (table cal_links)
   ========================================================= */
let gcal = { token: '', url: '', at: null, err: '', events: [], loaded: false };
function parseGcal(text) {
  const lines = text.replace(/\r?\n[ \t]/g, '').split(/\r?\n/), evs = []; let cur = null;
  const un = (v) => v.replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1').trim();
  for (const l of lines) {
    if (l === 'BEGIN:VEVENT') cur = { ex: [] };
    else if (l === 'END:VEVENT') { if (cur && cur.start != null) evs.push(cur); cur = null; }
    else if (cur) {
      const i = l.indexOf(':'); if (i < 0) continue;
      const head = l.slice(0, i), key = head.split(';')[0], val = l.slice(i + 1);
      if (key === 'DTSTART') { cur.start = icsDate(val); cur.allDay = /VALUE=DATE(?!-)/.test(head) || /^\d{8}$/.test(val); }
      else if (key === 'DTEND') cur.end = icsDate(val);
      else if (key === 'SUMMARY') cur.title = un(val);
      else if (key === 'LOCATION') cur.loc = un(val);
      else if (key === 'RRULE') cur.rrule = val;
      else if (key === 'EXDATE') val.split(',').forEach((v) => cur.ex.push(icsDate(v)));
      else if (key === 'UID') cur.uid = val;
      else if (key === 'RECURRENCE-ID') cur.rid = icsDate(val);
      else if (key === 'STATUS') cur.status = val;
    }
  }
  const from = Date.now() - 35 * 864e5, to = Date.now() + 200 * 864e5, out = [];
  const moved = new Set(evs.filter((e) => e.rid != null).map((e) => e.uid + '|' + e.rid));
  const DOW = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
  evs.forEach((e) => {
    if (e.status === 'CANCELLED') return;
    const dur = (e.end != null ? e.end : e.start + (e.allDay ? 864e5 : 3600e3)) - e.start;
    const add = (t) => { if (t + dur > from && t < to && !e.ex.includes(t) && !(e.rid == null && moved.has(e.uid + '|' + t))) out.push({ start: t, end: t + dur, title: e.title || '', loc: e.loc || '', allDay: e.allDay }); };
    if (!e.rrule || e.rid != null) { add(e.start); return; }
    const r = Object.fromEntries(e.rrule.split(';').map((x) => x.split('=')));
    const iv = +r.INTERVAL || 1, count = +r.COUNT || Infinity, until = r.UNTIL ? icsDate(r.UNTIL) : Infinity, s0 = new Date(e.start);
    let n = 0;
    const take = (d) => { const t = d.getTime(); if (t < e.start) return true; if (t > until || n >= count || t > to) return false; n++; add(t); return true; };
    if (r.FREQ === 'WEEKLY' && r.BYDAY) {
      const days = r.BYDAY.split(',').map((x) => DOW.indexOf(x.slice(-2))).filter((x) => x >= 0).sort();
      const w0 = addDays(s0, -s0.getDay());
      for (let k = 0; k < 1500; k++) {
        let go = true;
        for (const dw of days) { const d = addDays(w0, k * 7 * iv + dw); if (!take(d)) { go = false; break; } }
        if (!go) break;
      }
    } else {
      for (let k = 0; k < 3000; k++) {
        const d = new Date(s0);
        if (r.FREQ === 'DAILY') d.setDate(d.getDate() + k * iv);
        else if (r.FREQ === 'WEEKLY') d.setDate(d.getDate() + k * 7 * iv);
        else if (r.FREQ === 'MONTHLY') d.setMonth(d.getMonth() + k * iv);
        else if (r.FREQ === 'YEARLY') d.setFullYear(d.getFullYear() + k * iv);
        else { add(e.start); break; }
        if (!take(d)) break;
      }
    }
  });
  return out.sort((a, b) => a.start - b.start);
}
async function loadGcal() {
  if (!sb || !user) return;
  try {
    await sb.rpc('gcal_store');
    const { data } = await sb.from('cal_links').select('token,gcal_url,gcal_body,gcal_at,gcal_err').maybeSingle();
    if (!data) { const t = await sb.rpc('cal_link'); gcal.token = t.data || ''; gcal.loaded = true; scheduleRender(); return; }
    gcal = { token: data.token, url: data.gcal_url || '', at: data.gcal_at ? Date.parse(data.gcal_at) : null, err: data.gcal_err || '', events: data.gcal_body && data.gcal_url ? parseGcal(data.gcal_body) : [], loaded: true };
    scheduleRender();
  } catch (e) { console.warn('Google Agenda :', e); }
}
function gcalOn(date) {
  if (!gcal.events.length) return [];
  const d0 = +new Date(iso(date) + 'T00:00'), d1 = +new Date(iso(addDays(date, 1)) + 'T00:00');
  return gcal.events.filter((g) => g.start < d1 && g.end > d0);
}
function gcalAllDayLine(date) {
  const l = gcalOn(date).filter((g) => g.allDay); if (!l.length) return '';
  return `<div class="gcal-line"><span class="chip gcal">Google Agenda</span>${l.map((g) => `<span>${esc(g.title || 'Événement')}</span>`).join('<span class="muted">·</span>')}</div>`;
}
function agendaPanel() {
  if (!sb) return '<section class="panel" id="agenda-settings"><h2>Google Agenda dans l’appli</h2><p class="muted small">Nécessite la synchronisation.</p></section>';
  return `<section class="panel" id="agenda-settings"><h2>Google Agenda dans l’appli</h2>
    <p class="small muted">Affiche tes rendez-vous Google Agenda dans Jour et Semaine, à côté de tes cours. Rien n’est envoyé vers Google ni vers Notion.</p>
    ${gcal.url ? (gcal.err ? `<div class="warn-box">Lecture de Google Agenda en échec : ${esc(gcal.err)}</div>` : gcal.at ? `<div class="ok-box">Google Agenda relié : ${gcal.events.length} événement(s) affichés dans Jour et Semaine. Mis à jour ${ago(gcal.at)}, puis chaque heure.</div>` : '<div class="banner">Lecture de ton Google Agenda en cours… (quelques secondes)</div>')
      : `<ol class="small steps"><li>Ouvre <a href="https://calendar.google.com/calendar/u/0/r/settings" target="_blank" rel="noopener">les paramètres de Google Agenda</a> (sur iPhone : dans Safari, touche « aA » puis « Demander le site pour ordinateur »).</li><li>À gauche, touche ton agenda (ton adresse Gmail), puis « Intégrer l’agenda ».</li><li>Copie l’« Adresse secrète au format iCal » (elle finit par .ics) et colle-la ici.</li></ol>`}
    <div class="qrow" style="margin-top:8px"><input id="gcal-url" type="url" placeholder="https://calendar.google.com/calendar/ical/…/basic.ics" value="${esc(gcal.url)}" aria-label="Adresse secrète iCal"><button class="btn ${gcal.url ? '' : 'primary'}" data-a="gcal-save">${gcal.url ? 'Modifier' : 'Relier'}</button>${gcal.url ? '<button class="btn" data-a="gcal-off">Retirer</button>' : ''}</div>
  </section>`;
}
/* Crée une tâche « Réviser » 2 jours avant chaque devoir de l'emploi du temps (une seule fois). */
function autoTasks() {
  if (!loaded || mode === 'loading') return;
  upcomingExams(60).forEach((e) => {
    const id = 'dv-' + Math.floor(e.start / 60000);
    if (S.tasks[id]) return;
    const due = iso(addDays(new Date(e.start), -2));
    const d2 = due < iso(new Date()) ? iso(new Date()) : due;
    putTask(id, { title: `Réviser : ${examSubject(e)}`, activityId: 'revis', due: d2, remindAt: `${d2}T18:00`, priority: 'haute', done: false, auto: true,
      note: `Devoir le ${fmtD(new Date(e.start), { weekday: 'long', day: 'numeric', month: 'long' })} à ${hm(e.start)}` });
  });
}

/* =========================================================
   Rappels (notifications envoyées par Supabase, voir setup-2.sql)
   ========================================================= */
const fmtWhen = (v) => { const d = new Date(v); if (isNaN(d)) return ''; const days = daysUntil(iso(d)); return (days === 0 ? 'aujourd’hui' : days === 1 ? 'demain' : fmtD(d, { weekday: 'short', day: 'numeric', month: 'short' })) + ' ' + hm(d); };
async function syncReminder(id, t) {
  if (!sb || !user) return;
  const when = t && t.remindAt ? new Date(t.remindAt) : null;
  const active = t && !t.done && !t.hidden && when && !isNaN(when) && when.getTime() > Date.now() - 60000;
  const res = active
    ? await sb.from('reminders').upsert({ user_id: user.id, task_id: id, title: t.title, sent_at: null, remind_at: when.toISOString(),
        body: [t.due ? 'Échéance : ' + fmtD(parseIso(t.due), { weekday: 'long', day: 'numeric', month: 'long' }) : '', t.note || ''].filter(Boolean).join(' · ') })
    : await sb.from('reminders').delete().match({ user_id: user.id, task_id: id });
  if (res.error) toast('Rappel non enregistré : ' + res.error.message);
}
function putTask(id, t) { put('tasks', id, t); syncReminder(id, t); }
const b64u = (s) => { const p = '='.repeat((4 - (s.length % 4)) % 4), b = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(b, (c) => c.charCodeAt(0)); };
const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent);
async function enablePush() {
  if (!sb || !user) { toast('Connecte-toi d’abord.'); return; }
  if (!('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window)) {
    toast(isIOS() && !isStandalone() ? 'Sur iPhone, ouvre l’appli depuis son icône de l’écran d’accueil pour activer les notifications.' : 'Ce navigateur ne gère pas les notifications.');
    return;
  }
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') { toast('Notifications refusées : autorise-les dans les réglages de l’appareil.'); render(); return; }
  try {
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64u(APP.vapidPublicKey) });
    const j = sub.toJSON();
    const { error } = await sb.from('push_subs').upsert({ endpoint: j.endpoint, user_id: user.id, p256dh: j.keys.p256dh, auth: j.keys.auth, ua: navigator.userAgent.slice(0, 200) });
    if (error) throw error;
    lsSet('push', '1'); toast('Notifications activées sur cet appareil.');
  } catch (e) { toast('Activation impossible : ' + (e.message || e)); }
  render();
}
async function testPush() {
  const { error } = await sb.from('reminders').upsert({ user_id: user.id, task_id: 'test-' + Date.now(), title: 'Test de notification', body: 'Si tu lis ceci, tes rappels fonctionnent.', remind_at: new Date().toISOString(), sent_at: null });
  toast(error ? 'Test impossible : ' + error.message : 'Notification de test envoyée : elle arrive dans la minute.');
}

/* =========================================================
   Données dérivées
   ========================================================= */
const act = (id) => cfg().activities.find((a) => a.id === id) || { id, name: 'Activité supprimée', color: '#888', target: 0 };
const actOptions = (sel) => cfg().activities.map((a) => `<option value="${a.id}" ${a.id === sel ? 'selected' : ''}>${esc(a.name)}</option>`).join('');
const blockMin = (b) => Math.max(0, toMin(b.end) - toMin(b.start));
const tasksList = () => Object.entries(S.tasks).map(([id, t]) => ({ id, ...t })).filter((t) => !t.hidden);

function weekDoc(mIso) { return S.weeks[mIso] || { sessions: [] }; }
function addSession(s) {
  const m = iso(mondayOf(parseIso(s.date)));
  const d = clone(weekDoc(m)); d.sessions = d.sessions || [];
  d.sessions.push({ id: uid(), ...s });
  put('weeks', m, d);
}
function removeSession(mIso, pred) { const d = clone(weekDoc(mIso)); d.sessions = (d.sessions || []).filter((s) => !pred(s)); put('weeks', mIso, d); }
function blockSession(blockId, date) { const m = iso(mondayOf(parseIso(date))); return (weekDoc(m).sessions || []).find((s) => s.blockId === blockId && s.date === date); }
function weekMinutes(monday) { const out = {}; (weekDoc(iso(monday)).sessions || []).forEach((s) => { out[s.activityId] = (out[s.activityId] || 0) + s.minutes; }); return out; }
function plannedMinutes(key = 'blocks') { const out = {}; (cfg()[key] || []).forEach((b) => { out[b.activityId] = (out[b.activityId] || 0) + blockMin(b); }); return out; }
function agenda(date) {
  const di = dayIndex(date);
  const evs = edtOn(date).map((e) => ({ kind: 'edt', start: hm(e.start), end: hm(e.end), e }));
  const bl = planBlocks(date).filter((b) => b.day === di).map((b) => ({ kind: 'block', start: b.start, end: b.end, b }));
  const d0 = +new Date(iso(date) + 'T00:00'), d1 = +new Date(iso(addDays(date, 1)) + 'T00:00');
  const gc = gcalOn(date).filter((g) => !g.allDay).map((g) => ({ kind: 'gcal', start: hm(Math.max(g.start, d0)), end: g.end >= d1 ? '23:59' : hm(g.end), g }));
  return [...evs, ...gc, ...bl].sort((a, b) => toMin(a.start) - toMin(b.start) || (a.kind === 'edt' ? -1 : 1));
}
const clashWith = (b, date) => edtOn(date).find((e) => toMin(b.start) < toMin(hm(e.end)) && toMin(hm(e.start)) < toMin(b.end));

/* ---- Trades ---- */
const tradesSorted = () => Object.entries(S.trades).map(([id, t]) => ({ id, ...t })).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
const tradesOn = (date, exceptId) => tradesSorted().filter((t) => t.date === date && t.id !== exceptId && t.source !== 'backtest');
function tstats(list) {
  const n = list.length;
  const wins = list.filter((t) => t.result === 'Gain'), losses = list.filter((t) => t.result === 'Perte'), be = list.filter((t) => t.result === 'BE');
  const rs = list.map((t) => Number(t.rr) || 0), total = sum(rs);
  const posR = sum(rs.filter((r) => r > 0)), negR = -sum(rs.filter((r) => r < 0));
  let cum = 0, peak = 0, dd = 0, ws = 0, ls = 0, bestW = 0, worstL = 0;
  list.forEach((t) => {
    cum += Number(t.rr) || 0; peak = Math.max(peak, cum); dd = Math.max(dd, peak - cum);
    if (t.result === 'Gain') { ws++; ls = 0; } else if (t.result === 'Perte') { ls++; ws = 0; }
    bestW = Math.max(bestW, ws); worstL = Math.max(worstL, ls);
  });
  const wp = list.filter((t) => typeof t.planScore === 'number');
  return {
    n, wins: wins.length, losses: losses.length, be: be.length,
    winrate: wins.length + losses.length ? wins.length / (wins.length + losses.length) : null,
    total, exp: n ? total / n : null, pf: negR ? posR / negR : posR ? Infinity : null,
    avgWin: wins.length ? sum(wins.map((t) => t.rr)) / wins.length : null,
    avgLoss: losses.length ? sum(losses.map((t) => t.rr)) / losses.length : null,
    dd, bestW, worstL,
    plan: wp.length ? sum(wp.map((t) => t.planScore)) / wp.length : null,
    planFull: wp.length ? wp.filter((t) => t.planScore === 1).length / wp.length : null,
  };
}
function groupBy(list, keyFn, order) {
  const m = new Map();
  (order || []).forEach((k) => m.set(k, []));
  list.forEach((t) => { const k = keyFn(t); if (k == null || k === '') return; if (!m.has(k)) m.set(k, []); m.get(k).push(t); });
  return [...m].filter(([, l]) => l.length);
}

/* ---- Muscu ---- */
const exDef = (id) => cfg().exercises.find((x) => x.id === id) || null;
const exName = (id) => { const e = exDef(id); return e ? e.name : 'Exercice supprimé'; };
const workoutsSorted = () => Object.entries(S.workouts).map(([id, w]) => ({ id, ...w })).sort((a, b) => b.date.localeCompare(a.date) || (b.startedAt || 0) - (a.startedAt || 0));
const e1rm = (s) => (s.kg > 0 ? s.kg * (1 + s.reps / 30) : 0);
function bestSet(sets) {
  if (!sets || !sets.length) return null;
  const weighted = sets.some((s) => s.kg > 0);
  return [...sets].sort((a, b) => (weighted ? e1rm(b) - e1rm(a) : b.reps - a.reps))[0];
}
function lastPerf(exId, exceptId) {
  for (const w of workoutsSorted()) {
    if (w.id === exceptId) continue;
    const ex = (w.exercises || []).find((e) => e.exId === exId && e.sets && e.sets.length);
    if (ex) return { date: w.date, sets: ex.sets };
  }
  return null;
}
function initSets(exId) {
  const lp = lastPerf(exId);
  if (lp) return lp.sets.map((s) => ({ reps: s.reps, kg: s.kg, done: false }));
  const e = exDef(exId) || {};
  return Array.from({ length: e.sets || 3 }, () => ({ reps: e.sets ? e.repMax || '' : '', kg: '', done: false }));
}
function fmtSets(sets) {
  if (!sets || !sets.length) return '–';
  const weighted = sets.some((s) => s.kg > 0);
  if (!weighted) return sets.map((s) => s.reps).join(' / ') + ' reps';
  const sameKg = sets.every((s) => s.kg === sets[0].kg), sameReps = sets.every((s) => s.reps === sets[0].reps);
  if (sameKg && sameReps) return `${sets.length} × ${sets[0].reps} à ${fmtKg(sets[0].kg)} kg`;
  if (sameKg) return `${sets.map((s) => s.reps).join(' / ')} à ${fmtKg(sets[0].kg)} kg`;
  return sets.map((s) => `${s.reps}×${fmtKg(s.kg)}`).join(' · ') + ' kg';
}
/* Surcharge progressive : on monte la charge quand toutes les séries lourdes atteignent le haut de la fourchette. */
function suggestion(exId, lp) {
  const e = exDef(exId); if (!e || !lp) return '';
  const min = e.repMin || 8, max = e.repMax || 12, step = e.step || 2.5;
  const top = Math.max(...lp.sets.map((s) => s.kg || 0));
  if (!top) return lp.sets.every((s) => s.reps >= max) ? `Objectif atteint : ajoute du lest ou une série.` : `Vise ${max} reps sur chaque série.`;
  const heavy = lp.sets.filter((s) => s.kg === top);
  if (heavy.every((s) => s.reps >= max)) return `Monte à ${fmtKg(top + step)} kg : tu as fait ${max} reps partout.`;
  if (heavy.some((s) => s.reps < min)) return `Garde ${fmtKg(top)} kg et reviens dans ta fourchette (${min}–${max}).`;
  return `Garde ${fmtKg(top)} kg et vise ${max} reps sur toutes les séries.`;
}
function setsByMuscle(monday) {
  const from = iso(monday), to = iso(addDays(monday, 6)), out = {};
  workoutsSorted().filter((w) => w.date >= from && w.date <= to).forEach((w) => (w.exercises || []).forEach((e) => {
    const g = (exDef(e.exId) || {}).group || 'Autres'; out[g] = (out[g] || 0) + e.sets.length;
  }));
  return out;
}

/* ---- Notes ---- */
const notesOf = (sid) => Object.entries(S.notes).map(([id, n]) => ({ id, ...n })).filter((n) => n.subjectId === sid).sort((a, b) => (a.date || '').localeCompare(b.date || ''));
function subjAvg(sid) {
  const ns = notesOf(sid).filter((n) => n.outOf > 0 && n.coef > 0);
  const w = sum(ns.map((n) => n.coef));
  return w ? sum(ns.map((n) => (n.value / n.outOf) * 20 * n.coef)) / w : null;
}
function ueAvg(ueId) {
  const rows = cfg().subjects.map((s) => ({ c: Number((s.coefs || {})[ueId]) || 0, a: subjAvg(s.id) })).filter((r) => r.c > 0 && r.a != null);
  const w = sum(rows.map((r) => r.c));
  return w ? sum(rows.map((r) => r.a * r.c)) / w : null;
}
const noteCls = (v) => (v == null ? '' : v >= 10 ? 'pos-t' : 'neg-t');

/* =========================================================
   Rendu
   ========================================================= */
let tab = lsGet('tab') && lsGet('tab') !== 'ping' ? lsGet('tab') : 'jour';
const sub = { trading: ['dash', 'news', 'journal', 'trades', 'stats', 'coach', 'playbook', 'calc'].includes(lsGet('sub-trading')) ? lsGet('sub-trading') : 'dash', muscu: 'seance', etudes: 'taches', plus: new Date().getDay() === 0 ? 'revue' : 'bilan' };
let weekOffset = 0, period = 'all', fTrend = '', fOrder = '', fSource = '', fAsset = '', fAccount = '', progEx = null, showDone = false, reviewOffset = new Date().getDay() === 0 ? 0 : -1;
let pendingRender = false, renderQueued = false, localDraft = null, rest = null;
const charts = {};

function isEditing() { const a = document.activeElement; return a && a.matches('input,textarea,select') && $('#view').contains(a); }
function scheduleRender() {
  if (renderQueued || !loaded) return;
  renderQueued = true;
  setTimeout(() => { renderQueued = false; if (isEditing()) { pendingRender = true; return; } render(); }, 16);
}
let lastHtml = '', lastFirst = null;
function render() {
  if (!loaded) return;
  pendingRender = false;
  $('#nav').hidden = false;
  $$('#nav button').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
  $('#top-sub').textContent = cap(fmtD(new Date(), { weekday: 'long', day: 'numeric', month: 'long' }));
  const views = { jour: vJour, semaine: vSemaine, trading: vTrading, muscu: vMuscu, etudes: vEtudes, plus: vPlus };
  for (const k in charts) delete charts[k];
  const html = (views[tab] || vJour)(), v = $('#view');
  // Rien n'a changé : on garde la page telle quelle (pas de saut, champs et défilement conservés).
  if (html !== lastHtml || !v.firstElementChild || v.firstElementChild !== lastFirst) {
    v.innerHTML = html; lastHtml = html; lastFirst = v.firstElementChild;
    $$('#view .subnav').forEach((box) => { const on = $('.on', box); if (on) box.scrollLeft = on.offsetLeft - (box.clientWidth - on.offsetWidth) / 2; });
    bindCharts();
  }
  tick(); renderRest(); $('#nav').style.setProperty('--i', Object.keys(views).indexOf(tab));
  if (tab === 'jour' || tab === 'trading') setTimeout(() => loadNews(false), 0);
}
const seg2 = (key, cur, opts) => `<div class="tabs2" role="tablist">${opts.map(([v, l]) => `<button class="${cur === v ? 'on' : ''}" data-a="sub" data-k="${key}" data-v="${v}">${l}</button>`).join('')}</div>`;
const hero = (eyebrow, title, right = '') => `<section class="hero"><div class="hero-t"><p class="eyebrow">${eyebrow}</p><h1>${title}</h1></div>${right}</section>`;
const subnav = (key, cur, opts) => `<div class="subnav">${seg2(key, cur, opts)}</div>`;
function animateView() { const v = $('#view'); v.classList.remove('enter'); void v.offsetWidth; v.classList.add('enter'); clearTimeout(animateView.t); animateView.t = setTimeout(() => v.classList.remove('enter'), 1500); }

function goalBars(monday, withPlanned) {
  const done = weekMinutes(monday), planned = plannedMinutes(planKey(addDays(monday, 2)));
  const list = cfg().activities.filter((a) => a.target > 0);
  if (!list.length) return '<p class="empty">Aucun objectif défini (Plus → Réglages).</p>';
  return list.map((a) => {
    const goal = a.target * 60, d = done[a.id] || 0, p = planned[a.id] || 0;
    return `<div class="goal"><div class="goal-h"><span class="row"><span class="dot" style="background:${a.color}"></span>${esc(a.name)}</span><span class="mono small">${fmtH(d)} / ${num(a.target, 1)}h</span></div>
      <div class="track">${withPlanned ? `<span class="pl" style="width:${Math.min(100, (p / goal) * 100)}%;background:${a.color}"></span>` : ''}<span style="width:${Math.min(100, (d / goal) * 100)}%;background:${a.color}"></span></div></div>`;
  }).join('');
}
function tplForBlock(b) { const t = (b.title || '').toLowerCase(); return cfg().templates.find((x) => t.includes(x.name.toLowerCase())) || null; }
function agRow(i, date) {
  if (i.kind === 'gcal') {
    return `<div class="ag"><span class="tm">${i.start}<br>${i.end}</span><span class="rail" style="background:var(--gcal)"></span>
      <div class="grow"><div class="t">${esc(i.g.title || 'Événement')}</div>${i.g.loc ? `<div class="s">${esc(i.g.loc)}</div>` : ''}</div><span class="chip gcal">Google</span></div>`;
  }
  if (i.kind === 'edt') {
    return `<div class="ag"><span class="tm">${i.start}<br>${i.end}</span><span class="rail" style="background:var(--cours)"></span>
      <div class="grow"><div class="t">${esc(i.e.title)}</div><div class="s">${esc([i.e.loc, i.e.desc].filter(Boolean).join(' · '))}</div></div><span class="chip ${isExam(i.e) ? 'neg' : ''}">${isExam(i.e) ? 'Devoir' : 'Cours'}</span></div>`;
  }
  const b = i.b, a = act(b.activityId), d = iso(date), done = !!blockSession(b.id, d), clash = clashWith(b, date);
  const isToday = d === iso(new Date());
  const startBtn = isToday && b.activityId === 'muscu' && !done ? (draft() ? '<button class="btn sm primary" data-a="goto-seance">Reprendre</button>' : `<button class="btn sm primary" data-a="wk-start" data-id="${tplForBlock(b) ? tplForBlock(b).id : ''}" data-choose="${tplForBlock(b) ? '' : '1'}">Démarrer</button>`) : '';
  return `<div class="ag ${done ? 'done' : ''}"><span class="tm">${i.start}<br>${i.end}</span><span class="rail" style="background:${a.color}"></span>
    <div class="grow"><div class="t">${esc(a.name)}</div><div class="s">${esc(b.title)}${clash ? ` <span class="clash">· chevauche « ${esc(clash.title)} »</span>` : ''}</div></div>
    <div class="row" style="flex-wrap:nowrap">${startBtn}<button class="check ${done ? 'on' : ''}" data-a="blk-toggle" data-id="${b.id}" data-date="${d}" aria-label="Marquer comme fait">✓</button></div></div>`;
}
function taskRow(t) {
  const a = t.activityId ? act(t.activityId) : null;
  let due = '';
  if (t.due) {
    const days = daysUntil(t.due);
    const cls = t.done ? '' : days < 0 ? 'neg' : days <= 2 ? 'warn' : '';
    const label = days === 0 ? 'aujourd’hui' : days === 1 ? 'demain' : days === -1 ? 'hier' : fmtD(parseIso(t.due), { day: 'numeric', month: 'short' });
    due = `<span class="chip ${cls}">${label}</span>`;
  }
  return `<div class="item ${t.done ? 'done' : ''}">
    <button class="check ${t.done ? 'on' : ''}" data-a="task-toggle" data-id="${t.id}" aria-label="Terminer">✓</button>
    ${a ? `<span class="dot" style="background:${a.color}" title="${esc(a.name)}"></span>` : ''}
    <span class="t grow task-open" data-a="task-edit" data-id="${t.id}">${t.priority === 'haute' ? '<b class="neg-t">! </b>' : ''}${esc(t.title)}${t.note ? `<div class="small muted">${esc(t.note)}</div>` : ''}${t.remindAt && !t.done && new Date(t.remindAt) > Date.now() ? `<div class="small" style="color:var(--accent)">Rappel ${fmtWhen(t.remindAt)}</div>` : ''}</span>${due}
    <button class="icon-btn" data-a="task-del" data-id="${t.id}" aria-label="Supprimer">✕</button></div>`;
}
function examsList(days) {
  const ex = upcomingExams(days);
  if (!ex.length) return '<p class="empty">Aucun devoir à venir.</p>';
  return ex.map((e) => { const d = daysUntil(iso(new Date(e.start)));
    return `<div class="item"><span class="chip ${d <= 3 ? 'neg' : d <= 7 ? 'warn' : ''} countdown">J-${d}</span><span class="grow"><b>${esc(examSubject(e))}</b><div class="small muted">${cap(fmtD(new Date(e.start), { weekday: 'long', day: 'numeric', month: 'long' }))} · ${hm(e.start)}${e.loc ? ' · ' + esc(e.loc) : ''}</div></span></div>`; }).join('');
}

/* ---------- Jour ---------- */
const itemTitle = (i) => (i.kind === 'edt' ? i.e.title : i.kind === 'gcal' ? i.g.title || 'Événement' : act(i.b.activityId).name);
const itemSub = (i) => (i.kind === 'edt' ? i.e.loc : i.kind === 'gcal' ? i.g.loc : i.b.title) || '';
/* Carte d'accueil : ciel selon l'heure, activité en cours ou suivante, frise de la journée. */
function skyCard(now) {
  const m = now.getHours() * 60 + now.getMinutes(), h = now.getHours(), d = iso(now), items = agenda(now), next = items.find((i) => toMin(i.end) > m);
  const sky = h < 6 || h >= 21 ? 'nuit' : h < 9 ? 'aube' : h < 17 ? 'jour' : 'soir', cur = next && toMin(next.start) <= m;
  const from = Math.min(8 * 60, ...items.map((i) => toMin(i.start))), to = Math.max(22 * 60, ...items.map((i) => toMin(i.end)));
  const x = (v) => (Math.max(0, Math.min(1, (v - from) / (to - from))) * 100).toFixed(2);
  return `<section class="sky ${sky}" id="sky"><div class="sky-top"><span>${h < 5 || h >= 18 ? 'Bonsoir' : h < 13 ? 'Bonjour' : 'Bon après-midi'}</span>${vacOf(now) ? `<span class="sky-chip">${esc(vacOf(now))}</span>` : ''}</div>
    <p class="sky-k">${next ? (cur ? `En ce moment · encore ${fmtH(toMin(next.end) - m)}` : `Dans ${fmtH(toMin(next.start) - m)}`) : 'Aujourd’hui'}</p>
    <h1>${next ? esc(itemTitle(next)) : items.length ? 'Journée terminée' : 'Journée libre'}</h1>
    <p class="sky-s">${next ? `${next.start} – ${next.end}${itemSub(next) ? ' · ' + esc(itemSub(next)) : ''}` : items.length ? 'Plus rien de prévu, profite.' : 'Rien de prévu, profite.'}</p>
    <div class="sky-line" role="img" aria-label="Frise de la journée, il est ${hm(now)}">${items.map((i) => `<span class="${i.kind === 'block' && blockSession(i.b.id, d) ? 'ok' : ''} ${i === next && cur ? 'cur' : ''}" style="left:${x(toMin(i.start))}%;width:${(x(toMin(i.end)) - x(toMin(i.start))).toFixed(2)}%"></span>`).join('')}<i style="left:${x(m)}%"></i></div>
    <div class="sky-h"><span>${pad(Math.floor(from / 60))}h</span><b>${hm(now)}</b><span>${pad(Math.floor(to / 60))}h</span></div></section>`;
}
/* Anneaux d'objectifs : un par activité (4 au plus dans le dessin, toutes dans la liste). */
function rings(monday) {
  const done = weekMinutes(monday), list = cfg().activities.filter((a) => a.target > 0);
  if (!list.length) return '<p class="empty">Aucun objectif défini (Plus → Réglages).</p>';
  const f = (a) => Math.min(1, (done[a.id] || 0) / (a.target * 60));
  return `<div class="rings"><svg viewBox="0 0 140 140" aria-hidden="true">${list.slice(0, 4).map((a, i) => { const c = `cx="70" cy="70" r="${62 - i * 15}" fill="none" stroke="${a.color}" stroke-width="12"`;
    return `<circle ${c} opacity=".2"/>${f(a) ? `<circle class="ring" ${c} stroke-linecap="round" pathLength="100" stroke-dasharray="${(f(a) * 100).toFixed(1)} 100" transform="rotate(-90 70 70)"/>` : ''}`; }).join('')}</svg>
    <div class="ring-l">${list.map((a) => `<div><span class="row"><span class="dot" style="background:${a.color}"></span>${esc(a.name)}</span><b class="mono">${fmtH(done[a.id] || 0)}<span class="muted"> / ${num(a.target, 1)}h</span></b></div>`).join('')}</div></div>`;
}
function vJour() {
  const now = new Date(), today = iso(now), nowMin = now.getHours() * 60 + now.getMinutes();
  const items = agenda(now);
  const doneMin = sum(items.filter((i) => i.kind === 'block' && blockSession(i.b.id, today)).map((i) => blockMin(i.b)));
  const tr = tradesOn(today), rDay = sum(tr.map((t) => t.rr)), R = cfg().rules, limitHit = tr.length >= R.maxTrades || rDay <= -R.maxLossR;
  const soon = iso(addDays(now, 3));
  const tasks = tasksList().filter((t) => !t.done && t.due && t.due <= soon).sort((a, b) => a.due.localeCompare(b.due));
  const manual = (weekDoc(iso(mondayOf(now))).sessions || []).filter((s) => s.date === today && !s.blockId);
  const sunday = now.getDay() === 0, reviewed = !!S.reviews[iso(mondayOf(now))], dr = draft();
  return `${skyCard(now)}
    ${gcalAllDayLine(now)}
    ${edtInfo() ? '' : '<div class="banner">Ton emploi du temps n’est pas relié.<button class="btn sm primary" data-a="goto-edt">Connecter</button></div>'}
    ${sunday && !reviewed ? '<div class="banner"><b>C’est dimanche :</b> prends 10 minutes pour faire ta revue de la semaine.<button class="btn sm primary" data-a="goto-review">Faire ma revue</button></div>' : ''}
    ${dr ? `<div class="banner"><span class="grow">Séance <b>${esc(dr.name)}</b> ${draftOld(dr) ? 'commencée le ' + fmtD(new Date(dr.startedAt), { day: 'numeric', month: 'long' }) : 'en cours'}</span><button class="btn sm primary" data-a="goto-seance">Reprendre</button></div>` : ''}
  <div class="grid">
    <section class="panel"><div class="panel-h"><h2>Programme du jour</h2>${doneMin ? `<span class="chip pos">${fmtH(doneMin)} faites</span>` : ''}</div>
      ${items.length ? items.map((i) => agRow(i, now).replace('class="ag', `class="ag ${toMin(i.end) <= nowMin ? 'past' : toMin(i.start) <= nowMin ? 'now' : ''}`)).join('') : '<p class="empty">Rien de prévu aujourd’hui.</p>'}</section>
    <section class="panel"><h2>Ma semaine</h2>${rings(mondayOf(now))}</section>
    <section class="panel"><div class="panel-h"><h2>Trading du jour</h2><span class="chip ${limitHit ? 'neg' : 'pos'}">${limitHit ? 'Limite atteinte' : 'Dans les règles'}</span></div>
      <div class="kpis" style="grid-template-columns:repeat(3,1fr)">
        <div class="kpi"><div class="k">Trades</div><div class="v">${tr.length}<span class="small muted"> / ${R.maxTrades}</span></div></div>
        <div class="kpi"><div class="k">Résultat</div><div class="v ${rCls(rDay)}">${fmtR(rDay)}</div></div>
        <div class="kpi"><div class="k">Plan suivi</div><div class="v">${pct(tstats(tr).plan)}</div></div></div>
      ${limitHit ? '<div class="bad-box">Limite du jour atteinte. Ferme la plateforme : la meilleure décision est de ne plus trader.</div>' : `<p class="small muted">Horaires de trading : ${windowsTxt()} · perte max ${R.maxLossR} R / jour</p>`}
      ${(() => { const ev = mktOn(today).filter((x) => x.imp === 'fort' || x.kind === 'info'); return ev.length ? `<div class="warn-box"><b>Annonces aujourd’hui :</b> ${ev.map((x) => `${esc(x.name)}${x.at ? ' à <b>' + hm(x.at) + '</b>' : ''}`).join(' · ')}. Pas de position ouverte 5 minutes avant et après.</div>` : ''; })()}
      <button class="btn primary block" data-a="tf-new">+ Enregistrer un trade</button></section>
    <section class="panel">${vChrono(manual)}</section>
    <section class="panel"><h2 style="margin-bottom:6px">Prochains devoirs</h2>${examsList(21)}</section>
    <section class="panel"><h2 style="margin-bottom:6px">À faire bientôt</h2>
      ${tasks.length ? tasks.map(taskRow).join('') : '<p class="empty">Aucune échéance dans les 3 prochains jours.</p>'}
      <div class="row" style="margin-top:10px"><input id="quick-task" class="grow" style="width:auto" placeholder="Tâche pour aujourd’hui…"><button class="btn" data-a="quick-task">Ajouter</button></div></section>
  </div>`;
}
function vChrono(manual) {
  const t = cfg().timer;
  const label = t ? (t.mode === 'pomo' ? `Pomodoro n° ${(t.cycle || 0) + 1} · concentration` : t.mode === 'pause' ? 'Pause' : 'en cours') : '';
  return `<h2 style="margin-bottom:6px">Chrono</h2>
    ${t ? `<div class="row"><span class="dot" style="background:${act(t.activityId).color}"></span><b>${esc(act(t.activityId).name)}</b><span class="muted small">${label}</span></div>
      <div class="clock run" id="clock">00:00</div>
      <div class="row"><button class="btn primary" data-a="timer-stop">${t.mode === 'pause' ? 'Terminer la pause' : 'Arrêter et enregistrer'}</button><button class="btn" data-a="timer-cancel">Annuler</button></div>`
    : `<div class="clock muted" id="clock">00:00:00</div>
      <div class="row"><select id="timer-act" class="grow" style="width:auto">${actOptions('revis')}</select></div>
      <div class="row" style="margin-top:8px"><button class="btn primary" data-a="timer-start">Démarrer</button><button class="btn" data-a="pomo-start">Pomodoro 25 min</button></div>`}
    <p class="lbl" style="margin-top:14px">Ajouter du temps à la main</p>
    <div class="row"><select id="man-act" class="grow" style="width:auto">${actOptions('revis')}</select>
      <input id="man-min" type="number" min="5" step="5" inputmode="numeric" placeholder="min" style="width:80px"><button class="btn" data-a="man-add">Ajouter</button></div>
    ${(manual || []).map((s) => `<div class="item"><span class="dot" style="background:${act(s.activityId).color}"></span><span class="grow">${esc(act(s.activityId).name)}${s.src === 'pomo' ? ' <span class="muted small">· Pomodoro</span>' : ''}</span><span class="mono small">${fmtH(s.minutes)}</span><button class="icon-btn" data-a="sess-del" data-id="${s.id}" data-date="${s.date}" aria-label="Supprimer">✕</button></div>`).join('')}`;
}

/* ---------- Semaine ---------- */
function vSemaine() {
  const monday = addDays(mondayOf(new Date()), weekOffset * 7), todayIso = iso(new Date()), info = edtInfo();
  const cols = DAYS.map((name, i) => {
    const date = addDays(monday, i), d = iso(date), items = agenda(date);
    return `<div class="day ${d === todayIso ? 'today' : ''}" id="day-${d}"><div class="day-h"><b>${name} ${date.getDate()}</b><span class="small muted mono">${fmtH(sum(items.filter((x) => x.kind !== 'gcal').map((x) => toMin(x.end) - toMin(x.start))))}</span></div>
      ${gcalOn(date).filter((g) => g.allDay).map((g) => `<div class="ev-allday">${esc(g.title || 'Événement')}</div>`).join('')}
      ${items.map((x) => {
        if (x.kind === 'gcal') return `<div class="ev gcal"><div class="tm">${x.start}–${x.end}</div><div class="n">${esc(x.g.title || 'Événement')}</div>${x.g.loc ? `<div class="s">${esc(x.g.loc)}</div>` : ''}</div>`;
        if (x.kind === 'edt') return `<div class="ev cours" ${isExam(x.e) ? 'style="border-left-color:var(--neg)"' : ''}><div class="tm">${x.start}–${x.end}</div><div class="n">${esc(x.e.title)}</div>${x.e.loc ? `<div class="s">${esc(x.e.loc)}</div>` : ''}</div>`;
        const b = x.b, a = act(b.activityId), done = !!blockSession(b.id, d), clash = clashWith(b, date);
        return `<div class="ev blk ${done ? 'is-done' : ''}" style="border-left-color:${a.color}" data-a="blk-edit" data-id="${b.id}">
          <button class="check ${done ? 'on' : ''}" data-a="blk-toggle" data-id="${b.id}" data-date="${d}" aria-label="Fait">✓</button>
          <div class="grow"><div class="tm">${b.start}–${b.end}</div><div class="n">${esc(a.name)}</div>${b.title ? `<div class="s">${esc(b.title)}</div>` : ''}${clash ? '<div class="clash">Chevauche un cours</div>' : ''}</div></div>`;
      }).join('')}
      <button class="add-blk" data-a="blk-new" data-day="${i}" data-key="${planKey(date)}">+ Créneau${vacOf(date) ? ' vacances' : ' perso'}</button></div>`;
  }).join('');
  const strip = DAYS.map((name, i) => {
    const date = addDays(monday, i), d = iso(date), cols = [...new Set(agenda(date).map((x) => (x.kind === 'block' ? act(x.b.activityId).color : x.kind === 'gcal' ? 'var(--gcal)' : 'var(--cours)')))].slice(0, 4);
    return `<button class="${d === todayIso ? 'on' : ''}" data-a="day-jump" data-d="${d}" aria-label="${name} ${date.getDate()}"><span>${name.slice(0, 3)}</span><b>${date.getDate()}</b><i>${cols.map((c) => `<u style="background:${c}"></u>`).join('')}</i></button>`;
  }).join('');
  const vac = vacOf(addDays(monday, 2)) || vacOf(monday), mode = cfg().planMode || 'auto';
  const planned = plannedMinutes(vac ? 'vacBlocks' : 'blocks');
  const tips = cfg().activities.filter((a) => a.target > 0).map((a) => {
    const p = planned[a.id] || 0, gap = a.target * 60 - p;
    return gap > 1 ? `<div class="warn-box"><b>${esc(a.name)}</b> : ${fmtH(p)} planifiées pour ${num(a.target, 1)}h visées, il manque ${fmtH(gap)}.</div>` : `<div class="ok-box"><b>${esc(a.name)}</b> : ${fmtH(p)} planifiées, objectif couvert.</div>`;
  }).join('');
  const sun = addDays(monday, 6), sameM = sun.getMonth() === monday.getMonth();
  return `<div class="week-nav wk-h"><h1 class="grow">${fmtD(monday, sameM ? { day: 'numeric' } : { day: 'numeric', month: 'short' })} – ${fmtD(sun, { day: 'numeric', month: sameM ? 'long' : 'short' })}</h1><button class="icon-round" data-a="wk" data-v="-1" aria-label="Semaine précédente">←</button>${weekOffset ? '<button class="btn sm" data-a="wk" data-v="0">Auj.</button>' : ''}<button class="icon-round" data-a="wk" data-v="1" aria-label="Semaine suivante">→</button></div>
    ${edtDoc(iso(monday)) ? `<p class="small muted">Cours : <b class="mono">${fmtH(edtMinutes(monday))}</b> cette semaine${info ? ` · ${info.auto ? 'mis à jour automatiquement' : 'importé'} le ${fmtD(new Date(info.last), { day: 'numeric', month: 'short' })} à ${hm(info.last)}` : ''}. Tes créneaux perso se répètent chaque semaine.</p>`
      : vac ? '' : `<div class="banner">Pas de cours pour cette semaine.<button class="btn sm" data-a="goto-edt">Emploi du temps</button></div>`}
    <div class="banner ${vac ? '' : 'plan-normal'}"><span><b>${vac ? esc(vac) : 'Semaine de cours'}</b> · planning ${vac ? 'vacances' : 'normal'}${mode === 'auto' ? ' (automatique)' : ' (choisi à la main)'}</span>
      <div class="tabs2">${[['auto', 'Auto'], ['normal', 'Normal'], ['vacances', 'Vacances']].map(([v, l]) => `<button class="${mode === v ? 'on' : ''}" data-a="plan-mode" data-v="${v}">${l}</button>`).join('')}</div></div>
    <div class="strip">${strip}</div>
    <div class="week">${cols}</div>
    ${vac ? '<p class="small muted">Les créneaux affichés sont ceux de ton planning vacances : touche-les pour les modifier. <button class="btn sm" data-a="vac-reset">Remettre le planning vacances par défaut</button></p>' : ''}
    <section class="panel" style="margin-top:16px"><h2>Équilibre de ta semaine ${vac ? 'de vacances' : 'type'}</h2>${tips || '<p class="empty">Aucun objectif défini.</p>'}</section>`;
}

/* ---------- Trading ---------- */
function vTrading() {
  const s = sub.trading, titles = { dash: 'Tableau de bord', news: 'News & annonces', journal: 'Journal quotidien', trades: 'Mes trades', stats: 'Rapports', coach: 'Mon coach', playbook: 'Mon setup', calc: 'Taille de position' };
  return `${hero('Trading · MNQ, MES, MYM', titles[s], '<button class="btn primary" data-a="tf-new">+ Trade</button>')}
    ${subnav('trading', s, [['dash', 'Tableau de bord'], ['news', 'News'], ['journal', 'Journal'], ['trades', 'Trades'], ['stats', 'Rapports'], ['coach', 'Coach'], ['playbook', 'Setup'], ['calc', 'Calculateur']])}
    ${s === 'news' ? '' : mktBanner()}
    ${{ dash: vDash, news: vNews, journal: vCal, trades: vJournal, stats: vStats, coach: vCoach, playbook: vPlaybook, calc: vCalc }[s]()}`;
}
function tradeRow(t) {
  const sc = t.planScore;
  return `<button class="trow" data-a="tf-open" data-id="${t.id}"><span class="mono small muted">${t.time}</span><span class="chip mono">${assetOf(t)}</span><span class="chip">${t.order === 'Long' ? '↑ Long' : t.order === 'Short' ? '↓ Short' : 'Sens ?'}</span>${gradeChip(t)}${(t.photos || []).length ? `<span class="chip" title="Photos">${t.photos.length} photo${t.photos.length > 1 ? 's' : ''}</span>` : ''}${t.source === 'backtest' ? '<span class="chip warn">Backtest</span>' : ''}
    <span class="grow">${t.setup && setupName(t.setup) ? `<b>${esc(setupName(t.setup))}</b> · ` : ''}${esc(TREND_L[t.trend] || '–')}${t.emotion ? `<span class="muted small"> · ${esc(t.emotion)}</span>` : ''}${(t.mistakes || []).length ? `<span class="small neg-t"> · ${t.mistakes.length} erreur${t.mistakes.length > 1 ? 's' : ''}</span>` : ''}</span>
    ${t.needsComment && !t.note ? '<span class="chip warn">à commenter</span>' : ''}${sc == null ? '' : `<span class="chip ${sc === 1 ? 'pos' : sc >= 0.7 ? 'warn' : 'neg'}">plan ${pct(sc)}</span>`}<span class="r ${rCls(t.rr)}">${fmtR(t.rr)}${pnlOf(t) != null ? `<span class="small muted" style="display:block;font-weight:400">${fmtUSD(pnlOf(t))}</span>` : ''}</span></button>`;
}
function vJournal() {
  const list = tradesSorted().reverse();
  if (!list.length) return `<section class="panel"><h2>Aucun trade pour l’instant</h2><p class="muted">Après chaque trade, enregistre-le ici puis réponds aux questions de ton plan.</p><button class="btn primary" data-a="tf-new">Enregistrer mon premier trade</button></section>`;
  return `<section class="panel">${groupBy(list, (t) => t.date).map(([d, l]) => `<div class="day-group"><div class="day-group-h"><span>${cap(fmtD(parseIso(d), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }))}</span>
    <span class="mono ${rCls(sum(l.map((t) => t.rr)))}">${l.length} trade${l.length > 1 ? 's' : ''} · ${fmtR(sum(l.map((t) => t.rr)))}</span></div>${l.map(tradeRow).join('')}</div>`).join('')}</section>`;
}
function periodFilter(list) {
  const now = new Date();
  if (period === '30') { const f = iso(addDays(now, -30)); return list.filter((t) => t.date >= f); }
  if (period === '90') { const f = iso(addDays(now, -90)); return list.filter((t) => t.date >= f); }
  if (period === 'month') { const f = iso(new Date(now.getFullYear(), now.getMonth(), 1)); return list.filter((t) => t.date >= f); }
  return list;
}
function breakdown(title, groups) {
  if (!groups.length) return '';
  const maxAbs = Math.max(...groups.map(([, l]) => Math.abs(sum(l.map((t) => t.rr)))), 0.001);
  return `<section class="panel"><h2 style="margin-bottom:8px">${title}</h2><div class="tbl-wrap"><table>
    <tr><th></th><th class="n">Trades</th><th class="n">Winrate</th><th class="n">Total R</th><th class="n">R / trade</th></tr>
    ${groups.map(([k, l]) => { const st = tstats(l), w = (Math.abs(st.total) / maxAbs) * 50;
      return `<tr><td>${esc(k)}</td><td class="n">${st.n}</td><td class="n">${pct(st.winrate)}</td><td class="n"><span class="${rCls(st.total)}">${fmtR(st.total)}</span><span class="dbar" aria-hidden="true"><span class="${st.total >= 0 ? 'p' : 'q'}" style="width:${w}%"></span></span></td><td class="n ${rCls(st.exp)}">${fmtR(st.exp)}</td></tr>`; }).join('')}
  </table></div></section>`;
}
function insights(list) {
  if (list.length < 5) return '<p class="empty">Il faut au moins 5 trades pour dégager des tendances.</p>';
  const out = [], best = (groups) => groups.filter(([, l]) => l.length >= 3).map(([k, l]) => [k, tstats(l)]).sort((a, b) => b[1].exp - a[1].exp);
  const tr = best(groupBy(list, (t) => TREND_L[t.trend]));
  if (tr.length >= 2) {
    out.push(['pos', 'Force', `Ton meilleur contexte : <b>${esc(tr[0][0])}</b> (${fmtR(tr[0][1].exp)} par trade, ${pct(tr[0][1].winrate)} de réussite).`]);
    const w = tr[tr.length - 1]; if (w[1].exp < 0) out.push(['neg', 'Fuite', `<b>${esc(w[0])}</b> te coûte ${fmtR(w[1].total)} au total (${w[1].n} trades). À réduire ou à éviter.`]);
  }
  const hr = best(groupBy(list, (t) => t.time.slice(0, 2) + 'h'));
  if (hr.length >= 2) out.push(['info', 'Horaire', `Meilleure tranche horaire : <b>${hr[0][0]}</b> (${fmtR(hr[0][1].exp)}/trade), la pire : <b>${hr[hr.length - 1][0]}</b> (${fmtR(hr[hr.length - 1][1].exp)}/trade).`]);
  const dy = best(groupBy(list, (t) => DAYS[dayIndex(parseIso(t.date))]));
  if (dy.length >= 2) out.push(['info', 'Jour', `Meilleur jour : <b>${dy[0][0]}</b> (${fmtR(dy[0][1].exp)}/trade). Moins bon : <b>${dy[dy.length - 1][0]}</b>.`]);
  const ok = list.filter((t) => t.planScore === 1), ko = list.filter((t) => typeof t.planScore === 'number' && t.planScore < 1);
  if (ok.length >= 2 && ko.length >= 2) { const a = tstats(ok), b = tstats(ko); out.push([a.exp >= b.exp ? 'pos' : 'neg', 'Discipline', `Plan suivi à 100 % : <b>${fmtR(a.exp)}</b> par trade. Avec au moins un écart : <b>${fmtR(b.exp)}</b> par trade (${ko.length} trades).`]); }
  const qs = cfg().questions.map((q) => [q, list.filter((t) => t.answers && t.answers[q.id] === false).length]).sort((a, b) => b[1] - a[1]);
  if (qs.length && qs[0][1] > 0) out.push(['neg', 'Règle', `La règle que tu enfreins le plus : « ${esc(qs[0][0].text)} » (${qs[0][1]} fois).`]);
  const ga = list.filter((t) => gradeOf(t) && ['A+', 'A'].includes(gradeOf(t).g)), gb = list.filter((t) => gradeOf(t) && ['B', 'C', 'D'].includes(gradeOf(t).g));
  if (ga.length >= 2 && gb.length >= 2) { const a = tstats(ga), b = tstats(gb); out.push([a.exp >= b.exp ? 'pos' : 'neg', 'Note', a.exp >= b.exp ? `Tes setups <b>A / A+</b> rapportent ${fmtR(a.exp)} par trade, contre ${fmtR(b.exp)} pour les <b>B / C</b>. ${b.exp < 0 ? 'Ne prends plus que les A et A+.' : 'Privilégie les A et A+.'}` : `Surprise : tes <b>B / C</b> (${fmtR(b.exp)}/trade) font mieux que tes <b>A / A+</b> (${fmtR(a.exp)}/trade). Revois les points de tes confluences dans « Setup ».`]); }
  const st = tstats(list); if (st.worstL >= 3) out.push(['info', 'Séries', `Ta pire série : ${st.worstL} pertes d’affilée. Une règle « stop après 2 pertes » limiterait ce risque.`]);
  return out.map(([c, tag, txt]) => `<div class="insight"><span class="ins-tag ${c}">${tag}</span><span>${txt}</span></div>`).join('') || '<p class="empty">Pas encore assez de trades par catégorie.</p>';
}
function vStats() {
  let list = periodFilter(tradesSorted());
  if (fTrend) list = list.filter((t) => t.trend === fTrend);
  if (fOrder) list = list.filter((t) => t.order === fOrder);
  if (fSource) list = list.filter((t) => (t.source || 'reel') === fSource);
  if (fAsset) list = list.filter((t) => assetOf(t) === fAsset);
  if (fAccount) list = list.filter((t) => (t.account || 'main') === fAccount);
  const st = tstats(list);
  const pChip = (v, l) => `<button class="chip ${period === v ? 'on' : ''}" data-a="st-period" data-v="${v}">${l}</button>`;
  const qRows = cfg().questions.map((q) => {
    const yes = list.filter((t) => t.answers && t.answers[q.id] === true), no = list.filter((t) => t.answers && t.answers[q.id] === false), a = tstats(yes), b = tstats(no);
    return `<tr><td class="wrap">${esc(q.text)}</td><td class="n">${yes.length + no.length ? pct(yes.length / (yes.length + no.length)) : '–'}</td><td class="n ${rCls(a.exp)}">${a.n ? fmtR(a.exp) : '–'}</td><td class="n ${rCls(b.exp)}">${b.n ? fmtR(b.exp) : '–'}</td><td class="n">${b.n}</td></tr>`;
  }).join('');
  const pts = [{ v: 0, tip: 'Départ' }]; let cum = 0;
  list.forEach((t, i) => { cum += Number(t.rr) || 0; pts.push({ v: cum, label: t.date, tip: `Trade n° ${i + 1} · ${fmtD(parseIso(t.date), { day: 'numeric', month: 'short', year: '2-digit' })} ${t.time}<br>${esc(TREND_L[t.trend] || '')} · ${fmtR(t.rr)}<br><b>Cumul ${fmtR(cum)}</b>` }); });
  return `<div class="row filters">
    <div class="chips">${pChip('all', 'Tout')}${pChip('90', '3 mois')}${pChip('30', '30 jours')}${pChip('month', 'Ce mois-ci')}<button class="chip accent" data-a="recap">Carte récap</button></div>
    <div class="row"><select id="f-trend" style="width:auto"><option value="">Toutes tendances</option>${TRENDS.map(([v, l]) => `<option value="${v}" ${fTrend === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
    <select id="f-order" style="width:auto"><option value="">Long + Short</option><option value="Long" ${fOrder === 'Long' ? 'selected' : ''}>Long</option><option value="Short" ${fOrder === 'Short' ? 'selected' : ''}>Short</option></select>
    <select id="f-source" style="width:auto"><option value="">Réel + backtest</option><option value="reel" ${fSource === 'reel' ? 'selected' : ''}>Réel</option><option value="backtest" ${fSource === 'backtest' ? 'selected' : ''}>Backtest</option></select>
    <select id="f-asset" style="width:auto"><option value="">Tous les actifs</option>${Object.keys(ASSETS).map((k) => `<option value="${k}" ${fAsset === k ? 'selected' : ''}>${k}</option>`).join('')}</select></div></div>
  ${!list.length ? '<section class="panel"><p class="empty">Aucun trade avec ces filtres.</p></section>' : `<div class="stack">
    <div class="kpis">
      <div class="kpi"><div class="k">Trades</div><div class="v">${st.n}</div><div class="d">${st.wins} G · ${st.losses} P · ${st.be} BE</div></div>
      <div class="kpi"><div class="k">Winrate</div><div class="v">${pct(st.winrate)}</div><div class="d">hors break-even</div></div>
      <div class="kpi"><div class="k">Total</div><div class="v ${rCls(st.total)}">${fmtR(st.total)}</div><div class="d">somme des RR</div></div>
      <div class="kpi"><div class="k">Espérance</div><div class="v ${rCls(st.exp)}">${fmtR(st.exp)}</div><div class="d">par trade</div></div>
      <div class="kpi"><div class="k">Profit factor</div><div class="v">${st.pf == null ? '–' : st.pf === Infinity ? '∞' : num(st.pf)}</div><div class="d">gains / pertes</div></div>
      <div class="kpi"><div class="k">RR moyen gagnant</div><div class="v pos-t">${st.avgWin == null ? '–' : fmtR(st.avgWin)}</div><div class="d">perte moy. ${st.avgLoss == null ? '–' : fmtR(st.avgLoss)}</div></div>
      <div class="kpi"><div class="k">Drawdown max</div><div class="v neg-t">${st.dd ? fmtR(-st.dd) : '0 R'}</div><div class="d">série max : ${st.bestW} G / ${st.worstL} P</div></div>
      <div class="kpi"><div class="k">Plan suivi</div><div class="v">${pct(st.plan)}</div><div class="d">${pct(st.planFull)} des trades à 100 %</div></div></div>
    <section class="panel"><div class="panel-h"><h2>Courbe des résultats (R cumulés)</h2><span class="small muted">Survole ou touche la courbe</span></div>${lineChart('eq', pts, { fmt: fmtR, zero: true })}</section>
    <section class="panel"><h2 style="margin-bottom:4px">Ce que disent tes trades</h2>${insights(list)}</section>
    <div class="grid">${hourChart(list)}${mistakeCost(list)}</div>
    ${slBe(list)}
    <div class="grid">
      ${breakdown('Par note du setup', groupBy(list, (t) => (gradeOf(t) || {}).g, gradesList().map((x) => x[0])))}
      ${breakdown('Par tendance', groupBy(list, (t) => TREND_L[t.trend], TRENDS.map((x) => x[1])))}
      ${(cfg().setups || []).length > 1 ? breakdown('Par setup', groupBy(list, (t) => setupName(t.setup) || 'Sans setup', [...(cfg().setups || []).map((x) => x.name), 'Sans setup'])) : ''}
      ${(cfg().accounts || []).length > 1 ? breakdown('Par compte', groupBy(list, (t) => accountName(t.account) || 'Sans compte', cfg().accounts.map((x) => x.name))) : ''}
      ${breakdown('Par erreur', (cfg().mistakes || []).map((m) => [m.name, list.filter((t) => (t.mistakes || []).includes(m.id))]).filter(([, l]) => l.length))}
      ${breakdown('Par actif', groupBy(list, assetOf, Object.keys(ASSETS)))}
      ${breakdown('Réel ou backtest', groupBy(list, (t) => (t.source === 'backtest' ? 'Backtest' : 'Réel'), ['Réel', 'Backtest']))}
      ${breakdown('Par ordre', groupBy(list, (t) => t.order, ['Long', 'Short']))}
      ${breakdown('Par heure d’entrée', groupBy([...list].sort((a, b) => a.time.localeCompare(b.time)), (t) => t.time.slice(0, 2) + 'h'))}
      ${breakdown('Par jour de la semaine', groupBy(list, (t) => DAYS[dayIndex(parseIso(t.date))], DAYS))}
      ${breakdown('Par mois', groupBy(list, (t) => { const d = parseIso(t.date); return cap(MONTHS[d.getMonth()]) + ' ' + d.getFullYear(); }))}
      ${breakdown('Par respect du plan', groupBy(list, (t) => (typeof t.planScore !== 'number' ? null : t.planScore === 1 ? 'Plan suivi à 100 %' : t.planScore >= 0.7 ? 'Petits écarts' : 'Plan non suivi'), ['Plan suivi à 100 %', 'Petits écarts', 'Plan non suivi']))}
      ${breakdown('Par émotion', groupBy(list, (t) => t.emotion, EMOTIONS))}
    </div>
    <section class="panel"><h2 style="margin-bottom:4px">Chaque règle de ton plan</h2><p class="small muted" style="margin-top:0">Ce que rapporte un trade quand tu respectes la règle, et ce qu’il coûte quand tu ne la respectes pas.</p>
      <div class="tbl-wrap"><table><tr><th>Question</th><th class="n">Respectée</th><th class="n">R/trade si oui</th><th class="n">R/trade si non</th><th class="n">Écarts</th></tr>${qRows}</table></div></section></div>`}`;
}

/* Winrate et résultat selon l'heure d'entrée (tranches d'une heure). */
function hourChart(list) {
  const g = groupBy([...list].filter((t) => t.time).sort((a, b) => a.time.localeCompare(b.time)), (t) => t.time.slice(0, 2) + 'h');
  if (g.length < 2) return '';
  return `<section class="panel"><div class="panel-h"><h2>Winrate par heure</h2><span class="small muted">heure d’entrée</span></div><div class="hbars">
    ${g.map(([h, l]) => { const st = tstats(l), w = st.winrate == null ? 0 : st.winrate * 100;
      return `<div class="hbar"><span class="mono small">${h}</span><span class="hbar-t"><span class="${w >= 50 ? 'p' : 'q'}" style="width:${w}%"></span></span><span class="mono small">${st.winrate == null ? '–' : pct(st.winrate)}</span><span class="mono small ${rCls(st.total)}">${fmtR(st.total)}</span><span class="small muted">${st.n} tr.</span></div>`; }).join('')}
  </div><p class="small muted" style="margin:8px 0 0">Barre verte : plus d’un trade sur deux gagnant (hors break-even).</p></section>`;
}
/* Coût d'une erreur = (R/trade des trades sans erreur − R/trade des trades avec cette erreur) × nombre de fois. */
function mistakeCost(list) {
  const clean = list.filter((t) => !(t.mistakes || []).length), base = clean.length ? tstats(clean).exp : 0;
  const rows = (cfg().mistakes || []).map((m) => { const l = list.filter((t) => (t.mistakes || []).includes(m.id)); if (!l.length) return null; const st = tstats(l); return { m, n: l.length, exp: st.exp, cost: (base - st.exp) * l.length }; })
    .filter(Boolean).sort((a, b) => b.cost - a.cost);
  if (!rows.length) return '';
  const tot = sum(rows.map((r) => Math.max(0, r.cost)));
  return `<section class="panel"><div class="panel-h"><h2>Ce que te coûtent tes erreurs</h2><span class="small muted">en R</span></div>
    <div class="tbl-wrap"><table><tr><th>Erreur</th><th class="n">Fois</th><th class="n">R/trade</th><th class="n">Coût</th></tr>
    ${rows.map((r) => `<tr><td class="wrap">${esc(r.m.name)}</td><td class="n">${r.n}</td><td class="n ${rCls(r.exp)}">${fmtR(r.exp)}</td><td class="n ${r.cost > 0 ? 'neg-t' : 'pos-t'}">${r.cost > 0 ? fmtR(-r.cost) : '0 R'}</td></tr>`).join('')}</table></div>
    <p class="small muted" style="margin:8px 0 0">${tot > 0 ? `Sans ces erreurs, tu aurais environ <b>${fmtR(tot)}</b> de plus. ` : ''}Comparé à tes trades sans erreur (${clean.length ? fmtR(base) : '–'} par trade).</p></section>`;
}
/* Stop et break-even : les trades sortis à BE ou au stop qui seraient allés à l'objectif. */
function slBe(list) {
  const avgW = tstats(list.filter((t) => t.result === 'Gain')).avgWin || 2, tg = (t) => Number(t.target) || avgW;
  const be = list.filter((t) => t.result === 'BE'), loss = list.filter((t) => t.result === 'Perte');
  const beK = be.filter((t) => t.after), beTp = beK.filter((t) => t.after === 'oui'), lK = loss.filter((t) => t.after), lTp = lK.filter((t) => t.after === 'oui');
  const beLeft = sum(beTp.map(tg)), slLeft = sum(lTp.map((t) => tg(t) - (Number(t.rr) || -1)));
  const verdict = (n, k, rate, good, bad) => (k < 3 ? `<p class="small muted">Pas encore assez de trades renseignés (${k}/3) : à chaque ${n}, indique si le prix a atteint ton objectif après ta sortie.</p>` : rate >= 0.5 ? `<div class="bad-box">${bad}</div>` : `<div class="ok-box">${good}</div>`);
  return `<section class="panel"><h2 style="margin-bottom:8px">Stop et break-even</h2><div class="grid">
    <div><div class="kpis" style="grid-template-columns:repeat(2,1fr)"><div class="kpi"><div class="k">Sorties à BE</div><div class="v">${be.length}</div><div class="d">${beK.length} renseignée${beK.length > 1 ? 's' : ''}</div></div>
      <div class="kpi"><div class="k">BE puis objectif</div><div class="v ${beTp.length ? 'neg-t' : ''}">${beK.length ? pct(beTp.length / beK.length) : '–'}</div><div class="d">${beTp.length ? fmtR(beLeft) + ' laissés' : 'rien de laissé'}</div></div></div>
      ${verdict('sortie à BE', beK.length, beK.length ? beTp.length / beK.length : 0, `Ton break-even te protège : seulement ${pct(beTp.length / (beK.length || 1))} de tes BE seraient allés à l’objectif.`, `<b>Tu passes à BE trop tôt.</b> ${beTp.length} BE sur ${beK.length} seraient allés à l’objectif : ${fmtR(beLeft)} laissés. Attends 1 R de gain latent ou une nouvelle structure avant de remonter ton stop.`)}</div>
    <div><div class="kpis" style="grid-template-columns:repeat(2,1fr)"><div class="kpi"><div class="k">Pertes</div><div class="v">${loss.length}</div><div class="d">${lK.length} renseignée${lK.length > 1 ? 's' : ''}</div></div>
      <div class="kpi"><div class="k">Stop puis objectif</div><div class="v ${lTp.length ? 'neg-t' : ''}">${lK.length ? pct(lTp.length / lK.length) : '–'}</div><div class="d">${lTp.length ? fmtR(slLeft) + ' d’écart' : 'stop bien placé'}</div></div></div>
      ${verdict('perte', lK.length, lK.length ? (lTp.length / lK.length) * 1.25 : 0, `Ton stop est bien placé : ${pct(lTp.length / (lK.length || 1))} seulement de tes pertes seraient reparties vers l’objectif.`, `<b>Ton stop est souvent trop serré.</b> ${lTp.length} pertes sur ${lK.length} sont allées à l’objectif juste après (${fmtR(slLeft)} d’écart). Place ton stop derrière la mèche de la prise de liquidité, avec quelques points de marge, et réduis la taille pour garder le même risque.`)}</div>
  </div></section>`;
}

/* ---------- Carte récap à partager (image PNG dessinée sur un canvas) ---------- */
const recap = { per: 'week', hide: false };
function recapData() {
  const now = new Date(), mon = mondayOf(now);
  const r = { week: [mon, addDays(mon, 6), 'Semaine du ' + fmtD(mon, { day: 'numeric', month: 'long' })],
    lastweek: [addDays(mon, -7), addDays(mon, -1), 'Semaine du ' + fmtD(addDays(mon, -7), { day: 'numeric', month: 'long' })],
    month: [new Date(now.getFullYear(), now.getMonth(), 1), new Date(now.getFullYear(), now.getMonth() + 1, 0), cap(MONTHS[now.getMonth()]) + ' ' + now.getFullYear()],
    lastmonth: [new Date(now.getFullYear(), now.getMonth() - 1, 1), new Date(now.getFullYear(), now.getMonth(), 0), cap(MONTHS[(now.getMonth() + 11) % 12]) + ' ' + (now.getMonth() ? now.getFullYear() : now.getFullYear() - 1)] }[recap.per];
  const a = iso(r[0]), b = iso(r[1]), list = tradesSorted().filter((t) => t.source !== 'backtest' && t.date >= a && t.date <= b);
  const usd = list.map(pnlOf).filter((v) => v != null);
  return { title: r[2], list, st: tstats(list), usd: usd.length ? sum(usd) : null, best: list.reduce((m, t) => (m && (Number(m.rr) || 0) >= (Number(t.rr) || 0) ? m : t), null), days: new Set(list.map((t) => t.date)).size,
    aplus: list.filter((t) => gradeOf(t) && ['A+', 'A'].includes(gradeOf(t).g)).length, graded: list.filter((t) => gradeOf(t)).length };
}
function drawRecap() {
  const d = recapData(), st = d.st, W = 1080, H = 1350, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const x = cv.getContext('2d'), F = '-apple-system, BlinkMacSystemFont, "SF Pro Display", "Helvetica Neue", Arial, sans-serif';
  const up = st.total >= 0, accent = up ? '#30d158' : '#ff453a';
  const bg = x.createLinearGradient(0, 0, W, H); bg.addColorStop(0, '#0b1020'); bg.addColorStop(1, up ? '#0f2a1d' : '#2a1012');
  x.fillStyle = bg; x.fillRect(0, 0, W, H);
  const glow = x.createRadialGradient(W * 0.85, 120, 10, W * 0.85, 120, 520); glow.addColorStop(0, up ? 'rgba(48,209,88,.28)' : 'rgba(255,69,58,.28)'); glow.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = glow; x.fillRect(0, 0, W, H);
  const rr = (X, Y, w, h, r) => { x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + w, Y, X + w, Y + h, r); x.arcTo(X + w, Y + h, X, Y + h, r); x.arcTo(X, Y + h, X, Y, r); x.arcTo(X, Y, X + w, Y, r); x.closePath(); };
  const txt = (s, X, Y, size, color, weight = 600, align = 'left') => { x.font = `${weight} ${size}px ${F}`; x.fillStyle = color; x.textAlign = align; x.fillText(s, X, Y); };
  txt('MON TRADING', 80, 130, 30, 'rgba(255,255,255,.55)', 700);
  txt(d.title, 80, 190, 54, '#fff', 800);
  txt(st.n ? `${st.n} trade${st.n > 1 ? 's' : ''} · ${d.days} jour${d.days > 1 ? 's' : ''} de trading` : 'Aucun trade réel sur cette période', 80, 240, 30, 'rgba(255,255,255,.6)', 500);
  txt(fmtR(st.total), 80, 430, 168, accent, 800);
  if (!recap.hide && d.usd != null) txt(fmtUSD(d.usd), 84, 500, 52, 'rgba(255,255,255,.85)', 700);
  const tiles = [['Winrate', st.winrate == null ? '–' : pct(st.winrate)], ['Profit factor', st.pf == null ? '–' : st.pf === Infinity ? '∞' : num(st.pf)], ['R / trade', st.exp == null ? '–' : fmtR(st.exp)],
    ['Meilleur trade', d.best ? fmtR(d.best.rr) : '–'], ['Plan suivi', st.plan == null ? '–' : pct(st.plan)], ['Setups A / A+', d.graded ? `${d.aplus}/${d.graded}` : '–']];
  tiles.forEach(([k, v], i) => { const X = 80 + (i % 3) * 315, Y = 560 + Math.floor(i / 3) * 190;
    rr(X, Y, 290, 165, 28); x.fillStyle = 'rgba(255,255,255,.07)'; x.fill(); x.strokeStyle = 'rgba(255,255,255,.12)'; x.lineWidth = 2; x.stroke();
    txt(k, X + 28, Y + 52, 28, 'rgba(255,255,255,.55)', 600); txt(v, X + 28, Y + 128, 58, '#fff', 800); });
  // courbe des R cumulés
  const cy0 = 970, ch = 230, cx0 = 80, cw = W - 160; let c = 0; const pts = [0, ...d.list.map((t) => (c += Number(t.rr) || 0))];
  rr(cx0, cy0, cw, ch, 28); x.fillStyle = 'rgba(255,255,255,.05)'; x.fill();
  if (pts.length > 1) {
    const mn = Math.min(0, ...pts), mx = Math.max(0, ...pts), sp = mx - mn || 1, px = (i) => cx0 + 30 + (i / (pts.length - 1)) * (cw - 60), py = (v) => cy0 + 25 + (1 - (v - mn) / sp) * (ch - 50);
    x.strokeStyle = 'rgba(255,255,255,.18)'; x.setLineDash([8, 10]); x.lineWidth = 2; x.beginPath(); x.moveTo(cx0 + 30, py(0)); x.lineTo(cx0 + cw - 30, py(0)); x.stroke(); x.setLineDash([]);
    x.beginPath(); pts.forEach((v, i) => (i ? x.lineTo(px(i), py(v)) : x.moveTo(px(i), py(v)))); x.strokeStyle = accent; x.lineWidth = 7; x.lineJoin = 'round'; x.stroke();
    x.beginPath(); x.arc(px(pts.length - 1), py(pts[pts.length - 1]), 11, 0, 7); x.fillStyle = accent; x.fill();
  } else txt('La courbe apparaîtra avec tes trades.', W / 2, cy0 + ch / 2 + 10, 30, 'rgba(255,255,255,.45)', 500, 'center');
  txt('Mon Organisation · journal de trading', W / 2, H - 70, 26, 'rgba(255,255,255,.4)', 600, 'center');
  return cv;
}
let recapUrl = '';
function openRecap() {
  let url = ''; try { url = drawRecap().toDataURL('image/png'); } catch (e) { url = ''; }
  recapUrl = url; sheet = { kind: 'recap' };
  const ch = (k, v, l) => `<button class="chip ${recap[k] === v ? 'on' : ''}" data-a="rc-set" data-k="${k}" data-v="${v}">${l}</button>`;
  openSheet(`<div class="sheet-h"><h3>Carte récap</h3></div>
    <div class="chips">${ch('per', 'week', 'Cette semaine')}${ch('per', 'lastweek', 'Semaine dernière')}${ch('per', 'month', 'Ce mois')}${ch('per', 'lastmonth', 'Mois dernier')}</div>
    <div class="chips" style="margin-top:8px"><button class="chip ${recap.hide ? 'on' : ''}" data-a="rc-set" data-k="hide">Cacher les montants en $ (seulement les R)</button></div>
    ${url ? `<img class="recap-img" src="${url}" alt="Carte récap de ton trading">` : '<p class="err">Ton navigateur ne sait pas dessiner l’image.</p>'}
    <div class="sheet-actions"><button class="btn" data-a="close">Fermer</button><span class="grow"></span>${url ? `<a class="btn" href="${url}" download="recap-trading.png">Télécharger</a>${navigator.share ? '<button class="btn primary" data-a="rc-share">Partager</button>' : ''}` : ''}</div>`);
}
async function shareRecap() {
  try {
    const blob = await (await fetch(recapUrl)).blob(), file = new File([blob], 'recap-trading.png', { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) await navigator.share({ files: [file], title: 'Mon trading' });
    else toast('Partage impossible ici : utilise « Télécharger ».');
  } catch (e) { if (e && e.name !== 'AbortError') toast('Partage impossible : utilise « Télécharger ».'); }
}

/* ---------- Coach : analyse poussée des trades ---------- */
const NEG_EMO = ['Impatient', 'Stressé', 'FOMO', 'Frustré'];
const reliab = (n) => (n >= 30 ? 'fiable' : n >= 12 ? 'à confirmer' : 'indicatif');
function coach(list, all) {
  const out = [], st = tstats(list), n = st.n;
  const R = (t) => Number(t.rr) || 0, tot = (l) => sum(l.map(R)), exp = (l) => (l.length ? tot(l) / l.length : 0);
  const add = (o) => out.push({ gain: 0, ...o });
  if (n < 5) return out;
  // 1. L'avantage statistique
  if (st.avgWin != null && st.avgLoss) {
    const be = Math.abs(st.avgLoss) / (st.avgWin + Math.abs(st.avgLoss)), marge = (st.winrate || 0) - be;
    add({ lvl: st.exp > 0 ? 'pos' : 'neg', tag: 'Avantage', n, title: st.exp > 0 ? `Ton système gagne ${fmtR(st.exp)} par trade` : `Ton système perd ${fmtR(st.exp)} par trade`,
      text: `Gain moyen ${fmtR(st.avgWin)}, perte moyenne ${fmtR(st.avgLoss)} : il te faut ${pct(be)} de trades gagnants pour être à l’équilibre. Tu es à ${pct(st.winrate)}, soit une marge de ${marge >= 0 ? '+' : '−'}${Math.abs(Math.round(marge * 100))} points.`,
      action: marge < 0 ? 'Réduis ta taille de moitié tant que l’espérance est négative, et travaille d’abord la sélection des trades (contexte, horaires) avant le volume.'
        : marge < 0.08 ? 'Marge fine : un petit relâchement suffit à repasser dans le rouge. Priorité : laisser courir les gagnants jusqu’à l’objectif plutôt que prendre plus de trades.'
        : 'Ton avantage est réel : ne change pas le système. Garde la même taille jusqu’à 30 trades réels, puis augmente progressivement.' });
  }
  // 2. Horaires
  const off = list.filter((t) => t.time && sessionOf(t.time) === 'Hors horaires'), inn = list.filter((t) => !off.includes(t));
  if (off.length >= 2) add({ lvl: tot(off) < 0 ? 'neg' : 'info', tag: 'Horaires', n: off.length, gain: Math.max(0, -tot(off)),
    title: `${off.length} trades hors de tes horaires (${windowsTxt()}) : ${fmtR(tot(off))}`,
    text: `Hors horaires : ${fmtR(exp(off))} par trade. Dans tes horaires : ${fmtR(exp(inn))} par trade.`,
    action: exp(off) < exp(inn) ? 'Ferme la plateforme en dehors de tes créneaux : mets une alarme à la fin de chaque session.' : 'Ces trades hors horaires fonctionnent : si ça se confirme, élargis ta fenêtre officiellement plutôt que de trader en dehors.' });
  const ses = groupBy(inn.filter((t) => t.time), (t) => sessionOf(t.time), sessionsOf().map((x) => x.name)).filter(([, l]) => l.length >= 3);
  if (ses.length >= 2) {
    const so = ses.map(([k, l]) => [k, l, exp(l)]).sort((a, b) => b[2] - a[2]), [bk, bl, be2] = so[0], [wk, wl, we] = so[so.length - 1];
    add({ lvl: we < 0 ? 'neg' : 'info', tag: 'Session', n: bl.length + wl.length, gain: we < 0 ? -tot(wl) : 0,
      title: `${bk} : ${fmtR(be2)} par trade · ${wk} : ${fmtR(we)} par trade`,
      text: `${bk} : ${bl.length} trades, ${pct(tstats(bl).winrate)} de réussite. ${wk} : ${wl.length} trades, ${pct(tstats(wl).winrate)} de réussite.`,
      action: we < 0 ? `Concentre ton risque sur ${bk}. Sur ${wk}, passe en observation ou divise ta taille par deux jusqu’à ce que la session redevienne positive.` : `Les deux sessions sont positives : garde les deux, en priorité ${bk}.` });
  }
  // 3. Fuites et forces par catégorie
  const dims = [
    ['Contexte', (t) => TREND_L[t.trend], (k) => `Évite les trades « ${k} » ou exige une confirmation de plus avant d’entrer.`],
    ['Sens', (t) => t.order, (k) => `Tes ${k.toLowerCase()}s perdent : ne prends des ${k.toLowerCase()}s que quand la tendance de fond va clairement dans ce sens.`],
    ['Actif', assetOf, (k) => `Arrête ${k} pour l’instant et concentre-toi sur l’actif où tu as un avantage.`],
    ['Jour', (t) => DAYS[dayIndex(parseIso(t.date))], (k) => `Le ${k.toLowerCase()}, trade en taille réduite ou abstiens-toi tant que le jour reste négatif.`],
    ['Émotion', (t) => t.emotion, (k) => `Quand tu te sens « ${k} », ne prends pas de trade : attends 15 minutes ou arrête la session.`],
  ];
  dims.forEach(([tag, fn, act]) => {
    const g = groupBy(list, fn).filter(([, l]) => l.length >= 3);
    if (g.length < 2) return;
    g.filter(([, l]) => tot(l) < 0).forEach(([k, l]) => add({ lvl: 'neg', tag, n: l.length, gain: -tot(l), title: `${k} : ${fmtR(tot(l))} sur ${l.length} trades`,
      text: `${fmtR(exp(l))} par trade (${pct(tstats(l).winrate)} de réussite), contre ${fmtR(st.exp)} en moyenne. Sans ces trades, ton total passerait de ${fmtR(st.total)} à ${fmtR(st.total - tot(l))}.`, action: act(k) }));
    const best = g.map(([k, l]) => [k, l, exp(l)]).sort((a, b) => b[2] - a[2])[0];
    if (tag === 'Émotion' && NEG_EMO.includes(best[0])) return;
    if (best[2] > 0 && best[2] > st.exp * 1.3 && best[1].length >= 4) add({ lvl: 'pos', tag, n: best[1].length, title: `Ta force : ${best[0]} (${fmtR(best[2])} par trade)`,
      text: `${best[1].length} trades, ${pct(tstats(best[1]).winrate)} de réussite, ${fmtR(tot(best[1]))} au total.`, action: 'C’est ton terrain de jeu : c’est là que tu peux prendre ton risque normal, voire un peu plus quand tout est aligné.' });
  });
  // 4. Rang du trade dans la journée et réaction après une perte
  const days = groupBy(list, (t) => t.date), rank = new Map(), afterLoss = [], afterWin = [];
  days.forEach(([, l]) => l.forEach((t, i) => { rank.set(t, i + 1); if (i) (l[i - 1].result === 'Perte' ? afterLoss : l[i - 1].result === 'Gain' ? afterWin : []).push(t); }));
  const first = list.filter((t) => rank.get(t) === 1), later = list.filter((t) => rank.get(t) > 1);
  if (later.length >= 3) add({ lvl: exp(later) < exp(first) && exp(later) < 0 ? 'neg' : 'info', tag: 'Fréquence', n: later.length, gain: exp(later) < 0 ? -tot(later) : 0,
    title: `1er trade du jour : ${fmtR(exp(first))} · trades suivants : ${fmtR(exp(later))}`,
    text: `${first.length} premiers trades contre ${later.length} trades pris ensuite dans la même journée.`,
    action: exp(later) < 0 ? 'Ton meilleur trade est le premier. Règle : 1 trade par jour, 2 maximum si le premier est gagnant.' : 'Tu restes performant après le premier trade : ta limite actuelle de trades par jour te convient.' });
  if (afterLoss.length >= 3) add({ lvl: exp(afterLoss) < 0 ? 'neg' : 'pos', tag: 'Après une perte', n: afterLoss.length, gain: exp(afterLoss) < 0 ? -tot(afterLoss) : 0,
    title: `Trades pris juste après une perte : ${fmtR(exp(afterLoss))} par trade`, text: `${afterLoss.length} trades, ${fmtR(tot(afterLoss))} au total.`,
    action: exp(afterLoss) < 0 ? 'Signe de revenge trading : après une perte, pause obligatoire de 30 minutes, ou fin de session si c’est la 2e.' : 'Tu gères bien tes pertes : tu ne cherches pas à te refaire.' });
  if (afterWin.length >= 3 && exp(afterWin) < 0) add({ lvl: 'neg', tag: 'Après un gain', n: afterWin.length, gain: -tot(afterWin),
    title: `Après un gain, tu rends ${fmtR(-tot(afterWin))}`, text: `${afterWin.length} trades pris juste après un gain : ${fmtR(exp(afterWin))} par trade.`,
    action: 'Excès de confiance : après un trade gagnant, arrête-toi pour la journée ou ne reprends que sur un setup A+.' });
  // 5. Règles du plan et erreurs
  cfg().questions.map((q) => { const yes = list.filter((t) => t.answers && t.answers[q.id] === true), no = list.filter((t) => t.answers && t.answers[q.id] === false); return [q, yes, no, (exp(yes) - exp(no)) * no.length]; })
    .filter(([, yes, no, c]) => no.length >= 2 && yes.length >= 2 && c > 0).sort((a, b) => b[3] - a[3]).slice(0, 2)
    .forEach(([q, yes, no, c]) => add({ lvl: 'neg', tag: 'Règle', n: no.length, gain: c, title: `« ${esc(q.text)} » non respectée ${no.length} fois`,
      text: `Respectée : ${fmtR(exp(yes))} par trade. Non respectée : ${fmtR(exp(no))} par trade. Ce manque de discipline t’a coûté environ ${num(c)} R.`,
      action: { q1: 'Avant chaque entrée, vérifie que c’est bien une prise de liquidité valide selon les règles écrites dans l’onglet Setup.', q2: 'Attends la clôture de la bougie de confirmation : pas de confirmation, pas de trade.', q3: 'Place ton stop au moment même de l’entrée (ordre OCO) et ne le recule jamais.', q4: 'Calcule ta taille avec le calculateur avant chaque trade : jamais plus que le risque prévu.', q5: 'Pose ton TP et ton SL à l’entrée, puis ne touche plus au trade.', q6: `Trade uniquement pendant tes horaires (${windowsTxt()}) : mets une alarme à la fin de chaque session.`, q7: 'Après une perte ou un gros gain, pause de 30 minutes loin de l’écran avant tout nouveau trade.' }[q.id] || 'Écris cette règle sur un post-it devant ton écran et vérifie-la avant de cliquer.' }));
  (cfg().mistakes || []).map((m) => [m, list.filter((t) => (t.mistakes || []).includes(m.id))]).filter(([, l]) => l.length >= 2 && tot(l) < 0).sort((a, b) => tot(a[1]) - tot(b[1])).slice(0, 2)
    .forEach(([m, l]) => add({ lvl: 'neg', tag: 'Erreur', n: l.length, gain: -tot(l), title: `« ${esc(m.name)} » : ${fmtR(tot(l))} sur ${l.length} trades`, text: `${fmtR(exp(l))} par trade quand tu fais cette erreur.`,
      action: { tot: 'Attends la clôture de la bougie de confirmation avant d’entrer.', tard: 'Si le prix est parti sans toi, laisse filer : un trade raté ne coûte rien.', stop: 'Ton stop est posé à l’entrée et ne recule jamais. Ordre OCO dès l’entrée.', sortie: 'Pose ton take profit dès l’entrée et ne touche plus au trade.', taille: 'Calcule ta taille avec le calculateur avant chaque trade, sans exception.', revenge: 'Après une perte : pause de 30 minutes loin de l’écran.', horsplan: 'Pas de setup « Prise de liquidité » valide = pas de trade.' }[m.id] || 'Note précisément ce qui a déclenché cette erreur dans ton journal du jour.' }));
  // 6. Gestion des trades
  const wins = list.filter((t) => t.result === 'Gain'), small = wins.filter((t) => R(t) < 1), bigL = list.filter((t) => t.result === 'Perte' && R(t) < -1.15), be = list.filter((t) => t.result === 'BE');
  if (wins.length >= 4 && small.length / wins.length >= 0.35) add({ lvl: 'neg', tag: 'Sorties', n: wins.length, gain: sum(small.map((t) => Math.max(0, 1.5 - R(t)))) * 0.5,
    title: `${pct(small.length / wins.length)} de tes gains font moins de 1 R`, text: `Tu coupes souvent tes gagnants trop tôt : ${small.length} gains sous 1 R sur ${wins.length}.`,
    action: 'Laisse le take profit travailler. Si tu veux sécuriser, sors la moitié à 1 R et laisse courir le reste.' });
  if (bigL.length >= 2) add({ lvl: 'neg', tag: 'Stop', n: bigL.length, gain: sum(bigL.map((t) => -1 - R(t))), title: `${bigL.length} pertes au-delà de −1 R`,
    text: `Ces pertes dépassent ton risque prévu de ${fmtR(-sum(bigL.map((t) => -1 - R(t))))} au total : stop déplacé ou taille trop grosse.`, action: 'Utilise le calculateur avant chaque trade et ne déplace jamais ton stop contre toi.' });
  if (n >= 8 && be.length / n >= 0.25) add({ lvl: 'info', tag: 'Break-even', n: be.length, title: `${pct(be.length / n)} de tes trades finissent à break-even`,
    text: 'Remonter le stop au prix d’entrée trop vite te sort de trades qui auraient atteint l’objectif.', action: 'Ne passe à break-even qu’après 1 R de gain latent, ou après la cassure d’une structure.' });
  // 7. Backtest contre réel
  const real = all.filter((t) => t.source !== 'backtest'), bt = all.filter((t) => t.source === 'backtest');
  if (real.length >= 5 && bt.length >= 5) { const gap = exp(bt) - exp(real);
    add({ lvl: gap > 0.25 ? 'neg' : gap < -0.25 ? 'info' : 'pos', tag: 'Réel / backtest', n: real.length, title: `Réel ${fmtR(exp(real))} par trade · backtest ${fmtR(exp(bt))}`,
      text: gap > 0.25 ? `Tu perds ${fmtR(gap)} par trade entre la théorie et la pratique : le setup marche, c’est l’exécution qui coince.` : gap < -0.25 ? 'Ton réel fait mieux que ton backtest : bonne exécution, mais ton backtest est peut-être trop sévère ou trop court.' : 'Ton réel est au niveau de ton backtest : ton exécution est bonne.',
      action: gap > 0.25 ? 'Compare tes 5 derniers trades réels à tes trades de backtest (photos) : entrée, stop, sortie. Cherche la différence.' : 'Continue à backtester chaque semaine pour garder la confiance dans ton setup.' }); }
  // 8. Dynamique récente
  if (n >= 20) { const last = list.slice(-10), prev = list.slice(0, -10), d = exp(last) - exp(prev);
    add({ lvl: d >= 0.1 ? 'pos' : d <= -0.3 ? 'neg' : 'info', tag: 'Tendance', n: 10, title: `10 derniers trades : ${fmtR(exp(last))} par trade (avant : ${fmtR(exp(prev))})`,
      text: d >= 0.1 ? 'Tu progresses.' : d > -0.3 ? 'Résultats récents stables par rapport à ton historique.' : 'Tes résultats récents sont nettement en baisse par rapport à ton historique.',
      action: d > -0.3 ? 'Garde la même routine, c’est elle qui paie.' : 'Réduis ta taille de moitié jusqu’à 5 trades gagnants, et relis ton journal des derniers jours pour trouver ce qui a changé.' }); }
  // 9. Séries et risque en dollars
  const lastReal = [...list].reverse().find((t) => t.source !== 'backtest'), accs = cfg().accounts || [];
  const acc = accs.find((a) => lastReal && a.id === (lastReal.account || 'main')) || accs[0], risk = riskOfAccount(acc);
  if (st.worstL >= 2) add({ lvl: 'info', tag: 'Risque', n, title: `Pire série : ${st.worstL} pertes d’affilée · drawdown max ${fmtR(-st.dd)}`,
    text: `Avec ${fmtUSD(risk).replace('+', '')} de risque par trade, ce drawdown représente ${fmtUSD(-st.dd * risk)}. Statistiquement, une série 1,5 fois plus longue finira par arriver.`,
    action: `Vérifie que ton compte encaisse ${Math.ceil(st.worstL * 1.5)} pertes d’affilée (${fmtUSD(-Math.ceil(st.worstL * 1.5) * risk)}) sans toucher sa limite de perte. Sinon, baisse ton risque par trade.` });
  return out;
}
function coachCard(c) {
  return `<div class="coach-card ${c.lvl}"><div class="coach-h"><span class="ins-tag ${c.lvl}">${esc(c.tag)}</span><b>${c.title}</b></div>
    <p>${c.text}</p><p class="coach-act"><b>À faire :</b> ${c.action}</p>
    <p class="small muted">${c.n} trade${c.n > 1 ? 's' : ''} · ${reliab(c.n)}${c.gain > 0.05 ? ` · <span class="pos-t">jusqu’à ${fmtR(c.gain)} récupérables</span>` : ''}</p></div>`;
}
function vCoach() {
  const all = tradesSorted(), list = filteredTrades(true), cs = coach(list, all);
  if (list.length < 5) return `${dashFilters(true)}<section class="panel"><h2>Pas encore assez de trades</h2><p class="muted">Le coach a besoin d’au moins 5 trades sur la période choisie (${list.length} pour l’instant).</p></section>`;
  const neg = cs.filter((c) => c.lvl === 'neg').sort((a, b) => b.gain - a.gain), pos = cs.filter((c) => c.lvl === 'pos'), info = cs.filter((c) => c.lvl === 'info');
  const real = list.filter((t) => t.source !== 'backtest').length;
  return `${dashFilters(true)}<div class="stack">
    ${list.length < 30 ? `<div class="banner">Analyse sur ${list.length} trades : les conclusions marquées « indicatif » ou « à confirmer » demandent plus de trades. À partir de 30 trades, elles deviennent fiables.</div>` : ''}
    ${!fSource && real && real < list.length ? `<p class="small muted" style="margin:0">Analyse sur tes trades réels et de backtest réunis. Choisis « Réel » en haut pour ne voir que tes vrais trades.</p>` : ''}
    <section class="panel"><h2 style="margin-bottom:6px">Tes 3 priorités</h2><p class="small muted" style="margin-top:0">Classées selon ce qu’elles te coûtent en R.</p>
      ${neg.slice(0, 3).map((c, i) => `<div class="prio"><span class="prio-n">${i + 1}</span><div><b>${c.title}</b><p class="small" style="margin:2px 0 0">${c.action}</p></div></div>`).join('') || '<p class="empty">Aucun point faible net : continue comme ça.</p>'}</section>
    ${neg.length ? `<section class="panel"><h2>Ce qui te coûte de l’argent</h2>${neg.map(coachCard).join('')}</section>` : ''}
    ${pos.length ? `<section class="panel"><h2>Ce qui marche</h2>${pos.map(coachCard).join('')}</section>` : ''}
    ${info.length ? `<section class="panel"><h2>À surveiller</h2>${info.map(coachCard).join('')}</section>` : ''}</div>`;
}

/* ---------- Trading : tableau de bord, calendrier, playbook ---------- */
let tUnit = lsGet('tunit') === '$' ? '$' : 'R', calMonth = null;
const setupName = (id) => { const x = (cfg().setups || []).find((s) => s.id === id); return x ? x.name : ''; };
const fmtUSD = (v) => { const r = Math.round((v || 0) * 100) / 100; if (r === 0) return '0 $'; return (r > 0 ? '+' : '−') + Math.abs(r).toLocaleString('fr-FR', { maximumFractionDigits: 2 }) + ' $'; };
function pnlOf(t) {
  if (t.pnl != null && t.pnl !== '' && !isNaN(Number(t.pnl))) return Number(signFor(t.pnl, t.result));
  const p = Math.abs(Number(t.points)); if (!p || !t.result) return null;
  const sign = t.result === 'Perte' ? -1 : t.result === 'BE' ? 0 : 1;
  return sign * p * ASSETS[assetOf(t)].pt * (Number(t.contracts) || 1);
}
const inUnit = (list) => (tUnit === '$' ? list.filter((t) => pnlOf(t) != null).map((t) => ({ ...t, rr: pnlOf(t) })) : list);
const fmtU = (v) => (tUnit === '$' ? fmtUSD(v) : fmtR(v));
function filteredTrades(withPeriod) {
  let l = tradesSorted();
  if (withPeriod) l = periodFilter(l);
  if (fSource) l = l.filter((t) => (t.source || 'reel') === fSource);
  if (fAsset) l = l.filter((t) => assetOf(t) === fAsset);
  if (fAccount) l = l.filter((t) => (t.account || 'main') === fAccount);
  return l;
}
function dashFilters(withPeriod) {
  const pChip = (v, l) => `<button class="chip ${period === v ? 'on' : ''}" data-a="st-period" data-v="${v}">${l}</button>`;
  return `<div class="row filters">
    <div class="row">${seg2('unit', tUnit, [['R', 'En R'], ['$', 'En $']])}${withPeriod ? `<div class="chips">${pChip('all', 'Tout')}${pChip('90', '3 mois')}${pChip('30', '30 jours')}${pChip('month', 'Ce mois-ci')}</div>` : ''}</div>
    <div class="row"><select id="f-source" style="width:auto"><option value="">Réel + backtest</option><option value="reel" ${fSource === 'reel' ? 'selected' : ''}>Réel</option><option value="backtest" ${fSource === 'backtest' ? 'selected' : ''}>Backtest</option></select>
    <select id="f-asset" style="width:auto"><option value="">Tous les actifs</option>${Object.keys(ASSETS).map((k) => `<option value="${k}" ${fAsset === k ? 'selected' : ''}>${k}</option>`).join('')}</select>
    ${accountSelect()}</div></div>`;
}
const accountName = (id) => { const a = (cfg().accounts || []).find((x) => x.id === (id || 'main')); return a ? a.name : ''; };
const accountSelect = () => ((cfg().accounts || []).length > 1 ? `<select id="f-account" style="width:auto"><option value="">Tous les comptes</option>${cfg().accounts.map((a) => `<option value="${a.id}" ${fAccount === a.id ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select>` : '');
function byDay(list) {
  const m = new Map();
  list.forEach((t) => { const d = m.get(t.date) || { date: t.date, v: 0, n: 0 }; d.v += Number(t.rr) || 0; d.n++; m.set(t.date, d); });
  return [...m.values()].sort((a, b) => a.date.localeCompare(b.date));
}
/* Score sur 100, inspiré du « Zella score » : 6 critères notés de 0 à 1. */
function tradeScore(list) {
  const st = tstats(list); if (st.n < 5) return null;
  const clamp = (x) => Math.max(0, Math.min(1, x)), days = byDay(list);
  const ratio = st.avgWin != null && st.avgLoss ? st.avgWin / Math.abs(st.avgLoss) : st.avgWin ? 3 : 0;
  const posSum = sum(list.map((t) => Number(t.rr) || 0).filter((r) => r > 0));
  const axes = [
    ['Réussite', clamp((st.winrate || 0) / 0.6), pct(st.winrate)],
    ['Profit factor', clamp((st.pf === Infinity ? 3 : st.pf || 0) / 2.5), st.pf == null ? '–' : st.pf === Infinity ? '∞' : num(st.pf)],
    ['Gain / perte', clamp(ratio / 2.5), num(ratio)],
    ['Discipline', st.plan == null ? 0.5 : st.plan, st.plan == null ? 'n/d' : pct(st.plan)],
    ['Drawdown', posSum ? clamp(1 - st.dd / posSum) : 0, fmtU(-st.dd)],
    ['Régularité', days.length ? clamp(days.filter((d) => d.v > 0).length / days.length / 0.6) : 0, pct(days.length ? days.filter((d) => d.v > 0).length / days.length : null)],
  ];
  return { axes, score: Math.round((sum(axes.map((a) => a[1])) / axes.length) * 100) };
}
function radarSvg(axes) {
  const W = 380, H = 250, cx = 190, cy = 124, R = 80, n = axes.length;
  const pt = (i, r) => { const a = -Math.PI / 2 + (i * 2 * Math.PI) / n; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; };
  const ring = (f) => axes.map((_, i) => pt(i, R * f).map((v) => v.toFixed(1)).join(',')).join(' ');
  const poly = axes.map((a, i) => pt(i, R * Math.max(0.04, a[1])).map((v) => v.toFixed(1)).join(',')).join(' ');
  return `<svg class="radar" viewBox="0 0 ${W} ${H}" role="img" aria-label="Score par critère">
    ${[0.25, 0.5, 0.75, 1].map((f) => `<polygon points="${ring(f)}" fill="none" stroke="var(--line)" stroke-width="1"/>`).join('')}
    ${axes.map((_, i) => { const [x, y] = pt(i, R); return `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="var(--line)" stroke-width="1"/>`; }).join('')}
    <polygon points="${poly}" fill="var(--accent)" fill-opacity=".18" stroke="var(--accent)" stroke-width="2" stroke-linejoin="round"/>
    ${axes.map((a, i) => { const [x, y] = pt(i, R * Math.max(0.04, a[1])); return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.5" fill="var(--accent)" stroke="var(--surface-solid)" stroke-width="1.5"><title>${a[0]} : ${a[2]}</title></circle>`; }).join('')}
    ${axes.map((a, i) => { const [x, y] = pt(i, R + 20), anchor = Math.abs(x - cx) < 6 ? 'middle' : x > cx ? 'start' : 'end'; return `<text x="${x.toFixed(1)}" y="${(y + 4).toFixed(1)}" text-anchor="${anchor}" class="radar-l">${a[0]}</text>`; }).join('')}
  </svg>`;
}
function barsSvg(days) {
  const W = chartW(), H = 210, P = { l: 56, r: 10, t: 12, b: 28 }, n = days.length;
  let lo = Math.min(0, ...days.map((d) => d.v)), hi = Math.max(0, ...days.map((d) => d.v)); if (hi === lo) hi = lo + 1;
  const ticks = niceTicks(lo, hi, 4); lo = ticks[0]; hi = ticks[ticks.length - 1];
  const step = (W - P.l - P.r) / n, bw = Math.max(2, Math.min(26, step * 0.7));
  const x = (i) => P.l + step * (i + 0.5), y = (v) => P.t + (H - P.t - P.b) * (1 - (v - lo) / (hi - lo));
  charts.days = { W, pts: days.map((d, i) => ({ x: x(i), y: y(d.v), tip: `${fmtD(parseIso(d.date), { weekday: 'short', day: 'numeric', month: 'short', year: '2-digit' })}<br><b>${fmtU(d.v)}</b> · ${d.n} trade${d.n > 1 ? 's' : ''}` })) };
  return `<div class="chart"><svg id="days" viewBox="0 0 ${W} ${H}" role="img" aria-label="Résultat par jour">
    ${ticks.map((t) => `<line x1="${P.l}" x2="${W - P.r}" y1="${y(t)}" y2="${y(t)}" stroke="var(--line)" ${t === 0 ? '' : 'stroke-dasharray="2 4"'}/><text x="${P.l - 8}" y="${y(t) + 4}" text-anchor="end">${fmtU(t).replace(' R', '')}</text>`).join('')}
    ${days.map((d, i) => { const top = Math.min(y(d.v), y(0)), h = Math.max(1, Math.abs(y(d.v) - y(0)));
      return `<rect x="${(x(i) - bw / 2).toFixed(1)}" y="${top.toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" rx="2" fill="${d.v >= 0 ? 'var(--pos)' : 'var(--neg)'}"/>`; }).join('')}
    <text x="${P.l}" y="${H - 8}">${fmtD(parseIso(days[0].date), { day: 'numeric', month: 'short', year: '2-digit' })}</text>
    <text x="${W - P.r}" y="${H - 8}" text-anchor="end">${fmtD(parseIso(days[n - 1].date), { day: 'numeric', month: 'short', year: '2-digit' })}</text>
    <line class="guide" x1="0" x2="0" y1="${P.t}" y2="${H - P.b}" stroke="var(--ink-2)" stroke-width="1" visibility="hidden"/><circle class="hdot" r="4" fill="var(--ink)" stroke="var(--surface-solid)" stroke-width="2" visibility="hidden"/></svg></div>`;
}
function vDash() {
  const raw = filteredTrades(true), list = inUnit(raw), missing = raw.length - list.length;
  if (!raw.length) return `${accountsStrip()}${dashFilters(true)}<section class="panel"><h2>Aucun trade sur cette période</h2><p class="muted">Enregistre un trade ou change de période.</p><button class="btn primary" data-a="tf-new">+ Nouveau trade</button></section>`;
  const st = tstats(list), days = byDay(list), green = days.filter((d) => d.v > 0).length, sc = tradeScore(list);
  const ratio = st.avgWin != null && st.avgLoss ? st.avgWin / Math.abs(st.avgLoss) : null;
  const pts = [{ v: 0, tip: 'Départ' }]; let cum = 0;
  list.forEach((t, i) => { cum += Number(t.rr) || 0; pts.push({ v: cum, label: t.date, tip: `Trade n° ${i + 1} · ${fmtD(parseIso(t.date), { day: 'numeric', month: 'short', year: '2-digit' })}<br>${fmtU(t.rr)}<br><b>Cumul ${fmtU(cum)}</b>` }); });
  return `${accountsStrip()}${dashFilters(true)}
  ${missing && tUnit === '$' ? `<div class="banner">${missing} trade(s) sans montant en $ ne sont pas comptés : indique les points ou le P&L en $ dans le trade.</div>` : ''}
  ${!list.length ? '<section class="panel"><p class="empty">Aucun trade avec un montant en $. Passe en R ou complète tes trades.</p></section>' : `<div class="stack">
    <section class="panel eq ${st.total < 0 ? 'down' : ''}"><div class="k">Résultat net</div><div class="eq-v ${rCls(st.total)}">${fmtU(st.total)}</div><p class="small muted">${st.n} trade${st.n > 1 ? 's' : ''} · ${fmtU(st.exp)} par trade</p>${lineChart('eq', pts, { fmt: fmtU, zero: true, color: st.total < 0 ? 'var(--neg)' : 'var(--pos)' })}</section>
    <div class="kpis">
      <div class="kpi"><div class="k">Trades gagnants</div><div class="v">${pct(st.winrate)}</div><div class="d">${st.wins} G · ${st.losses} P · ${st.be} BE</div></div>
      <div class="kpi"><div class="k">Jours gagnants</div><div class="v">${pct(days.length ? green / days.length : null)}</div><div class="d">${green} / ${days.length} jours</div></div>
      <div class="kpi"><div class="k">Profit factor</div><div class="v">${st.pf == null ? '–' : st.pf === Infinity ? '∞' : num(st.pf)}</div><div class="d">gains / pertes</div></div>
      <div class="kpi"><div class="k">Gain / perte moy.</div><div class="v">${ratio == null ? '–' : num(ratio)}</div><div class="d">${st.avgWin == null ? '–' : fmtU(st.avgWin)} / ${st.avgLoss == null ? '–' : fmtU(st.avgLoss)}</div></div>
      <div class="kpi"><div class="k">Pire creux</div><div class="v">${fmtU(-st.dd)}</div><div class="d">depuis un sommet</div></div>
      <div class="kpi"><div class="k">Plan suivi</div><div class="v">${pct(st.plan)}</div><div class="d">${st.plan == null ? 'pas encore noté' : 'en moyenne'}</div></div></div>
    <div class="grid">
      <section class="panel"><div class="panel-h"><h2>Mon score de trading</h2><span class="small muted">sur 100</span></div>
        ${sc ? `<div class="score-wrap"><div class="big ${sc.score >= 60 ? 'pos-t' : sc.score >= 40 ? '' : 'neg-t'}">${sc.score}</div>${radarSvg(sc.axes)}</div>
        <div class="tbl-wrap"><table>${sc.axes.map((a) => `<tr><td>${a[0]}</td><td class="n">${a[2]}</td><td class="n">${Math.round(a[1] * 100)}/100</td></tr>`).join('')}</table></div>` : '<p class="empty">Il faut au moins 5 trades pour calculer ton score.</p>'}</section>
      <section class="panel"><div class="panel-h"><h2>Résultat par jour</h2></div>${barsSvg(days)}</section>
    </div>
    ${(() => { const cs = coach(raw, tradesSorted()).filter((c) => c.lvl === 'neg').sort((a, b) => b.gain - a.gain).slice(0, 3);
      return cs.length ? `<section class="panel"><div class="panel-h"><h2>Conseils du coach</h2><button class="btn sm" data-a="sub" data-k="trading" data-v="coach">Analyse complète</button></div>${cs.map((c, i) => `<div class="prio"><span class="prio-n">${i + 1}</span><div><b>${c.title}</b><p class="small" style="margin:2px 0 0">${c.action}</p></div></div>`).join('')}</section>` : ''; })()}
    ${eventsPanel()}
    <section class="panel"><div class="panel-h"><h2>Derniers trades</h2><button class="btn sm" data-a="sub" data-k="trading" data-v="trades">Tout voir</button></div>${[...raw].reverse().slice(0, 6).map(tradeRow).join('')}</section>
  </div>`}`;
}
function calendarHtml(list, month) {
  const days = new Map(byDay(list).map((d) => [d.date, d])), ym = iso(month).slice(0, 7);
  const first = new Date(month.getFullYear(), month.getMonth(), 1), last = new Date(month.getFullYear(), month.getMonth() + 1, 0);
  const inMonth = [...days.values()].filter((d) => d.date.slice(0, 7) === ym);
  const maxAbs = Math.max(1e-9, ...inMonth.map((d) => Math.abs(d.v)));
  let html = `<div class="cal">${['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim', 'Sem.'].map((x) => `<div class="cal-h">${x}</div>`).join('')}`;
  for (let w = mondayOf(first); w <= last; w = addDays(w, 7)) {
    let wv = 0, wn = 0;
    for (let i = 0; i < 7; i++) {
      const d = addDays(w, i), k = iso(d), x = days.get(k), out = k.slice(0, 7) !== ym, j = S.tjournal[k];
      if (x && !out) { wv += x.v; wn += x.n; }
      const bg = x && !out ? `background:color-mix(in srgb, ${x.v >= 0 ? 'var(--pos)' : 'var(--neg)'} ${Math.round(14 + (36 * Math.abs(x.v)) / maxAbs)}%, var(--surface))` : '';
      html += `<button class="cal-d ${out ? 'out' : ''} ${k === iso(new Date()) ? 'today' : ''}" style="${bg}" data-a="day-open" data-d="${k}" ${out ? 'tabindex="-1"' : ''}>
        <span class="cal-n">${d.getDate()}${j ? '<i class="cal-dot" title="Note de journal"></i>' : ''}</span>${x && !out ? `<span class="cal-v">${fmtU(x.v).replace(' R', 'R').replace(' $', '$')}</span><span class="cal-c">${x.n} tr.</span>` : ''}</button>`;
    }
    html += `<div class="cal-w ${rCls(wv)}">${wn ? `<b>${fmtU(wv).replace(' R', 'R').replace(' $', '$')}</b><span>${wn} tr.</span>` : ''}</div>`;
  }
  return html + '</div>';
}
function vCal() {
  if (!calMonth) { calMonth = new Date(); calMonth.setDate(1); }
  const list = inUnit(filteredTrades(false)), ym = iso(calMonth).slice(0, 7), month = list.filter((t) => t.date.slice(0, 7) === ym);
  const st = tstats(month), days = byDay(month), green = days.filter((d) => d.v > 0).length;
  const notes = Object.keys(S.tjournal).sort().reverse().slice(0, 8);
  return `${dashFilters(false)}
  <section class="panel"><div class="week-nav" style="margin-bottom:10px"><button class="btn" data-a="cal" data-v="-1" aria-label="Mois précédent">←</button><button class="btn" data-a="cal" data-v="0">Ce mois-ci</button><button class="btn" data-a="cal" data-v="1" aria-label="Mois suivant">→</button>
      <h2 style="margin-left:6px">${cap(calMonth.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }))}</h2>${tradesSorted().length ? '<button class="btn sm" data-a="cal" data-v="last">Dernier trade</button>' : ''}</div>
    <p class="small muted" style="margin-top:0">${month.length ? `Mois : <b class="${rCls(st.total)}">${fmtU(st.total)}</b> · ${st.n} trades · ${green}/${days.length} jours gagnants.` : 'Aucun trade ce mois-ci.'} Touche un jour pour voir ses trades et écrire ton journal (plan avant la séance, bilan après).</p>
    <div class="tbl-wrap">${calendarHtml(list, calMonth)}</div></section>
  <section class="panel" style="margin-top:16px"><h2 style="margin-bottom:6px">Mes dernières notes de journal</h2>
    ${notes.length ? notes.map((k) => { const j = S.tjournal[k]; return `<button class="trow" data-a="day-open" data-d="${k}"><span class="chip">${fmtD(parseIso(k), { day: 'numeric', month: 'short', year: '2-digit' })}</span><span class="grow">${esc(j.lesson || j.post || j.pre || 'Note')}</span>${j.mood ? `<span class="chip">humeur ${j.mood}/5</span>` : ''}</button>`; }).join('') : '<p class="empty">Aucune note pour l’instant. Touche un jour du calendrier pour écrire la première.</p>'}</section>`;
}
function openDay(d) { sheet = { kind: 'day', d, j: clone(S.tjournal[d] || {}) }; renderDay(); }
function readDay() { const j = sheet.j; [['pre', 'dj-pre'], ['post', 'dj-post'], ['lesson', 'dj-lesson']].forEach(([k, id]) => { const el = document.getElementById(id); if (el) j[k] = el.value; }); }
function renderDay() {
  const d = sheet.d, j = sheet.j, list = tradesSorted().filter((t) => t.date === d), st = tstats(list), usd = list.map(pnlOf).filter((v) => v != null);
  openSheet(`<div class="sheet-h"><h3>${cap(fmtD(parseIso(d), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }))}</h3>${list.length ? `<span class="chip ${st.total > 0 ? 'pos' : st.total < 0 ? 'neg' : ''}">${fmtR(st.total)}${usd.length ? ' · ' + fmtUSD(sum(usd)) : ''}</span>` : ''}</div>
    ${(() => { const ev = mktOn(d).filter((x) => x.imp === 'fort' || x.kind === 'info'); return ev.length ? `<div class="banner mkt-banner" style="margin-bottom:8px"><b>Annonces ce jour-là :</b> ${ev.map((x) => `${esc(x.name)}${x.at ? ' à ' + hm(x.at) : ''}`).join(' · ')}</div>` : ''; })()}
    ${list.length ? list.map(tradeRow).join('') : '<p class="empty">Aucun trade ce jour-là.</p>'}
    <button class="btn sm" style="margin-top:8px" data-a="tf-new-day">+ Trade ce jour-là</button>
    <div class="fl"><span class="lbl">Humeur et énergie</span><div class="seg">${[1, 2, 3, 4, 5].map((v) => `<button class="${j.mood === v ? 'on' : ''}" data-a="day-mood" data-v="${v}">${v}</button>`).join('')}</div></div>
    <label>Plan avant la séance (biais, niveaux clés, annonces éco)<textarea id="dj-pre">${esc(j.pre || '')}</textarea></label>
    <label style="margin-top:10px">Bilan après la séance<textarea id="dj-post">${esc(j.post || '')}</textarea></label>
    <label style="margin-top:10px">Leçon du jour<input id="dj-lesson" value="${esc(j.lesson || '')}" placeholder="Une phrase à retenir"></label>
    <div class="sheet-actions">${S.tjournal[d] ? '<button class="btn ghost-danger" data-a="day-del">Effacer la note</button>' : ''}<span class="grow"></span><button class="btn" data-a="close">Fermer</button><button class="btn primary" data-a="day-save">Enregistrer</button></div>`);
}
function vPlaybook() {
  const all = tradesSorted(), setups = cfg().setups || [];
  const card = (s) => { const l = all.filter((t) => t.setup === s.id), st = tstats(l);
    return `<section class="panel"><div class="ex-card-h"><input data-setup-name="${s.id}" value="${esc(s.name)}" class="grow" aria-label="Nom du setup"><button class="icon-btn" data-a="setup-del" data-id="${s.id}" aria-label="Supprimer">✕</button></div>
      <div class="kpis" style="grid-template-columns:1fr 1fr;margin:10px 0"><div class="kpi"><div class="k">Trades</div><div class="v">${st.n}</div></div><div class="kpi"><div class="k">Winrate</div><div class="v">${pct(st.winrate)}</div></div>
        <div class="kpi"><div class="k">Total</div><div class="v ${rCls(st.total)}">${fmtR(st.total)}</div></div><div class="kpi"><div class="k">R/trade</div><div class="v ${rCls(st.exp)}">${st.n ? fmtR(st.exp) : '–'}</div></div></div>
      <label>Mes règles pour ce setup (conditions d’entrée, stop, objectif)<textarea data-setup-rules="${s.id}" placeholder="ex : cassure du plus haut de l’ouverture, retest validé en 1 min, stop sous le retest, objectif 2R">${esc(s.rules || '')}</textarea></label></section>`; };
  const none = all.filter((t) => !t.setup || !setupName(t.setup));
  return `<p class="muted" style="margin-top:0">${setups.length === 1 ? 'Ton setup, ses règles et ses résultats réels. Il est appliqué automatiquement à chaque trade.' : 'Tes setups : leurs règles et leurs résultats réels. Choisis le setup de chaque trade dans le formulaire.'}</p>
    <div class="grid">${setups.map(card).join('')}
    <section class="panel"><h2>${setups.length === 1 ? 'Un deuxième setup un jour ?' : 'Ajouter un setup'}</h2><div class="row" style="margin-top:8px"><input id="setup-new" class="grow" style="width:auto" placeholder="ex : Ouverture US"><button class="btn" data-a="setup-add">Ajouter</button></div>
      <p class="small muted">${none.length} trade(s) sans setup.</p>
      <h2 style="margin-top:16px">Mes erreurs suivies</h2><p class="small muted" style="margin-top:2px">À cocher à l’étape 2 d’un trade. Le rapport « Par erreur » montre ce qu’elles te coûtent.</p>
      ${(cfg().mistakes || []).map((m) => `<div class="qrow"><input data-mistake-name="${m.id}" value="${esc(m.name)}" aria-label="Erreur"><button class="icon-btn" data-a="mistake-del" data-id="${m.id}" aria-label="Supprimer">✕</button></div>`).join('')}
      <div class="qrow"><input id="mistake-new" placeholder="Nouvelle erreur"><button class="icon-btn" data-a="mistake-add" aria-label="Ajouter" style="color:var(--accent)">＋</button></div></section>
    ${vConfluences(all)}</div>`;
}

function vConfluences(all) {
  const L = confList(), max = sum(L.map((c) => Number(c.pts) || 0)), graded = all.filter((t) => gradeOf(t));
  const k = scale(), rows = gradesList().map(([g]) => { const st = tstats(graded.filter((t) => gradeOf(t).g === g)); return `<div class="kpi"><div class="k"><span class="chip ${GRADE_CLS[g]}">${g}</span></div><div class="v ${rCls(st.exp)}">${st.n ? fmtR(st.exp) : '–'}</div><div class="d">${st.n} trade${st.n > 1 ? 's' : ''} · ${st.n ? pct(st.winrate) : '–'}</div></div>`; }).join('');
  return `<section class="panel"><h2>Ma note de setup (A+ / A / B / C)</h2>
    <p class="small muted" style="margin-top:2px">À l’étape 2 d’un trade, tu coches les confluences présentes. Note sur 10 = points cochés ÷ ${Number(k.max) || max} × 10, arrondie.</p>
    ${cfg().gradeScale ? `<div class="scale-grid"><label>Score pour 10/10<input type="number" min="1" data-cfg="gradeScale.max" value="${k.max}"></label><label>Trade valide dès<input type="number" min="0" max="10" data-cfg="gradeScale.trade" value="${k.trade}"></label>
      <label>A+ dès<input type="number" min="0" max="10" data-cfg="gradeScale.ap" value="${k.ap}"></label><label>A dès<input type="number" min="0" max="10" data-cfg="gradeScale.a" value="${k.a}"></label><label>B dès<input type="number" min="0" max="10" data-cfg="gradeScale.b" value="${k.b}"></label><label>C dès<input type="number" min="0" max="10" data-cfg="gradeScale.c" value="${k.c}"></label></div>` : `<p class="small muted"><b>A+</b> dès ${k.ap}, <b>A</b> dès ${k.a}, <b>B</b> dès ${k.b}, sinon <b>C</b>.</p>`}
    <div class="kpis" style="grid-template-columns:repeat(auto-fit,minmax(86px,1fr));margin:10px 0">${rows}</div>
    <p class="small muted" style="margin:0 0 8px">R par trade et winrate selon la note${graded.length ? '' : ' (aucun trade noté pour l’instant)'}.</p>
    ${L.map((c) => `<div class="qrow q3"><input data-conf-name="${c.id}" value="${esc(c.name)}" aria-label="Confluence"><input data-conf-pts="${c.id}" type="number" min="0" step="1" value="${Number(c.pts) || 0}" style="width:64px" aria-label="Points"><button class="icon-btn" data-a="conf-del" data-id="${c.id}" aria-label="Retirer">✕</button></div>`).join('')}
    <div class="qrow q3"><input id="conf-new" placeholder="Nouvelle confluence"><input id="conf-pts" type="number" min="0" step="1" value="1" style="width:64px" aria-label="Points"><button class="icon-btn" data-a="conf-add" aria-label="Ajouter" style="color:var(--accent)">＋</button></div></section>`;
}

/* ---------- Calculateur de taille de position ---------- */
const calcState = (() => { try { return JSON.parse(lsGet('calc')) || {}; } catch (e) { return {}; } })();
function riskOfAccount(a) {
  if (!a) return 100;
  return a.riskMode === 'pct' ? ((Number(a.balance) || 0) * (Number(a.risk) || 0)) / 100 : Number(a.risk) || 0;
}
function calcResult() {
  const accs = cfg().accounts || [], a = accs.find((x) => x.id === calcState.account) || accs[0];
  const risk = calcState.risk !== undefined && calcState.risk !== '' ? Number(calcState.risk) : riskOfAccount(a);
  const stop = Number(calcState.stop) || 0, rr = Number(calcState.rr) || 2;
  const rows = Object.entries(ASSETS).map(([k, x]) => {
    const perC = stop * x.pt, n = perC > 0 ? Math.floor((risk / perC) * 10 + 1e-9) / 10 : 0;
    return { k, name: x.name, perC, n, real: n * perC, tp: stop * rr, gain: n * perC * rr };
  });
  return { a, risk, stop, rr, rows };
}
function calcOut() {
  const r = calcResult(), sel = cfg().lastAsset || 'MNQ';
  if (!r.stop) return '<p class="empty">Indique la taille de ton stop en points.</p>';
  return `<div class="tbl-wrap"><table><tr><th>Actif</th><th class="n">Contrats</th><th class="n">Risque</th><th class="n">Objectif</th><th class="n">Gain</th></tr>
    ${r.rows.map((x) => `<tr class="${x.k === sel ? 'calc-sel' : ''}"><td><b>${x.k}</b> <span class="small muted calc-name">${x.name}</span></td>
      <td class="n"><b class="calc-n">${num(x.n, 1)}</b></td><td class="n">${x.n ? fmtUSD(-x.real).replace('−', '') : '<span class="neg-t small">stop trop large</span>'}</td>
      <td class="n">${num(x.tp)} pts</td><td class="n pos-t">${x.n ? fmtUSD(x.gain) : '–'}</td></tr>`).join('')}</table></div>
    <p class="small muted">1 contrat = ${r.rows.map((x) => `${x.k} ${fmtUSD(x.perC).replace('+', '')}`).join(' · ')} pour ${num(r.stop)} pts de stop. Le nombre de contrats est donné au dixième près (sans dépasser ton risque) : à toi de choisir l’arrondi au moment d’entrer.</p>`;
}
const round2 = (v) => Math.round(v * 100) / 100;
const fmtMoney = (v) => (v == null || v === '' || isNaN(Number(v)) ? '–' : Number(v).toLocaleString('fr-FR', { maximumFractionDigits: 2 }) + ' $');
function accProgress(a) {
  const size = Number(a.size) || 25000, target = Number(a.target) || 26250, bal = a.balance == null || a.balance === '' ? null : Number(a.balance);
  const goal = target - size, made = bal == null ? null : bal - size;
  const pctv = bal == null || goal <= 0 ? 0 : Math.max(0, Math.min(1, made / goal));
  return { size, target, bal, goal, made, pct: pctv, left: bal == null ? null : Math.max(0, target - bal), reached: bal != null && bal >= target };
}
const payoutsOf = (a) => (a.payouts || []).slice().sort((x, y) => (x.date < y.date ? 1 : -1));
function accMeter(a) {
  if (a.closed) return '<p class="small muted" style="margin:6px 0 0">Compte terminé, gardé pour l’historique.</p>';
  const p = accProgress(a);
  if (a.phase === 'funded') {
    const pos = payoutsOf(a), tot = sum(pos.map((x) => Number(x.amount) || 0));
    return `<div class="acc-meter"><div class="row" style="justify-content:space-between"><span class="chip pos">Funded</span><span class="small muted">${pos.length} retrait${pos.length > 1 ? 's' : ''} · ${fmtMoney(tot)}</span></div>
      <p class="small muted" style="margin:6px 0 0">Profit au-dessus du capital de départ : <b class="${p.made >= 0 ? 'pos-t' : 'neg-t'}">${p.made == null ? '–' : fmtUSD(p.made)}</b></p></div>`;
  }
  if (p.bal == null) return '<p class="small muted" style="margin:6px 0 0">Indique le solde pour suivre ta progression vers le funded.</p>';
  return `<div class="acc-meter"><div class="row" style="justify-content:space-between"><span class="small"><b>Vers le funded</b> · ${Math.round(p.pct * 100)} %</span><span class="small muted">${p.reached ? 'Objectif atteint' : 'encore ' + fmtMoney(p.left)}</span></div>
    <div class="track"><span style="width:${(p.pct * 100).toFixed(1)}%;background:${p.made < 0 ? 'var(--neg-fill)' : 'var(--accent)'}"></span></div>
    <p class="small muted" style="margin:4px 0 0">${fmtMoney(p.size)} → ${fmtMoney(p.target)} · ${p.made >= 0 ? '+' : '−'}${fmtMoney(Math.abs(p.made))} sur ${fmtMoney(p.goal)}</p></div>`;
}
function accountsStrip() {
  const accs = (cfg().accounts || []).filter((a) => !a.closed); if (!accs.length) return '';
  return `<div class="acc-strip">${accs.map((a) => `<div class="acc-mini"><div class="row" style="justify-content:space-between;flex-wrap:nowrap"><b class="grow" style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(a.name)}</b><span class="chip ${a.phase === 'funded' ? 'pos' : ''}">${a.phase === 'funded' ? 'Funded' : 'Évaluation'}</span></div>
    <div class="acc-bal">${fmtMoney(a.balance)}</div>${accMeter(a)}</div>`).join('')}
    <button class="acc-mini acc-manage" data-a="sub" data-k="trading" data-v="calc"><span>Gérer mes comptes</span><small class="muted">solde, risque, funded, retraits</small></button></div>`;
}
function accCard(a, many) {
  const p = accProgress(a), pos = payoutsOf(a);
  return `<div class="acc-card"><div class="ex-card-h"><input data-acc="${a.id}" data-f="name" value="${esc(a.name)}" class="grow" aria-label="Nom du compte">
      <select data-acc="${a.id}" data-f="phase" style="width:auto" aria-label="Phase"><option value="eval" ${a.phase !== 'funded' ? 'selected' : ''}>Évaluation</option><option value="funded" ${a.phase === 'funded' ? 'selected' : ''}>Funded</option></select>
      ${many ? `<button class="icon-btn" data-a="acc-del" data-id="${a.id}" aria-label="Supprimer">✕</button>` : ''}</div>
    <div class="f2"><label class="small">Solde actuel ($)<input type="number" min="0" step="0.01" inputmode="decimal" data-acc="${a.id}" data-f="balance" value="${a.balance ?? ''}" placeholder="ex : 25 000"></label>
      <label class="small">Risque / trade<span class="row" style="flex-wrap:nowrap;gap:4px"><input type="number" min="0" step="0.25" inputmode="decimal" data-acc="${a.id}" data-f="risk" value="${a.risk}"><select data-acc="${a.id}" data-f="riskMode" style="width:auto"><option value="usd" ${a.riskMode !== 'pct' ? 'selected' : ''}>$</option><option value="pct" ${a.riskMode === 'pct' ? 'selected' : ''}>%</option></select></span></label>
      <label class="small">Capital de départ ($)<input type="number" min="0" step="1000" inputmode="decimal" data-acc="${a.id}" data-f="size" value="${p.size}"></label>
      <label class="small">Objectif funded ($)<input type="number" min="0" step="50" inputmode="decimal" data-acc="${a.id}" data-f="target" value="${p.target}"></label></div>
    ${a.riskMode === 'pct' && !Number(a.balance) ? '<p class="small neg-t" style="margin:6px 0 0">Indique le solde pour calculer un risque en %.</p>' : ''}
    ${accMeter(a)}
    ${a.phase !== 'funded' && p.reached ? `<button class="btn primary block" style="margin-top:10px" data-a="acc-funded" data-id="${a.id}">Passer ce compte en funded</button>` : ''}
    ${a.phase === 'funded' ? `<div class="fl" style="margin-top:10px"><span class="lbl">Retraits</span>
      ${pos.length ? pos.map((x) => `<div class="item"><span class="grow">${fmtD(parseIso(x.date), { day: 'numeric', month: 'short', year: 'numeric' })}</span><b class="pos-t">${fmtMoney(x.amount)}</b><button class="icon-btn" data-a="po-del" data-id="${a.id}" data-po="${x.id}" aria-label="Supprimer le retrait">✕</button></div>`).join('') : '<p class="small muted" style="margin:0">Aucun retrait pour l’instant.</p>'}
      <div class="row" style="margin-top:8px;flex-wrap:nowrap"><input type="date" id="po-date-${a.id}" value="${iso(new Date())}" style="width:auto"><input type="number" min="0" step="1" inputmode="decimal" id="po-amt-${a.id}" placeholder="Montant $" class="grow"><button class="btn" data-a="po-add" data-id="${a.id}">Ajouter</button></div>
      <p class="small muted" style="margin:6px 0 0">Un retrait baisse aussi le solde du compte.</p></div>` : ''}</div>`;
}
function vCalc() {
  const accs = cfg().accounts || [], r = calcResult();
  return `<div class="grid">
    <section class="panel"><h2 style="margin-bottom:10px">Avant d’entrer</h2><div class="stack" style="gap:10px">
      ${accs.length > 1 ? `<label>Compte<select id="calc-account">${accs.map((a) => `<option value="${a.id}" ${r.a && r.a.id === a.id ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select></label>` : ''}
      <div class="f3"><label>Risque ($)<input id="calc-risk" type="number" min="0" step="5" inputmode="decimal" value="${r.risk}"></label>
        <label>Stop (points)<input id="calc-stop" type="number" min="0" step="0.25" inputmode="decimal" value="${calcState.stop || ''}" placeholder="ex : 20" autofocus></label>
        <label>Objectif (RR)<input id="calc-rr" type="number" min="0.5" step="0.5" inputmode="decimal" value="${r.rr}"></label></div>
      <div class="chips">${[5, 10, 15, 20, 30, 40].map((v) => `<button class="chip" data-a="calc-stop" data-v="${v}">${v} pts</button>`).join('')}</div>
      <div id="calc-out">${calcOut()}</div></div></section>
    <section class="panel"><h2>${accs.length > 1 ? 'Mes comptes' : 'Mon compte'}</h2><p class="small muted" style="margin-top:2px">Comptes Lucid 25 000 $ en évaluation : à 26 250 $, passe-les en funded pour noter tes retraits. Chaque nouveau trade réel met le solde à jour tout seul.</p>
      <div class="stack" style="gap:12px;margin:10px 0">${accs.map((a) => accCard(a, accs.length > 1)).join('')}</div>
      <button class="btn" data-a="acc-add">+ Ajouter un compte</button></section></div>`;
}
function onCalcInput() {
  calcState.risk = $('#calc-risk') ? $('#calc-risk').value : calcState.risk;
  calcState.stop = $('#calc-stop') ? $('#calc-stop').value : calcState.stop;
  calcState.rr = $('#calc-rr') ? $('#calc-rr').value : calcState.rr;
  lsSet('calc', JSON.stringify(calcState));
  const o = $('#calc-out'); if (o) o.innerHTML = calcOut();
}

/* ---------- Graphique en ligne (avec survol) ---------- */
function niceTicks(lo, hi, count) {
  const span = hi - lo || 1, raw = span / count, mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => span / s <= count) || 10 * mag;
  const out = []; for (let v = Math.floor(lo / step) * step; v <= hi + step * 0.001; v += step) out.push(Math.round(v * 1e6) / 1e6);
  if (out[out.length - 1] < hi) out.push(out[out.length - 1] + step);
  return out;
}
/* Largeur adaptée à l'écran : le texte des graphiques reste lisible sur téléphone. */
const chartW = () => Math.max(290, Math.min(680, innerWidth - 74));
function lineChart(id, pts, { fmt, zero, color = 'var(--accent)' }) {
  const W = chartW(), H = 230, P = { l: 52, r: 16, t: 14, b: 28 };
  const vs = pts.map((p) => p.v);
  let lo = Math.min(...vs), hi = Math.max(...vs);
  if (zero) { lo = Math.min(0, lo); hi = Math.max(0, hi); }
  if (hi === lo) { hi += 1; lo -= zero ? 0 : 1; }
  const ticks = niceTicks(lo, hi, 4); lo = ticks[0]; hi = ticks[ticks.length - 1];
  const n = pts.length - 1 || 1;
  const x = (i) => P.l + (W - P.l - P.r) * (i / n), y = (v) => P.t + (H - P.t - P.b) * (1 - (v - lo) / (hi - lo));
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.v).toFixed(1)}`).join('');
  const area = `${line}L${x(pts.length - 1).toFixed(1)},${y(lo)}L${x(0)},${y(lo)}Z`, last = pts[pts.length - 1];
  charts[id] = { pts: pts.map((p, i) => ({ ...p, x: x(i), y: y(p.v) })), W };
  const firstL = pts.find((p) => p.label), lastL = [...pts].reverse().find((p) => p.label);
  return `<div class="chart"><svg id="${id}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Courbe, valeur finale ${fmt(last.v)}">
    ${ticks.map((t) => `<line x1="${P.l}" x2="${W - P.r}" y1="${y(t)}" y2="${y(t)}" stroke="var(--line)" stroke-width="1" ${t === 0 && zero ? '' : 'stroke-dasharray="2 4"'}/><text x="${P.l - 8}" y="${y(t) + 4}" text-anchor="end">${fmt(t).replace(' R', '')}</text>`).join('')}
    <defs><linearGradient id="g-${id}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${color}" stop-opacity=".22"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient></defs><path d="${area}" fill="url(#g-${id})"/><path class="draw" pathLength="1" d="${line}" fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
    <circle cx="${x(pts.length - 1)}" cy="${y(last.v)}" r="4.5" fill="${color}" stroke="var(--surface-solid)" stroke-width="2"/>
    ${firstL ? `<text x="${P.l}" y="${H - 8}">${fmtD(parseIso(firstL.label), { day: 'numeric', month: 'short', year: '2-digit' })}</text>` : ''}
    ${lastL ? `<text x="${W - P.r}" y="${H - 8}" text-anchor="end">${fmtD(parseIso(lastL.label), { day: 'numeric', month: 'short', year: '2-digit' })}</text>` : ''}
    <line class="guide" x1="0" x2="0" y1="${P.t}" y2="${H - P.b}" stroke="var(--ink-2)" stroke-width="1" visibility="hidden"/><circle class="hdot" r="5" fill="${color}" stroke="var(--surface-solid)" stroke-width="2" visibility="hidden"/></svg></div>`;
}
function bindCharts() {
  const tip = $('#tip');
  Object.keys(charts).forEach((id) => {
    const svg = document.getElementById(id); if (!svg) return;
    const c = charts[id], guide = $('.guide', svg), dot = $('.hdot', svg);
    const move = (ev) => {
      const r = svg.getBoundingClientRect(), vx = ((ev.clientX - r.left) / r.width) * c.W;
      let best = c.pts[0]; c.pts.forEach((p) => { if (Math.abs(p.x - vx) < Math.abs(best.x - vx)) best = p; });
      guide.setAttribute('x1', best.x); guide.setAttribute('x2', best.x); guide.setAttribute('visibility', 'visible');
      dot.setAttribute('cx', best.x); dot.setAttribute('cy', best.y); dot.setAttribute('visibility', 'visible');
      tip.innerHTML = best.tip; tip.hidden = false;
      tip.style.left = Math.max(8, Math.min(innerWidth - tip.offsetWidth - 8, ev.clientX + 14)) + 'px';
      tip.style.top = Math.max(8, ev.clientY - tip.offsetHeight - 12) + 'px';
    };
    const leave = () => { tip.hidden = true; guide.setAttribute('visibility', 'hidden'); dot.setAttribute('visibility', 'hidden'); };
    svg.addEventListener('pointermove', move); svg.addEventListener('pointerdown', move); svg.addEventListener('pointerleave', leave);
  });
}

/* ---------- Muscu ---------- */
const draft = () => localDraft || S.config.draft || null;
const draftOld = (d) => d.startedAt && Date.now() - d.startedAt > 5 * 3600e3;
function vMuscu() {
  const s = sub.muscu, d = draft();
  return `${hero('Musculation', d && s === 'seance' ? esc(d.name || 'Séance en cours') : { seance: 'Ma séance', historique: 'Historique', progression: 'Progression', poids: 'Poids de corps', exercices: 'Exercices & programmes' }[s])}
    ${subnav('muscu', s, [['seance', d ? 'Séance en cours' : 'Séance'], ['historique', 'Historique'], ['progression', 'Progression'], ['poids', 'Poids'], ['exercices', 'Exercices']])}
    ${{ seance: vSeance, historique: vHisto, progression: vProg, poids: vPoids, exercices: vExos }[s]()}`;
}
function startPanel() {
  const ws = workoutsSorted(), mon = mondayOf(new Date()), n = ws.filter((w) => w.date >= iso(mon)).length;
  return `<section class="panel"><div class="panel-h"><h2>Cette semaine</h2><span class="small muted">${n} séance${n > 1 ? 's' : ''}</span></div>
      <div class="wk-dots">${DAYS.map((x, i) => { const d = iso(addDays(mon, i)), w = ws.find((y) => y.date === d); return `<div class="${w ? 'on' : ''} ${d === iso(new Date()) ? 'today' : ''}" aria-label="${x}${w ? ' : ' + esc(w.name) : ''}"><b>${w ? '✓' : ''}</b><span>${x[0]}</span></div>`; }).join('')}</div></section>
    <section class="panel"><h2>Commencer une séance</h2><div class="tiles">${cfg().templates.map((t) => {
      const last = ws.find((w) => w.name === t.name), ago = last ? -daysUntil(last.date) : null, mus = [...new Set(t.exIds.map((id) => (exDef(id) || {}).group).filter(Boolean))].slice(0, 3).join(', ');
      return `<button class="tile" data-a="wk-start" data-id="${t.id}"><b>${esc(t.name)}</b><span>${esc(mus)}</span><small>${ago == null ? `${t.exIds.length} exercices` : ago <= 0 ? 'aujourd’hui' : ago === 1 ? 'hier' : `il y a ${ago} jours`}</small></button>`; }).join('')}
      <button class="tile free" data-a="wk-start" data-id=""><b>Séance libre</b><span>Choisis tes exercices</span></button></div></section>`;
}
function vSeance() {
  const d = draft();
  if (!d) {
    const ws = workoutsSorted();
    return `<div class="grid">${startPanel()}<section class="panel"><h2 style="margin-bottom:6px">Dernières séances</h2>${ws.length ? ws.slice(0, 5).map((w) => `<div class="item"><span class="grow"><b>${esc(w.name)}</b><div class="small muted">${cap(fmtD(parseIso(w.date)))} · ${(w.exercises || []).length} exercices${w.duration ? ' · ' + fmtH(w.duration) : ''}</div></span></div>`).join('') : '<p class="empty">Aucune séance enregistrée.</p>'}</section></div>`;
  }
  const restOpts = [60, 90, 120, 150, 180].map((v) => `<option value="${v}" ${cfg().rest === v ? 'selected' : ''}>${mmss(v * 1000)}</option>`).join('');
  return `<section class="panel" style="margin-bottom:14px"><div class="f3" style="align-items:end">
      <label>Nom<input data-dr="name" value="${esc(d.name)}"></label><label>Date<input type="date" data-dr="date" value="${d.date}"></label>
      <label>Repos par défaut<select id="rest-default">${restOpts}</select></label></div>
      ${(() => { const all = d.exercises.flatMap((e) => e.sets), ok = all.filter((x) => x.done), vol = sum(ok.map((x) => (Number(x.reps) || 0) * (Number(x.kg) || 0)));
        return all.length ? `<div class="track" style="margin-top:10px" aria-label="Séries faites"><span style="width:${((ok.length / all.length) * 100).toFixed(1)}%;background:var(--accent)"></span></div><p class="small muted" style="margin:6px 0 0"><b>${ok.length} / ${all.length}</b> séries faites${vol ? ` · volume ${num(vol, 0)} kg` : ''}</p>` : ''; })()}
      <p class="small muted" style="margin:10px 0 0">Durée : <b class="mono" id="wk-clock">–</b>${sb && lsGet('push') !== '1' ? ' · Active les notifications (Plus → Réglages) pour être prévenu à la fin du repos, même écran verrouillé.' : ''}</p></section>
    ${d.exercises.map((e, i) => { const lp = lastPerf(e.exId, d.editId), sg = suggestion(e.exId, lp), def = exDef(e.exId) || {};
      return `<div class="ex-card"><div class="ex-card-h"><b class="grow">${esc(exName(e.exId))}</b>
        <button class="icon-btn" data-a="dr-move" data-i="${i}" data-v="-1" aria-label="Monter">↑</button><button class="icon-btn" data-a="dr-move" data-i="${i}" data-v="1" aria-label="Descendre">↓</button><button class="icon-btn" data-a="dr-ex-del" data-i="${i}" aria-label="Retirer">✕</button></div>
        <div class="last">${lp ? `Dernière fois (${fmtD(parseIso(lp.date), { day: 'numeric', month: 'short' })}) : ${fmtSets(lp.sets)}` : 'Première fois sur cet exercice'} · fourchette ${def.repMin || 8}–${def.repMax || 12} reps${/dégressi/i.test(exName(e.exId)) ? '<br>Dégressive : une ligne par palier, en baissant la charge.' : ''}</div>
        ${sg ? `<div class="sugg">${esc(sg)}</div>` : ''}
        <input class="ex-note" data-exnote="${e.exId}" value="${esc(def.note || '')}" placeholder="Note / réglage (ex : cran 5)" aria-label="Note de l’exercice">
        <div class="sets"><span class="hd">N°</span><span class="hd">Reps</span><span class="hd">Charge (kg)</span><span class="hd">Fait</span><span></span>
        ${e.sets.map((st, j) => `<span class="no">${j + 1}</span><input inputmode="numeric" data-ex="${i}" data-set="${j}" data-f="reps" value="${st.reps}" placeholder="reps" aria-label="Répétitions série ${j + 1}"><input inputmode="decimal" data-ex="${i}" data-set="${j}" data-f="kg" value="${st.kg}" placeholder="0" aria-label="Charge série ${j + 1}"><button class="check set-check ${st.done ? 'on' : ''}" data-a="dr-set-done" data-i="${i}" data-j="${j}" aria-label="Série terminée">✓</button><button class="icon-btn" data-a="dr-set-del" data-i="${i}" data-j="${j}" aria-label="Supprimer la série">✕</button>`).join('')}</div>
        <button class="btn sm" style="margin-top:8px" data-a="dr-set-add" data-i="${i}">+ Série</button></div>`; }).join('')}
    <section class="panel"><div class="row"><select id="dr-add-ex" class="grow" style="width:auto">${exOptions()}</select><button class="btn" data-a="dr-ex-add">+ Ajouter l’exercice</button></div>
      <label style="margin-top:12px">Notes<textarea data-dr="note" placeholder="Sensations, douleurs, objectif de la prochaine fois…">${esc(d.note || '')}</textarea></label>
      <div class="sheet-actions"><button class="btn ghost-danger" data-a="dr-cancel">Abandonner</button><span class="grow"></span><button class="btn primary" data-a="dr-finish">Terminer la séance</button></div></section>`;
}
function exOptions(sel) {
  return groupBy(cfg().exercises, (e) => e.group || 'Autres').map(([g, l]) => `<optgroup label="${esc(g)}">${l.map((e) => `<option value="${e.id}" ${e.id === sel ? 'selected' : ''}>${esc(e.name)}</option>`).join('')}</optgroup>`).join('');
}
function vHisto() {
  const ws = workoutsSorted();
  if (!ws.length) return '<section class="panel"><p class="empty">Aucune séance enregistrée pour le moment.</p></section>';
  return `<div class="stack">${ws.map((w) => `<section class="panel"><div class="panel-h"><h2>${esc(w.name)} <span class="muted small" style="font-family:var(--f-body);font-weight:400">· ${cap(fmtD(parseIso(w.date), { weekday: 'long', day: 'numeric', month: 'long' }))}${w.duration ? ' · ' + fmtH(w.duration) : ''}</span></h2>
    <div class="row"><button class="btn sm" data-a="wk-edit" data-id="${w.id}">Modifier</button><button class="btn sm ghost-danger" data-a="wk-del" data-id="${w.id}">Supprimer</button></div></div>
    ${(w.exercises || []).map((e) => `<div class="item"><span class="grow">${esc(exName(e.exId))}</span><span class="mono small">${fmtSets(e.sets)}</span></div>`).join('')}
    ${w.note ? `<p class="small muted">${esc(w.note)}</p>` : ''}</section>`).join('')}</div>`;
}
function volumePanel(monday, title) {
  const v = setsByMuscle(monday), groups = [...new Set(cfg().exercises.map((e) => e.group || 'Autres'))];
  const max = Math.max(22, ...Object.values(v));
  return `<section class="panel"><div class="panel-h"><h2>${title}</h2><span class="small muted">zone verte : 10 à 20 séries</span></div>
    ${groups.map((g) => { const n = v[g] || 0; return `<div class="vol-row"><span>${esc(g)}</span><div class="vol-track"><span class="band" style="left:${(10 / max) * 100}%;width:${(10 / max) * 100}%"></span><span class="fill" style="width:${(n / max) * 100}%"></span></div><span class="mono small ${n >= 10 && n <= 20 ? 'pos-t' : ''}" style="text-align:right">${n}</span></div>`; }).join('')}</section>`;
}
function vProg() {
  const used = new Set(); workoutsSorted().forEach((w) => (w.exercises || []).forEach((e) => used.add(e.exId)));
  const vol = volumePanel(mondayOf(new Date()), 'Séries par muscle cette semaine');
  if (!used.size) return `<div class="stack">${vol}<section class="panel"><p class="empty">Enregistre des séances pour suivre ta progression exercice par exercice.</p></section></div>`;
  if (!progEx || !used.has(progEx)) progEx = [...used][0];
  const hist = workoutsSorted().reverse().map((w) => ({ w, e: (w.exercises || []).find((x) => x.exId === progEx) })).filter((x) => x.e && x.e.sets.length);
  const weighted = hist.some((h) => h.e.sets.some((s) => s.kg > 0));
  const val = (sets) => (weighted ? Math.max(...sets.map(e1rm)) : Math.max(...sets.map((s) => s.reps)));
  let best = 0;
  const rows = hist.map((h) => { const v = val(h.e.sets), pr = v > best && best > 0; best = Math.max(best, v); return { ...h, v, pr }; });
  const pts = rows.map((r) => ({ v: Math.round(r.v * 10) / 10, label: r.w.date, tip: `${fmtD(parseIso(r.w.date), { day: 'numeric', month: 'short' })}<br>${fmtSets(r.e.sets)}<br><b>${weighted ? '1RM estimé ' + fmtKg(r.v) + ' kg' : r.v + ' reps max'}</b>` }));
  const unit = weighted ? (v) => fmtKg(v) + ' kg' : (v) => num(v, 0);
  const bs = bestSet(rows.flatMap((r) => r.e.sets));
  return `<div class="stack">${vol}<section class="panel"><div class="row"><select id="prog-ex" style="width:auto">${[...used].map((id) => `<option value="${id}" ${id === progEx ? 'selected' : ''}>${esc(exName(id))}</option>`).join('')}</select>
      <span class="chip">${rows.length} séance(s)</span>${bs ? `<span class="chip pr">Record : ${bs.reps} reps${bs.kg ? ' à ' + fmtKg(bs.kg) + ' kg' : ''}</span>` : ''}</div></section>
    <section class="panel"><h2 style="margin-bottom:8px">${weighted ? '1RM estimé (formule d’Epley)' : 'Répétitions max sur une série'}</h2>${pts.length > 1 ? lineChart('prog', pts, { fmt: unit, zero: false }) : '<p class="empty">Une deuxième séance sur cet exercice affichera la courbe.</p>'}</section>
    <section class="panel"><div class="tbl-wrap"><table><tr><th>Date</th><th>Séries</th><th class="n">Volume</th><th class="n">${weighted ? '1RM est.' : 'Max'}</th></tr>
      ${[...rows].reverse().map((r) => `<tr><td>${fmtD(parseIso(r.w.date), { day: 'numeric', month: 'short', year: '2-digit' })}</td><td>${fmtSets(r.e.sets)}</td><td class="n">${weighted ? num(sum(r.e.sets.map((s) => s.reps * s.kg)), 0) + ' kg' : sum(r.e.sets.map((s) => s.reps)) + ' reps'}</td><td class="n">${unit(r.v)}${r.pr ? ' <span class="chip pr">PR</span>' : ''}</td></tr>`).join('')}</table></div></section></div>`;
}
function vPoids() {
  const h = Object.entries(S.body).map(([date, b]) => ({ date, kg: Number(b.kg) })).filter((x) => x.kg > 0).sort((a, b) => a.date.localeCompare(b.date));
  const last = h[h.length - 1], prev = h[h.length - 2], first = h[0], goal = Number(cfg().bodyGoal) || null;
  const dkg = (v) => (v == null ? '–' : (v > 0 ? '+' : v < 0 ? '−' : '') + num(Math.abs(v), 1) + ' kg');
  const weeks = last && first && last.date > first.date ? (parseIso(last.date) - parseIso(first.date)) / (7 * 864e5) : 0;
  const pace = weeks >= 1 ? (last.kg - first.kg) / weeks : null; // kg par semaine depuis la 1re pesée
  const left = goal && last ? goal - last.kg : null;
  const eta = left != null && pace && Math.sign(pace) === Math.sign(left) ? Math.ceil(left / pace) : null;
  const ago = last ? Math.round((parseIso(iso(new Date())) - parseIso(last.date)) / 864e5) : null;
  const pts = h.map((x) => ({ v: x.kg, label: x.date, tip: `${fmtD(parseIso(x.date), { weekday: 'short', day: 'numeric', month: 'short' })}<br><b>${num(x.kg, 1)} kg</b>` }));
  return `<div class="stack"><div class="kpis">
      <div class="kpi"><div class="k">Poids actuel</div><div class="v">${last ? num(last.kg, 1) + ' kg' : '–'}</div><div class="d">${last ? fmtD(parseIso(last.date), { day: 'numeric', month: 'short' }) : 'aucune pesée'}</div></div>
      <div class="kpi"><div class="k">Depuis la pesée d’avant</div><div class="v">${prev ? dkg(last.kg - prev.kg) : '–'}</div><div class="d">${prev ? fmtD(parseIso(prev.date), { day: 'numeric', month: 'short' }) : 'la semaine prochaine'}</div></div>
      <div class="kpi"><div class="k">Rythme</div><div class="v">${pace == null ? '–' : dkg(pace)}</div><div class="d">par semaine${pace == null ? ', après 2 pesées' : ''}</div></div>
      <div class="kpi"><div class="k">Objectif</div><div class="v">${goal ? num(goal, 1) + ' kg' : '–'}</div><div class="d">${left != null ? (Math.abs(left) < 0.05 ? 'atteint !' : 'reste ' + dkg(left)) : 'à définir ci-dessous'}${eta ? ` · ≈ ${eta} sem.` : ''}</div></div></div>
    <section class="panel"><h2 style="margin-bottom:8px">Pesée de la semaine</h2>
      <p class="small muted" style="margin-top:0">Une pesée par semaine, toujours le même jour et dans les mêmes conditions : le matin, à jeun, après être passé aux toilettes. Pour une prise de masse propre, vise environ +0,25 à +0,5 kg par semaine.</p>
      ${ago != null && ago >= 7 ? `<div class="bad-box">Dernière pesée il y a ${ago} jours : c’est le moment de te peser.</div>` : ''}
      <div class="row"><input id="bw-date" type="date" value="${iso(new Date())}" style="width:auto"><input id="bw-kg" type="number" step="0.1" min="30" max="250" inputmode="decimal" placeholder="kg" style="width:100px"><button class="btn primary" data-a="bw-add">Enregistrer</button></div>
      <div class="row" style="margin-top:12px"><label style="flex-direction:row;align-items:center;gap:8px">Objectif (kg)<input id="bw-goal" type="number" step="0.5" inputmode="decimal" value="${goal || ''}" style="width:90px"></label></div></section>
    <section class="panel"><h2 style="margin-bottom:8px">Évolution</h2>${pts.length > 1 ? lineChart('bw', pts, { fmt: (v) => num(v, 1) + ' kg', zero: false }) : '<p class="empty">La courbe apparaîtra dès ta 2e pesée.</p>'}
      ${[...h].reverse().slice(0, 12).map((x) => `<div class="item"><span class="grow">${cap(fmtD(parseIso(x.date), { weekday: 'long', day: 'numeric', month: 'long' }))}</span><span class="mono">${num(x.kg, 1)} kg</span><button class="icon-btn" data-a="bw-del" data-d="${x.date}" aria-label="Supprimer">✕</button></div>`).join('')}</section></div>`;
}
function vExos() {
  const c = cfg();
  return `<div class="grid"><section class="panel"><h2>Mes exercices</h2><p class="small muted">La fourchette de reps sert aux suggestions de charge : quand tu atteins le haut sur toutes les séries, l’appli te propose d’ajouter le pas indiqué.</p>
      <div class="ex-row ex-row-h"><span>Nom</span><span>Muscle</span><span>Min</span><span>Max</span><span></span></div>
      ${c.exercises.map((e) => `<div class="ex-row"><input data-exf="name" data-id="${e.id}" value="${esc(e.name)}" aria-label="Nom"><input data-exf="group" data-id="${e.id}" value="${esc(e.group || '')}" aria-label="Muscle"><input type="number" min="1" data-exf="repMin" data-id="${e.id}" value="${e.repMin || 8}" aria-label="Reps min"><input type="number" min="1" data-exf="repMax" data-id="${e.id}" value="${e.repMax || 12}" aria-label="Reps max"><button class="icon-btn" data-a="ex-del" data-id="${e.id}" aria-label="Supprimer">✕</button></div>`).join('')}
      <div class="f2" style="margin-top:12px"><input id="new-ex" placeholder="Nouvel exercice"><input id="new-ex-g" placeholder="Muscle (ex : Dos)"></div>
      <button class="btn" style="margin-top:8px" data-a="ex-add">+ Ajouter l’exercice</button></section>
    <section class="panel"><h2>Mes programmes</h2>
      ${c.templates.map((t) => `<div class="ex-card"><div class="ex-card-h"><input data-tplname="${t.id}" value="${esc(t.name)}" class="grow" aria-label="Nom du programme"><button class="icon-btn" data-a="tpl-del" data-id="${t.id}" aria-label="Supprimer">✕</button></div>
        <div class="chips" style="margin:8px 0">${t.exIds.map((id, i) => `<button class="chip" data-a="tpl-ex-del" data-id="${t.id}" data-i="${i}" title="Retirer">${esc(exName(id))} ✕</button>`).join('') || '<span class="muted small">Aucun exercice</span>'}</div>
        <div class="row"><select id="tpl-add-${t.id}" class="grow" style="width:auto">${exOptions()}</select><button class="btn sm" data-a="tpl-ex-add" data-id="${t.id}">Ajouter</button></div></div>`).join('')}
      <button class="btn" data-a="tpl-add">+ Nouveau programme</button></section></div>`;
}
function renderRest() {
  const el = $('#rest');
  if (!rest) { el.hidden = true; return; }
  const left = rest.end - Date.now();
  el.hidden = false; el.classList.toggle('over', left <= 0);
  el.innerHTML = `<span class="small">${left > 0 ? 'Repos' : 'C’est reparti'}</span><span class="t">${left > 0 ? mmss(left) : '+' + mmss(-left)}</span><button data-a="rest-add" data-v="-15">−15 s</button><button data-a="rest-add" data-v="15">+15 s</button><button data-a="rest-stop" aria-label="Fermer le minuteur">✕</button>`;
}

/* ---------- Études ---------- */
function vEtudes() {
  const s = sub.etudes;
  return `${hero('BUT GEA 2 · GC2F · TPB', s === 'taches' ? 'Tâches & devoirs' : 'Mes notes')}${subnav('etudes', s, [['taches', 'Tâches'], ['notes', 'Notes']])}${s === 'taches' ? vTaches() : vNotes()}`;
}
function vTaches() {
  const today = iso(new Date()), all = tasksList(), open = all.filter((t) => !t.done), done = all.filter((t) => t.done);
  const late = open.filter((t) => t.due && t.due < today).sort((a, b) => a.due.localeCompare(b.due));
  const now0 = open.filter((t) => t.due === today);
  const soon = iso(addDays(new Date(), 14));
  const upAll = open.filter((t) => t.due && t.due > today).sort((a, b) => a.due.localeCompare(b.due));
  const up = upAll.filter((t) => t.due <= soon), later = upAll.filter((t) => t.due > soon);
  const nod = open.filter((t) => !t.due).sort((a, b) => (b.priority === 'haute') - (a.priority === 'haute'));
  const sec = (t, l) => (l.length ? `<p class="lbl" style="margin-top:14px">${t} · ${l.length}</p>${l.map(taskRow).join('')}` : '');
  return `<div class="grid">
    <section class="panel"><h2 style="margin-bottom:6px">Prochains devoirs</h2>${examsList(45)}<p class="small muted">Une tâche « Réviser » est créée automatiquement 2 jours avant chaque devoir.</p></section>
    <section class="panel"><h2>À faire</h2>${open.length ? '' : '<p class="empty">Rien en attente.</p>'}${sec('En retard', late)}${sec('Aujourd’hui', now0)}${sec('À venir', up)}${sec('Plus tard', later)}${sec('Sans date', nod)}
      ${done.length ? `<div class="row" style="margin-top:14px"><button class="btn sm" data-a="toggle-done">${showDone ? 'Masquer' : 'Afficher'} les terminées (${done.length})</button>${showDone ? '<button class="btn sm ghost-danger" data-a="clear-done">Tout effacer</button>' : ''}</div>${showDone ? done.map(taskRow).join('') : ''}` : ''}</section>
    <section class="panel"><h2 style="margin-bottom:10px">Nouvelle tâche</h2><div class="stack" style="gap:10px">
      <label>Intitulé<input id="t-title" placeholder="ex : Dossier d’analyse financière, oral d’espagnol…"></label>
      <div class="f3"><label>Activité<select id="t-act"><option value="">Aucune</option>${actOptions('')}</select></label><label>Échéance<input id="t-due" type="date"></label>
      <label>Priorité<select id="t-prio"><option value="normale">Normale</option><option value="haute">Haute</option></select></label></div>
      ${remindField('t-remind', '')}
      <div><button class="btn primary" data-a="task-add">Ajouter la tâche</button></div></div></section></div>`;
}
function remindField(id, value) {
  const on = lsGet('push') === '1' && 'Notification' in window && Notification.permission === 'granted';
  return `<div><label>Me le rappeler (notification)<input id="${id}" type="datetime-local" value="${esc(value || '')}"></label>
    <div class="chips" style="margin-top:6px"><button class="chip" data-a="remind-preset" data-for="${id}" data-v="soir">Ce soir 20h</button><button class="chip" data-a="remind-preset" data-for="${id}" data-v="demain">Demain 8h</button><button class="chip" data-a="remind-preset" data-for="${id}" data-v="h1">Dans 1 h</button><button class="chip" data-a="remind-preset" data-for="${id}" data-v="">Aucun</button></div>
    ${on ? '' : '<p class="small muted" style="margin:6px 0 0">Active les notifications sur cet appareil : Plus → Réglages → Notifications.</p>'}</div>`;
}
function openTask(id) {
  const t = S.tasks[id]; if (!t) return;
  sheet = { kind: 'task', id };
  openSheet(`<h3>Modifier la tâche</h3><div class="stack" style="gap:10px;margin-top:10px">
    <label>Intitulé<input id="te-title" value="${esc(t.title)}"></label>
    <div class="f3"><label>Activité<select id="te-act"><option value="">Aucune</option>${actOptions(t.activityId)}</select></label><label>Échéance<input id="te-due" type="date" value="${t.due || ''}"></label>
    <label>Priorité<select id="te-prio"><option value="normale">Normale</option><option value="haute" ${t.priority === 'haute' ? 'selected' : ''}>Haute</option></select></label></div>
    ${remindField('te-remind', t.remindAt)}</div>
    <div class="sheet-actions"><button class="btn ghost-danger" data-a="task-del" data-id="${id}">Supprimer</button><span class="grow"></span><button class="btn" data-a="close">Annuler</button><button class="btn primary" data-a="task-save">Enregistrer</button></div>`);
}

function vNotes() {
  const c = cfg(), ueA = c.ues.map((u) => [u, ueAvg(u.id)]), valid = ueA.filter(([, a]) => a != null);
  const general = valid.length ? sum(valid.map(([, a]) => a)) / valid.length : null;
  const anyCoef = c.subjects.some((s) => Object.values(s.coefs || {}).some((x) => Number(x) > 0));
  return `<div class="stack">
    <div class="kpis"><div class="kpi"><div class="k">Moyenne générale</div><div class="v ${noteCls(general)}">${general == null ? '–' : num(general)}</div><div class="d">moyenne des UE</div></div>
      ${ueA.map(([u, a]) => `<div class="kpi"><div class="k">${esc(u.name)}</div><div class="v ${noteCls(a)}">${a == null ? '–' : num(a)}</div><div class="d">${a == null ? 'pas encore de note' : a >= 10 ? 'validée' : 'sous 10'}</div></div>`).join('')}</div>
    ${anyCoef ? '' : '<div class="warn-box">Renseigne les coefficients de chaque matière dans chaque UE (tableau en bas, d’après ton guide des études) pour calculer tes moyennes d’UE.</div>'}
    <div class="grid">${c.subjects.map((s) => { const a = subjAvg(s.id), ns = notesOf(s.id);
      return `<section class="panel"><div class="panel-h"><h2>${esc(s.name)}</h2><span class="mono ${noteCls(a)}" style="font-weight:600">${a == null ? '–' : num(a) + ' / 20'}</span></div>
        <div class="chips">${ns.map((n) => `<span class="note-chip" title="${esc(n.label || '')}">${num(n.value)}/${n.outOf}${n.coef !== 1 ? ' ×' + num(n.coef) : ''}${n.label ? ' · ' + esc(n.label) : ''}<button class="icon-btn" data-a="note-del" data-id="${n.id}" aria-label="Supprimer la note">✕</button></span>`).join('') || '<span class="muted small">Aucune note</span>'}</div>
        <div class="row" style="margin-top:10px;flex-wrap:nowrap"><input id="nv-${s.id}" type="number" step="0.25" inputmode="decimal" placeholder="Note" style="width:74px"><span class="muted">/</span><input id="no-${s.id}" type="number" value="20" inputmode="decimal" style="width:58px">
          <input id="nc-${s.id}" type="number" step="0.5" value="1" inputmode="decimal" style="width:56px" aria-label="Coefficient de la note" title="Coefficient"><input id="nl-${s.id}" placeholder="DS, oral…" class="grow" style="width:auto"><button class="btn sm" data-a="note-add" data-id="${s.id}">+</button></div></section>`; }).join('')}</div>
    <section class="panel"><h2 style="margin-bottom:6px">Coefficients par UE</h2><p class="small muted" style="margin-top:0">Une matière peut compter dans plusieurs UE : mets 0 quand elle ne compte pas.</p>
      <div class="tbl-wrap coef-tbl"><table><tr><th>Matière</th>${c.ues.map((u) => `<th><input data-uename="${u.id}" value="${esc(u.name)}" style="width:86px" aria-label="Nom de l’UE"></th>`).join('')}<th></th></tr>
        ${c.subjects.map((s) => `<tr><td><input data-subname="${s.id}" value="${esc(s.name)}" style="width:230px" aria-label="Nom de la matière"></td>${c.ues.map((u) => `<td><input type="number" min="0" step="0.5" data-coef="${s.id}" data-ue="${u.id}" value="${(s.coefs || {})[u.id] || 0}" aria-label="Coefficient"></td>`).join('')}<td><button class="icon-btn" data-a="sub-del" data-id="${s.id}" aria-label="Supprimer">✕</button></td></tr>`).join('')}</table></div>
      <div class="row" style="margin-top:10px"><input id="sub-new" class="grow" style="width:auto" placeholder="Nouvelle matière"><button class="btn" data-a="sub-add">Ajouter</button><button class="btn" data-a="ue-add">+ UE</button></div></section></div>`;
}

/* ---------- Plus : Revue, Bilan, Réglages ---------- */
function vPlus() {
  const s = sub.plus;
  return `${hero('Vue d’ensemble', { revue: 'Revue de la semaine', bilan: 'Mon bilan', reglages: 'Réglages' }[s])}${subnav('plus', s, [['revue', 'Revue'], ['bilan', 'Bilan'], ['reglages', 'Réglages']])}${{ revue: vRevue, bilan: vBilan, reglages: vReglages }[s]()}`;
}
function vRevue() {
  const monday = addDays(mondayOf(new Date()), reviewOffset * 7), from = iso(monday), to = iso(addDays(monday, 6)), key = from;
  const r = S.reviews[key] || {}, next = addDays(monday, 7);
  const done = weekMinutes(monday);
  const trades = tradesSorted().filter((t) => t.date >= from && t.date <= to && t.source !== 'backtest'), st = tstats(trades);
  const works = workoutsSorted().filter((w) => w.date >= from && w.date <= to);
  const tDone = tasksList().filter((t) => t.done && t.doneAt && t.doneAt >= monday.getTime() && t.doneAt < next.getTime()).length;
  const tLate = tasksList().filter((t) => !t.done && t.due && t.due < iso(new Date())).length;
  const nextExams = allEvents().filter((e) => isExam(e) && e.start >= next.getTime() && e.start < addDays(next, 7).getTime());
  const past = Object.keys(S.reviews).sort().reverse().filter((k) => k !== key).slice(0, 6);
  return `<div class="week-nav"><button class="btn" data-a="rv" data-v="-1" aria-label="Semaine précédente">←</button><button class="btn" data-a="rv" data-v="1" aria-label="Semaine suivante">→</button><h2 style="margin-left:6px">Semaine du ${fmtD(monday, { day: 'numeric', month: 'long' })}</h2>${S.reviews[key] ? '<span class="chip pos">Revue faite</span>' : ''}</div>
  <div class="grid">
    <section class="panel"><h2 style="margin-bottom:6px">Ton temps</h2>
      ${cfg().activities.filter((a) => a.target > 0).map((a) => { const d = done[a.id] || 0, ok = d >= a.target * 60; return `<div class="item"><span class="dot" style="background:${a.color}"></span><span class="grow">${esc(a.name)}</span><span class="mono small">${fmtH(d)} / ${num(a.target, 1)}h</span><span class="chip ${ok ? 'pos' : 'warn'}">${ok ? 'atteint' : 'manque ' + fmtH(a.target * 60 - d)}</span></div>`; }).join('')}
      <div class="item"><span class="dot" style="background:var(--cours)"></span><span class="grow">Cours</span><span class="mono small">${fmtH(edtMinutes(monday))}</span></div></section>
    <section class="panel"><h2 style="margin-bottom:10px">En chiffres</h2><div class="kpis">
      <div class="kpi"><div class="k">Trades réels</div><div class="v">${st.n}</div><div class="d ${rCls(st.total)}">${fmtR(st.total)} · plan ${pct(st.plan)}</div></div>
      <div class="kpi"><div class="k">Séances muscu</div><div class="v">${works.length}</div><div class="d">${sum(works.map((w) => (w.exercises || []).reduce((s, e) => s + e.sets.length, 0)))} séries</div></div>
      <div class="kpi"><div class="k">Tâches terminées</div><div class="v">${tDone}</div><div class="d">${tLate} en retard</div></div></div></section>
    ${trades.length ? (() => {
      const best = [...trades].sort((a, b) => (Number(b.rr) || 0) - (Number(a.rr) || 0))[0], worst = [...trades].sort((a, b) => (Number(a.rr) || 0) - (Number(b.rr) || 0))[0];
      const broken = cfg().questions.map((q) => [q, trades.filter((t) => t.answers && t.answers[q.id] === false).length]).filter(([, n]) => n).sort((a, b) => b[1] - a[1]);
      const usd = trades.map(pnlOf).filter((v) => v != null), emo = trades.filter((t) => NEG_EMO.includes(t.emotion)).length;
      return `<section class="panel"><h2 style="margin-bottom:6px">Ton trading de la semaine</h2>
        ${usd.length ? `<p class="small muted" style="margin-top:0">Résultat : <b class="${rCls(sum(usd))}">${fmtUSD(sum(usd))}</b> · ${st.wins} G · ${st.losses} P · ${st.be} BE</p>` : ''}
        <button class="trow" data-a="tf-open" data-id="${best.id}"><span class="chip pos">Meilleur</span><span class="grow">${cap(fmtD(parseIso(best.date), { weekday: 'long' }))} ${best.time} · ${assetOf(best)}</span><span class="r ${rCls(best.rr)}">${fmtR(best.rr)}</span></button>
        ${worst.id !== best.id ? `<button class="trow" data-a="tf-open" data-id="${worst.id}"><span class="chip neg">Pire</span><span class="grow">${cap(fmtD(parseIso(worst.date), { weekday: 'long' }))} ${worst.time} · ${assetOf(worst)}</span><span class="r ${rCls(worst.rr)}">${fmtR(worst.rr)}</span></button>` : ''}
        ${broken.length ? `<div class="warn-box">Règle la moins respectée : « ${esc(broken[0][0].text)} » (${broken[0][1]} fois). C’est ton objectif n° 1 tout trouvé.</div>` : '<div class="ok-box">Toutes les règles de ton plan ont été respectées cette semaine.</div>'}
        ${emo ? `<p class="small muted">${emo} trade${emo > 1 ? 's' : ''} pris en étant impatient, stressé, frustré ou en FOMO.</p>` : ''}</section>`; })() : ''}
    <section class="panel"><h2 style="margin-bottom:6px">Semaine suivante</h2>
      <p class="small muted" style="margin-top:0">${fmtH(edtMinutes(next))} de cours prévues.</p>
      ${nextExams.length ? nextExams.map((e) => `<div class="bad-box"><b>Devoir : ${esc(examSubject(e))}</b> · ${cap(fmtD(new Date(e.start), { weekday: 'long', day: 'numeric' }))} à ${hm(e.start)}</div>`).join('') : '<p class="empty">Aucun devoir la semaine prochaine.</p>'}</section>
    <section class="panel"><h2>Ton bilan perso</h2>
      <div class="review-q"><span class="lbl">Note ta semaine</span><div class="seg">${[1, 2, 3, 4, 5].map((v) => `<button class="${r.score === v ? 'on' : ''}" data-a="rv-score" data-v="${v}">${v}</button>`).join('')}</div></div>
      <label class="review-q">Ce qui a bien marché<textarea class="refl" id="rv-good">${esc(r.good || '')}</textarea></label>
      <label class="review-q">Ce que je veux améliorer<textarea class="refl" id="rv-improve">${esc(r.improve || '')}</textarea></label>
      <label class="review-q">Mon objectif n° 1 pour la semaine prochaine<textarea class="refl" id="rv-goal">${esc(r.goal || '')}</textarea></label>
      <button class="btn primary" data-a="rv-save">Enregistrer ma revue</button></section>
    ${past.length ? `<section class="panel"><h2 style="margin-bottom:6px">Mes revues précédentes</h2>${past.map((k) => { const x = S.reviews[k]; return `<div class="item"><span class="grow"><b>Semaine du ${fmtD(parseIso(k), { day: 'numeric', month: 'short' })}</b>${x.goal ? `<div class="small muted">Objectif : ${esc(x.goal)}</div>` : ''}</span>${x.score ? `<span class="chip">${x.score}/5</span>` : ''}</div>`; }).join('')}</section>` : ''}
  </div>`;
}
function vBilan() {
  const monday = mondayOf(new Date()), weeks = [3, 2, 1, 0].map((k) => addDays(monday, -7 * k));
  const hist = weeks.map((w) => { const m = weekMinutes(w); m.cours = (m.cours || 0) + edtMinutes(w, true); return m; });
  const coursDone = edtMinutes(monday, true), coursAll = edtMinutes(monday);
  return `<div class="grid">
    <section class="panel"><h2>Cette semaine</h2><p class="small muted" style="margin-top:2px">Barre pleine : temps réalisé · barre claire : temps prévu dans ta semaine type</p>${goalBars(monday, true)}
      ${coursAll ? `<div class="goal"><div class="goal-h"><span class="row"><span class="dot" style="background:var(--cours)"></span>Cours (emploi du temps)</span><span class="mono small">${fmtH(coursDone)} / ${fmtH(coursAll)}</span></div><div class="track"><span style="width:${(coursDone / coursAll) * 100}%;background:var(--cours)"></span></div></div>` : ''}</section>
    ${volumePanel(monday, 'Muscu : séries par muscle')}
    <section class="panel" style="grid-column:1/-1"><h2 style="margin-bottom:8px">4 dernières semaines</h2><div class="tbl-wrap"><table>
      <tr><th>Activité</th>${weeks.map((w) => `<th class="n">${fmtD(w, { day: 'numeric', month: 'short' })}</th>`).join('')}<th class="n">Objectif</th></tr>
      ${cfg().activities.map((a) => `<tr><td><span class="row"><span class="dot" style="background:${a.color}"></span>${esc(a.name)}</span></td>${hist.map((h) => `<td class="n">${h[a.id] ? fmtH(h[a.id]) : '–'}</td>`).join('')}<td class="n muted">${a.target ? num(a.target, 1) + 'h' : '–'}</td></tr>`).join('')}
      <tr><td><b>Total</b></td>${hist.map((h) => `<td class="n"><b>${fmtH(sum(Object.values(h)))}</b></td>`).join('')}<td></td></tr></table></div></section></div>`;
}
function pushPanel() {
  if (!sb) return '<p class="small muted">Les notifications nécessitent la synchronisation.</p>';
  const supported = 'Notification' in window && 'serviceWorker' in navigator && 'PushManager' in window;
  if (!supported) return `<p class="small muted">${isIOS() && !isStandalone() ? 'Sur iPhone, ouvre l’appli depuis son icône de l’écran d’accueil (pas depuis Safari) pour activer les notifications.' : 'Ce navigateur ne gère pas les notifications.'}</p>`;
  const perm = Notification.permission, on = perm === 'granted' && lsGet('push') === '1';
  return `<p class="small muted">Reçois une notification à l’heure du rappel de chaque tâche, la veille de chaque devoir à 18h, et la veille du CPI et des résultats des 9 plus grosses entreprises du Nasdaq / S&P 500 à 19h. À activer sur chaque appareil (téléphone et ordinateur).</p>
    ${on ? '<div class="ok-box">Notifications activées sur cet appareil.</div>' : perm === 'denied' ? '<div class="warn-box">Notifications bloquées : autorise-les dans les réglages de l’appareil (iPhone : Réglages → Notifications → Organisation).</div>' : ''}
    <div class="row" style="margin-top:8px">${on ? '' : '<button class="btn primary" data-a="push-enable">Activer sur cet appareil</button>'}${on ? '<button class="btn" data-a="push-test">Envoyer une notification de test</button>' : ''}</div>`;
}
function vReglages() {
  const c = cfg(), info = edtInfo(), theme = lsGet('theme') || 'auto';
  return `<div class="grid">
    <section class="panel" id="edt-settings"><h2>Emploi du temps (UPPlanning)</h2>
      ${info ? `<div class="ok-box">${info.count} cours, jusqu’à la semaine du ${fmtD(parseIso(info.to), { day: 'numeric', month: 'short' })}. ${info.auto ? 'Mise à jour automatique' : 'Import manuel'} : ${fmtD(new Date(info.last), { day: 'numeric', month: 'short' })} à ${hm(info.last)}.</div>` : '<div class="warn-box">Aucun emploi du temps pour l’instant.</div>'}
      ${edtError ? `<div class="warn-box">Mise à jour automatique en échec : ${esc(edtError)}</div>` : ''}
      <p class="small muted">${sb ? 'Ton emploi du temps se recharge tout seul toutes les 6 heures depuis UPPlanning.' : 'Active la synchronisation pour la mise à jour automatique, ou importe un fichier .ics.'}</p>
      <div class="row" style="margin:10px 0">${sb ? '<button class="btn primary" data-a="edt-refresh">Mettre à jour maintenant</button>' : ''}<button class="btn" data-a="ics-import">Importer un fichier .ics</button></div>
      <label>Masquer les cours contenant (séparés par des virgules)<input data-cfg="edtHide" value="${esc(c.edtHide)}" placeholder="ex : Allemand, Italien, TPA"></label></section>
    ${agendaPanel()}
    <section class="panel"><h2>Notifications</h2>${pushPanel()}${(() => { const e = earnList()[0]; return e ? `<p class="small muted" style="margin-top:10px">Résultats des 9 plus grosses capitalisations, emploi US, Fed : rappel la veille à 19:00 (tout est dans Trading → News). Prochains résultats : ${esc(e.name)}, ${fmtD(parseIso(e.date), { weekday: 'long', day: 'numeric', month: 'long' })}${e.at ? ' à ' + hm(e.at) : ''}.</p>` : ''; })()}${(() => { const up = cpiUpcoming(); return up.length ? `<p class="small muted" style="margin-top:10px">Annonce du CPI américain : rappel la veille à 19:00. Prochaine : ${fmtD(cpiTime(up[0]), { weekday: 'long', day: 'numeric', month: 'long' })} à ${hm(cpiTime(up[0]))}.</p>${up.length <= 3 ? '<div class="warn-box">Plus que ' + up.length + ' date(s) CPI connues : demande à Claude d’ajouter le calendrier de l’année suivante.</div>' : ''}` : '<div class="warn-box">Plus aucune date CPI connue : demande à Claude d’ajouter le calendrier de l’année suivante.</div>'; })()}</section>
    <section class="panel"><h2>Apparence</h2><div class="tabs2" style="margin-top:10px">${[['auto', 'Automatique'], ['light', 'Clair'], ['dark', 'Sombre']].map(([v, l]) => `<button class="${theme === v ? 'on' : ''}" data-a="theme-set" data-v="${v}">${l}</button>`).join('')}</div></section>
    <section class="panel"><h2>Règles de trading</h2><p class="small muted">Utilisées pour t’alerter quand tu enregistres un trade réel.</p>
      <div class="f2"><label>Trades max / jour<input type="number" min="1" data-cfg="rules.maxTrades" value="${c.rules.maxTrades}"></label><label>Perte max / jour (R)<input type="number" min="0.5" step="0.5" data-cfg="rules.maxLossR" value="${c.rules.maxLossR}"></label>
</div>
      ${sessionsOf().map((x, i) => `<div class="f2" style="margin-top:8px"><label>${esc(x.name)} : début<input type="time" data-cfg="rules.sessions.${i}.start" value="${x.start}"></label><label>Fin<input type="time" data-cfg="rules.sessions.${i}.end" value="${x.end}"></label></div>`).join('')}
      <p class="lbl" style="margin-top:14px">Questions posées après chaque trade</p>
      ${c.questions.map((q) => `<div class="qrow"><input data-q="${q.id}" value="${esc(q.text)}" aria-label="Question"><button class="icon-btn" data-a="q-del" data-id="${q.id}" aria-label="Supprimer">✕</button></div>`).join('')}
      <div class="qrow"><input id="new-q" placeholder="Nouvelle question (Oui = règle respectée)"><button class="icon-btn" data-a="q-add" aria-label="Ajouter" style="color:var(--accent)">＋</button></div></section>
    <section class="panel"><h2>Mes activités</h2><p class="small muted">Objectif : heures visées par semaine (0 = pas d’objectif).</p>
      ${c.activities.map((a) => `<div class="act-row"><input type="color" data-act="${a.id}" data-f="color" value="${a.color}" aria-label="Couleur"><input data-act="${a.id}" data-f="name" value="${esc(a.name)}" aria-label="Nom"><input type="number" min="0" step="0.5" data-act="${a.id}" data-f="target" value="${a.target}" aria-label="Objectif en heures"><button class="icon-btn" data-a="act-del" data-id="${a.id}" aria-label="Supprimer">✕</button></div>`).join('')}
      <button class="btn" data-a="act-add">+ Ajouter une activité</button></section>
    <section class="panel"><h2>Mon compte et mes données</h2>
      <p class="small muted">${mode === 'sync' || mode === 'offline' ? `Connecté${user && user.email ? ' : ' + esc(user.email) : ''}. Tes données sont synchronisées entre ton téléphone et ton ordinateur.` : 'Tes données sont enregistrées sur cet appareil uniquement.'}</p>
      <div class="row"><button class="btn" data-a="export">Copier une sauvegarde</button><button class="btn" data-a="import">Restaurer une sauvegarde</button>${sb ? '<button class="btn ghost-danger" data-a="logout">Se déconnecter</button>' : ''}</div>
      <div class="row" style="margin-top:10px"><button class="btn ghost-danger" data-a="reset-week">Vider la semaine type</button></div></section></div>`;
}

/* =========================================================
   Feuilles (modales)
   ========================================================= */
let sheet = null, confirmFn = null;
function openSheet(html) { $('#sheet').innerHTML = html; $('#sheet-wrap').hidden = false; }
function closeSheet() {
  if (sheet && sheet.kind === 'trade' && !sheet.saved && (sheet.uploaded || []).length && sb) sb.storage.from(PHOTO_BUCKET).remove(sheet.uploaded);
  $('#sheet-wrap').hidden = true; $('#sheet').innerHTML = ''; sheet = null; confirmFn = null;
}
function askConfirm(msg, yes, fn) {
  sheet = null; confirmFn = fn;
  openSheet(`<h3>${esc(msg)}</h3><div class="sheet-actions"><span class="grow"></span><button class="btn" data-a="close">Annuler</button><button class="btn danger-solid" data-a="confirm-yes">${esc(yes)}</button></div>`);
}
let toastT;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 3400); }

function openBlock(id, day, key) {
  key = id ? ((cfg().vacBlocks || []).some((x) => x.id === id) ? 'vacBlocks' : 'blocks') : key || 'blocks';
  const b = id ? findBlock(id) : { activityId: 'revis', day: day ?? 0, start: '18:00', end: '19:00', title: '' };
  if (!b) return;
  sheet = { kind: 'block', id, key };
  openSheet(`<h3>${id ? 'Modifier le créneau' : 'Nouveau créneau perso'}${key === 'vacBlocks' ? ' · vacances' : ''}</h3><p class="small muted" style="margin-top:2px">${key === 'vacBlocks' ? 'Planning des vacances : il se répète chaque semaine de vacances.' : 'Il se répète chaque semaine de cours.'} Pour la muscu, mets le nom du programme (Push, Pull…) dans le détail pour démarrer la séance en un clic.</p>
    <div class="stack" style="gap:10px;margin-top:10px"><label>Activité<select id="b-act">${actOptions(b.activityId)}</select></label>
    <label>Jour<select id="b-day">${DAYS.map((d, i) => `<option value="${i}" ${i === b.day ? 'selected' : ''}>${d}</option>`).join('')}</select></label>
    <div class="f2"><label>Début<input type="time" id="b-start" value="${b.start}"></label><label>Fin<input type="time" id="b-end" value="${b.end}"></label></div>
    <label>Détail<input id="b-title" value="${esc(b.title)}" placeholder="ex : Push, entraînement club…"></label></div><p class="err" id="b-err"></p>
    <div class="sheet-actions">${id ? '<button class="btn ghost-danger" data-a="blk-del">Supprimer</button>' : ''}<span class="grow"></span><button class="btn" data-a="close">Annuler</button><button class="btn primary" data-a="blk-save">Enregistrer</button></div>`);
}

/* ---- Trade ---- */
const newTrade = () => ({ date: iso(new Date()), time: hm(Date.now()), setup: (cfg().setups || []).length === 1 ? cfg().setups[0].id : '', account: cfg().lastAccount || ((cfg().accounts || [])[0] || {}).id || '', asset: cfg().lastAsset || 'MNQ', photos: [], source: 'reel', order: '', trend: '', result: '', rr: '', contracts: '', points: '', answers: {}, emotion: '', note: '' });
function openTrade(id) {
  const t = id ? clone(S.trades[id]) : newTrade(); if (!t) return;
  t.answers = t.answers || {}; t.source = t.source || 'reel'; t.asset = assetOf(t); t.photos = t.photos || [];
  ['rr', 'contracts', 'points', 'pnl'].forEach((k) => { if (t[k] == null) t[k] = ''; });
  t.mistakes = t.mistakes || []; t.setup = t.setup || '';
  if (!Array.isArray(t.conf)) t.conf = id ? null : [];
  t.target = t.target == null ? '' : t.target; t.after = t.after || '';
  sheet = { kind: 'trade', step: 1, id: id || null, t, err: '' }; renderTrade();
}
function readTrade() {
  const t = sheet && sheet.t; if (!t) return;
  ['date', 'time', 'rr', 'contracts', 'points'].forEach((k) => { const el = document.getElementById('tf-' + k); if (el) t[k] = el.value; });
  const u = document.getElementById('tf-usd'); if (u) t.pnl = u.value;
  const n = document.getElementById('tf-note'); if (n) t.note = n.value;
  const tg = document.getElementById('tf-target'); if (tg) t.target = tg.value;
}
function pnlText(t) {
  const p = Math.abs(Number(t.points)), c = Number(t.contracts) || 1;
  const pt = ASSETS[assetOf(t)].pt;
  if (!p) return `${assetOf(t)} : 1 point = ${num(pt)} $ par contrat.`;
  const sign = t.result === 'Perte' ? -1 : t.result === 'BE' ? 0 : 1;
  return `P&L estimé : ${sign < 0 ? '−' : sign > 0 ? '+' : ''}${num(sign === 0 ? 0 : p * pt * c)} $ (${num(p)} pts × ${num(pt)} $ × ${c} contrat${c > 1 ? 's' : ''})`;
}
function tradeWarnings(t) {
  if (t.source === 'backtest') return '';
  const R = cfg().rules, others = tradesOn(t.date, sheet.id), r = sum(others.map((x) => x.rr)), out = [];
  if (others.length >= R.maxTrades) out.push(`Tu as déjà pris ${others.length} trade(s) ce jour-là, ta limite est de ${R.maxTrades}.`);
  if (r <= -R.maxLossR) out.push(`Ta perte du jour atteint déjà ${fmtR(r)} (limite ${R.maxLossR} R).`);
  if (t.time && sessionOf(t.time) === 'Hors horaires') out.push(`${t.time} est en dehors de tes horaires de trading (${windowsTxt()}).`);
  const red = redNear(t.date, t.time);
  if (red) out.push(`Annonce forte à ${hm(red.at)} : ${esc(red.name)}. Un trade pris juste autour d’une annonce, c’est un pari sur la volatilité, pas ton setup.`);
  return out.map((w) => `<div class="warn-box">${w}</div>`).join('');
}
function renderTrade() {
  const t = sheet.t, step = sheet.step;
  const seg = (k, opts, extra = '') => `<div class="seg ${extra}">${opts.map(([v, l]) => `<button type="button" class="${t[k] === v ? 'on' : ''}" data-a="tf-set" data-k="${k}" data-v="${v}">${l}</button>`).join('')}</div>`;
  const sg = t.result === 'Perte' ? '−' : t.result === 'Gain' ? '+' : '';
  const mag = (v) => (v === '' || v == null || isNaN(Number(v)) ? '' : Math.abs(Number(v)));
  const signed = (id, v, attrs) => `<span class="signed ${sg === '−' ? 'neg' : sg === '+' ? 'pos' : ''}"><i aria-hidden="true">${sg}</i><input id="${id}" type="number" min="0" inputmode="decimal" value="${mag(v)}" ${attrs}></span>`;
  const steps = `<div class="steps"><span class="${step === 1 ? 'on' : ''}">1 · Le trade</span><span class="${step === 2 ? 'on' : ''}">2 · Ton plan</span><span class="${step === 3 ? 'on' : ''}">3 · Bilan</span></div>`;
  if (step === 1) {
    openSheet(`<div class="sheet-h"><h3>${sheet.id ? 'Modifier le trade' : 'Nouveau trade'}</h3><span class="chip mono">${assetOf(t)} · ${ASSETS[assetOf(t)].name}</span></div>${steps}
      <div class="fl"><span class="lbl">Actif</span>${seg('asset', Object.keys(ASSETS).map((k) => [k, k]))}</div>
      <div class="fl"><span class="lbl">Type</span>${seg('source', [['reel', 'Trade réel'], ['backtest', 'Backtest']])}</div>
      <div class="f2"><label>Date<input id="tf-date" type="date" value="${t.date}"></label><label>Heure d’entrée<input id="tf-time" type="time" value="${t.time}"></label></div>
      <div class="fl"><span class="lbl">Ordre</span>${seg('order', [['Long', '↑ Long (achat)'], ['Short', '↓ Short (vente)']])}</div>
      <div class="fl"><span class="lbl">Tendance</span>${seg('trend', TRENDS)}</div>
      <div class="fl"><span class="lbl">Résultat</span>${seg('result', [['Gain', 'Gain'], ['Perte', 'Perte'], ['BE', 'Break-even']], 'yn')}</div>
      <div class="f3"><label>RR obtenu${signed('tf-rr', t.rr, `step="0.1" placeholder="ex : 2" ${t.result === 'BE' ? 'disabled' : ''}`)}</label>
        <label>Contrats<input id="tf-contracts" type="number" min="1" inputmode="numeric" value="${t.contracts}" placeholder="1"></label>
        <label>Points<input id="tf-points" type="number" step="0.25" inputmode="decimal" value="${t.points}" placeholder="facultatif"></label></div>
      <label style="margin-top:10px">P&L en $ (frais compris, facultatif)${signed('tf-usd', t.pnl, 'step="0.01" placeholder="calculé avec les points si vide"')}</label>
      <p class="small muted" style="margin:6px 0 0">Tape les montants sans signe : le « − » est ajouté tout seul quand le résultat est « Perte ».</p>
      ${t.result === 'Perte' || t.result === 'BE' ? `<div class="after-box"><div class="f2"><label>RR visé (ton objectif)<input id="tf-target" type="number" min="0" step="0.1" inputmode="decimal" value="${esc(String(t.target))}" placeholder="ex : 2"></label><span></span></div>
        <div class="fl"><span class="lbl">Après ta sortie, le prix a-t-il atteint ton objectif ?</span>${seg('after', [['oui', 'Oui'], ['non', 'Non'], ['', 'Je ne sais pas']])}</div>
        <p class="small muted" style="margin:4px 0 0">Ça sert au rapport « Stop et break-even » : savoir si ton stop est trop serré ou si tu sors à BE trop tôt.</p></div>` : ''}
      ${(cfg().setups || []).length > 1 ? `<div class="fl"><span class="lbl">Setup (playbook)</span>${seg('setup', [['', 'Aucun'], ...cfg().setups.map((x) => [x.id, esc(x.name)])])}</div>` : ''}
      ${(cfg().accounts || []).length > 1 ? `<div class="fl"><span class="lbl">Compte</span>${seg('account', cfg().accounts.filter((x) => !x.closed || x.id === t.account).map((x) => [x.id, esc(x.name)]))}</div>` : ''}
      <p class="small muted" id="tf-pnl">${pnlText(t)}</p>
      <div class="fl"><span class="lbl">Photos du graphique</span>${photoStrip(t.photos, true)}
        ${sb ? `<label class="btn sm" style="margin-top:8px">${sheet.uploading ? 'Envoi en cours…' : '+ Ajouter une photo'}<input type="file" id="tf-photo-input" accept="image/*" multiple hidden></label>` : '<p class="small muted">Les photos nécessitent la synchronisation.</p>'}</div>
      ${tradeWarnings(t)}<p class="err">${esc(sheet.err)}</p>
      <div class="sheet-actions">${sheet.id ? '<button class="btn ghost-danger" data-a="tf-del">Supprimer</button>' : ''}<span class="grow"></span><button class="btn" data-a="close">Annuler</button><button class="btn primary" data-a="tf-next">Suivant : mon plan</button></div>`);
  } else if (step === 2) {
    openSheet(`<div class="sheet-h"><h3>As-tu suivi ton plan ?</h3><span class="chip ${t.result === 'Gain' ? 'pos' : t.result === 'Perte' ? 'neg' : ''}">${fmtR(Number(t.rr))}</span></div>${steps}
      <p class="small muted" style="margin:0">Réponds honnêtement : c’est ce qui rend tes statistiques utiles.</p>
      ${(() => { const g = gradeOf({ conf: t.conf || [] }); return `<div class="fl"><div class="row" style="justify-content:space-between"><span class="lbl">Qualité du setup : coche les confluences présentes</span>${Array.isArray(t.conf) && g ? `<span class="chip ${GRADE_CLS[g.g]}">${g.g} · ${g.note}/10</span>` : '<span class="chip">pas noté</span>'}</div>
        ${Array.isArray(t.conf) && g && scale().trade ? `<p class="small ${g.ok ? 'pos-t' : 'neg-t'}" style="margin:4px 0 0">${g.ok ? '✅ Trade valide selon ton barème' : `❌ Pas de trade : ton barème demande au moins ${scale().trade}/10`}</p>` : ''}
        <div class="conf-list">${confList().map((c) => `<button type="button" class="conf ${(t.conf || []).includes(c.id) ? 'on' : ''}" data-a="tf-conf" data-v="${c.id}"><span class="conf-box" aria-hidden="true"></span><span class="grow">${esc(c.name)}</span><span class="small muted">+${Number(c.pts) || 0}</span></button>`).join('')}</div></div>`; })()}
      ${cfg().questions.map((q, i) => `<div class="q"><p>${i + 1}. ${esc(q.text)}</p><div class="seg yn"><button class="${t.answers[q.id] === true ? 'on yes' : ''}" data-a="tf-ans" data-q="${q.id}" data-v="1">Oui</button><button class="${t.answers[q.id] === false ? 'on no' : ''}" data-a="tf-ans" data-q="${q.id}" data-v="0">Non</button></div></div>`).join('')}
      <div class="fl"><span class="lbl">Erreurs commises (facultatif)</span><div class="chips">${(cfg().mistakes || []).map((m) => `<button class="chip ${t.mistakes.includes(m.id) ? 'on' : ''}" data-a="tf-mistake" data-v="${m.id}">${esc(m.name)}</button>`).join('')}</div></div>
      <div class="fl"><span class="lbl">Ton état émotionnel pendant le trade</span><div class="chips">${EMOTIONS.map((e) => `<button class="chip ${t.emotion === e ? 'on' : ''}" data-a="tf-set" data-k="emotion" data-v="${e}">${e}</button>`).join('')}</div></div>
      ${t.autoNote && !t.fromTradovate ? `<div class="ok-box small"><b>Importé de ton historique.</b> ${esc(t.autoNote)}</div>` : t.autoNote ? `<div class="ok-box small"><b>Ajouté automatiquement depuis Tradovate.</b> ${esc(t.autoNote)}<br>Ajoute ton commentaire ci-dessous et coche « Prise de liquidité Bookmap » si tu l’avais : il sera recopié dans TradeFlow.</div>` : ''}
      <label>Note (ce que tu as vu, ce que tu retiens)<textarea id="tf-note">${esc(t.note || '')}</textarea></label><p class="err">${esc(sheet.err)}</p>
      <div class="sheet-actions"><button class="btn" data-a="tf-back">Retour</button><span class="grow"></span><button class="btn primary" data-a="tf-save">Enregistrer le trade</button></div>`);
  } else {
    const all = tradesSorted(), broken = cfg().questions.filter((q) => t.answers[q.id] === false);
    const R = cfg().rules, day = tradesOn(t.date), rDay = sum(day.map((x) => x.rr));
    const lines = broken.map((q) => { const yes = tstats(all.filter((x) => x.answers && x.answers[q.id] === true)), no = tstats(all.filter((x) => x.answers && x.answers[q.id] === false));
      return `<div class="bad-box"><b>${esc(q.text)}</b><br><span class="small">Historique : respectée ${yes.n ? fmtR(yes.exp) : '–'} / trade · non respectée ${fmtR(no.exp)} / trade (${no.n} fois)</span></div>`; }).join('');
    openSheet(`<div class="sheet-h"><h3>Trade enregistré</h3></div>${steps}
      <div class="row" style="gap:18px;margin:6px 0 10px"><div><div class="lbl">Plan suivi</div><div class="score ${t.planScore === 1 ? 'pos-t' : t.planScore >= 0.7 ? '' : 'neg-t'}">${pct(t.planScore)}</div></div><div><div class="lbl">Résultat</div><div class="score ${rCls(t.rr)}">${fmtR(t.rr)}</div></div>${gradeOf(t) ? `<div><div class="lbl">Setup</div><div class="score">${gradeOf(t).g} <span class="small muted">${gradeOf(t).note}/10</span></div></div>` : ''}</div>
      ${sheet.balNote ? `<div class="ok-box">${sheet.balNote}</div>` : ''}
      ${(t.photos || []).length ? photoStrip(t.photos, false) : ''}
      ${broken.length ? `<p style="margin:0 0 4px">${broken.length} écart(s) avec ton plan :</p>${lines}` : '<div class="ok-box">Plan suivi à 100 %. Quel que soit le résultat, c’est un trade bien exécuté.</div>'}
      ${t.source === 'backtest' ? '' : day.length >= R.maxTrades || rDay <= -R.maxLossR ? `<div class="bad-box"><b>Limite du jour atteinte</b> (${day.length} trades, ${fmtR(rDay)}). Arrête de trader aujourd’hui.</div>` : `<p class="small muted">Aujourd’hui : ${day.length} trade(s), ${fmtR(rDay)}.</p>`}
      <div class="sheet-actions"><span class="grow"></span><button class="btn primary" data-a="close">Fermer</button></div>`);
  }
}

/* ---- Photos des trades (Supabase Storage, dossier privé) ---- */
const PHOTO_BUCKET = 'trade-photos';
const photoUrls = {}, photoTried = new Set();
function photoStrip(paths, editable) {
  paths = paths || [];
  if (!paths.length) return editable ? '<p class="small muted" style="margin:0">Aucune photo.</p>' : '';
  const missing = paths.filter((p) => !photoUrls[p] && !photoTried.has(p));
  if (missing.length) ensurePhotoUrls(missing);
  return `<div class="photos">${paths.map((p) => `<span class="ph"><button class="ph-img" data-a="photo-view" data-p="${esc(p)}" aria-label="Agrandir la photo">${photoUrls[p] ? `<img src="${esc(photoUrls[p])}" alt="Graphique du trade">` : '<span class="small muted">…</span>'}</button>${editable ? `<button class="ph-del" data-a="tf-photo-del" data-p="${esc(p)}" aria-label="Retirer la photo">✕</button>` : ''}</span>`).join('')}</div>`;
}
async function ensurePhotoUrls(paths) {
  if (!sb) return;
  paths.forEach((p) => photoTried.add(p));
  const { data } = await sb.storage.from(PHOTO_BUCKET).createSignedUrls(paths, 3600);
  (data || []).forEach((d) => { if (d.signedUrl) photoUrls[d.path] = d.signedUrl; });
  if (sheet && sheet.kind === 'trade') renderTrade();
}
function loadImg(file) {
  return new Promise((res, rej) => { const u = URL.createObjectURL(file), i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('image illisible')); i.src = u; });
}
async function compressImage(file) {
  const img = await loadImg(file), s = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(img.src);
  return new Promise((r) => c.toBlob(r, 'image/jpeg', 0.82));
}
async function uploadPhotos(files) {
  if (!sb || !user || !sheet || sheet.kind !== 'trade') return;
  readTrade();
  const sh = sheet, t = sh.t;
  sh.tradeId = sh.id || sh.tradeId || uid();
  sh.uploading = (sh.uploading || 0) + files.length; renderTrade();
  for (const f of files) {
    try {
      const blob = await compressImage(f), path = `${user.id}/${sh.tradeId}/${uid()}.jpg`;
      const { error } = await sb.storage.from(PHOTO_BUCKET).upload(path, blob, { contentType: 'image/jpeg' });
      if (error) throw error;
      (t.photos = t.photos || []).push(path); (sh.uploaded = sh.uploaded || []).push(path);
      photoUrls[path] = URL.createObjectURL(blob);
    } catch (e) { toast('Envoi de la photo impossible : ' + (e.message || e)); }
    sh.uploading--;
    if (sheet === sh) renderTrade();
  }
}
function showPhoto(p) {
  let v = $('#viewer');
  if (!v) { v = document.createElement('div'); v.id = 'viewer'; v.className = 'viewer'; v.addEventListener('click', () => { v.hidden = true; }); document.body.appendChild(v); }
  v.innerHTML = photoUrls[p] ? `<img src="${esc(photoUrls[p])}" alt="Graphique du trade"><span class="viewer-hint">Touche pour fermer</span>` : '<p>Chargement…</p>';
  v.hidden = false;
}

/* ---- Fin de séance ---- */
function openFinish() {
  const d = draft(), mins = d.startedAt ? Math.max(1, Math.round((Date.now() - d.startedAt) / 60000)) : 60;
  sheet = { kind: 'finish' };
  // Charges suspectes (faute de frappe probable) et records battus
  const odd = [], prs = [];
  d.exercises.forEach((e) => {
    const sets = e.sets.filter((x) => Number(x.reps) > 0), kgs = sets.map((x) => Number(x.kg) || 0), top = Math.max(0, ...kgs), name = exName(e.exId);
    if (top > 0 && !/dégressi/i.test(name)) sets.forEach((x, j) => { const k = Number(x.kg) || 0; if (k < top * 0.5) odd.push(`${esc(name)} : ${num(k, 2)} kg sur une série, ${num(top, 2)} kg sur les autres`); });
    const best = Math.max(0, ...sets.filter((x) => Number(x.kg) > 0).map(e1rm));
    const prev = Math.max(0, ...workoutsSorted().filter((w) => w.id !== d.editId).flatMap((w) => (w.exercises || []).filter((x) => x.exId === e.exId).flatMap((x) => x.sets.filter((y) => Number(y.kg) > 0).map(e1rm))));
    if (best > 0 && prev > 0 && best > prev + 0.05) prs.push(`${esc(name)} : ${fmtKg(best)} kg de 1RM estimé (avant ${fmtKg(prev)} kg)`);
  });
  openSheet(`<h3>Terminer la séance</h3>
    ${prs.length ? `<div class="ok-box"><b>Record${prs.length > 1 ? 's' : ''} battu${prs.length > 1 ? 's' : ''} !</b><br>${prs.join('<br>')}</div>` : ''}
    ${odd.length ? `<div class="warn-box"><b>Vérifie ces charges</b> (faute de frappe ?)<br>${odd.join('<br>')}<br><span class="small">Corrige-les dans la séance avant d’enregistrer, ou enregistre si c’est voulu.</span></div>` : ''}
    <div class="stack" style="gap:10px;margin-top:10px">
    <label>Durée (minutes)<input id="fin-min" type="number" min="1" inputmode="numeric" value="${d.duration || (draftOld(d) ? 60 : Math.min(mins, 240))}"></label>
    <label style="flex-direction:row;align-items:center;gap:8px;color:var(--ink)"><input id="fin-count" type="checkbox" style="width:auto" ${d.editId ? '' : 'checked'}> Ajouter ce temps à mon objectif de musculation</label></div>
    <p class="err" id="fin-err"></p><div class="sheet-actions"><span class="grow"></span><button class="btn" data-a="close">Annuler</button><button class="btn primary" data-a="fin-save">Enregistrer</button></div>`);
}

/* =========================================================
   Son (fin de repos / Pomodoro)
   ========================================================= */
let actx = null;
function unlockAudio() { try { if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === 'suspended') actx.resume(); } catch (e) {} }
function beep(n = 3) {
  try {
    unlockAudio(); const t0 = actx.currentTime;
    for (let i = 0; i < n; i++) {
      const o = actx.createOscillator(), g = actx.createGain(), t = t0 + i * 0.32;
      o.frequency.value = 880; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.35, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
      o.connect(g).connect(actx.destination); o.start(t); o.stop(t + 0.25);
    }
  } catch (e) {}
  if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
}
function startRest(seconds) { rest = { end: Date.now() + seconds * 1000, beeped: false }; renderRest(); scheduleRestPush(); }
/* Notification « repos terminé » envoyée par Supabase uniquement à cet appareil, même écran verrouillé. */
let ownEndpoint;
async function getOwnEndpoint() {
  if (ownEndpoint !== undefined) return ownEndpoint;
  try { const reg = await navigator.serviceWorker.ready, sub = await reg.pushManager.getSubscription(); ownEndpoint = sub ? sub.endpoint : null; } catch (e) { ownEndpoint = null; }
  return ownEndpoint;
}
function nextSetLabel() {
  const d = draft(); if (!d) return '';
  for (const e of d.exercises) { const i = e.sets.findIndex((x) => !x.done); if (i >= 0) return `${exName(e.exId)} · série ${i + 1}`; }
  return 'Séance terminée ? Pense à l’enregistrer.';
}
/* ---- Annonces du CPI américain (calendrier officiel du BLS, publication à 8h30 heure de New York) ---- */
const CPI_DATES = ['2026-11-10', '2026-12-10', '2027-01-13', '2027-02-11', '2027-03-10', '2027-04-13', '2027-05-12', '2027-06-10', '2027-07-14', '2027-08-11', '2027-09-14', '2027-10-14', '2027-11-10', '2027-12-10'];
function cpiTime(date) { // instant de 8h30 à New York, quel que soit le changement d'heure
  const [y, m, d] = date.split('-').map(Number);
  let t = Date.UTC(y, m - 1, d, 13, 30);
  const h = Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', hour12: false }).format(new Date(t)));
  if (h === 9) t -= 3600e3;
  return new Date(t);
}
const cpiUpcoming = () => CPI_DATES.filter((d) => d >= iso(new Date()));
function cpiBanner() {
  const d = cpiUpcoming()[0]; if (!d) return '';
  const days = daysUntil(d); if (days > 1) return '';
  return `<div class="banner"><b>${days === 0 ? 'Aujourd’hui' : 'Demain'} à ${hm(cpiTime(d))} : annonce du CPI américain.</b> Forte volatilité attendue sur MNQ, MES et MYM : adapte ton risque ou reste à l’écart pendant l’annonce.</div>`;
}
/* ---- Annonces marché : résultats des 9 plus grosses capitalisations + annonces US (rangées par Claude dans config/events) ---- */
const evDoc = () => S.config.events || {};
const earnList = () => (evDoc().earnings || []).filter((e) => e.date >= iso(new Date())).sort((a, b) => ((a.at || a.date) < (b.at || b.date) ? -1 : 1));
const earnWhen = (e) => (e.at ? `vers ${hm(e.at).replace(':', 'h')}${e.est ? ' (heure habituelle)' : ''}` : e.when === 'amc' ? 'après la clôture US' : e.when === 'bmo' ? 'avant l’ouverture US' : 'heure à confirmer');
function inMySession(at) {
  if (!at) return null; const m = toMin(hm(at));
  return sessionsOf().find((x) => m >= toMin(x.start) - 15 && m <= toMin(x.end)) || null;
}
/* Annonces de la semaine en direct (ForexFactory, via la fonction « news ») : noms traduits */
const FF_FR = {
  'Non-Farm Employment Change': 'Emploi US (NFP)', 'Unemployment Rate': 'Taux de chômage US', 'Average Hourly Earnings m/m': 'Salaire horaire moyen',
  'CPI m/m': 'CPI américain (inflation)', 'CPI y/y': 'CPI sur un an', 'Core CPI m/m': 'CPI hors énergie et alimentation', 'PPI m/m': 'PPI (prix à la production)', 'Core PPI m/m': 'PPI core',
  'Core PCE Price Index m/m': 'PCE core (inflation préférée de la Fed)', 'PCE Price Index m/m': 'PCE', 'Federal Funds Rate': 'Décision de taux de la Fed', 'FOMC Statement': 'Communiqué de la Fed',
  'FOMC Press Conference': 'Conférence de presse de la Fed', 'FOMC Meeting Minutes': 'Minutes de la Fed', 'Fed Chair Powell Speaks': 'Discours du président de la Fed',
  'Advance GDP q/q': 'PIB US (1re estimation)', 'Prelim GDP q/q': 'PIB US (2e estimation)', 'Final GDP q/q': 'PIB US (final)', 'Prelim GDP Price Index q/q': 'Prix du PIB (2e estimation)',
  'Retail Sales m/m': 'Ventes au détail', 'Core Retail Sales m/m': 'Ventes au détail hors auto', 'ISM Manufacturing PMI': 'ISM manufacturier', 'ISM Services PMI': 'ISM services',
  'Flash Manufacturing PMI': 'PMI manufacturier (flash)', 'Flash Services PMI': 'PMI services (flash)', 'JOLTS Job Openings': 'Offres d’emploi JOLTS', 'ADP Non-Farm Employment Change': 'Emploi privé ADP',
  'Unemployment Claims': 'Inscriptions au chômage', 'CB Consumer Confidence': 'Confiance des consommateurs', 'Prelim UoM Consumer Sentiment': 'Moral des ménages (Michigan)',
  'Durable Goods Orders m/m': 'Commandes de biens durables', 'Core Durable Goods Orders m/m': 'Biens durables hors transport', 'Empire State Manufacturing Index': 'Indice Empire State',
  'Philly Fed Manufacturing Index': 'Indice Fed de Philadelphie', 'Pending Home Sales m/m': 'Promesses de ventes de logements', 'New Home Sales': 'Ventes de logements neufs', 'Bank Holiday': 'Jour férié aux États-Unis',
};
const ffCal = () => (news && Array.isArray(news.cal) ? news.cal : []);
/* Toutes les annonces connues (passées et à venir), triées : { at (Date|null), date, name, kind, imp, sub } */
function mktEventsAll() {
  const out = [], ff = ffCal();
  // Semaine couverte par ForexFactory : ses annonces remplacent la liste rangée à la main pour ces jours-là.
  const ffFrom = ff.length ? iso(mondayOf(new Date(ff[0].at))) : null, ffTo = ff.length ? iso(addDays(mondayOf(new Date(ff[0].at)), 6)) : null;
  const inFf = (d) => ffFrom && d >= ffFrom && d <= ffTo;
  CPI_DATES.filter((d) => !inFf(d)).forEach((d) => out.push({ at: cpiTime(d), date: d, name: 'CPI américain (inflation)', kind: 'cpi', imp: 'fort' }));
  (evDoc().macro || []).forEach((e) => { const at = e.at ? new Date(e.at) : null, date = at ? iso(at) : e.date; if (!inFf(date)) out.push({ at, date, name: e.name, kind: e.imp === 'info' ? 'info' : 'macro', imp: e.imp }); });
  ff.forEach((e) => { const at = new Date(e.at), info = e.imp === 'info';
    out.push({ at: info ? null : at, date: iso(at), name: FF_FR[e.title] || e.title, kind: info ? 'info' : /^CPI/.test(e.title) ? 'cpi' : 'macro', imp: e.imp, ff: true, forecast: e.forecast, previous: e.previous }); });
  (evDoc().earnings || []).forEach((e) => { const at = e.at ? new Date(e.at) : null;
    out.push({ at, date: e.date, name: 'Résultats ' + e.name, kind: 'earn', imp: 'fort', est: e.est || !e.confirmed, confirmed: e.confirmed, e }); });
  return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.at ? a.at.getTime() : 0) - (b.at ? b.at.getTime() : 0)));
}
/* Annonces à venir dans les `days` prochains jours */
function mktEvents(days = 120) {
  const today = iso(new Date()), lim = iso(addDays(new Date(), days));
  return mktEventsAll().filter((x) => x.date >= today && x.date <= lim && (!x.at || x.at.getTime() > Date.now() - 2 * 3600e3));
}
const mktOn = (date) => mktEventsAll().filter((x) => x.date === date);
/* Annonce forte à moins de 20 minutes d'un trade (même jour) */
function redNear(date, time) {
  if (!date || !time) return null; const m = toMin(time);
  return mktEventsAll().find((x) => x.date === date && x.at && x.imp === 'fort' && Math.abs(toMin(hm(x.at)) - m) <= 20) || null;
}
const dayLabel = (d) => { const n = daysUntil(d); return n === 0 ? 'Aujourd’hui' : n === 1 ? 'Demain' : cap(fmtD(parseIso(d), { weekday: 'long', day: 'numeric', month: 'long' })); };
function mktRow(x) {
  const ses = inMySession(x.at);
  const chips = [x.kind === 'info' ? '<span class="chip">Marché fermé / horaires réduits</span>' : `<span class="chip ${x.imp === 'fort' ? 'neg' : 'warn'}">${x.imp === 'fort' ? 'Fort impact' : 'Impact moyen'}</span>`,
    ses ? `<span class="chip warn">Pendant ta session · ${esc(ses.name)}</span>` : '',
    x.kind === 'earn' && x.est ? '<span class="chip">À confirmer</span>' : ''].filter(Boolean).join('');
  const fc = x.ff && (x.forecast || x.previous) ? [x.forecast ? 'prévision ' + x.forecast : '', x.previous ? 'précédent ' + x.previous : ''].filter(Boolean).join(' · ') : '';
  const sub = x.kind === 'earn' ? `${cap(earnWhen(x.e))}${x.e.eps != null ? ` · bénéfice par action attendu ${num(x.e.eps)} $` : ''}`
    : x.kind === 'cpi' ? ['Inflation US : la plus grosse volatilité du mois', fc].filter(Boolean).join(' · ') : x.kind === 'info' ? 'Bourse américaine fermée ou horaires réduits' : fc;
  return `<div class="mkt-row ${x.kind} imp-${x.kind === 'info' ? 'info' : x.imp === 'fort' ? 'fort' : 'moyen'}"><div class="mkt-t">${x.at ? `<b>${hm(x.at)}</b>` : '<b>—</b>'}</div><span class="rail"></span>
    <div class="grow"><div class="t">${esc(x.name)}</div>${sub ? `<div class="s">${esc(sub)}</div>` : ''}<div class="mkt-chips">${chips}</div></div></div>`;
}
/* Bandeau dans Trading la veille et le jour d'une annonce forte */
function mktBanner(here) {
  const soon = mktEvents(1).filter((x) => x.imp === 'fort' || x.kind === 'info'); if (!soon.length) return '';
  const g = groupBy(soon, (x) => x.date);
  return `<div class="banner mkt-banner">${g.map(([d, l]) => `<b>${daysUntil(d) === 0 ? 'Aujourd’hui' : 'Demain'} :</b> ${l.map((x) => `${esc(x.name)}${x.at ? ' à ' + hm(x.at) : ''}`).join(' · ')}`).join('<br>')}
    ${soon.some((x) => x.imp === 'fort' && x.kind !== 'info') ? '<span class="small">Forte volatilité possible sur MNQ, MES et MYM : adapte ton risque ou reste à l’écart pendant l’annonce.</span>' : ''}
    ${here ? '' : '<button class="btn sm" data-a="sub" data-k="trading" data-v="news">Voir les news</button>'}</div>`;
}

function eventsPanel() {
  const ev = mktEvents(21).filter((x) => x.kind !== 'info').slice(0, 5);
  if (!ev.length) return '';
  return `<section class="panel"><div class="panel-h"><h2>Annonces à venir</h2><button class="btn sm" data-a="sub" data-k="trading" data-v="news">Tout voir</button></div>
    ${ev.map((x) => { const n = daysUntil(x.date); return `<div class="item"><span class="chip ${n <= 1 ? 'warn' : ''}">${n === 0 ? 'Auj.' : n === 1 ? 'Demain' : 'J-' + n}</span><div class="grow"><b>${esc(x.name)}</b><div class="small muted">${cap(fmtD(parseIso(x.date), { weekday: 'long', day: 'numeric', month: 'long' }))}${x.at ? ' à ' + hm(x.at) : ''}${x.est ? ' (à confirmer)' : ''}</div></div></div>`; }).join('')}</section>`;
}
/* ---- Actualités (fonction Supabase « news », flux RSS Investing.com / Google Actualités) ---- */
let news = (() => { try { return JSON.parse(lsGet('news') || 'null'); } catch (e) { return null; } })(), newsLoading = false, newsErr = '', newsTag = 'tout', newsTry = 0;
async function loadNews(force) {
  if (!sb || newsLoading) return;
  if (!force && ((news && Date.now() - news.at < 5 * 60e3) || Date.now() - newsTry < 60e3)) return;
  newsTry = Date.now(); newsLoading = true; newsErr = ''; scheduleRender();
  try {
    const { data, error } = await sb.functions.invoke('news', { method: 'GET' });
    if (error) throw error;
    news = data; lsSet('news', JSON.stringify(data));
  } catch (e) { newsErr = 'Actualités indisponibles pour le moment.'; }
  newsLoading = false; scheduleRender();
}
const ago = (t) => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'à l’instant' : m < 60 ? `il y a ${m} min` : m < 24 * 60 ? `il y a ${Math.round(m / 60)} h` : fmtD(new Date(t), { weekday: 'short', day: 'numeric', month: 'short' }) + ' ' + hm(t); };
function vNews() {
  setTimeout(() => loadNews(false), 0);
  const ev = mktEvents(45), g = groupBy(ev, (x) => x.date);
  const earn = earnList();
  const tags = [['tout', 'Tout'], ['fj', 'FinancialJuice'], ['marche', 'À la une'], ['geants', 'Les 9 géants'], ['actions', 'Actions'], ['eco', 'Économie']];
  const items = ((news && news.items) || []).filter((n) => newsTag === 'tout' || (n.tags || []).includes(newsTag)).slice(0, 40);
  return `${mktBanner(true)}<div class="grid news-grid">
    <section class="panel"><div class="panel-h"><h2>Agenda des annonces</h2><span class="small muted">heures de Paris</span></div>
      ${g.length ? g.map(([d, l]) => `<div class="mkt-day"><div class="mkt-day-h"><span>${dayLabel(d)}</span>${daysUntil(d) > 1 ? `<span class="chip">J-${daysUntil(d)}</span>` : ''}</div>${l.map(mktRow).join('')}</div>`).join('')
        : '<p class="empty">Aucune annonce connue pour les prochaines semaines.</p>'}
      <p class="small muted" style="margin-top:10px">Notification la veille à 19h pour le CPI, l’emploi US (NFP), la Fed, l’inflation PCE et les résultats des 9 géants. ${sessionsOf().map((x) => `${esc(x.name)} ${x.start}–${x.end}`).join(' · ')} : les annonces qui tombent dans tes sessions sont signalées.</p></section>
    <section class="panel"><div class="panel-h"><h2>Résultats des 9 géants</h2><span class="small muted">Nasdaq · S&amp;P 500</span></div>
      ${earn.length ? `<div class="tbl-wrap"><table><tr><th>Entreprise</th><th>Date</th><th class="n">Heure</th><th class="n">BPA attendu</th></tr>
        ${earn.map((e) => `<tr><td><b>${esc(e.name)}</b> <span class="muted small mono">${esc(e.s || '')}</span></td><td>${cap(fmtD(parseIso(e.date), { weekday: 'short', day: 'numeric', month: 'short' }))}${daysUntil(e.date) <= 7 ? ` <span class="chip warn">J-${daysUntil(e.date)}</span>` : ''}</td><td class="n mono">${e.at ? hm(e.at) : '—'}${e.confirmed ? '' : '<div class="small muted">à confirmer</div>'}</td><td class="n mono">${e.eps != null ? num(e.eps) + ' $' : '—'}</td></tr>`).join('')}</table></div>
        <p class="small muted" style="margin-top:8px">Les résultats tombent après la clôture de Wall Street (22h à Paris) : le gros mouvement se voit sur les futures le soir même et à l’ouverture du lendemain (15h30). Liste remise à jour par Claude.</p>` : '<p class="empty">Aucune date connue.</p>'}</section>
    <section class="panel news-panel"><div class="panel-h"><h2>Actualités</h2><button class="btn sm" data-a="news-refresh">${newsLoading ? 'Chargement…' : 'Actualiser'}</button></div>
      <div class="tabs2 news-tabs">${tags.map(([v, l]) => `<button class="${newsTag === v ? 'on' : ''}" data-a="news-tag" data-v="${v}">${l}</button>`).join('')}</div>
      ${newsErr ? `<div class="warn-box">${newsErr}</div>` : ''}
      ${items.length ? `<div class="news-list">${items.map((n) => `<a class="news-item" href="${esc(safeUrl(n.link))}" target="_blank" rel="noopener noreferrer">
          ${safeUrl(n.img) ? `<img src="${esc(safeUrl(n.img))}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">` : ''}
          <div class="grow"><div class="t">${esc(n.title)}</div><div class="s">${esc(n.src)} · ${ago(n.t)}${(n.tags || []).includes('geants') ? ' · <span class="accent-t">9 géants</span>' : ''}</div></div></a>`).join('')}</div>`
        : `<p class="empty">${newsLoading ? 'Chargement des actualités…' : sb ? 'Aucune actualité dans cette catégorie.' : 'Les actualités nécessitent la synchronisation.'}</p>`}
      ${news ? `<p class="small muted" style="margin-top:8px">Mis à jour ${ago(news.at)} · sources : FinancialJuice (en anglais, en direct), Investing.com, Google Actualités.</p>` : ''}</section>
  </div>`;
}
async function syncCpi() {
  if (!sb || !user) return;
  const rows = cpiUpcoming().map((d) => {
    const at = cpiTime(d), eve = addDays(parseIso(d), -1); eve.setHours(19, 0, 0, 0);
    return { user_id: user.id, task_id: 'cpi-' + d, title: 'CPI américain demain', remind_at: eve.toISOString(), sent_at: null, endpoint: null,
      body: `${cap(fmtD(at, { weekday: 'long', day: 'numeric', month: 'long' }))} à ${hm(at)} : publication du CPI US. Forte volatilité sur MNQ, MES et MYM.` };
  }).filter((r) => new Date(r.remind_at).getTime() > Date.now());
  if (!rows.length) return;
  const { error } = await sb.from('reminders').upsert(rows);
  if (error) console.warn('Rappels CPI :', error.message);
}
async function scheduleRestPush() {
  if (!sb || !user || !rest || lsGet('push') !== '1') return;
  const ep = await getOwnEndpoint(); if (!ep || !rest) return;
  const { error } = await sb.from('reminders').upsert({ user_id: user.id, task_id: 'rest-' + DEVICE, title: 'Repos terminé', body: 'C’est reparti : ' + nextSetLabel(), remind_at: new Date(rest.end).toISOString(), sent_at: null, endpoint: ep });
  if (error) console.warn('Notification de repos :', error.message);
}
function cancelRestPush() { if (sb && user) sb.from('reminders').delete().match({ user_id: user.id, task_id: 'rest-' + DEVICE }).then(() => {}); }

/* =========================================================
   Actions
   ========================================================= */
function setDraft(d) { localDraft = d; clearTimeout(setDraft.t); setDraft.t = setTimeout(() => put('config', 'draft', localDraft), 700); }
function mutDraft(fn, rerender = true) { const d = clone(draft()); fn(d); setDraft(d); if (rerender) render(); }
function startWorkout(tplId) {
  const tpl = cfg().templates.find((t) => t.id === tplId);
  setDraft({ name: tpl ? tpl.name : 'Séance libre', date: iso(new Date()), startedAt: Date.now(), exercises: (tpl ? tpl.exIds : []).map((exId) => ({ exId, sets: initSets(exId) })), note: '' });
  tab = 'muscu'; sub.muscu = 'seance'; lsSet('tab', tab); render(); scrollTo(0, 0);
}
function stopTimer(logIt) {
  const t = cfg().timer; if (!t) return;
  if (logIt && t.mode !== 'pause') {
    const minutes = Math.round(Math.min(Date.now() - t.start, t.mode === 'pomo' ? t.len * 60000 : Infinity) / 60000);
    if (minutes >= 1) { addSession({ activityId: t.activityId, date: iso(new Date(t.start)), minutes, src: t.mode === 'pomo' ? 'pomo' : 'chrono' }); toast(`${fmtH(minutes)} ajoutées à ${act(t.activityId).name}.`); }
    else toast('Moins d’une minute : rien d’enregistré.');
  }
  setCfg((c) => { c.timer = null; });
}

const A = {
  close: () => closeSheet(),
  'confirm-yes': () => { const f = confirmFn; closeSheet(); if (f) f(); },
  sub: (el) => { if (el.dataset.k === 'unit') { tUnit = el.dataset.v; lsSet('tunit', tUnit); render(); return; } sub[el.dataset.k] = el.dataset.v; lsSet('sub-' + el.dataset.k, el.dataset.v); render(); animateView(); },
  logout: () => askConfirm('Te déconnecter de cet appareil ?', 'Se déconnecter', async () => { saveNow(); await sb.auth.signOut(); user = null; loaded = false; sessionLoaded = false; S = emptyS(); pend = {}; showLogin(); }),
  theme: () => { const cur = lsGet('theme') || 'auto', nxt = cur === 'auto' ? 'dark' : cur === 'dark' ? 'light' : 'auto'; applyTheme(nxt); toast({ auto: 'Thème automatique', dark: 'Thème sombre', light: 'Thème clair' }[nxt]); },
  'theme-set': (el) => { applyTheme(el.dataset.v); render(); },
  'goto-edt': () => { tab = 'plus'; sub.plus = 'reglages'; render(); setTimeout(() => { const e = $('#edt-settings'); if (e) e.scrollIntoView({ behavior: 'smooth' }); }, 30); },
  'goto-seance': () => { tab = 'muscu'; sub.muscu = 'seance'; render(); scrollTo(0, 0); },
  'goto-review': () => { tab = 'plus'; sub.plus = 'revue'; reviewOffset = 0; render(); scrollTo(0, 0); },

  wk: (el) => { const v = Number(el.dataset.v); weekOffset = v === 0 ? 0 : weekOffset + v; render(); },
  'day-jump': (el) => { const e = document.getElementById('day-' + el.dataset.d); if (e) e.scrollIntoView({ behavior: 'smooth' }); },
  'blk-new': (el) => openBlock(null, Number(el.dataset.day), el.dataset.key),
  'blk-edit': (el) => openBlock(el.dataset.id),
  'blk-save': () => {
    const data = { activityId: $('#b-act').value, day: Number($('#b-day').value), start: $('#b-start').value, end: $('#b-end').value, title: $('#b-title').value.trim() };
    if (!data.start || !data.end || toMin(data.end) <= toMin(data.start)) { $('#b-err').textContent = 'L’heure de fin doit être après l’heure de début.'; return; }
    const id = sheet.id;
    const k = sheet.key || 'blocks';
    setCfg((c) => { c[k] = c[k] || []; if (id) Object.assign(c[k].find((b) => b.id === id), data); else c[k].push({ id: uid(), ...data }); });
    closeSheet();
  },
  'blk-del': () => { const id = sheet.id, k = sheet.key || 'blocks'; setCfg((c) => { c[k] = c[k].filter((b) => b.id !== id); }); closeSheet(); },
  'plan-mode': (el) => setCfg((c) => { c.planMode = el.dataset.v; }),
  'vac-reset': () => askConfirm('Remettre le planning des vacances par défaut ?', 'Remettre', () => setCfg((c) => { c.vacBlocks = DEFAULT_VAC_BLOCKS(c.blocks); })),
  'blk-toggle': (el) => {
    const { id, date } = el.dataset, m = iso(mondayOf(parseIso(date))), ex = blockSession(id, date);
    if (ex) removeSession(m, (s) => s.id === ex.id);
    else { const b = findBlock(id); if (b) addSession({ activityId: b.activityId, date, minutes: blockMin(b), blockId: b.id }); }
  },

  'timer-start': () => { const a = $('#timer-act').value; setCfg((c) => { c.timer = { activityId: a, start: Date.now(), mode: 'free', device: DEVICE }; }); },
  'pomo-start': () => { unlockAudio(); const a = $('#timer-act').value; setCfg((c) => { c.timer = { activityId: a, start: Date.now(), mode: 'pomo', len: 25, cycle: 0, device: DEVICE }; }); },
  'timer-cancel': () => askConfirm('Annuler le chrono sans enregistrer ?', 'Annuler le chrono', () => setCfg((c) => { c.timer = null; })),
  'timer-stop': () => stopTimer(true),
  'man-add': () => { const m = Number($('#man-min').value); if (m > 0) { addSession({ activityId: $('#man-act').value, date: iso(new Date()), minutes: m }); toast(`${fmtH(m)} ajoutées.`); } },
  'sess-del': (el) => removeSession(iso(mondayOf(parseIso(el.dataset.date))), (s) => s.id === el.dataset.id),

  'quick-task': () => { const t = $('#quick-task').value.trim(); if (t) put('tasks', uid(), { title: t, activityId: '', due: iso(new Date()), priority: 'normale', done: false }); },
  'task-add': () => {
    const title = $('#t-title').value.trim(); if (!title) { $('#t-title').focus(); return; }
    const remindAt = $('#t-remind').value;
    putTask(uid(), { title, activityId: $('#t-act').value, due: $('#t-due').value, priority: $('#t-prio').value, remindAt, done: false });
    if (remindAt) toast(`Rappel prévu ${fmtWhen(remindAt)}.`);
  },
  'task-edit': (el) => openTask(el.dataset.id),
  'task-save': () => {
    const id = sheet.id, t = S.tasks[id]; if (!t) return;
    const title = $('#te-title').value.trim() || t.title;
    putTask(id, { ...t, title, activityId: $('#te-act').value, due: $('#te-due').value, priority: $('#te-prio').value, remindAt: $('#te-remind').value });
    closeSheet();
  },
  'remind-preset': (el) => {
    const d = new Date(), v = el.dataset.v, input = document.getElementById(el.dataset.for);
    if (!input) return;
    if (v === 'soir') d.setHours(20, 0, 0, 0); else if (v === 'demain') { d.setDate(d.getDate() + 1); d.setHours(8, 0, 0, 0); } else if (v === 'h1') d.setTime(d.getTime() + 3600000);
    input.value = v ? `${iso(d)}T${hm(d)}` : '';
  },
  'task-toggle': (el) => { const t = S.tasks[el.dataset.id]; if (t) putTask(el.dataset.id, { ...t, done: !t.done, doneAt: !t.done ? Date.now() : null }); },
  'task-del': (el) => {
    const id = el.dataset.id, t = S.tasks[id];
    if (sheet && sheet.kind === 'task') closeSheet();
    if (t && t.auto) putTask(id, { ...t, hidden: true }); else { del('tasks', id); syncReminder(id, null); }
  },
  'push-enable': () => enablePush(),
  'push-test': () => testPush(),
  'toggle-done': () => { showDone = !showDone; render(); },
  'clear-done': () => askConfirm('Effacer toutes les tâches terminées ?', 'Effacer', () => Object.entries(S.tasks).forEach(([id, t]) => { if (t.done) { if (t.auto) put('tasks', id, { ...t, hidden: true }); else del('tasks', id); syncReminder(id, null); } })),

  'tf-new': () => openTrade(null),
  'bw-add': () => { const kg = Number(String($('#bw-kg').value).replace(',', '.')), d = $('#bw-date').value; if (!(kg > 20 && kg < 300) || !d) { toast('Indique un poids valide en kg.'); return; } put('body', d, { kg: Math.round(kg * 10) / 10, updatedAt: Date.now() }); toast(`${num(kg, 1)} kg enregistrés.`); },
  'bw-del': (el) => askConfirm('Supprimer cette pesée ?', 'Supprimer', () => del('body', el.dataset.d)),
  'calc-stop': (el) => { $('#calc-stop').value = el.dataset.v; onCalcInput(); },
  'acc-add': () => setCfg((c) => { (c.accounts = c.accounts || DEFAULT_ACCOUNTS()).push({ id: uid(), name: 'Nouveau compte', balance: 25000, riskMode: 'usd', risk: 100, ...ACC_DEFAULTS() }); }),
  'acc-del': (el) => askConfirm('Supprimer ce compte ? Ses trades restent enregistrés.', 'Supprimer', () => setCfg((c) => { c.accounts = c.accounts.filter((a) => a.id !== el.dataset.id); })),
  'tf-new-day': () => { const d = sheet.d; openTrade(null); sheet.t.date = d; renderTrade(); },
  'tf-conf': (el) => { readTrade(); const c = sheet.t.conf || [], v = el.dataset.v; sheet.t.conf = c.includes(v) ? c.filter((x) => x !== v) : [...c, v]; renderTrade(); },
  'conf-add': () => { const v = $('#conf-new').value.trim(), pts = Math.max(0, Number($('#conf-pts').value) || 1); if (v) setCfg((c) => { c.confluences = clone(c.confluences || DEFAULT_CONFLUENCES()); c.confluences.push({ id: uid(), name: v, pts }); }); },
  'conf-del': (el) => askConfirm('Retirer cette confluence ? Les notes des trades seront recalculées sans elle.', 'Retirer', () => setCfg((c) => { c.confluences = (c.confluences || DEFAULT_CONFLUENCES()).filter((x) => x.id !== el.dataset.id); })),
  'recap': () => openRecap(),
  'rc-set': (el) => { recap[el.dataset.k] = el.dataset.k === 'hide' ? !recap.hide : el.dataset.v; openRecap(); },
  'rc-share': () => shareRecap(),
  'tf-mistake': (el) => { readTrade(); const m = sheet.t.mistakes, v = el.dataset.v; sheet.t.mistakes = m.includes(v) ? m.filter((x) => x !== v) : [...m, v]; renderTrade(); },
  cal: (el) => {
    const v = el.dataset.v;
    if (v === '0') { calMonth = new Date(); calMonth.setDate(1); }
    else if (v === 'last') { const l = tradesSorted(); if (l.length) calMonth = parseIso(l[l.length - 1].date.slice(0, 8) + '01'); }
    else calMonth = new Date(calMonth.getFullYear(), calMonth.getMonth() + Number(v), 1);
    render();
  },
  'day-open': (el) => openDay(el.dataset.d),
  'day-mood': (el) => { readDay(); sheet.j.mood = Number(el.dataset.v); renderDay(); },
  'day-save': () => { readDay(); const j = sheet.j; put('tjournal', sheet.d, { pre: j.pre || '', post: j.post || '', lesson: j.lesson || '', mood: j.mood || null, updatedAt: Date.now() }); closeSheet(); toast('Journal enregistré.'); },
  'day-del': () => { const d = sheet.d; askConfirm('Effacer la note de ce jour ?', 'Effacer', () => del('tjournal', d)); },
  'setup-add': () => { const v = $('#setup-new').value.trim(); if (v) setCfg((c) => { (c.setups = c.setups || []).push({ id: uid(), name: v, rules: '' }); }); },
  'setup-del': (el) => askConfirm('Supprimer ce setup ? Les trades associés passent en « Sans setup ».', 'Supprimer', () => setCfg((c) => { c.setups = c.setups.filter((x) => x.id !== el.dataset.id); })),
  'mistake-add': () => { const v = $('#mistake-new').value.trim(); if (v) setCfg((c) => { (c.mistakes = c.mistakes || []).push({ id: uid(), name: v }); }); },
  'mistake-del': (el) => askConfirm('Supprimer cette erreur de la liste ?', 'Supprimer', () => setCfg((c) => { c.mistakes = c.mistakes.filter((x) => x.id !== el.dataset.id); })),
  'acc-funded': (el) => setCfg((c) => { const a = c.accounts.find((x) => x.id === el.dataset.id); if (a) { a.phase = 'funded'; a.fundedAt = iso(new Date()); } }),
  'po-add': (el) => {
    const id = el.dataset.id, amt = Math.abs(Number($('#po-amt-' + id).value) || 0), date = $('#po-date-' + id).value || iso(new Date());
    if (!amt) { toast('Indique le montant du retrait.'); return; }
    setCfg((c) => { const a = c.accounts.find((x) => x.id === id); if (!a) return; (a.payouts = a.payouts || []).push({ id: uid(), date, amount: amt }); if (a.balance != null && a.balance !== '') a.balance = round2(Number(a.balance) - amt); });
    toast('Retrait ajouté.');
  },
  'po-del': (el) => askConfirm('Supprimer ce retrait ? (le solde est remis comme avant)', 'Supprimer', () => setCfg((c) => { const a = c.accounts.find((x) => x.id === el.dataset.id); if (!a) return; const po = (a.payouts || []).find((x) => x.id === el.dataset.po); if (!po) return; a.payouts = a.payouts.filter((x) => x !== po); if (a.balance != null && a.balance !== '') a.balance = round2(Number(a.balance) + Number(po.amount)); })),
  'tf-open': (el) => openTrade(el.dataset.id),
  'tf-set': (el) => {
    readTrade(); const t = sheet.t, k = el.dataset.k, v = el.dataset.v;
    t[k] = t[k] === v && k === 'emotion' ? '' : v;
    if (k === 'result' && (v === 'Perte' || v === 'BE') && t.target === '') { const w = tstats(tradesSorted().filter((x) => x.result === 'Gain')); if (w.avgWin) t.target = Math.round(w.avgWin * 10) / 10; }
    if (k === 'result') {
      const r = Math.abs(Number(t.rr) || 0);
      if (v === 'Perte' && (t.rr === '' || r === 0)) { t.rr = 1; sheet.autoRR = true; }
      else if (v === 'BE') t.rr = 0;
      else if (v === 'Gain' && (sheet.autoRR || r === 0)) { t.rr = ''; sheet.autoRR = false; }
    }
    renderTrade();
  },
  'tf-next': () => {
    readTrade(); const t = sheet.t;
    const miss = [!t.order && 'l’ordre', !t.trend && 'la tendance', !t.result && 'le résultat', (t.rr === '' && t.result !== 'BE') && 'le RR'].filter(Boolean);
    if (miss.length) { sheet.err = 'Il manque ' + miss.join(', ') + '.'; renderTrade(); return; }
    const m = Math.abs(Number(t.rr) || 0);
    t.rr = t.result === 'Perte' ? -m : t.result === 'BE' ? 0 : m;
    t.pnl = signFor(t.pnl, t.result); sheet.err = ''; sheet.step = 2;
    if (!sheet.id && Array.isArray(t.conf) && !t.conf.length && !sheet.confInit) {
      sheet.confInit = true; const ids = confList().map((c) => c.id), add = (x) => { if (ids.includes(x) && !t.conf.includes(x)) t.conf.push(x); };
      if (!redNear(t.date, t.time)) add('c-news');
      if (t.time && sessionOf(t.time) !== 'Hors horaires') add('c-kz');
      if (t.trend === 'normale' || t.trend === 'convergente') add('c-trend');
    }
    renderTrade();
  },
  'tf-back': () => { readTrade(); sheet.step = 1; renderTrade(); },
  'tf-ans': (el) => { readTrade(); sheet.t.answers[el.dataset.q] = el.dataset.v === '1'; renderTrade(); },
  'tf-save': () => {
    readTrade(); const t = sheet.t, qs = cfg().questions;
    const unanswered = qs.filter((q) => typeof t.answers[q.id] !== 'boolean');
    if (unanswered.length) { sheet.err = `Réponds aux ${unanswered.length} question(s) restante(s).`; renderTrade(); return; }
    const answers = {}; qs.forEach((q) => { answers[q.id] = t.answers[q.id]; });
    const doc = { date: t.date, time: t.time, asset: assetOf(t), photos: t.photos || [], source: t.source || 'reel', order: t.order, trend: t.trend, result: t.result, rr: Number(t.rr) || 0,
      contracts: Number(t.contracts) || null, points: t.points === '' ? null : Number(t.points), answers, planScore: qs.length ? qs.filter((q) => answers[q.id]).length / qs.length : null,
      emotion: t.emotion || '', note: (t.note || '').trim(), setup: t.setup || '', mistakes: t.mistakes || [], updatedAt: Date.now() };
    if (Array.isArray(t.conf)) doc.conf = t.conf.filter((x) => confList().some((c) => c.id === x));
    if (t.result === 'Perte' || t.result === 'BE') { if (t.target !== '' && !isNaN(Number(t.target)) && Number(t.target) > 0) doc.target = Math.abs(Number(t.target)); if (t.after) doc.after = t.after; }
    const sp = signFor(t.pnl, t.result);
    doc.pnl = sp !== '' ? sp : pnlOf({ ...doc, pnl: null });
    doc.account = t.account || ((cfg().accounts || [])[0] || {}).id || '';
    if ((cfg().accounts || []).length > 1 && cfg().lastAccount !== doc.account) setCfg((c) => { c.lastAccount = doc.account; });
    const id = sheet.id || sheet.tradeId || uid(), isNew = !sheet.id && !S.trades[id];
    // Garde les infos ajoutées automatiquement (Tradovate, TradeFlow) qui ne sont pas dans le formulaire.
    const prev = S.trades[id] || {}, keep = {};
    ['autoNote', 'fromTradovate', 'fromTradeFlow', 'tradeflow', 'noteSynced', 'imported'].forEach((k) => { if (prev[k] !== undefined) keep[k] = prev[k]; });
    if (prev.needsComment) keep.needsComment = !doc.note;
    put('trades', id, { ...keep, ...doc });
    sheet.balNote = '';
    if (isNew && doc.source !== 'backtest' && doc.pnl != null) {
      const acc = (cfg().accounts || []).find((a) => a.id === doc.account);
      if (acc && acc.balance != null && acc.balance !== '') {
        const nb = round2(Number(acc.balance) + Number(doc.pnl));
        setCfg((c) => { const a = c.accounts.find((x) => x.id === acc.id); if (a) a.balance = nb; });
        const pr = accProgress({ ...acc, balance: nb });
        sheet.balNote = `Solde de « ${esc(acc.name)} » mis à jour : <b>${fmtMoney(nb)}</b>. ` + (acc.phase === 'funded' ? '' : pr.reached ? 'Objectif de 26 250 $ atteint : tu peux passer ce compte en funded (Trading → Calcul).' : `Encore ${fmtMoney(pr.left)} avant le funded.`);
      }
    }
    if ((sheet.removed || []).length && sb) sb.storage.from(PHOTO_BUCKET).remove(sheet.removed);
    if (cfg().lastAsset !== doc.asset) setCfg((c) => { c.lastAsset = doc.asset; });
    sheet.id = id; sheet.saved = true; sheet.t = { ...doc }; sheet.step = 3; sheet.err = ''; renderTrade();
  },
  'tf-del': () => {
    const id = sheet.id, photos = (S.trades[id] || {}).photos || [];
    askConfirm('Supprimer ce trade et ses photos ?', 'Supprimer', () => { del('trades', id); if (photos.length && sb) sb.storage.from(PHOTO_BUCKET).remove(photos); });
  },
  'tf-photo-del': (el) => {
    readTrade(); const p = el.dataset.p, t = sheet.t;
    t.photos = (t.photos || []).filter((x) => x !== p);
    if ((sheet.uploaded || []).includes(p)) { sheet.uploaded = sheet.uploaded.filter((x) => x !== p); if (sb) sb.storage.from(PHOTO_BUCKET).remove([p]); }
    else (sheet.removed = sheet.removed || []).push(p);
    renderTrade();
  },
  'photo-view': (el) => showPhoto(el.dataset.p),
  'st-period': (el) => { period = el.dataset.v; render(); },

  'wk-start': (el) => { if (el.dataset.choose) { tab = 'muscu'; sub.muscu = 'seance'; render(); scrollTo(0, 0); return; } startWorkout(el.dataset.id); },
  'wk-edit': (el) => {
    if (draft()) { toast('Termine ou abandonne d’abord la séance en cours.'); return; }
    const w = S.workouts[el.dataset.id]; if (!w) return;
    setDraft({ ...clone(w), editId: el.dataset.id }); sub.muscu = 'seance'; render();
  },
  'wk-del': (el) => askConfirm('Supprimer cette séance ?', 'Supprimer', () => del('workouts', el.dataset.id)),
  'dr-set-add': (el) => mutDraft((d) => { const s = d.exercises[+el.dataset.i].sets, l = s[s.length - 1]; s.push(l ? { reps: l.reps, kg: l.kg, done: false } : { reps: '', kg: '', done: false }); }),
  'dr-set-del': (el) => mutDraft((d) => { d.exercises[+el.dataset.i].sets.splice(+el.dataset.j, 1); }),
  'dr-set-done': (el) => {
    unlockAudio();
    let nowDone = false;
    mutDraft((d) => { const s = d.exercises[+el.dataset.i].sets[+el.dataset.j]; s.done = !s.done; nowDone = s.done; });
    if (nowDone) startRest(cfg().rest || 90);
  },
  'dr-ex-del': (el) => mutDraft((d) => { d.exercises.splice(+el.dataset.i, 1); }),
  'dr-move': (el) => mutDraft((d) => { const i = +el.dataset.i, j = i + Number(el.dataset.v); if (j < 0 || j >= d.exercises.length) return; [d.exercises[i], d.exercises[j]] = [d.exercises[j], d.exercises[i]]; }),
  'dr-ex-add': () => { const exId = $('#dr-add-ex').value; if (exId) mutDraft((d) => { d.exercises.push({ exId, sets: initSets(exId) }); }); },
  'dr-cancel': () => askConfirm(draft() && draft().editId ? 'Annuler les modifications de cette séance ?' : 'Abandonner la séance en cours ?', 'Abandonner', () => { clearTimeout(setDraft.t); localDraft = null; rest = null; del('config', 'draft'); render(); }),
  'dr-finish': () => openFinish(),
  'fin-save': () => {
    const d = draft(), minutes = Number($('#fin-min').value) || 0, count = $('#fin-count').checked;
    const exercises = d.exercises.map((e) => ({ exId: e.exId, sets: e.sets.filter((s) => Number(s.reps) > 0).map((s) => ({ reps: Number(s.reps), kg: Number(String(s.kg).replace(',', '.')) || 0 })) })).filter((e) => e.sets.length);
    if (!exercises.length) { $('#fin-err').textContent = 'Renseigne au moins une série avec des répétitions.'; return; }
    const id = d.editId || uid();
    const prs = exercises.filter((e) => {
      const prev = workoutsSorted().filter((w) => w.id !== id).flatMap((w) => (w.exercises || []).filter((x) => x.exId === e.exId).flatMap((x) => x.sets));
      if (!prev.length) return false;
      const f = e.sets.some((s) => s.kg > 0) || prev.some((s) => s.kg > 0) ? e1rm : (s) => s.reps;
      return Math.max(...e.sets.map(f)) > Math.max(...prev.map(f));
    }).map((e) => exName(e.exId));
    put('workouts', id, { name: d.name || 'Séance', date: d.date, startedAt: d.startedAt || null, duration: minutes, exercises, note: (d.note || '').trim() });
    if (count && minutes > 0 && cfg().activities.some((a) => a.id === 'muscu')) addSession({ activityId: 'muscu', date: d.date, minutes, src: 'workout' });
    clearTimeout(setDraft.t); localDraft = null; rest = null; del('config', 'draft');
    closeSheet(); sub.muscu = 'historique'; render();
    toast(prs.length ? `Séance enregistrée. Nouveau record : ${prs.join(', ')} !` : 'Séance enregistrée.');
  },
  'rest-add': (el) => { if (rest) { rest.end += Number(el.dataset.v) * 1000; rest.beeped = rest.end <= Date.now(); renderRest(); scheduleRestPush(); } },
  'rest-stop': () => { rest = null; renderRest(); cancelRestPush(); },
  'ex-add': () => { const name = $('#new-ex').value.trim(); if (name) setCfg((c) => { c.exercises.push({ id: uid(), name, group: $('#new-ex-g').value.trim() || 'Autres', repMin: 8, repMax: 12, step: 2.5 }); }); },
  'ex-del': (el) => askConfirm(`Supprimer « ${exName(el.dataset.id)} » ? L’historique de ses séances est conservé.`, 'Supprimer', () => setCfg((c) => { c.exercises = c.exercises.filter((e) => e.id !== el.dataset.id); c.templates.forEach((t) => { t.exIds = t.exIds.filter((x) => x !== el.dataset.id); }); })),
  'tpl-add': () => setCfg((c) => { c.templates.push({ id: uid(), name: 'Nouveau programme', exIds: [] }); }),
  'tpl-del': (el) => askConfirm('Supprimer ce programme ?', 'Supprimer', () => setCfg((c) => { c.templates = c.templates.filter((t) => t.id !== el.dataset.id); })),
  'tpl-ex-add': (el) => { const v = $('#tpl-add-' + el.dataset.id).value; setCfg((c) => { c.templates.find((t) => t.id === el.dataset.id).exIds.push(v); }); },
  'tpl-ex-del': (el) => setCfg((c) => { c.templates.find((t) => t.id === el.dataset.id).exIds.splice(+el.dataset.i, 1); }),


  'note-add': (el) => {
    const sid = el.dataset.id, v = Number(String($('#nv-' + sid).value).replace(',', '.')), outOf = Number($('#no-' + sid).value) || 20, coef = Number($('#nc-' + sid).value) || 1;
    if (!(v >= 0) || $('#nv-' + sid).value === '' || v > outOf) { toast('Note invalide : elle doit être entre 0 et ' + outOf + '.'); return; }
    put('notes', uid(), { subjectId: sid, value: v, outOf, coef, label: $('#nl-' + sid).value.trim(), date: iso(new Date()) });
  },
  'note-del': (el) => askConfirm('Supprimer cette note ?', 'Supprimer', () => del('notes', el.dataset.id)),
  'sub-add': () => { const v = $('#sub-new').value.trim(); if (v) setCfg((c) => { c.subjects.push({ id: uid(), name: v, coefs: {} }); }); },
  'sub-del': (el) => askConfirm('Supprimer cette matière ? Ses notes restent enregistrées mais ne seront plus comptées.', 'Supprimer', () => setCfg((c) => { c.subjects = c.subjects.filter((s) => s.id !== el.dataset.id); })),
  'ue-add': () => setCfg((c) => { c.ues.push({ id: uid(), name: 'UE ' + (c.ues.length + 1) }); }),

  rv: (el) => { reviewOffset = Math.min(0, reviewOffset + Number(el.dataset.v)); render(); },
  'rv-score': (el) => { const k = iso(addDays(mondayOf(new Date()), reviewOffset * 7)); const r = { ...(S.reviews[k] || {}), ...readReview(), score: Number(el.dataset.v), updatedAt: Date.now() }; put('reviews', k, r); },
  'rv-save': () => { const k = iso(addDays(mondayOf(new Date()), reviewOffset * 7)); put('reviews', k, { ...(S.reviews[k] || {}), ...readReview(), updatedAt: Date.now() }); toast('Revue enregistrée. Bonne semaine !'); },

  'q-add': () => { const t = $('#new-q').value.trim(); if (t) setCfg((c) => { c.questions.push({ id: 'q' + uid(), text: t }); }); },
  'q-del': (el) => askConfirm('Supprimer cette question ? Les réponses déjà données restent dans tes anciens trades.', 'Supprimer', () => setCfg((c) => { c.questions = c.questions.filter((q) => q.id !== el.dataset.id); })),
  'act-add': () => setCfg((c) => { c.activities.push({ id: uid(), name: 'Nouvelle activité', color: '#7c5cd6', target: 0 }); }),
  'act-del': (el) => askConfirm(`Supprimer « ${act(el.dataset.id).name} » et ses créneaux ?`, 'Supprimer', () => setCfg((c) => { c.activities = c.activities.filter((a) => a.id !== el.dataset.id); c.blocks = c.blocks.filter((b) => b.activityId !== el.dataset.id); c.vacBlocks = (c.vacBlocks || []).filter((b) => b.activityId !== el.dataset.id); })),
  'ics-import': () => $('#file-ics').click(),
  'news-refresh': () => loadNews(true),
  'news-tag': (el) => { newsTag = el.dataset.v; render(); },
  'gcal-save': async () => {
    const v = ($('#gcal-url') || {}).value || '';
    if (!/^https:\/\/calendar\.google\.com\/calendar\/ical\/.+\.ics$/.test(v.trim())) { toast('Colle l’« Adresse secrète au format iCal » : elle commence par https://calendar.google.com/calendar/ical/ et finit par .ics'); return; }
    const { error } = await sb.rpc('gcal_set', { p_url: v.trim() });
    if (error) { toast(error.message); return; }
    gcal.url = v.trim(); gcal.at = null; gcal.err = ''; render(); toast('Google Agenda relié : lecture en cours…');
    setTimeout(loadGcal, 6000); setTimeout(loadGcal, 15000);
  },
  'gcal-off': async () => { await sb.rpc('gcal_set', { p_url: '' }); gcal.url = ''; gcal.events = []; render(); toast('Google Agenda retiré de l’appli.'); },
  'edt-refresh': () => refreshEdt(),
  'reset-week': () => askConfirm('Supprimer tous les créneaux de ta semaine type ?', 'Vider', () => setCfg((c) => { c.blocks = []; })),
  export: () => {
    const txt = JSON.stringify(S);
    const fallback = () => { sheet = null; openSheet(`<h3>Ta sauvegarde</h3><p class="small muted">Sélectionne tout le texte et copie-le dans une note.</p><textarea style="min-height:200px" readonly>${esc(txt)}</textarea><div class="sheet-actions"><span class="grow"></span><button class="btn" data-a="close">Fermer</button></div>`); };
    try { navigator.clipboard.writeText(txt).then(() => toast('Sauvegarde copiée : colle-la dans une note ou un fichier.'), fallback); } catch (e) { fallback(); }
  },
  import: () => $('#file-json').click(),
};
const readReview = () => ({ good: ($('#rv-good') || {}).value || '', improve: ($('#rv-improve') || {}).value || '', goal: ($('#rv-goal') || {}).value || '' });

function applyTheme(v) {
  lsSet('theme', v);
  if (v === 'light' || v === 'dark') document.documentElement.dataset.theme = v; else delete document.documentElement.dataset.theme;
  const icons = { auto: '<circle cx="12" cy="12" r="8"/><path d="M12 4v16" /><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor"/>', dark: '<path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/>', light: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>' };
  $('#theme-btn').innerHTML = `<svg viewBox="0 0 24 24">${icons[v] || icons.auto}</svg>`;
}

/* =========================================================
   Évènements
   ========================================================= */
document.addEventListener('click', (e) => {
  const nav = e.target.closest('#nav [data-tab]');
  if (nav) { tab = nav.dataset.tab; lsSet('tab', tab); render(); animateView(); scrollTo(0, 0); return; }
  // Un trade ou une note en cours de saisie ne se ferme pas d'un toucher à côté.
  if (e.target.id === 'sheet-wrap') { if (!sheet || sheet.saved || !['trade', 'day'].includes(sheet.kind)) closeSheet(); return; }
  const el = e.target.closest('[data-a]');
  if (el && A[el.dataset.a]) { e.preventDefault(); A[el.dataset.a](el, e); }
});
document.addEventListener('submit', (e) => { if (e.target.id === 'login-form') { e.preventDefault(); doAuth(); } });
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !$('#sheet-wrap').hidden) closeSheet();
  if (e.key !== 'Enter' || e.target.tagName === 'TEXTAREA') return;
  const map = { 'bw-kg': 'bw-add', 'setup-new': 'setup-add', 'mistake-new': 'mistake-add', 'conf-new': 'conf-add', 'quick-task': 'quick-task', 'man-min': 'man-add', 't-title': 'task-add', 'new-q': 'q-add', 'new-ex': 'ex-add', 'sub-new': 'sub-add' };
  if (map[e.target.id]) { e.preventDefault(); A[map[e.target.id]](); }
  else if (e.target.id && e.target.id.startsWith('nv-')) { e.preventDefault(); A['note-add']({ dataset: { id: e.target.id.slice(3) } }); }
});
document.addEventListener('input', (e) => {
  const el = e.target;
  if (el.dataset.ex !== undefined && el.dataset.f) { mutDraft((d) => { d.exercises[+el.dataset.ex].sets[+el.dataset.set][el.dataset.f] = el.value; }, false); return; }
  if (el.dataset.dr) { mutDraft((d) => { d[el.dataset.dr] = el.value; }, false); return; }
  if (['calc-risk', 'calc-stop', 'calc-rr'].includes(el.id)) { onCalcInput(); return; }
  if (['tf-points', 'tf-contracts', 'tf-rr'].includes(el.id) && sheet && sheet.kind === 'trade') { readTrade(); const p = $('#tf-pnl'); if (p) p.textContent = pnlText(sheet.t); }
});
document.addEventListener('change', (e) => {
  const el = e.target, d = el.dataset;
  if (d.cfg) {
    const path = d.cfg.split('.'), val = el.type === 'number' ? Math.max(0, Number(el.value) || 0) : el.value;
    setCfg((c) => { let o = c; path.slice(0, -1).forEach((p) => { o = o[p]; }); o[path[path.length - 1]] = val; });
  } else if (d.act) {
    const v = d.f === 'target' ? Math.max(0, Number(el.value) || 0) : el.value;
    setCfg((c) => { const a = c.activities.find((x) => x.id === d.act); if (a) a[d.f] = v; });
  } else if (d.q) { const v = el.value.trim(); if (v) setCfg((c) => { const q = c.questions.find((x) => x.id === d.q); if (q) q.text = v; }); }
  else if (d.exf) {
    const v = ['repMin', 'repMax'].includes(d.exf) ? Math.max(1, Number(el.value) || 1) : el.value.trim();
    if (v !== '') setCfg((c) => { const x = c.exercises.find((y) => y.id === d.id); if (x) x[d.exf] = v; });
  }
  else if (d.exnote) { const v = el.value.trim(); setCfg((c) => { const x = c.exercises.find((y) => y.id === d.exnote); if (x) x.note = v; }); }
  else if (d.setupName) { const v = el.value.trim(); if (v) setCfg((c) => { const x = c.setups.find((y) => y.id === d.setupName); if (x) x.name = v; }); }
  else if (d.setupRules) { setCfg((c) => { const x = c.setups.find((y) => y.id === d.setupRules); if (x) x.rules = el.value; }); }
  else if (d.confName || d.confPts) {
    const id = d.confName || d.confPts, v = d.confPts ? Math.max(0, Number(el.value) || 0) : el.value.trim();
    if (v !== '') setCfg((c) => { c.confluences = clone(c.confluences || DEFAULT_CONFLUENCES()); const x = c.confluences.find((y) => y.id === id); if (x) x[d.confPts ? 'pts' : 'name'] = v; });
  }
  else if (d.mistakeName) { const v = el.value.trim(); if (v) setCfg((c) => { const x = c.mistakes.find((y) => y.id === d.mistakeName); if (x) x.name = v; }); }
  else if (d.tplname) { const v = el.value.trim(); if (v) setCfg((c) => { const x = c.templates.find((y) => y.id === d.tplname); if (x) x.name = v; }); }
  else if (d.coef) { const v = Math.max(0, Number(el.value) || 0); setCfg((c) => { const s = c.subjects.find((x) => x.id === d.coef); if (s) { s.coefs = s.coefs || {}; s.coefs[d.ue] = v; } }); }
  else if (d.subname) { const v = el.value.trim(); if (v) setCfg((c) => { const s = c.subjects.find((x) => x.id === d.subname); if (s) s.name = v; }); }
  else if (d.uename) { const v = el.value.trim(); if (v) setCfg((c) => { const u = c.ues.find((x) => x.id === d.uename); if (u) u.name = v; }); }
  else if (el.id === 'rest-default') { const v = Number(el.value); setCfg((c) => { c.rest = v; }); }
  else if (el.id === 'f-trend') { fTrend = el.value; render(); }
  else if (el.id === 'f-order') { fOrder = el.value; render(); }
  else if (el.id === 'f-source') { fSource = el.value; render(); }
  else if (el.id === 'f-asset') { fAsset = el.value; render(); }
  else if (el.id === 'f-account') { fAccount = el.value; render(); }
  else if (el.id === 'bw-goal') { const v = Number(el.value) || null; setCfg((c) => { c.bodyGoal = v; }); }
  else if (el.id === 'calc-account') { calcState.account = el.value; delete calcState.risk; lsSet('calc', JSON.stringify(calcState)); render(); }
  else if (d.acc) {
    const v = ['balance', 'risk', 'size', 'target'].includes(d.f) ? (el.value === '' ? null : Math.max(0, Number(el.value) || 0)) : el.value;
    if (d.f === 'risk' || d.f === 'riskMode' || d.f === 'balance') delete calcState.risk;
    setCfg((c) => { const a = (c.accounts || []).find((x) => x.id === d.acc); if (!a) return; a[d.f] = v; if (d.f === 'phase' && v === 'funded' && !a.fundedAt) a.fundedAt = iso(new Date()); });
    if (d.f === 'phase' || d.f === 'size' || d.f === 'target' || d.f === 'balance') { el.blur(); render(); }
  }
  else if (el.id === 'tf-photo-input' && el.files.length) { uploadPhotos([...el.files]); }
  else if (el.id === 'prog-ex') { progEx = el.value; render(); }
  else if (el.id === 'file-ics' && el.files[0]) { el.files[0].text().then((t) => { importICS(t); el.value = ''; }); }
  else if (el.id === 'file-json' && el.files[0]) {
    el.files[0].text().then((txt) => {
      try {
        const data = JSON.parse(txt); if (!data.config) throw new Error('format');
        let n = 0;
        COLLS.forEach((c) => Object.entries(data[c] || {}).forEach(([id, v]) => { if (c === 'edt' && edtAuto[id]) return; put(c, id, v); n++; }));
        if (S.config.main && (S.config.main.version || 0) < 8) put('config', 'main', upgradeConfig(S.config.main));
        toast(`Sauvegarde restaurée (${n} éléments).`);
      } catch (err) { toast('Ce fichier n’est pas une sauvegarde valide.'); }
      el.value = '';
    });
  }
});
document.addEventListener('focusout', () => { setTimeout(() => { if (pendingRender && !isEditing()) render(); }, 60); });

/* ---- Horloges (chrono, Pomodoro, repos, durée de séance) ---- */
let handling = false;
function tick() {
  if (document.hidden || !loaded) return;
  const t = cfg().timer, c = $('#clock'), sky = $('#sky'), min = hm(Date.now());
  if (sky && tick.min !== min) { tick.min = min; sky.outerHTML = skyCard(new Date()); }
  if (t) {
    const el = Date.now() - t.start;
    if (t.mode === 'pomo' || t.mode === 'pause') {
      const left = t.len * 60000 - el;
      if (c) c.textContent = mmss(left);
      if (left <= 0 && t.device === DEVICE && !handling) {
        handling = true; beep(4);
        if (t.mode === 'pomo') {
          addSession({ activityId: t.activityId, date: iso(new Date(t.start)), minutes: t.len, src: 'pomo' });
          const cycle = (t.cycle || 0) + 1;
          setCfg((x) => { x.timer = { activityId: t.activityId, start: Date.now(), mode: 'pause', len: cycle % 4 === 0 ? 15 : 5, cycle, device: DEVICE }; });
          toast(`Pomodoro terminé : ${t.len} min ajoutées. Pause !`);
        } else { setCfg((x) => { x.timer = null; }); toast('Pause terminée : relance un Pomodoro quand tu es prêt.'); }
        setTimeout(() => { handling = false; }, 1500);
      }
    } else if (c) c.textContent = hms(el);
  }
  const w = $('#wk-clock'), d = draft();
  if (w && d) w.textContent = d.editId ? (d.duration ? fmtH(d.duration) : '–') : draftOld(d) ? 'commencée le ' + fmtD(new Date(d.startedAt), { day: 'numeric', month: 'long' }) : d.startedAt ? hms(Date.now() - d.startedAt) : '–';
  if (rest) {
    if (!rest.beeped && Date.now() >= rest.end) { rest.beeped = true; beep(3); if (document.visibilityState === 'visible') cancelRestPush(); }
    renderRest();
  }
}
setInterval(tick, 1000);

applyTheme(lsGet('theme') || 'auto');
initStore();
})();
