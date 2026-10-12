/* Mon Organisation — appli perso (BUT GEA, trading MNQ, muscu, ping-pong).
   Données synchronisées via Supabase (config.js) ; sans configuration, elles restent sur l'appareil. */
(() => {
'use strict';

/* =========================================================
   Utilitaires
   ========================================================= */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const uid = () => Date.now().toString(36).slice(-5) + Math.random().toString(36).slice(2, 8);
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
const TRENDS = [['contre', 'Contre-tendance'], ['neutre', 'Tendance neutre'], ['normale', 'Tendance normale'], ['convergente', 'Tendance + convergente']];
const TREND_L = Object.fromEntries(TRENDS);
const EMOTIONS = ['Calme', 'Confiant', 'Impatient', 'Stressé', 'FOMO', 'Frustré'];
const COMPS = ['Championnat', 'Tournoi', 'Entraînement'];
const ASSETS = { MNQ: { name: 'Micro Nasdaq 100', pt: 2 }, MES: { name: 'Micro S&P 500', pt: 5 }, MYM: { name: 'Micro Dow Jones', pt: 0.5 } };
const assetOf = (t) => (ASSETS[t.asset] ? t.asset : 'MNQ');
const SCORES = ['3-0', '3-1', '3-2', '2-3', '1-3', '0-3'];

function defaultConfig() {
  const b = (activityId, day, start, end, title = '') => ({ id: uid(), activityId, day, start, end, title });
  const ex = (id, name, group, o = {}) => ({ id, name, group, repMin: 8, repMax: 12, step: 2.5, ...o });
  const sub = (id, name) => ({ id, name, coefs: {} });
  return {
    version: 3,
    activities: [
      { id: 'cours', name: 'Cours BUT GEA', color: '#64748b', target: 0 },
      { id: 'revis', name: 'Révisions / GC2F', color: '#3b63e0', target: 6 },
      { id: 'muscu', name: 'Musculation', color: '#d9363e', target: 6 },
      { id: 'ping', name: 'Ping-pong', color: '#e8772e', target: 4 },
      { id: 'trading', name: 'Trading', color: '#1f9d61', target: 5 },
    ],
    blocks: [
      b('muscu', 0, '18:00', '19:30', 'Push'), b('muscu', 2, '18:00', '19:30', 'Pull'),
      b('muscu', 4, '18:00', '19:30', 'Lower'), b('muscu', 5, '10:00', '11:30', 'Upper'),
      b('ping', 1, '19:30', '21:30', 'Entraînement club'), b('ping', 3, '19:30', '21:30', 'Entraînement club'),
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
    rules: { maxTrades: 3, maxLossR: 2, start: '15:30', end: '18:00' },
    exercises: [
      ex('chest', 'Chest press', 'Pectoraux'), ex('pecdeck', 'Pec deck', 'Pectoraux'),
      ex('elev', 'Élévations latérales', 'Épaules', { repMin: 10, repMax: 15, step: 1 }), ex('dm', 'Développé militaire', 'Épaules'),
      ex('tri-oh', 'Tirage au-dessus de la tête', 'Triceps'), ex('tri-uni', 'Tirage unilatéral (dégressive)', 'Triceps'),
      ex('pullover', 'Pull-over assis', 'Dos'), ex('row-uni', 'Tirage horizontal unilatéral', 'Dos'), ex('lat-uni', 'Tirage vertical unilatéral', 'Dos'),
      ex('ez', 'Curl barre EZ', 'Biceps', { sets: 3, repMin: 5, repMax: 7 }), ex('bayes', 'Bayesian curl', 'Biceps'), ex('marteau', 'Curl marteau (dégressive)', 'Biceps'),
    ],
    templates: [
      { id: 'push', name: 'Push', exIds: ['chest', 'pecdeck', 'elev', 'dm', 'tri-oh', 'tri-uni'] },
      { id: 'pull', name: 'Pull', exIds: ['pullover', 'row-uni', 'lat-uni', 'ez', 'bayes', 'marteau'] },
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
    ping: { history: [], focus: ['Remise de service courte', 'Enchaînement service – 3e balle'] },
    edtHide: 'Allemand, Italien, TPA',
    timer: null,
  };
}
/* Complète une ancienne configuration avec les nouveaux champs, sans rien écraser. */
function upgradeConfig(c) {
  const d = defaultConfig(), out = clone(c);
  ['rest', 'ues', 'subjects', 'ping', 'edtHide', 'rules', 'questions', 'templates', 'exercises', 'activities', 'blocks'].forEach((k) => { if (out[k] == null) out[k] = d[k]; });
  out.exercises = out.exercises.map((e) => ({ repMin: e.reps ? Math.max(1, e.reps - 2) : 8, repMax: e.reps || 12, step: 2.5, ...e }));
  out.version = 3;
  return out;
}
const FALLBACK = defaultConfig();

/* =========================================================
   Stockage : Supabase (synchro) ou cet appareil
   ========================================================= */
const APP = window.APP_CONFIG || {};
const COLLS = ['config', 'trades', 'workouts', 'tasks', 'weeks', 'edt', 'notes', 'matches', 'reviews'];
const emptyS = () => Object.fromEntries(COLLS.map((c) => [c, {}]));
let S = emptyS();
let sb = null, user = null, mode = 'loading', loaded = false;
let edtAuto = {}, edtFetchedAt = null;
const queue = {}, failed = {};

const cfg = () => S.config.main || FALLBACK;
const cacheKey = () => 'cache-' + (user ? user.id : 'local');
function saveCache() { lsSet(cacheKey(), JSON.stringify(S)); }
function loadCache() {
  S = emptyS();
  try { const d = JSON.parse(lsGet(cacheKey())); if (d && d.config) COLLS.forEach((c) => { S[c] = d[c] || {}; }); } catch (e) {}
}

function put(c, id, data) {
  S[c] = { ...S[c], [id]: data };
  saveCache(); scheduleRender();
  if (sb && user) enqueue(c, id, data);
}
function del(c, id) {
  const n = { ...S[c] }; delete n[id]; S[c] = n;
  saveCache(); scheduleRender();
  if (sb && user) enqueue(c, id, null);
}
function enqueue(c, id, data) {
  const k = c + '/' + id, e = queue[k] || (queue[k] = { busy: false, next: undefined });
  e.next = data; delete failed[k];
  if (!e.busy) flush(k, c, id);
}
async function flush(k, c, id) {
  const e = queue[k]; e.busy = true;
  while (e.next !== undefined) {
    const d = e.next; e.next = undefined;
    const res = d === null
      ? await sb.from('docs').delete().match({ user_id: user.id, coll: c, id })
      : await sb.from('docs').upsert({ user_id: user.id, coll: c, id, data: d, updated_at: new Date().toISOString() });
    if (res.error) { failed[k] = { c, id, d }; setSync('offline'); }
    else if (mode === 'offline' && !Object.keys(failed).length) setSync('sync');
  }
  e.busy = false;
}
function retryFailed() { Object.values(failed).forEach(({ c, id, d }) => enqueue(c, id, d)); }
addEventListener('online', retryFailed);
setInterval(() => { if (Object.keys(failed).length) retryFailed(); }, 30000);
function setCfg(mut) { const c = clone(cfg()); mut(c); put('config', 'main', c); }

async function initStore() {
  if (!APP.supabaseUrl || !APP.supabaseKey) { mode = 'local'; loadCache(); afterLoad(); return; }
  if (!window.supabase) {
    // Hors connexion au démarrage : on affiche la dernière copie connue.
    const last = lsGet('last-user'); if (last) user = { id: last };
    mode = 'offline'; loadCache(); afterLoad(); return;
  }
  sb = window.supabase.createClient(APP.supabaseUrl, APP.supabaseKey, { auth: { persistSession: true, autoRefreshToken: true } });
  const { data } = await sb.auth.getSession();
  if (!data.session) { showLogin(); return; }
  await startSession(data.session.user);
}
async function startSession(u) {
  user = u; lsSet('last-user', u.id);
  loadCache(); mode = 'sync'; setSync(); if (S.config.main) { loaded = true; render(); }
  await loadAll();
  subscribe();
  loadEdt();
}
async function loadAll() {
  const fresh = emptyS(); const step = 1000;
  for (let from = 0; ; from += step) {
    const { data, error } = await sb.from('docs').select('coll,id,data').range(from, from + step - 1);
    if (error) { setSync('offline'); toast('Connexion impossible : affichage des données enregistrées sur cet appareil.'); afterLoad(); return; }
    data.forEach((r) => { if (fresh[r.coll]) fresh[r.coll][r.id] = r.data; });
    if (data.length < step) break;
  }
  S = fresh; saveCache(); afterLoad();
}
function afterLoad() {
  if (!S.config.main) put('config', 'main', defaultConfig());
  else if ((S.config.main.version || 0) < 3) put('config', 'main', upgradeConfig(S.config.main));
  loaded = true; setSync(); render(); autoTasks();
}
function subscribe() {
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
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && user) { loadAll(); loadEdt(); } });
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
      <button class="btn primary block" type="submit">Se connecter</button>
      <button class="btn block" type="button" data-a="signup">Créer mon compte</button></form></div>`;
}
async function doAuth(signup) {
  const email = $('#lg-email').value.trim(), password = $('#lg-pass').value;
  if (!email || password.length < 6) { $('#lg-err').textContent = 'Indique ton e-mail et un mot de passe de 6 caractères minimum.'; return; }
  $('#lg-err').textContent = signup ? 'Création du compte…' : 'Connexion…';
  const { data, error } = signup ? await sb.auth.signUp({ email, password }) : await sb.auth.signInWithPassword({ email, password });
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
  const { data, error } = await sb.from('edt_raw').select('body,fetched_at').eq('id', 1).maybeSingle();
  if (error || !data) return;
  edtFetchedAt = Date.parse(data.fetched_at);
  edtAuto = icsToWeeks(data.body, edtFetchedAt);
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
function plannedMinutes() { const out = {}; cfg().blocks.forEach((b) => { out[b.activityId] = (out[b.activityId] || 0) + blockMin(b); }); return out; }
function agenda(date) {
  const di = dayIndex(date);
  const evs = edtOn(date).map((e) => ({ kind: 'edt', start: hm(e.start), end: hm(e.end), e }));
  const bl = cfg().blocks.filter((b) => b.day === di).map((b) => ({ kind: 'block', start: b.start, end: b.end, b }));
  return [...evs, ...bl].sort((a, b) => toMin(a.start) - toMin(b.start) || (a.kind === 'edt' ? -1 : 1));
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

/* ---- Ping ---- */
const matchesSorted = () => Object.entries(S.matches).map(([id, m]) => ({ id, ...m })).sort((a, b) => b.date.localeCompare(a.date));
function myPoints() { const h = (cfg().ping || {}).history || []; return h.length ? [...h].sort((a, b) => a.date.localeCompare(b.date))[h.length - 1].points : null; }

/* =========================================================
   Rendu
   ========================================================= */
let tab = lsGet('tab') || 'jour';
const sub = { trading: lsGet('sub-trading') || 'journal', muscu: 'seance', ping: 'matchs', etudes: 'taches', plus: new Date().getDay() === 0 ? 'revue' : 'bilan' };
let weekOffset = 0, period = 'all', fTrend = '', fOrder = '', fSource = '', fAsset = '', progEx = null, showDone = false, reviewOffset = new Date().getDay() === 0 ? 0 : -1;
let pendingRender = false, renderQueued = false, localDraft = null, rest = null;
const charts = {};

function isEditing() { const a = document.activeElement; return a && a.matches('input,textarea,select') && $('#view').contains(a); }
function scheduleRender() {
  if (renderQueued || !loaded) return;
  renderQueued = true;
  setTimeout(() => { renderQueued = false; if (isEditing()) { pendingRender = true; return; } render(); }, 16);
}
function render() {
  if (!loaded) return;
  pendingRender = false;
  $('#nav').hidden = false;
  $$('#nav button').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
  $('#top-sub').textContent = cap(fmtD(new Date(), { weekday: 'long', day: 'numeric', month: 'long' }));
  const views = { jour: vJour, semaine: vSemaine, trading: vTrading, muscu: vMuscu, ping: vPing, etudes: vEtudes, plus: vPlus };
  for (const k in charts) delete charts[k];
  $('#view').innerHTML = (views[tab] || vJour)();
  tick(); bindCharts(); renderRest();
}
const seg2 = (key, cur, opts) => `<div class="tabs2" role="tablist">${opts.map(([v, l]) => `<button class="${cur === v ? 'on' : ''}" data-a="sub" data-k="${key}" data-v="${v}">${l}</button>`).join('')}</div>`;
const hero = (eyebrow, title, right = '') => `<section class="hero"><div><p class="eyebrow">${eyebrow}</p><h1>${title}</h1></div>${right}</section>`;

function goalBars(monday, withPlanned) {
  const done = weekMinutes(monday), planned = plannedMinutes();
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
  if (!ex.length) return '<p class="empty">Aucun devoir prévu dans les 3 prochaines semaines.</p>';
  return ex.map((e) => { const d = daysUntil(iso(new Date(e.start)));
    return `<div class="item"><span class="chip ${d <= 3 ? 'neg' : d <= 7 ? 'warn' : ''} countdown">J-${d}</span><span class="grow"><b>${esc(examSubject(e))}</b><div class="small muted">${cap(fmtD(new Date(e.start), { weekday: 'long', day: 'numeric', month: 'long' }))} · ${hm(e.start)}${e.loc ? ' · ' + esc(e.loc) : ''}</div></span></div>`; }).join('');
}

/* ---------- Jour ---------- */
function vJour() {
  const now = new Date(), today = iso(now), nowMin = now.getHours() * 60 + now.getMinutes();
  const items = agenda(now), next = items.find((i) => toMin(i.end) > nowMin);
  const doneMin = sum(items.filter((i) => i.kind === 'block' && blockSession(i.b.id, today)).map((i) => blockMin(i.b)));
  const tr = tradesOn(today), rDay = sum(tr.map((t) => t.rr)), R = cfg().rules, limitHit = tr.length >= R.maxTrades || rDay <= -R.maxLossR;
  const soon = iso(addDays(now, 3));
  const tasks = tasksList().filter((t) => !t.done && t.due && t.due <= soon).sort((a, b) => a.due.localeCompare(b.due));
  const manual = (weekDoc(iso(mondayOf(now))).sessions || []).filter((s) => s.date === today && !s.blockId);
  const nextTitle = next ? (next.kind === 'edt' ? next.e.title : act(next.b.activityId).name) : null;
  const sunday = now.getDay() === 0, reviewed = !!S.reviews[iso(mondayOf(now))];
  return `${hero(next ? (toMin(next.start) <= nowMin ? 'En ce moment' : 'Ensuite · ' + next.start) : 'Aujourd’hui', next ? esc(nextTitle) : 'Plus rien de prévu, profite.',
      edtInfo() ? '' : '<button class="btn" data-a="goto-edt">Connecter mon emploi du temps</button>').replace('</h1>', `</h1><p class="muted">${next ? `${next.start}–${next.end}${next.kind === 'edt' && next.e.loc ? ' · ' + esc(next.e.loc) : next.kind === 'block' && next.b.title ? ' · ' + esc(next.b.title) : ''}` : `${items.length} créneau(x) aujourd’hui`}</p>`)}
    ${sunday && !reviewed ? '<div class="banner"><b>C’est dimanche :</b> prends 10 minutes pour faire ta revue de la semaine.<button class="btn sm primary" data-a="goto-review">Faire ma revue</button></div>' : ''}
    ${draft() ? `<div class="banner">Séance <b>${esc(draft().name)}</b> en cours.<button class="btn sm primary" data-a="goto-seance">Reprendre</button></div>` : ''}
  <div class="grid">
    <section class="panel"><div class="panel-h"><h2>Programme du jour</h2><span class="small muted">${fmtH(doneMin)} de perso cochées</span></div>
      ${items.length ? items.map((i) => agRow(i, now)).join('') : '<p class="empty">Rien de prévu aujourd’hui.</p>'}</section>
    <section class="panel"><div class="panel-h"><h2>Trading du jour</h2><span class="chip ${limitHit ? 'neg' : 'pos'}">${limitHit ? 'Limite atteinte' : 'Dans les règles'}</span></div>
      <div class="kpis" style="grid-template-columns:repeat(3,1fr)">
        <div class="kpi"><div class="k">Trades</div><div class="v">${tr.length}<span class="small muted"> / ${R.maxTrades}</span></div></div>
        <div class="kpi"><div class="k">Résultat</div><div class="v ${rCls(rDay)}">${fmtR(rDay)}</div></div>
        <div class="kpi"><div class="k">Plan suivi</div><div class="v">${pct(tstats(tr).plan)}</div></div></div>
      ${limitHit ? '<div class="bad-box">Limite du jour atteinte. Ferme la plateforme : la meilleure décision est de ne plus trader.</div>' : `<p class="small muted">Fenêtre de trading : ${R.start}–${R.end} · perte max ${R.maxLossR} R / jour</p>`}
      <button class="btn primary block" data-a="tf-new">+ Enregistrer un trade</button></section>
    <section class="panel">${vChrono(manual)}</section>
    <section class="panel"><h2 style="margin-bottom:6px">Prochains devoirs</h2>${examsList(21)}</section>
    <section class="panel"><h2 style="margin-bottom:6px">À faire bientôt</h2>
      ${tasks.length ? tasks.map(taskRow).join('') : '<p class="empty">Aucune échéance dans les 3 prochains jours.</p>'}
      <div class="row" style="margin-top:10px"><input id="quick-task" class="grow" style="width:auto" placeholder="Tâche pour aujourd’hui…"><button class="btn" data-a="quick-task">Ajouter</button></div></section>
    <section class="panel"><h2>Objectifs de la semaine</h2>${goalBars(mondayOf(now), false)}</section>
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
    return `<div class="day ${d === todayIso ? 'today' : ''}"><div class="day-h"><b>${name} ${date.getDate()}</b><span class="small muted mono">${fmtH(sum(items.map((x) => toMin(x.end) - toMin(x.start))))}</span></div>
      ${items.map((x) => {
        if (x.kind === 'edt') return `<div class="ev cours" ${isExam(x.e) ? 'style="border-left-color:var(--neg)"' : ''}><div class="tm">${x.start}–${x.end}</div><div class="n">${esc(x.e.title)}</div>${x.e.loc ? `<div class="s">${esc(x.e.loc)}</div>` : ''}</div>`;
        const b = x.b, a = act(b.activityId), done = !!blockSession(b.id, d), clash = clashWith(b, date);
        return `<div class="ev blk ${done ? 'is-done' : ''}" style="border-left-color:${a.color}" data-a="blk-edit" data-id="${b.id}">
          <button class="check ${done ? 'on' : ''}" data-a="blk-toggle" data-id="${b.id}" data-date="${d}" aria-label="Fait">✓</button>
          <div class="grow"><div class="tm">${b.start}–${b.end}</div><div class="n">${esc(a.name)}</div>${b.title ? `<div class="s">${esc(b.title)}</div>` : ''}${clash ? '<div class="clash">Chevauche un cours</div>' : ''}</div></div>`;
      }).join('')}
      <button class="add-blk" data-a="blk-new" data-day="${i}">+ Créneau perso</button></div>`;
  }).join('');
  const planned = plannedMinutes();
  const tips = cfg().activities.filter((a) => a.target > 0).map((a) => {
    const p = planned[a.id] || 0, gap = a.target * 60 - p;
    return gap > 1 ? `<div class="warn-box"><b>${esc(a.name)}</b> : ${fmtH(p)} planifiées pour ${num(a.target, 1)}h visées, il manque ${fmtH(gap)}.</div>` : `<div class="ok-box"><b>${esc(a.name)}</b> : ${fmtH(p)} planifiées, objectif couvert.</div>`;
  }).join('');
  return `<div class="week-nav"><button class="btn" data-a="wk" data-v="-1" aria-label="Semaine précédente">←</button><button class="btn" data-a="wk" data-v="0">Aujourd’hui</button><button class="btn" data-a="wk" data-v="1" aria-label="Semaine suivante">→</button>
      <h2 style="margin-left:6px">Semaine du ${fmtD(monday, { day: 'numeric', month: 'long' })}</h2></div>
    ${edtDoc(iso(monday)) ? `<p class="small muted">Cours : <b class="mono">${fmtH(edtMinutes(monday))}</b> cette semaine${info ? ` · ${info.auto ? 'mis à jour automatiquement' : 'importé'} le ${fmtD(new Date(info.last), { day: 'numeric', month: 'short' })} à ${hm(info.last)}` : ''}. Tes créneaux perso se répètent chaque semaine.</p>`
      : `<div class="banner">Pas de cours pour cette semaine.<button class="btn sm" data-a="goto-edt">Emploi du temps</button></div>`}
    <div class="week">${cols}</div>
    <section class="panel" style="margin-top:16px"><h2>Équilibre de ta semaine type</h2>${tips || '<p class="empty">Aucun objectif défini.</p>'}</section>`;
}

