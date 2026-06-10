// ============================================================
// IA4C Cockpit — serveur Express + sql.js (SQLite WASM)
// Outil de pilotage des chantiers de la taskforce IA4C
// ============================================================
const express = require('express');
const initSqlJs = require('sql.js');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3000;
const STORAGE_DIR = process.env.STORAGE_DIR || path.join(__dirname, '.storage');
const DB_PATH = path.join(STORAGE_DIR, 'ia4c.db');
fs.mkdirSync(STORAGE_DIR, { recursive: true });

let db;
const saveDb = () => fs.writeFileSync(DB_PATH, Buffer.from(db.export()));

const now = () => new Date().toISOString();
const today = () => now().slice(0, 10);
const dansJours = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
const ilYaJours = (n) => new Date(Date.now() - n * 86400000).toISOString();

// ---------- Helpers SQL ----------
function all(sql, params = []) {
  const stmt = db.prepare(sql);
  stmt.bind(params);
  const rows = [];
  while (stmt.step()) rows.push(stmt.getAsObject());
  stmt.free();
  return rows;
}
function one(sql, params = []) {
  return all(sql, params)[0] || null;
}
// Attention : db.export() (dans saveDb) ferme/rouvre la connexion sql.js,
// ce qui remet last_insert_rowid() à 0 — il faut capturer l'id AVANT la sauvegarde.
function write(sql, params = []) {
  db.run(sql, params);
  const id = one('SELECT last_insert_rowid() AS id').id;
  saveDb();
  return id;
}

// ---------- Schéma ----------
function creerTables() {
  db.run(`CREATE TABLE IF NOT EXISTS chantiers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nom TEXT NOT NULL,
    pilote TEXT NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '',
    rag TEXT NOT NULL DEFAULT 'vert',
    commentaire_hebdo TEXT NOT NULL DEFAULT '',
    commentaire_maj TEXT,
    ordre INTEGER NOT NULL DEFAULT 0,
    archive INTEGER NOT NULL DEFAULT 0,
    created_at TEXT,
    updated_at TEXT
  )`);
  db.run(`CREATE TABLE IF NOT EXISTS jalons (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    chantier_id INTEGER NOT NULL,
    titre TEXT NOT NULL,
    date_cible TEXT,
    fait INTEGER NOT NULL DEFAULT 0,
    created_at TEXT
  )`);
  db.run(`CREATE TABLE IF NOT EXISTS taches (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    chantier_id INTEGER NOT NULL,
    titre TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    statut TEXT NOT NULL DEFAULT 'afaire',
    owner TEXT NOT NULL DEFAULT '',
    priorite TEXT NOT NULL DEFAULT 'normale',
    date_cible TEXT,
    checklist TEXT NOT NULL DEFAULT '[]',
    ordre INTEGER NOT NULL DEFAULT 0,
    created_at TEXT,
    updated_at TEXT,
    done_at TEXT
  )`);
  db.run(`CREATE TABLE IF NOT EXISTS updates_hebdo (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    chantier_id INTEGER NOT NULL,
    commentaire TEXT,
    rag TEXT,
    created_at TEXT
  )`);
  saveDb();
}