/* ---------- Trading ---------- */
function vTrading() {
  const s = sub.trading;
  return `${hero('Journal de trading · Futures micro (MNQ, MES, MYM)', s === 'journal' ? 'Mes trades' : 'Mes statistiques', `<div class="row">${seg2('trading', s, [['journal', 'Journal'], ['stats', 'Statistiques']])}<button class="btn primary" data-a="tf-new">+ Nouveau trade</button></div>`)}
    ${s === 'journal' ? vJournal() : vStats()}`;
}
function tradeRow(t) {
  const sc = t.planScore;
  return `<button class="trow" data-a="tf-open" data-id="${t.id}"><span class="mono small muted">${t.time}</span><span class="chip mono">${assetOf(t)}</span><span class="chip">${t.order === 'Long' ? '↑ Long' : '↓ Short'}</span>${(t.photos || []).length ? `<span class="chip" title="Photos">${t.photos.length} photo${t.photos.length > 1 ? 's' : ''}</span>` : ''}${t.source === 'backtest' ? '<span class="chip warn">Backtest</span>' : ''}
    <span class="grow">${esc(TREND_L[t.trend] || '–')}${t.emotion ? `<span class="muted small"> · ${esc(t.emotion)}</span>` : ''}</span>
    ${sc == null ? '' : `<span class="chip ${sc === 1 ? 'pos' : sc >= 0.7 ? 'warn' : 'neg'}">plan ${pct(sc)}</span>`}<span class="r ${rCls(t.rr)}">${fmtR(t.rr)}</span></button>`;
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
  const st = tstats(list); if (st.worstL >= 3) out.push(['info', 'Séries', `Ta pire série : ${st.worstL} pertes d’affilée. Une règle « stop après 2 pertes » limiterait ce risque.`]);
  return out.map(([c, tag, txt]) => `<div class="insight"><span class="ins-tag ${c}">${tag}</span><span>${txt}</span></div>`).join('') || '<p class="empty">Pas encore assez de trades par catégorie.</p>';
}
function vStats() {
  let list = periodFilter(tradesSorted());
  if (fTrend) list = list.filter((t) => t.trend === fTrend);
  if (fOrder) list = list.filter((t) => t.order === fOrder);
  if (fSource) list = list.filter((t) => (t.source || 'reel') === fSource);
  if (fAsset) list = list.filter((t) => assetOf(t) === fAsset);
  const st = tstats(list);
  const pChip = (v, l) => `<button class="chip ${period === v ? 'on' : ''}" data-a="st-period" data-v="${v}">${l}</button>`;
  const qRows = cfg().questions.map((q) => {
    const yes = list.filter((t) => t.answers && t.answers[q.id] === true), no = list.filter((t) => t.answers && t.answers[q.id] === false), a = tstats(yes), b = tstats(no);
    return `<tr><td class="wrap">${esc(q.text)}</td><td class="n">${yes.length + no.length ? pct(yes.length / (yes.length + no.length)) : '–'}</td><td class="n ${rCls(a.exp)}">${a.n ? fmtR(a.exp) : '–'}</td><td class="n ${rCls(b.exp)}">${b.n ? fmtR(b.exp) : '–'}</td><td class="n">${b.n}</td></tr>`;
  }).join('');
  const pts = [{ v: 0, tip: 'Départ' }]; let cum = 0;
  list.forEach((t, i) => { cum += Number(t.rr) || 0; pts.push({ v: cum, label: t.date, tip: `Trade n° ${i + 1} · ${fmtD(parseIso(t.date), { day: 'numeric', month: 'short', year: '2-digit' })} ${t.time}<br>${esc(TREND_L[t.trend] || '')} · ${fmtR(t.rr)}<br><b>Cumul ${fmtR(cum)}</b>` }); });
  return `<div class="row" style="margin-bottom:12px;justify-content:space-between">
    <div class="chips">${pChip('all', 'Tout')}${pChip('90', '3 mois')}${pChip('30', '30 jours')}${pChip('month', 'Ce mois-ci')}</div>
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
    <div class="grid">
      ${breakdown('Par tendance', groupBy(list, (t) => TREND_L[t.trend], TRENDS.map((x) => x[1])))}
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

/* ---------- Graphique en ligne (avec survol) ---------- */
function niceTicks(lo, hi, count) {
  const span = hi - lo || 1, raw = span / count, mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => span / s <= count) || 10 * mag;
  const out = []; for (let v = Math.floor(lo / step) * step; v <= hi + step * 0.001; v += step) out.push(Math.round(v * 1e6) / 1e6);
  if (out[out.length - 1] < hi) out.push(out[out.length - 1] + step);
  return out;
}
function lineChart(id, pts, { fmt, zero }) {
  const W = 680, H = 230, P = { l: 52, r: 16, t: 14, b: 28 };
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
    <path d="${area}" fill="var(--accent)" fill-opacity=".09"/><path d="${line}" fill="none" stroke="var(--accent)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
    <circle cx="${x(pts.length - 1)}" cy="${y(last.v)}" r="4.5" fill="var(--accent)" stroke="var(--surface)" stroke-width="2"/>
    ${firstL ? `<text x="${P.l}" y="${H - 8}">${fmtD(parseIso(firstL.label), { day: 'numeric', month: 'short', year: '2-digit' })}</text>` : ''}
    ${lastL ? `<text x="${W - P.r}" y="${H - 8}" text-anchor="end">${fmtD(parseIso(lastL.label), { day: 'numeric', month: 'short', year: '2-digit' })}</text>` : ''}
    <line class="guide" x1="0" x2="0" y1="${P.t}" y2="${H - P.b}" stroke="var(--ink-2)" stroke-width="1" visibility="hidden"/><circle class="hdot" r="5" fill="var(--accent)" stroke="var(--surface)" stroke-width="2" visibility="hidden"/></svg></div>`;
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
function vMuscu() {
  const s = sub.muscu, d = draft();
  return `${hero('Musculation', d && s === 'seance' ? esc(d.name || 'Séance en cours') : { seance: 'Ma séance', historique: 'Historique', progression: 'Progression', exercices: 'Exercices & programmes' }[s],
    seg2('muscu', s, [['seance', d ? 'Séance en cours' : 'Séance'], ['historique', 'Historique'], ['progression', 'Progression'], ['exercices', 'Exercices']]))}
    ${{ seance: vSeance, historique: vHisto, progression: vProg, exercices: vExos }[s]()}`;
}
function startPanel() {
  return `<section class="panel"><h2>Commencer une séance</h2><p class="small muted">Les séries sont pré-remplies avec ta dernière performance : corrige-les et coche chaque série terminée pour lancer le repos.</p>
    <div class="seg" style="margin-top:8px">${cfg().templates.map((t) => `<button data-a="wk-start" data-id="${t.id}">${esc(t.name)}</button>`).join('')}<button data-a="wk-start" data-id="">Séance libre</button></div></section>`;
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
      <p class="small muted" style="margin:10px 0 0">Durée : <b class="mono" id="wk-clock">–</b></p></section>
    ${d.exercises.map((e, i) => { const lp = lastPerf(e.exId, d.editId), sg = suggestion(e.exId, lp), def = exDef(e.exId) || {};
      return `<div class="ex-card"><div class="ex-card-h"><b class="grow">${esc(exName(e.exId))}</b>
        <button class="icon-btn" data-a="dr-move" data-i="${i}" data-v="-1" aria-label="Monter">↑</button><button class="icon-btn" data-a="dr-move" data-i="${i}" data-v="1" aria-label="Descendre">↓</button><button class="icon-btn" data-a="dr-ex-del" data-i="${i}" aria-label="Retirer">✕</button></div>
        <div class="last">${lp ? `Dernière fois (${fmtD(parseIso(lp.date), { day: 'numeric', month: 'short' })}) : ${fmtSets(lp.sets)}` : 'Première fois sur cet exercice'} · fourchette ${def.repMin || 8}–${def.repMax || 12} reps${/dégressi/i.test(exName(e.exId)) ? '<br>Dégressive : une ligne par palier, en baissant la charge.' : ''}</div>
        ${sg ? `<div class="sugg">${esc(sg)}</div>` : ''}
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

/* ---------- Ping ---------- */
function vPing() {
  const s = sub.ping;
  return `${hero('Ping-pong', s === 'matchs' ? 'Mes matchs' : 'Classement & progrès', `<div class="row">${seg2('ping', s, [['matchs', 'Matchs'], ['classement', 'Classement']])}<button class="btn primary" data-a="match-new">+ Match</button></div>`)}${s === 'matchs' ? vMatchs() : vClassement()}`;
}
function pingStats(list) { const w = list.filter((m) => m.result === 'V').length; return { n: list.length, w, rate: list.length ? w / list.length : null }; }
function vMatchs() {
  const list = matchesSorted(), me = myPoints();
  if (!list.length) return `<section class="panel"><h2>Aucun match enregistré</h2><p class="muted">Note chaque match (championnat, tournoi ou entraînement) : adversaire, ses points, le score et ce que tu en retiens.</p><button class="btn primary" data-a="match-new">Enregistrer un match</button></section>`;
  const st = pingStats(list), season = pingStats(list.filter((m) => m.comp !== 'Entraînement'));
  const bracket = (m) => { if (!me || !m.oppPoints) return null; const d = m.oppPoints - me; return d > 100 ? 'Mieux classés (+100 pts et plus)' : d < -100 ? 'Moins bien classés (−100 pts et moins)' : 'Classement proche (±100 pts)'; };
  const tbl = (title, groups) => groups.length ? `<section class="panel"><h2 style="margin-bottom:8px">${title}</h2><div class="tbl-wrap"><table><tr><th></th><th class="n">Matchs</th><th class="n">Victoires</th><th class="n">%</th></tr>${groups.map(([k, l]) => { const x = pingStats(l); return `<tr><td>${esc(k)}</td><td class="n">${x.n}</td><td class="n">${x.w}</td><td class="n">${pct(x.rate)}</td></tr>`; }).join('')}</table></div></section>` : '';
  return `<div class="stack"><div class="kpis">
      <div class="kpi"><div class="k">Matchs</div><div class="v">${st.n}</div><div class="d">${st.w} V · ${st.n - st.w} D</div></div>
      <div class="kpi"><div class="k">Victoires</div><div class="v">${pct(st.rate)}</div><div class="d">hors entraînement : ${pct(season.rate)}</div></div>
      <div class="kpi"><div class="k">Mes points</div><div class="v">${me ?? '–'}</div><div class="d">onglet Classement</div></div></div>
    <div class="grid">${tbl('Selon le classement adverse', groupBy(list, bracket, ['Mieux classés (+100 pts et plus)', 'Classement proche (±100 pts)', 'Moins bien classés (−100 pts et moins)']))}${tbl('Par type de match', groupBy(list, (m) => m.comp, COMPS))}</div>
    <section class="panel">${list.map((m) => `<button class="trow" data-a="match-open" data-id="${m.id}"><span class="chip ${m.result === 'V' ? 'pos' : 'neg'}">${m.result === 'V' ? 'Victoire' : 'Défaite'}</span><span class="mono">${esc(m.score || '')}</span>
      <span class="grow"><b>${esc(m.opponent || 'Adversaire')}</b>${m.oppPoints ? ` <span class="muted small">· ${m.oppPoints} pts</span>` : ''}<div class="small muted">${fmtD(parseIso(m.date), { day: 'numeric', month: 'short', year: '2-digit' })} · ${esc(m.comp || '')}${m.notes ? ' · ' + esc(m.notes) : ''}</div></span></button>`).join('')}</section></div>`;
}
function vClassement() {
  const p = cfg().ping || { history: [], focus: [] }, h = [...(p.history || [])].sort((a, b) => a.date.localeCompare(b.date));
  const pts = h.map((x) => ({ v: x.points, label: x.date, tip: `${fmtD(parseIso(x.date), { day: 'numeric', month: 'short', year: 'numeric' })}<br><b>${x.points} points</b>` }));
  const diff = h.length > 1 ? h[h.length - 1].points - h[0].points : null;
  return `<div class="grid"><section class="panel"><div class="panel-h"><h2>Mes points</h2>${diff != null ? `<span class="chip ${diff >= 0 ? 'pos' : 'neg'}">${diff >= 0 ? '+' : ''}${diff} pts depuis le début</span>` : ''}</div>
      <div class="big">${h.length ? h[h.length - 1].points : '–'}</div>
      ${pts.length > 1 ? lineChart('pts', pts, { fmt: (v) => num(v, 0), zero: false }) : '<p class="empty">Ajoute tes points à chaque nouvelle phase ou mise à jour mensuelle pour voir ta courbe.</p>'}
      <div class="row" style="margin-top:10px"><input id="pts-date" type="date" value="${iso(new Date())}" style="width:auto"><input id="pts-val" type="number" inputmode="numeric" placeholder="Points" style="width:110px"><button class="btn" data-a="pts-add">Ajouter</button></div>
      ${[...h].reverse().slice(0, 6).map((x, i) => `<div class="item"><span class="grow">${fmtD(parseIso(x.date), { day: 'numeric', month: 'long', year: 'numeric' })}</span><span class="mono">${x.points} pts</span><button class="icon-btn" data-a="pts-del" data-i="${h.length - 1 - i}" aria-label="Supprimer">✕</button></div>`).join('')}</section>
    <section class="panel"><h2 style="margin-bottom:6px">Points à travailler</h2><p class="small muted" style="margin-top:0">À relire avant chaque entraînement.</p>
      ${(p.focus || []).map((f, i) => `<div class="item"><span class="grow">${esc(f)}</span><button class="icon-btn" data-a="focus-del" data-i="${i}" aria-label="Supprimer">✕</button></div>`).join('') || '<p class="empty">Rien pour l’instant.</p>'}
      <div class="row" style="margin-top:10px"><input id="focus-new" class="grow" style="width:auto" placeholder="ex : Topspin revers sur balle coupée"><button class="btn" data-a="focus-add">Ajouter</button></div></section></div>`;
}

/* ---------- Études ---------- */
function vEtudes() {
  const s = sub.etudes;
  return `${hero('BUT GEA 2 · GC2F · TPB', s === 'taches' ? 'Tâches & devoirs' : 'Mes notes', seg2('etudes', s, [['taches', 'Tâches'], ['notes', 'Notes']]))}${s === 'taches' ? vTaches() : vNotes()}`;
}
function vTaches() {
  const today = iso(new Date()), all = tasksList(), open = all.filter((t) => !t.done), done = all.filter((t) => t.done);
  const late = open.filter((t) => t.due && t.due < today).sort((a, b) => a.due.localeCompare(b.due));
  const up = open.filter((t) => t.due && t.due >= today).sort((a, b) => a.due.localeCompare(b.due));
  const nod = open.filter((t) => !t.due).sort((a, b) => (b.priority === 'haute') - (a.priority === 'haute'));
  const sec = (t, l) => (l.length ? `<p class="lbl" style="margin-top:14px">${t} · ${l.length}</p>${l.map(taskRow).join('')}` : '');
  return `<div class="grid">
    <section class="panel"><h2 style="margin-bottom:6px">Prochains devoirs</h2>${examsList(45)}<p class="small muted">Une tâche « Réviser » est créée automatiquement 2 jours avant chaque devoir.</p></section>
    <section class="panel"><h2>À faire</h2>${open.length ? '' : '<p class="empty">Rien en attente.</p>'}${sec('En retard', late)}${sec('À venir', up)}${sec('Sans date', nod)}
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
  return `${hero('Vue d’ensemble', { revue: 'Revue de la semaine', bilan: 'Mon bilan', reglages: 'Réglages' }[s], seg2('plus', s, [['revue', 'Revue'], ['bilan', 'Bilan'], ['reglages', 'Réglages']]))}${{ revue: vRevue, bilan: vBilan, reglages: vReglages }[s]()}`;
}
function vRevue() {
  const monday = addDays(mondayOf(new Date()), reviewOffset * 7), from = iso(monday), to = iso(addDays(monday, 6)), key = from;
  const r = S.reviews[key] || {}, next = addDays(monday, 7);
  const done = weekMinutes(monday);
  const trades = tradesSorted().filter((t) => t.date >= from && t.date <= to && t.source !== 'backtest'), st = tstats(trades);
  const works = workoutsSorted().filter((w) => w.date >= from && w.date <= to);
  const matches = matchesSorted().filter((m) => m.date >= from && m.date <= to), ps = pingStats(matches);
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
      <div class="kpi"><div class="k">Matchs de ping</div><div class="v">${ps.n}</div><div class="d">${ps.w} V · ${ps.n - ps.w} D</div></div>
      <div class="kpi"><div class="k">Tâches terminées</div><div class="v">${tDone}</div><div class="d">${tLate} en retard</div></div></div></section>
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
  return `<p class="small muted">Reçois une notification à l’heure du rappel de chaque tâche, et la veille de chaque devoir à 18h. À activer sur chaque appareil (téléphone et ordinateur).</p>
    ${on ? '<div class="ok-box">Notifications activées sur cet appareil.</div>' : perm === 'denied' ? '<div class="warn-box">Notifications bloquées : autorise-les dans les réglages de l’appareil (iPhone : Réglages → Notifications → Organisation).</div>' : ''}
    <div class="row" style="margin-top:8px">${on ? '' : '<button class="btn primary" data-a="push-enable">Activer sur cet appareil</button>'}${on ? '<button class="btn" data-a="push-test">Envoyer une notification de test</button>' : ''}</div>`;
}
function vReglages() {
  const c = cfg(), info = edtInfo(), theme = lsGet('theme') || 'auto';
  return `<div class="grid">
    <section class="panel" id="edt-settings"><h2>Emploi du temps (UPPlanning)</h2>
      ${info ? `<div class="ok-box">${info.count} cours, jusqu’à la semaine du ${fmtD(parseIso(info.to), { day: 'numeric', month: 'short' })}. ${info.auto ? 'Mise à jour automatique' : 'Import manuel'} : ${fmtD(new Date(info.last), { day: 'numeric', month: 'short' })} à ${hm(info.last)}.</div>` : '<div class="warn-box">Aucun emploi du temps pour l’instant.</div>'}
      <p class="small muted">${sb ? 'Ton emploi du temps se recharge tout seul toutes les 6 heures depuis UPPlanning.' : 'Active la synchronisation pour la mise à jour automatique, ou importe un fichier .ics.'}</p>
      <div class="row" style="margin:10px 0">${sb ? '<button class="btn primary" data-a="edt-refresh">Mettre à jour maintenant</button>' : ''}<button class="btn" data-a="ics-import">Importer un fichier .ics</button></div>
      <label>Masquer les cours contenant (séparés par des virgules)<input data-cfg="edtHide" value="${esc(c.edtHide)}" placeholder="ex : Allemand, Italien, TPA"></label></section>
    <section class="panel"><h2>Notifications</h2>${pushPanel()}</section>
    <section class="panel"><h2>Apparence</h2><div class="seg" style="margin-top:8px">${[['auto', 'Automatique'], ['light', 'Clair'], ['dark', 'Sombre']].map(([v, l]) => `<button class="${theme === v ? 'on' : ''}" data-a="theme-set" data-v="${v}">${l}</button>`).join('')}</div></section>
    <section class="panel"><h2>Règles de trading</h2><p class="small muted">Utilisées pour t’alerter quand tu enregistres un trade réel.</p>
      <div class="f2"><label>Trades max / jour<input type="number" min="1" data-cfg="rules.maxTrades" value="${c.rules.maxTrades}"></label><label>Perte max / jour (R)<input type="number" min="0.5" step="0.5" data-cfg="rules.maxLossR" value="${c.rules.maxLossR}"></label>
      <label>Début de session<input type="time" data-cfg="rules.start" value="${c.rules.start}"></label><label>Fin de session<input type="time" data-cfg="rules.end" value="${c.rules.end}"></label></div>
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

function openBlock(id, day) {
  const b = id ? cfg().blocks.find((x) => x.id === id) : { activityId: 'revis', day: day ?? 0, start: '18:00', end: '19:00', title: '' };
  if (!b) return;
  sheet = { kind: 'block', id };
  openSheet(`<h3>${id ? 'Modifier le créneau' : 'Nouveau créneau perso'}</h3><p class="small muted" style="margin-top:2px">Il se répète chaque semaine. Pour la muscu, mets le nom du programme (Push, Pull…) dans le détail pour démarrer la séance en un clic.</p>
    <div class="stack" style="gap:10px;margin-top:10px"><label>Activité<select id="b-act">${actOptions(b.activityId)}</select></label>
    <label>Jour<select id="b-day">${DAYS.map((d, i) => `<option value="${i}" ${i === b.day ? 'selected' : ''}>${d}</option>`).join('')}</select></label>
    <div class="f2"><label>Début<input type="time" id="b-start" value="${b.start}"></label><label>Fin<input type="time" id="b-end" value="${b.end}"></label></div>
    <label>Détail<input id="b-title" value="${esc(b.title)}" placeholder="ex : Push, entraînement club…"></label></div><p class="err" id="b-err"></p>
    <div class="sheet-actions">${id ? '<button class="btn ghost-danger" data-a="blk-del">Supprimer</button>' : ''}<span class="grow"></span><button class="btn" data-a="close">Annuler</button><button class="btn primary" data-a="blk-save">Enregistrer</button></div>`);
}

/* ---- Trade ---- */
const newTrade = () => ({ date: iso(new Date()), time: hm(Date.now()), asset: cfg().lastAsset || 'MNQ', photos: [], source: 'reel', order: '', trend: '', result: '', rr: '', contracts: '', points: '', answers: {}, emotion: '', note: '' });
function openTrade(id) {
  const t = id ? clone(S.trades[id]) : newTrade(); if (!t) return;
  t.answers = t.answers || {}; t.source = t.source || 'reel'; t.asset = assetOf(t); t.photos = t.photos || [];
  ['rr', 'contracts', 'points'].forEach((k) => { if (t[k] == null) t[k] = ''; });
  sheet = { kind: 'trade', step: 1, id: id || null, t, err: '' }; renderTrade();
}
function readTrade() {
  const t = sheet && sheet.t; if (!t) return;
  ['date', 'time', 'rr', 'contracts', 'points'].forEach((k) => { const el = document.getElementById('tf-' + k); if (el) t[k] = el.value; });
  const n = document.getElementById('tf-note'); if (n) t.note = n.value;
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
  if (t.time && (t.time < R.start || t.time > R.end)) out.push(`${t.time} est en dehors de ta fenêtre de trading (${R.start}–${R.end}).`);
  return out.map((w) => `<div class="warn-box">${w}</div>`).join('');
}
function renderTrade() {
  const t = sheet.t, step = sheet.step;
  const seg = (k, opts, extra = '') => `<div class="seg ${extra}">${opts.map(([v, l]) => `<button type="button" class="${t[k] === v ? 'on' : ''}" data-a="tf-set" data-k="${k}" data-v="${v}">${l}</button>`).join('')}</div>`;
  const steps = `<div class="steps"><span class="${step === 1 ? 'on' : ''}">1 · Le trade</span><span class="${step === 2 ? 'on' : ''}">2 · Ton plan</span><span class="${step === 3 ? 'on' : ''}">3 · Bilan</span></div>`;
  if (step === 1) {
    openSheet(`<div class="sheet-h"><h3>${sheet.id ? 'Modifier le trade' : 'Nouveau trade'}</h3><span class="chip mono">${assetOf(t)} · ${ASSETS[assetOf(t)].name}</span></div>${steps}
      <div class="fl"><span class="lbl">Actif</span>${seg('asset', Object.keys(ASSETS).map((k) => [k, k]))}</div>
      <div class="fl"><span class="lbl">Type</span>${seg('source', [['reel', 'Trade réel'], ['backtest', 'Backtest']])}</div>
      <div class="f2"><label>Date<input id="tf-date" type="date" value="${t.date}"></label><label>Heure d’entrée<input id="tf-time" type="time" value="${t.time}"></label></div>
      <div class="fl"><span class="lbl">Ordre</span>${seg('order', [['Long', '↑ Long (achat)'], ['Short', '↓ Short (vente)']])}</div>
      <div class="fl"><span class="lbl">Tendance</span>${seg('trend', TRENDS)}</div>
      <div class="fl"><span class="lbl">Résultat</span>${seg('result', [['Gain', 'Gain'], ['Perte', 'Perte'], ['BE', 'Break-even']], 'yn')}</div>
      <div class="f3"><label>RR obtenu<input id="tf-rr" type="number" step="0.1" inputmode="decimal" value="${t.rr}" placeholder="ex : 2 ou -1"></label>
        <label>Contrats<input id="tf-contracts" type="number" min="1" inputmode="numeric" value="${t.contracts}" placeholder="1"></label>
        <label>Points<input id="tf-points" type="number" step="0.25" inputmode="decimal" value="${t.points}" placeholder="facultatif"></label></div>
      <p class="small muted" id="tf-pnl">${pnlText(t)}</p>
      <div class="fl"><span class="lbl">Photos du graphique</span>${photoStrip(t.photos, true)}
        ${sb ? `<label class="btn sm" style="margin-top:8px">${sheet.uploading ? 'Envoi en cours…' : '+ Ajouter une photo'}<input type="file" id="tf-photo-input" accept="image/*" multiple hidden></label>` : '<p class="small muted">Les photos nécessitent la synchronisation.</p>'}</div>
      ${tradeWarnings(t)}<p class="err">${esc(sheet.err)}</p>
      <div class="sheet-actions">${sheet.id ? '<button class="btn ghost-danger" data-a="tf-del">Supprimer</button>' : ''}<span class="grow"></span><button class="btn" data-a="close">Annuler</button><button class="btn primary" data-a="tf-next">Suivant : mon plan</button></div>`);
  } else if (step === 2) {
    openSheet(`<div class="sheet-h"><h3>As-tu suivi ton plan ?</h3><span class="chip ${t.result === 'Gain' ? 'pos' : t.result === 'Perte' ? 'neg' : ''}">${fmtR(Number(t.rr))}</span></div>${steps}
      <p class="small muted" style="margin:0">Réponds honnêtement : c’est ce qui rend tes statistiques utiles.</p>
      ${cfg().questions.map((q, i) => `<div class="q"><p>${i + 1}. ${esc(q.text)}</p><div class="seg yn"><button class="${t.answers[q.id] === true ? 'on yes' : ''}" data-a="tf-ans" data-q="${q.id}" data-v="1">Oui</button><button class="${t.answers[q.id] === false ? 'on no' : ''}" data-a="tf-ans" data-q="${q.id}" data-v="0">Non</button></div></div>`).join('')}
      <div class="fl"><span class="lbl">Ton état émotionnel pendant le trade</span><div class="chips">${EMOTIONS.map((e) => `<button class="chip ${t.emotion === e ? 'on' : ''}" data-a="tf-set" data-k="emotion" data-v="${e}">${e}</button>`).join('')}</div></div>
      <label>Note (ce que tu as vu, ce que tu retiens)<textarea id="tf-note">${esc(t.note || '')}</textarea></label><p class="err">${esc(sheet.err)}</p>
      <div class="sheet-actions"><button class="btn" data-a="tf-back">Retour</button><span class="grow"></span><button class="btn primary" data-a="tf-save">Enregistrer le trade</button></div>`);
  } else {
    const all = tradesSorted(), broken = cfg().questions.filter((q) => t.answers[q.id] === false);
    const R = cfg().rules, day = tradesOn(t.date), rDay = sum(day.map((x) => x.rr));
    const lines = broken.map((q) => { const yes = tstats(all.filter((x) => x.answers && x.answers[q.id] === true)), no = tstats(all.filter((x) => x.answers && x.answers[q.id] === false));
      return `<div class="bad-box"><b>${esc(q.text)}</b><br><span class="small">Historique : respectée ${yes.n ? fmtR(yes.exp) : '–'} / trade · non respectée ${fmtR(no.exp)} / trade (${no.n} fois)</span></div>`; }).join('');
    openSheet(`<div class="sheet-h"><h3>Trade enregistré</h3></div>${steps}
      <div class="row" style="gap:18px;margin:6px 0 10px"><div><div class="lbl">Plan suivi</div><div class="score ${t.planScore === 1 ? 'pos-t' : t.planScore >= 0.7 ? '' : 'neg-t'}">${pct(t.planScore)}</div></div><div><div class="lbl">Résultat</div><div class="score ${rCls(t.rr)}">${fmtR(t.rr)}</div></div></div>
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

/* ---- Match de ping ---- */
function openMatch(id) {
  const m = id ? clone(S.matches[id]) : { date: iso(new Date()), opponent: '', oppPoints: '', result: '', score: '', comp: 'Championnat', notes: '' };
  sheet = { kind: 'match', id, m }; renderMatch();
}
function readMatch() { const m = sheet.m; ['date', 'opponent', 'oppPoints', 'notes'].forEach((k) => { const el = document.getElementById('m-' + k); if (el) m[k] = el.value; }); }
function renderMatch() {
  const m = sheet.m, seg = (k, opts, extra = '') => `<div class="seg ${extra}">${opts.map(([v, l]) => `<button type="button" class="${m[k] === v ? 'on' + (k === 'result' ? (v === 'V' ? ' yes' : ' no') : '') : ''}" data-a="m-set" data-k="${k}" data-v="${v}">${l}</button>`).join('')}</div>`;
  openSheet(`<h3>${sheet.id ? 'Modifier le match' : 'Nouveau match'}</h3>
    <div class="f2" style="margin-top:10px"><label>Date<input id="m-date" type="date" value="${m.date}"></label><label>Points adverses<input id="m-oppPoints" type="number" inputmode="numeric" value="${m.oppPoints}" placeholder="ex : 850"></label></div>
    <label style="margin-top:10px">Adversaire<input id="m-opponent" value="${esc(m.opponent)}" placeholder="Nom ou club"></label>
    <div class="fl"><span class="lbl">Résultat</span>${seg('result', [['V', 'Victoire'], ['D', 'Défaite']], 'yn')}</div>
    <div class="fl"><span class="lbl">Score en sets</span>${seg('score', SCORES.map((s) => [s, s]))}</div>
    <div class="fl"><span class="lbl">Type</span>${seg('comp', COMPS.map((c) => [c, c]))}</div>
    <label>Ce que je retiens<textarea id="m-notes" placeholder="Ce qui a marché, ce qui a coincé…">${esc(m.notes || '')}</textarea></label><p class="err">${esc(sheet.err || '')}</p>
    <div class="sheet-actions">${sheet.id ? '<button class="btn ghost-danger" data-a="m-del">Supprimer</button>' : ''}<span class="grow"></span><button class="btn" data-a="close">Annuler</button><button class="btn primary" data-a="m-save">Enregistrer</button></div>`);
}

/* ---- Fin de séance ---- */
function openFinish() {
  const d = draft(), mins = d.startedAt ? Math.max(1, Math.round((Date.now() - d.startedAt) / 60000)) : 60;
  sheet = { kind: 'finish' };
  openSheet(`<h3>Terminer la séance</h3><div class="stack" style="gap:10px;margin-top:10px">
    <label>Durée (minutes)<input id="fin-min" type="number" min="1" inputmode="numeric" value="${d.duration || Math.min(mins, 240)}"></label>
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
function startRest(seconds) { rest = { end: Date.now() + seconds * 1000, beeped: false }; renderRest(); }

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
  sub: (el) => { sub[el.dataset.k] = el.dataset.v; lsSet('sub-' + el.dataset.k, el.dataset.v); render(); },
  signup: () => doAuth(true),
  logout: () => askConfirm('Te déconnecter de cet appareil ?', 'Se déconnecter', async () => { await sb.auth.signOut(); user = null; loaded = false; S = emptyS(); showLogin(); }),
  theme: () => { const cur = lsGet('theme') || 'auto', nxt = cur === 'auto' ? 'dark' : cur === 'dark' ? 'light' : 'auto'; applyTheme(nxt); toast({ auto: 'Thème automatique', dark: 'Thème sombre', light: 'Thème clair' }[nxt]); },
  'theme-set': (el) => { applyTheme(el.dataset.v); render(); },
  'goto-edt': () => { tab = 'plus'; sub.plus = 'reglages'; render(); setTimeout(() => { const e = $('#edt-settings'); if (e) e.scrollIntoView({ behavior: 'smooth' }); }, 30); },
  'goto-seance': () => { tab = 'muscu'; sub.muscu = 'seance'; render(); scrollTo(0, 0); },
  'goto-review': () => { tab = 'plus'; sub.plus = 'revue'; reviewOffset = 0; render(); scrollTo(0, 0); },

  wk: (el) => { const v = Number(el.dataset.v); weekOffset = v === 0 ? 0 : weekOffset + v; render(); },
  'blk-new': (el) => openBlock(null, Number(el.dataset.day)),
  'blk-edit': (el) => openBlock(el.dataset.id),
  'blk-save': () => {
    const data = { activityId: $('#b-act').value, day: Number($('#b-day').value), start: $('#b-start').value, end: $('#b-end').value, title: $('#b-title').value.trim() };
    if (!data.start || !data.end || toMin(data.end) <= toMin(data.start)) { $('#b-err').textContent = 'L’heure de fin doit être après l’heure de début.'; return; }
    const id = sheet.id;
    setCfg((c) => { if (id) Object.assign(c.blocks.find((b) => b.id === id), data); else c.blocks.push({ id: uid(), ...data }); });
    closeSheet();
  },
  'blk-del': () => { const id = sheet.id; setCfg((c) => { c.blocks = c.blocks.filter((b) => b.id !== id); }); closeSheet(); },
  'blk-toggle': (el) => {
    const { id, date } = el.dataset, m = iso(mondayOf(parseIso(date))), ex = blockSession(id, date);
    if (ex) removeSession(m, (s) => s.id === ex.id);
    else { const b = cfg().blocks.find((x) => x.id === id); if (b) addSession({ activityId: b.activityId, date, minutes: blockMin(b), blockId: b.id }); }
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
  'tf-open': (el) => openTrade(el.dataset.id),
  'tf-set': (el) => {
    readTrade(); const t = sheet.t, k = el.dataset.k, v = el.dataset.v;
    t[k] = t[k] === v && k === 'emotion' ? '' : v;
    if (k === 'result') {
      const r = Number(t.rr);
      if (v === 'Perte' && (t.rr === '' || r > 0)) t.rr = t.rr === '' ? -1 : -Math.abs(r);
      if (v === 'BE') t.rr = 0;
      if (v === 'Gain' && t.rr !== '' && r <= 0) t.rr = '';
    }
    renderTrade();
  },
  'tf-next': () => {
    readTrade(); const t = sheet.t;
    const miss = [!t.order && 'l’ordre', !t.trend && 'la tendance', !t.result && 'le résultat', (t.rr === '' && t.result !== 'BE') && 'le RR'].filter(Boolean);
    if (miss.length) { sheet.err = 'Il manque ' + miss.join(', ') + '.'; renderTrade(); return; }
    let r = Number(t.rr) || 0;
    if (t.result === 'Perte') r = -Math.abs(r);
    if (t.result === 'Gain') r = Math.abs(r);
    t.rr = r; sheet.err = ''; sheet.step = 2; renderTrade();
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
      emotion: t.emotion || '', note: (t.note || '').trim(), updatedAt: Date.now() };
    const id = sheet.id || sheet.tradeId || uid();
    put('trades', id, doc);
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
  'rest-add': (el) => { if (rest) { rest.end += Number(el.dataset.v) * 1000; rest.beeped = rest.end <= Date.now(); renderRest(); } },
  'rest-stop': () => { rest = null; renderRest(); },
  'ex-add': () => { const name = $('#new-ex').value.trim(); if (name) setCfg((c) => { c.exercises.push({ id: uid(), name, group: $('#new-ex-g').value.trim() || 'Autres', repMin: 8, repMax: 12, step: 2.5 }); }); },
  'ex-del': (el) => askConfirm(`Supprimer « ${exName(el.dataset.id)} » ? L’historique de ses séances est conservé.`, 'Supprimer', () => setCfg((c) => { c.exercises = c.exercises.filter((e) => e.id !== el.dataset.id); c.templates.forEach((t) => { t.exIds = t.exIds.filter((x) => x !== el.dataset.id); }); })),
  'tpl-add': () => setCfg((c) => { c.templates.push({ id: uid(), name: 'Nouveau programme', exIds: [] }); }),
  'tpl-del': (el) => askConfirm('Supprimer ce programme ?', 'Supprimer', () => setCfg((c) => { c.templates = c.templates.filter((t) => t.id !== el.dataset.id); })),
  'tpl-ex-add': (el) => { const v = $('#tpl-add-' + el.dataset.id).value; setCfg((c) => { c.templates.find((t) => t.id === el.dataset.id).exIds.push(v); }); },
  'tpl-ex-del': (el) => setCfg((c) => { c.templates.find((t) => t.id === el.dataset.id).exIds.splice(+el.dataset.i, 1); }),

  'match-new': () => openMatch(null),
  'match-open': (el) => openMatch(el.dataset.id),
  'm-set': (el) => { readMatch(); sheet.m[el.dataset.k] = el.dataset.v; if (el.dataset.k === 'score') sheet.m.result = Number(el.dataset.v[0]) > Number(el.dataset.v[2]) ? 'V' : 'D'; renderMatch(); },
  'm-save': () => {
    readMatch(); const m = sheet.m;
    if (!m.result) { sheet.err = 'Indique le résultat du match.'; renderMatch(); return; }
    put('matches', sheet.id || uid(), { date: m.date, opponent: m.opponent.trim(), oppPoints: m.oppPoints === '' ? null : Number(m.oppPoints), result: m.result, score: m.score, comp: m.comp, notes: (m.notes || '').trim() });
    closeSheet(); toast(m.result === 'V' ? 'Victoire enregistrée.' : 'Match enregistré.');
  },
  'm-del': () => { const id = sheet.id; askConfirm('Supprimer ce match ?', 'Supprimer', () => del('matches', id)); },
  'pts-add': () => { const v = Number($('#pts-val').value), d = $('#pts-date').value; if (v > 0 && d) setCfg((c) => { c.ping = c.ping || { history: [], focus: [] }; c.ping.history = (c.ping.history || []).filter((x) => x.date !== d).concat({ date: d, points: v }); }); },
  'pts-del': (el) => setCfg((c) => { const h = [...c.ping.history].sort((a, b) => a.date.localeCompare(b.date)); h.splice(+el.dataset.i, 1); c.ping.history = h; }),
  'focus-add': () => { const v = $('#focus-new').value.trim(); if (v) setCfg((c) => { c.ping = c.ping || { history: [], focus: [] }; c.ping.focus = (c.ping.focus || []).concat(v); }); },
  'focus-del': (el) => setCfg((c) => { c.ping.focus.splice(+el.dataset.i, 1); }),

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
  'act-del': (el) => askConfirm(`Supprimer « ${act(el.dataset.id).name} » et ses créneaux ?`, 'Supprimer', () => setCfg((c) => { c.activities = c.activities.filter((a) => a.id !== el.dataset.id); c.blocks = c.blocks.filter((b) => b.activityId !== el.dataset.id); })),
  'ics-import': () => $('#file-ics').click(),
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
  if (nav) { tab = nav.dataset.tab; lsSet('tab', tab); render(); scrollTo(0, 0); return; }
  if (e.target.id === 'sheet-wrap') { closeSheet(); return; }
  const el = e.target.closest('[data-a]');
  if (el && A[el.dataset.a]) { e.preventDefault(); A[el.dataset.a](el, e); }
});
document.addEventListener('submit', (e) => { if (e.target.id === 'login-form') { e.preventDefault(); doAuth(false); } });
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !$('#sheet-wrap').hidden) closeSheet();
  if (e.key !== 'Enter' || e.target.tagName === 'TEXTAREA') return;
  const map = { 'quick-task': 'quick-task', 'man-min': 'man-add', 't-title': 'task-add', 'new-q': 'q-add', 'new-ex': 'ex-add', 'focus-new': 'focus-add', 'pts-val': 'pts-add', 'sub-new': 'sub-add' };
  if (map[e.target.id]) { e.preventDefault(); A[map[e.target.id]](); }
  else if (e.target.id && e.target.id.startsWith('nv-')) { e.preventDefault(); A['note-add']({ dataset: { id: e.target.id.slice(3) } }); }
});
document.addEventListener('input', (e) => {
  const el = e.target;
  if (el.dataset.ex !== undefined && el.dataset.f) { mutDraft((d) => { d.exercises[+el.dataset.ex].sets[+el.dataset.set][el.dataset.f] = el.value; }, false); return; }
  if (el.dataset.dr) { mutDraft((d) => { d[el.dataset.dr] = el.value; }, false); return; }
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
  else if (d.tplname) { const v = el.value.trim(); if (v) setCfg((c) => { const x = c.templates.find((y) => y.id === d.tplname); if (x) x.name = v; }); }
  else if (d.coef) { const v = Math.max(0, Number(el.value) || 0); setCfg((c) => { const s = c.subjects.find((x) => x.id === d.coef); if (s) { s.coefs = s.coefs || {}; s.coefs[d.ue] = v; } }); }
  else if (d.subname) { const v = el.value.trim(); if (v) setCfg((c) => { const s = c.subjects.find((x) => x.id === d.subname); if (s) s.name = v; }); }
  else if (d.uename) { const v = el.value.trim(); if (v) setCfg((c) => { const u = c.ues.find((x) => x.id === d.uename); if (u) u.name = v; }); }
  else if (el.id === 'rest-default') { const v = Number(el.value); setCfg((c) => { c.rest = v; }); }
  else if (el.id === 'f-trend') { fTrend = el.value; render(); }
  else if (el.id === 'f-order') { fOrder = el.value; render(); }
  else if (el.id === 'f-source') { fSource = el.value; render(); }
  else if (el.id === 'f-asset') { fAsset = el.value; render(); }
  else if (el.id === 'tf-photo-input' && el.files.length) { uploadPhotos([...el.files]); }
  else if (el.id === 'prog-ex') { progEx = el.value; render(); }
  else if (el.id === 'file-ics' && el.files[0]) { el.files[0].text().then((t) => { importICS(t); el.value = ''; }); }
  else if (el.id === 'file-json' && el.files[0]) {
    el.files[0].text().then((txt) => {
      try {
        const data = JSON.parse(txt); if (!data.config) throw new Error('format');
        let n = 0;
        COLLS.forEach((c) => Object.entries(data[c] || {}).forEach(([id, v]) => { if (c === 'edt' && edtAuto[id]) return; put(c, id, v); n++; }));
        if (S.config.main && (S.config.main.version || 0) < 3) put('config', 'main', upgradeConfig(S.config.main));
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
  const t = cfg().timer, c = $('#clock');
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
  if (w && d) w.textContent = d.editId ? (d.duration ? fmtH(d.duration) : '–') : d.startedAt ? hms(Date.now() - d.startedAt) : '–';
  if (rest) {
    if (!rest.beeped && Date.now() >= rest.end) { rest.beeped = true; beep(3); }
    renderRest();
  }
}
setInterval(tick, 1000);

applyTheme(lsGet('theme') || 'auto');
initStore();
})();