// ---------- Données initiales (taskforce IA4C, juin 2026) ----------
function seed() {
  if (one('SELECT COUNT(*) AS n FROM chantiers').n > 0) return;

  const chantiers = [
    {
      nom: 'Socle Self-AI Claude',
      pilote: 'Arthur Causse',
      description: 'Déploiement de Claude Teams comme plateforme centrale : gouvernance run/build, formation, skills partagées IA4C, veille, DPA, Knowledge Management, Claude Code.',
      rag: 'vert',
      commentaire: 'Backlog skills à jour, montée en charge régulière des membres sur Claude Teams. Prochaine vague de formation en préparation.',
      maj: ilYaJours(2),
      jalons: [
        { titre: 'DPA signé', date: dansJours(-26), fait: 1 },
        { titre: 'Formation Claude vague 2', date: dansJours(8) },
        { titre: 'Audit des skills déployées', date: dansJours(20) },
      ],
      taches: [
        { titre: 'Mettre à jour le backlog skills', statut: 'encours', owner: 'Arthur Causse', date: dansJours(3) },
        { titre: 'Préparer la permanence Build My Skill', statut: 'afaire', owner: 'Arthur Causse', date: dansJours(9),
          checklist: [{ label: 'Créneau réservé', fait: true }, { label: 'Annonce sur le canal Claude', fait: false }, { label: 'Support de démo', fait: false }] },
        { titre: 'Documenter les bonnes pratiques Claude Code', statut: 'afaire', owner: 'Arthur Causse', date: dansJours(15) },
        { titre: 'Publier la charte graphique Claude', statut: 'termine', owner: 'Arthur Causse' },
      ],
    },
    {
      nom: 'Catalogue autres outils IA',
      pilote: 'Vincent Moreau Eymery',
      description: 'Inventaire et activation des autres outils du cabinet (n8n, Copilot Studio, Lovable…) : gouvernance, formation, Agentathon pour identifier les cas d\'usage agentiques.',
      rag: 'orange',
      commentaire: 'Cadrage Agentathon en cours, inventaire des outils à finaliser. Gouvernance Copilot Studio en attente d\'arbitrage.',
      maj: ilYaJours(12),
      jalons: [
        { titre: 'Inventaire outils v1', date: dansJours(10) },
        { titre: 'Agentathon', date: dansJours(22) },
      ],
      taches: [
        { titre: 'Cadrer le format de l\'Agentathon', statut: 'encours', owner: 'Vincent Moreau Eymery', date: dansJours(5) },
        { titre: 'Recenser les usages n8n existants', statut: 'afaire', owner: 'Vincent Moreau Eymery', date: dansJours(8) },
        { titre: 'Définir la gouvernance Copilot Studio', statut: 'attente', owner: 'Vincent Moreau Eymery' },
      ],
    },
    {
      nom: 'Accompagnement Offre',
      pilote: 'Jean de Gruben',
      description: 'Développement de l\'offre IA du cabinet : animation de l\'émergence, construction des skills propale, relance des porteurs d\'offre, CR de finition côté offres.',
      rag: 'vert',
      commentaire: 'Atelier émergence animé la semaine dernière, bon engagement des porteurs. Skills propale en construction.',
      maj: ilYaJours(5),
      jalons: [
        { titre: 'Skills propale v1 livrées', date: dansJours(15) },
      ],
      taches: [
        { titre: 'Relancer les porteurs d\'offre', statut: 'encours', owner: 'Jean de Gruben', date: dansJours(-2) },
        { titre: 'Rédiger les CR de finition côté offres', statut: 'afaire', owner: 'Jean de Gruben', date: dansJours(12) },
        { titre: 'Animer l\'atelier émergence', statut: 'termine', owner: 'Jean de Gruben' },
      ],
    },
    {
      nom: 'Animation, Communication & Valorisation',
      pilote: 'Jad Slim',
      description: 'Point hebdo (backlog HokusAI), COPIL TF, passage review, canaux Claude, événements (formations, ateliers), affichage cabinet HokusAI, communication LinkedIn.',
      rag: 'vert',
      commentaire: 'Point hebdo tenu, backlog HokusAI à jour. Préparation du COPIL TF lancée.',
      maj: ilYaJours(1),
      jalons: [
        { titre: 'Post LinkedIn mensuel', date: dansJours(5) },
        { titre: 'COPIL TF', date: dansJours(14) },
      ],
      taches: [
        { titre: 'Préparer le point hebdo (backlog HokusAI)', statut: 'encours', owner: 'Jad Slim', date: dansJours(2) },
        { titre: 'Mettre à jour l\'affichage cabinet HokusAI', statut: 'afaire', owner: 'Jad Slim', date: dansJours(7) },
        { titre: 'Organiser le passage review', statut: 'attente', owner: 'Jad Slim' },
      ],
    },
    {
      nom: 'Pilotage TF',
      pilote: 'Paul de Miribel',
      description: 'Budget S2, feuille de route, synchronisation offre/TF/CODIR, COPIL TF.',
      rag: 'vert',
      commentaire: 'Budget S2 validé, CODIR informé. Feuille de route S2 en consolidation.',
      maj: ilYaJours(3),
      jalons: [
        { titre: 'Synchro offre / TF / CODIR', date: dansJours(9) },
        { titre: 'Feuille de route S2 validée', date: dansJours(30) },
      ],
      taches: [
        { titre: 'Consolider le budget S2', statut: 'termine', owner: 'Paul de Miribel' },
        { titre: 'Préparer le COPIL TF', statut: 'encours', owner: 'Paul de Miribel', date: dansJours(12) },
      ],
    },
  ];

  chantiers.forEach((c, i) => {
    const cid = write(
      `INSERT INTO chantiers (nom, pilote, description, rag, commentaire_hebdo, commentaire_maj, ordre, created_at, updated_at)
       VALUES (?,?,?,?,?,?,?,?,?)`,
      [c.nom, c.pilote, c.description, c.rag, c.commentaire, c.maj, i, now(), now()]
    );
    write('INSERT INTO updates_hebdo (chantier_id, commentaire, rag, created_at) VALUES (?,?,?,?)',
      [cid, c.commentaire, c.rag, c.maj]);
    (c.jalons || []).forEach((j) => {
      write('INSERT INTO jalons (chantier_id, titre, date_cible, fait, created_at) VALUES (?,?,?,?,?)',
        [cid, j.titre, j.date || null, j.fait || 0, now()]);
    });
    (c.taches || []).forEach((t, k) => {
      write(
        `INSERT INTO taches (chantier_id, titre, statut, owner, priorite, date_cible, checklist, ordre, created_at, updated_at, done_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
        [cid, t.titre, t.statut, t.owner || '', t.priorite || 'normale', t.date || null,
         JSON.stringify(t.checklist || []), k, now(), now(), t.statut === 'termine' ? now() : null]
      );
    });
  });
}

// ---------- Indicateurs calculés ----------
function indicateurs(chantier, taches, jalons) {
  const t = today();
  const actives = taches.filter((x) => x.statut !== 'termine');
  const enRetard = actives.filter((x) => x.date_cible && x.date_cible < t);
  const enAttente = actives.filter((x) => x.statut === 'attente');
  const aVenir = jalons.filter((j) => !j.fait);
  const prochain = aVenir[0] || null; // jalons déjà triés par date, NULL en dernier
  const jalonsDepasses = aVenir.filter((j) => j.date_cible && j.date_cible < t);
  const faites = taches.filter((x) => x.statut === 'termine').length;
  const avancement = taches.length ? Math.round((100 * faites) / taches.length) : null;
  const fraicheur = chantier.commentaire_maj
    ? Math.floor((Date.now() - Date.parse(chantier.commentaire_maj)) / 86400000)
    : null;

  const alertes = [];
  if (jalonsDepasses.length) alertes.push(`${jalonsDepasses.length} jalon${jalonsDepasses.length > 1 ? 's' : ''} dépassé${jalonsDepasses.length > 1 ? 's' : ''}`);
  if (enRetard.length) alertes.push(`${enRetard.length} tâche${enRetard.length > 1 ? 's' : ''} en retard`);
  if (fraicheur === null) alertes.push('Aucun point hebdo enregistré');
  else if (fraicheur > 7) alertes.push(`Point hebdo daté de ${fraicheur} j`);

  let suggere = 'vert';
  if (alertes.length) suggere = 'orange';
  const retardMax = jalonsDepasses.reduce((m, j) => Math.max(m, Math.floor((Date.parse(t) - Date.parse(j.date_cible)) / 86400000)), 0);
  if (jalonsDepasses.length >= 2 || enRetard.length >= 3 || retardMax > 7) suggere = 'rouge';

  return {
    avancement,
    faites,
    total: taches.length,
    en_retard: enRetard.length,
    en_attente: enAttente.length,
    jalons_depasses: jalonsDepasses.length,
    prochain_jalon: prochain,
    fraicheur_jours: fraicheur,
    rag_suggere: suggere,
    alertes,
  };
}

function etatComplet() {
  const chantiers = all('SELECT * FROM chantiers WHERE archive = 0 ORDER BY ordre, id').map((c) => {
    const taches = all('SELECT * FROM taches WHERE chantier_id = ? ORDER BY ordre, id', [c.id])
      .map((t) => ({ ...t, checklist: JSON.parse(t.checklist || '[]') }));
    const jalons = all(
      'SELECT * FROM jalons WHERE chantier_id = ? ORDER BY fait, (date_cible IS NULL), date_cible',
      [c.id]
    );
    return { ...c, taches, jalons, indicateurs: indicateurs(c, taches, jalons) };
  });

  const t = today();
  const dans7j = dansJours(7);
  const global = {
    rag: { vert: 0, orange: 0, rouge: 0 },
    taches_en_retard: 0,
    taches_en_attente: 0,
    jalons_sous_7j: 0,
  };
  for (const c of chantiers) {
    if (global.rag[c.rag] !== undefined) global.rag[c.rag]++;
    global.taches_en_retard += c.indicateurs.en_retard;
    global.taches_en_attente += c.indicateurs.en_attente;
    global.jalons_sous_7j += c.jalons.filter((j) => !j.fait && j.date_cible && j.date_cible >= t && j.date_cible <= dans7j).length;
  }
  const membres = [...new Set([
    ...chantiers.map((c) => c.pilote),
    ...chantiers.flatMap((c) => c.taches.map((x) => x.owner)),
  ])].filter(Boolean).sort();

  return { date: t, chantiers, membres, global };
}

// ---------- Application ----------
const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.get('/api/health', (req, res) => res.json({ ok: true, app: 'ia4c-cockpit', version: '1.0.0' }));

app.get('/api/etat', (req, res) => res.json(etatComplet()));

// --- Chantiers ---
app.post('/api/chantiers', (req, res) => {
  const { nom, pilote = '', description = '' } = req.body;
  if (!nom || !nom.trim()) return res.status(400).json({ erreur: 'Le nom du chantier est requis' });
  const ordre = (one('SELECT MAX(ordre) AS m FROM chantiers').m ?? -1) + 1;
  const id = write(
    'INSERT INTO chantiers (nom, pilote, description, ordre, created_at, updated_at) VALUES (?,?,?,?,?,?)',
    [nom.trim(), pilote, description, ordre, now(), now()]
  );
  res.status(201).json(one('SELECT * FROM chantiers WHERE id = ?', [id]));
});

app.patch('/api/chantiers/:id', (req, res) => {
  const c = one('SELECT * FROM chantiers WHERE id = ?', [req.params.id]);
  if (!c) return res.status(404).json({ erreur: 'Chantier introuvable' });
  const champs = ['nom', 'pilote', 'description', 'rag', 'commentaire_hebdo', 'ordre', 'archive'];
  const sets = [];
  const vals = [];
  for (const ch of champs) {
    if (ch in req.body) { sets.push(`${ch} = ?`); vals.push(req.body[ch]); }
  }
  if (!sets.length) return res.json(c);
  const pointHebdo =
    ('commentaire_hebdo' in req.body && req.body.commentaire_hebdo !== c.commentaire_hebdo) ||
    ('rag' in req.body && req.body.rag !== c.rag);
  if (pointHebdo) { sets.push('commentaire_maj = ?'); vals.push(now()); }
  sets.push('updated_at = ?');
  vals.push(now(), req.params.id);
  write(`UPDATE chantiers SET ${sets.join(', ')} WHERE id = ?`, vals);
  const maj = one('SELECT * FROM chantiers WHERE id = ?', [req.params.id]);
  if (pointHebdo) {
    write('INSERT INTO updates_hebdo (chantier_id, commentaire, rag, created_at) VALUES (?,?,?,?)',
      [req.params.id, maj.commentaire_hebdo, maj.rag, now()]);
  }
  res.json(maj);
});

app.delete('/api/chantiers/:id', (req, res) => {
  write('UPDATE chantiers SET archive = 1, updated_at = ? WHERE id = ?', [now(), req.params.id]);
  res.json({ ok: true });
});

app.get('/api/chantiers/:id/historique', (req, res) => {
  res.json(all('SELECT * FROM updates_hebdo WHERE chantier_id = ? ORDER BY created_at DESC LIMIT 30', [req.params.id]));
});

// --- Jalons ---
app.post('/api/jalons', (req, res) => {
  const { chantier_id, titre, date_cible = null } = req.body;
  if (!chantier_id || !titre || !titre.trim()) return res.status(400).json({ erreur: 'chantier_id et titre sont requis' });
  const id = write('INSERT INTO jalons (chantier_id, titre, date_cible, created_at) VALUES (?,?,?,?)',
    [chantier_id, titre.trim(), date_cible || null, now()]);
  res.status(201).json(one('SELECT * FROM jalons WHERE id = ?', [id]));
});

app.patch('/api/jalons/:id', (req, res) => {
  const j = one('SELECT * FROM jalons WHERE id = ?', [req.params.id]);
  if (!j) return res.status(404).json({ erreur: 'Jalon introuvable' });
  const sets = [];
  const vals = [];
  for (const ch of ['titre', 'date_cible', 'fait']) {
    if (ch in req.body) { sets.push(`${ch} = ?`); vals.push(ch === 'fait' ? (req.body[ch] ? 1 : 0) : req.body[ch]); }
  }
  if (!sets.length) return res.json(j);
  vals.push(req.params.id);
  write(`UPDATE jalons SET ${sets.join(', ')} WHERE id = ?`, vals);
  res.json(one('SELECT * FROM jalons WHERE id = ?', [req.params.id]));
});

app.delete('/api/jalons/:id', (req, res) => {
  write('DELETE FROM jalons WHERE id = ?', [req.params.id]);
  res.json({ ok: true });
});

// --- Tâches ---
app.post('/api/taches', (req, res) => {
  const { chantier_id, titre } = req.body;
  if (!chantier_id || !titre || !titre.trim()) return res.status(400).json({ erreur: 'chantier_id et titre sont requis' });
  const t = req.body;
  const ordre = (one('SELECT MAX(ordre) AS m FROM taches WHERE chantier_id = ?', [chantier_id]).m ?? -1) + 1;
  const id = write(
    `INSERT INTO taches (chantier_id, titre, description, statut, owner, priorite, date_cible, checklist, ordre, created_at, updated_at, done_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
    [chantier_id, titre.trim(), t.description || '', t.statut || 'afaire', t.owner || '',
     t.priorite || 'normale', t.date_cible || null, JSON.stringify(t.checklist || []), ordre,
     now(), now(), (t.statut || 'afaire') === 'termine' ? now() : null]
  );
  res.status(201).json(one('SELECT * FROM taches WHERE id = ?', [id]));
});

app.patch('/api/taches/:id', (req, res) => {
  const t = one('SELECT * FROM taches WHERE id = ?', [req.params.id]);
  if (!t) return res.status(404).json({ erreur: 'Tâche introuvable' });
  const champs = ['chantier_id', 'titre', 'description', 'statut', 'owner', 'priorite', 'date_cible', 'ordre'];
  const sets = [];
  const vals = [];
  for (const ch of champs) {
    if (ch in req.body) { sets.push(`${ch} = ?`); vals.push(req.body[ch]); }
  }
  if ('checklist' in req.body) { sets.push('checklist = ?'); vals.push(JSON.stringify(req.body.checklist || [])); }
  if ('statut' in req.body && req.body.statut !== t.statut) {
    sets.push('done_at = ?');
    vals.push(req.body.statut === 'termine' ? now() : null);
  }
  if (!sets.length) return res.json({ ...t, checklist: JSON.parse(t.checklist || '[]') });
  sets.push('updated_at = ?');
  vals.push(now(), req.params.id);
  write(`UPDATE taches SET ${sets.join(', ')} WHERE id = ?`, vals);
  const maj = one('SELECT * FROM taches WHERE id = ?', [req.params.id]);
  res.json({ ...maj, checklist: JSON.parse(maj.checklist || '[]') });
});

app.delete('/api/taches/:id', (req, res) => {
  write('DELETE FROM taches WHERE id = ?', [req.params.id]);
  res.json({ ok: true });
});

// --- Digest JSON : pensé pour les routines (update quotidien, notifications) ---
app.get('/api/digest', (req, res) => {
  const etat = etatComplet();
  const t = etat.date;
  const dans7j = dansJours(7);
  const tachesEnRetard = [];
  const tachesEnAttente = [];
  const jalonsAVenir = [];
  for (const c of etat.chantiers) {
    for (const x of c.taches) {
      if (x.statut === 'termine') continue;
      const base = { id: x.id, titre: x.titre, chantier: c.nom, owner: x.owner, date_cible: x.date_cible, statut: x.statut };
      if (x.date_cible && x.date_cible < t) tachesEnRetard.push(base);
      if (x.statut === 'attente') tachesEnAttente.push(base);
    }
    for (const j of c.jalons) {
      if (!j.fait && j.date_cible && j.date_cible <= dans7j) {
        jalonsAVenir.push({ id: j.id, titre: j.titre, chantier: c.nom, pilote: c.pilote, date_cible: j.date_cible, depasse: j.date_cible < t });
      }
    }
  }
  res.json({
    genere_le: now(),
    synthese: {
      chantiers: etat.chantiers.length,
      rag: etat.global.rag,
      taches_en_retard: etat.global.taches_en_retard,
      taches_en_attente: etat.global.taches_en_attente,
      jalons_sous_7j: etat.global.jalons_sous_7j,
    },
    chantiers: etat.chantiers.map((c) => ({
      id: c.id,
      nom: c.nom,
      pilote: c.pilote,
      rag: c.rag,
      rag_suggere: c.indicateurs.rag_suggere,
      avancement: c.indicateurs.avancement,
      prochain_jalon: c.indicateurs.prochain_jalon,
      fraicheur_point_hebdo_jours: c.indicateurs.fraicheur_jours,
      alertes: c.indicateurs.alertes,
    })),
    taches_en_retard: tachesEnRetard,
    taches_en_attente: tachesEnAttente,
    jalons_sous_7j: jalonsAVenir,
  });
});

// ---------- Démarrage ----------
async function start() {
  const SQL = await initSqlJs();
  db = fs.existsSync(DB_PATH)
    ? new SQL.Database(fs.readFileSync(DB_PATH))
    : new SQL.Database();
  creerTables();
  seed();
  app.listen(PORT, () => console.log(`IA4C Cockpit démarré sur http://localhost:${PORT} (stockage : ${DB_PATH})`));
}

start().catch((e) => {
  console.error('Échec du démarrage :', e);
  process.exit(1);
});
