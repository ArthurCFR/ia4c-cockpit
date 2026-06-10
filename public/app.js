// ============================================================
// IA4C Cockpit — logique applicative (vanilla JS)
// ============================================================
let etat = null;
let vueActive = 'cockpit';
const filtres = { chantier: '', personne: '' };

const RAG = {
  vert: { label: 'Vert', classe: 'rag-vert' },
  orange: { label: 'Orange', classe: 'rag-orange' },
  rouge: { label: 'Rouge', classe: 'rag-rouge' },
};
const STATUTS = [
  ['afaire', 'À faire'],
  ['encours', 'En cours'],
  ['attente', 'En attente'],
  ['termine', 'Terminé'],
];
const PALETTE = ['#2563eb', '#7c3aed', '#0d9488', '#ea580c', '#db2777', '#65a30d', '#0891b2', '#9333ea'];

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => [...document.querySelectorAll(sel)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------- Helpers ----------
function couleurChantier(id) { return PALETTE[id % PALETTE.length]; }
function couleurPersonne(nom) {
  let h = 0;
  for (const c of String(nom)) h = (h * 31 + c.charCodeAt(0)) % 360;
  return `hsl(${h}, 55%, 45%)`;
}
function initiales(nom) {
  return (nom || '?').trim().split(/\s+/).map((m) => m[0]).slice(0, 3).join('').toUpperCase();
}
function fmtDate(d) {
  if (!d) return '';
  return new Date(d + 'T00:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
}
function fmtDateHeure(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
}
function joursAvant(d) {
  const t = new Date(); t.setHours(0, 0, 0, 0);
  return Math.round((new Date(d + 'T00:00:00') - t) / 86400000);
}
function badgeEcheance(d, faite) {
  if (!d || faite) return '';
  const j = joursAvant(d);
  if (j < 0) return `<span class="badge badge-rouge">J+${-j}</span>`;
  if (j === 0) return `<span class="badge badge-orange">Aujourd'hui</span>`;
  if (j <= 7) return `<span class="badge badge-orange">J−${j}</span>`;
  return `<span class="badge">J−${j}</span>`;
}
function avatar(nom, taille) {
  if (!nom) return '';
  return `<span class="avatar" style="background:${couleurPersonne(nom)}" title="${esc(nom)}">${esc(initiales(nom))}</span>`;
}
function chantierParId(id) { return etat.chantiers.find((c) => c.id === Number(id)); }

// ---------- API ----------
async function api(methode, url, corps) {
  const rep = await fetch(url, {
    method: methode,
    headers: corps ? { 'Content-Type': 'application/json' } : undefined,
    body: corps ? JSON.stringify(corps) : undefined,
  });
  if (!rep.ok) {
    const e = await rep.json().catch(() => ({}));
    throw new Error(e.erreur || `Erreur ${rep.status}`);
  }
  return rep.json();
}

async function charger() {
  try {
    etat = await api('GET', '/api/etat');
    rendre();
  } catch (e) {
    toast('Erreur de chargement : ' + e.message, true);
  }
}

let timerToast = null;
function toast(msg, erreur = false) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.toggle('erreur', erreur);
  t.classList.remove('cachee');
  clearTimeout(timerToast);
  timerToast = setTimeout(() => t.classList.add('cachee'), 2600);
}

// ---------- Rendu global ----------
function rendre() {
  if (!etat) return;
  rendreStats();
  rendreCockpit();
  rendreKanban();
  rendreJalons();
}

function rendreStats() {
  const g = etat.global;
  $('#stats-globales').innerHTML = `
    <div class="stat" title="Statuts RAG déclarés">
      <span class="rag-pastille rag-vert"></span>${g.rag.vert}
      <span class="rag-pastille rag-orange"></span>${g.rag.orange}
      <span class="rag-pastille rag-rouge"></span>${g.rag.rouge}
    </div>
    <div class="stat ${g.taches_en_retard ? 'stat-alerte' : ''}">⏰ ${g.taches_en_retard} tâche${g.taches_en_retard > 1 ? 's' : ''} en retard</div>
    <div class="stat">⏸ ${g.taches_en_attente} en attente</div>
    <div class="stat">📍 ${g.jalons_sous_7j} jalon${g.jalons_sous_7j > 1 ? 's' : ''} sous 7 j</div>`;
}

// ---------- Vue Cockpit ----------
function rendreCockpit() {
  const conteneur = $('#vue-cockpit');
  if (!etat.chantiers.length) {
    conteneur.innerHTML = `<div class="vide">Aucun chantier. Créez le premier avec « + Chantier ».</div>`;
    return;
  }
  conteneur.innerHTML = `<div class="grille-chantiers">${etat.chantiers.map(carteChantier).join('')}</div>`;
  $$('#vue-cockpit .carte-chantier').forEach((el) => {
    el.addEventListener('click', () => modalChantier(Number(el.dataset.id)));
  });
}

function carteChantier(c) {
  const ind = c.indicateurs;
  const pj = ind.prochain_jalon;
  const fraicheur = ind.fraicheur_jours;
  const fraicheurTxt = fraicheur === null
    ? 'Aucun point hebdo'
    : fraicheur === 0 ? 'Point hebdo aujourd\'hui'
    : `Point hebdo il y a ${fraicheur} j`;
  const suggestion = ind.rag_suggere !== c.rag
    ? `<div class="suggestion">💡 RAG suggéré : <strong>${RAG[ind.rag_suggere].label}</strong>
         <span class="rag-pastille ${RAG[ind.rag_suggere].classe}"></span></div>`
    : '';
  return `
  <article class="carte-chantier" data-id="${c.id}">
    <div class="carte-haut">
      <span class="rag-pastille ${RAG[c.rag]?.classe || 'rag-vert'}" title="RAG : ${RAG[c.rag]?.label || c.rag}"></span>
      <h3>${esc(c.nom)}</h3>
      ${avatar(c.pilote)}
    </div>
    <div class="ligne-pilote">Pilote : ${esc(c.pilote) || '—'}</div>
    ${pj ? `
      <div class="jalon-prochain">📍
        <span class="titre-jalon">${esc(pj.titre)}</span>
        ${pj.date_cible ? `<span>${fmtDate(pj.date_cible)}</span>${badgeEcheance(pj.date_cible, pj.fait)}` : '<span class="badge">sans date</span>'}
      </div>` : `<div class="jalon-prochain">📍 <span style="color:var(--texte-2)">Aucun jalon à venir</span></div>`}
    ${ind.total ? `
      <div class="barre"><div class="barre-rempli" style="width:${ind.avancement}%"></div></div>
      <div class="compteurs">${ind.faites}/${ind.total} tâches terminées${ind.en_retard ? ` · <strong style="color:var(--rouge)">${ind.en_retard} en retard</strong>` : ''}${ind.en_attente ? ` · ${ind.en_attente} en attente` : ''}</div>`
      : `<div class="compteurs">Aucune tâche</div>`}
    ${c.commentaire_hebdo ? `<p class="hebdo">${esc(c.commentaire_hebdo)}</p>` : ''}
    <div class="fraicheur ${fraicheur === null || fraicheur > 7 ? 'perimee' : ''}">${fraicheurTxt}</div>
    ${ind.alertes.length ? `<div class="alertes">${ind.alertes.map((a) => `<div class="alerte">⚠ ${esc(a)}</div>`).join('')}</div>` : ''}
    ${suggestion}
  </article>`;
}

// ---------- Vue Kanban ----------
function rendreKanban() {
  const conteneur = $('#vue-kanban');
  const optsChantiers = etat.chantiers
    .map((c) => `<option value="${c.id}" ${String(c.id) === filtres.chantier ? 'selected' : ''}>${esc(c.nom)}</option>`)
    .join('');
  const optsPersonnes = etat.membres
    .map((m) => `<option value="${esc(m)}" ${m === filtres.personne ? 'selected' : ''}>${esc(m)}</option>`)
    .join('');

  const taches = etat.chantiers
    .flatMap((c) => c.taches.map((t) => ({ ...t, chantier: c })))
    .filter((t) => !filtres.chantier || String(t.chantier_id) === filtres.chantier)
    .filter((t) => !filtres.personne || t.owner === filtres.personne);

  conteneur.innerHTML = `
    <div class="filtres">
      <button id="btn-retour-haut" class="btn btn-discret" title="Revenir en haut">↑ Haut</button>
      <span class="lib">Filtres :</span>
      <select id="filtre-chantier">
        <option value="">Tous les chantiers</option>${optsChantiers}
      </select>
      <select id="filtre-personne">
        <option value="">Toute l'équipe</option>${optsPersonnes}
      </select>
      ${filtres.chantier || filtres.personne ? '<button id="btn-reset-filtres" class="btn btn-discret">Réinitialiser</button>' : ''}
    </div>
    <div class="kanban">
      ${STATUTS.map(([code, label]) => {
        const lot = taches.filter((t) => t.statut === code);
        return `
        <div class="colonne" data-statut="${code}">
          <div class="colonne-titre"><span>${label}</span><span class="badge">${lot.length}</span></div>
          ${lot.map(carteTache).join('') || ''}
        </div>`;
      }).join('')}
    </div>`;

  $('#btn-retour-haut').addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
  $('#filtre-chantier').addEventListener('change', (e) => { filtres.chantier = e.target.value; rendreKanban(); });
  $('#filtre-personne').addEventListener('change', (e) => { filtres.personne = e.target.value; rendreKanban(); });
  const reset = $('#btn-reset-filtres');
  if (reset) reset.addEventListener('click', () => { filtres.chantier = ''; filtres.personne = ''; rendreKanban(); });

  // Drag & drop
  $$('#vue-kanban .carte-tache').forEach((el) => {
    el.addEventListener('dragstart', (e) => {
      e.dataTransfer.setData('text/plain', el.dataset.id);
      e.dataTransfer.effectAllowed = 'move';
    });
    el.addEventListener('click', () => {
      const tache = etat.chantiers.flatMap((c) => c.taches).find((t) => t.id === Number(el.dataset.id));
      if (tache) modalTache(tache);
    });
  });
  $$('#vue-kanban .colonne').forEach((col) => {
    col.addEventListener('dragover', (e) => { e.preventDefault(); col.classList.add('survol'); });
    col.addEventListener('dragleave', () => col.classList.remove('survol'));
    col.addEventListener('drop', async (e) => {
      e.preventDefault();
      col.classList.remove('survol');
      const id = e.dataTransfer.getData('text/plain');
      if (!id) return;
      try {
        await api('PATCH', `/api/taches/${id}`, { statut: col.dataset.statut });
        await charger();
      } catch (err) {
        toast(err.message, true);
      }
    });
  });
}

function carteTache(t) {
  const enRetard = t.date_cible && t.statut !== 'termine' && joursAvant(t.date_cible) < 0;
  const cl = t.checklist || [];
  const clFaits = cl.filter((i) => i.fait).length;
  return `
  <div class="carte-tache ${t.statut === 'termine' ? 'terminee' : ''}" draggable="true" data-id="${t.id}">
    <span class="tag-chantier" style="background:${couleurChantier(t.chantier_id)}">${esc(t.chantier?.nom || '')}</span>
    <div class="titre-tache">${esc(t.titre)}</div>
    <div class="tache-meta">
      ${t.owner ? avatar(t.owner) : ''}
      ${t.priorite === 'haute' ? '<span class="prio-haute">▲ haute</span>' : ''}
      ${t.date_cible ? `<span class="${enRetard ? 'prio-haute' : ''}">📅 ${fmtDate(t.date_cible)}</span>` : ''}
      ${cl.length ? `<span>☑ ${clFaits}/${cl.length}</span>` : ''}
    </div>
  </div>`;
}

// ---------- Vue Jalons ----------
function rendreJalons() {
  const conteneur = $('#vue-jalons');
  const jalons = etat.chantiers
    .flatMap((c) => c.jalons.map((j) => ({ ...j, chantier: c })))
    .sort((a, b) => (a.date_cible || '9999').localeCompare(b.date_cible || '9999'));

  if (!jalons.length) {
    conteneur.innerHTML = '<div class="vide">Aucun jalon. Ajoutez-en un avec « + Jalon ».</div>';
    return;
  }

  const groupes = new Map();
  for (const j of jalons) {
    const cle = j.date_cible
      ? new Date(j.date_cible + 'T00:00:00').toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })
      : 'Sans date';
    if (!groupes.has(cle)) groupes.set(cle, []);
    groupes.get(cle).push(j);
  }

  conteneur.innerHTML = [...groupes.entries()].map(([mois, lot]) => `
    <div class="groupe-mois">
      <h3>${esc(mois.charAt(0).toUpperCase() + mois.slice(1))}</h3>
      ${lot.map((j) => {
        const depasse = !j.fait && j.date_cible && joursAvant(j.date_cible) < 0;
        return `
        <div class="ligne-jalon ${j.fait ? 'fait' : ''} ${depasse ? 'depasse' : ''}">
          <input type="checkbox" data-id="${j.id}" ${j.fait ? 'checked' : ''} title="Marquer comme ${j.fait ? 'à faire' : 'fait'}">
          <span class="date-jalon">${j.date_cible ? fmtDate(j.date_cible) : '—'}</span>
          <span class="titre-jalon">${esc(j.titre)}</span>
          ${badgeEcheance(j.date_cible, j.fait)}
          <span class="tag-chantier" style="background:${couleurChantier(j.chantier_id)}">${esc(j.chantier.nom)}</span>
          ${avatar(j.chantier.pilote)}
        </div>`;
      }).join('')}
    </div>`).join('');

  $$('#vue-jalons input[type="checkbox"]').forEach((cb) => {
    cb.addEventListener('change', async () => {
      try {
        await api('PATCH', `/api/jalons/${cb.dataset.id}`, { fait: cb.checked });
        await charger();
        toast(cb.checked ? 'Jalon marqué comme fait 🎉' : 'Jalon rouvert');
      } catch (e) {
        toast(e.message, true);
      }
    });
  });
}

// ---------- Modals ----------
function ouvrirModal(html) {
  $('#modal-boite').innerHTML = html;
  $('#modal-fond').classList.remove('cachee');
}
function fermerModal() {
  $('#modal-fond').classList.add('cachee');
  $('#modal-boite').innerHTML = '';
}

function selecteurRag(actuel) {
  return `<div class="choix-rag" id="choix-rag" data-valeur="${actuel}">
    ${Object.entries(RAG).map(([code, r]) => `
      <button type="button" data-rag="${code}" class="${actuel === code ? 'actif-' + code : ''}">
        <span class="rag-pastille ${r.classe}"></span>${r.label}
      </button>`).join('')}
  </div>`;
}
function activerSelecteurRag() {
  const boite = $('#choix-rag');
  if (!boite) return;
  boite.querySelectorAll('button').forEach((b) => {
    b.addEventListener('click', () => {
      boite.dataset.valeur = b.dataset.rag;
      boite.querySelectorAll('button').forEach((x) => (x.className = ''));
      b.className = 'actif-' + b.dataset.rag;
    });
  });
}

// --- Modal chantier (détail + édition) ---
async function modalChantier(id) {
  const c = chantierParId(id);
  if (!c) return;
  const ind = c.indicateurs;

  ouvrirModal(`
    <h2><span class="rag-pastille ${RAG[c.rag]?.classe}"></span> ${esc(c.nom)}</h2>

    <div class="rangee">
      <div class="champ"><label>Nom du chantier</label><input type="text" id="ch-nom" value="${esc(c.nom)}"></div>
      <div class="champ"><label>Pilote</label><input type="text" id="ch-pilote" value="${esc(c.pilote)}" list="liste-membres"></div>
    </div>
    <div class="champ"><label>Description</label><textarea id="ch-desc">${esc(c.description)}</textarea></div>

    <div class="section-modal">
      <h4>Point hebdo</h4>
      <div class="champ"><label>Statut RAG</label>${selecteurRag(c.rag)}</div>
      ${ind.rag_suggere !== c.rag ? `<div class="suggestion" style="margin-bottom:12px">💡 D'après les indicateurs (${esc(ind.alertes.join(' · ') || 'rien à signaler')}), le RAG suggéré est <strong>${RAG[ind.rag_suggere].label}</strong>.</div>` : ''}
      <div class="champ"><label>Commentaire de la semaine</label><textarea id="ch-hebdo">${esc(c.commentaire_hebdo)}</textarea></div>
    </div>

    <div class="section-modal">
      <h4>Jalons</h4>
      <div id="liste-jalons">
        ${c.jalons.map((j) => `
          <div class="item-jalon ${j.fait ? 'fait' : ''}">
            <input type="checkbox" data-id="${j.id}" ${j.fait ? 'checked' : ''}>
            <span class="lib-jalon">${esc(j.titre)}</span>
            <span class="date-mini">${j.date_cible ? fmtDate(j.date_cible) : 'sans date'}</span>
            ${badgeEcheance(j.date_cible, j.fait)}
            <button class="btn-x" data-suppr-jalon="${j.id}" title="Supprimer">✕</button>
          </div>`).join('') || '<div class="vide" style="padding:10px">Aucun jalon</div>'}
      </div>
      <button class="btn-ajout-mini" id="btn-ajout-jalon">+ Ajouter un jalon</button>
    </div>

    <div class="section-modal">
      <h4>Historique des points hebdo</h4>
      <div id="historique">Chargement…</div>
    </div>

    <div class="modal-actions">
      <button class="btn btn-danger" id="btn-archiver">Archiver le chantier</button>
      <div class="droite">
        <button class="btn btn-discret" id="btn-fermer">Fermer</button>
        <button class="btn btn-primaire" id="btn-enregistrer">Enregistrer</button>
      </div>
    </div>
  `);

  activerSelecteurRag();

  $('#btn-fermer').addEventListener('click', fermerModal);
  $('#btn-enregistrer').addEventListener('click', async () => {
    try {
      await api('PATCH', `/api/chantiers/${id}`, {
        nom: $('#ch-nom').value.trim(),
        pilote: $('#ch-pilote').value.trim(),
        description: $('#ch-desc').value.trim(),
        rag: $('#choix-rag').dataset.valeur,
        commentaire_hebdo: $('#ch-hebdo').value.trim(),
      });
      fermerModal();
      await charger();
      toast('Chantier enregistré ✅');
    } catch (e) {
      toast(e.message, true);
    }
  });
  $('#btn-archiver').addEventListener('click', async () => {
    if (!confirm(`Archiver le chantier « ${c.nom} » ? Il disparaîtra du cockpit (les données sont conservées).`)) return;
    try {
      await api('DELETE', `/api/chantiers/${id}`);
      fermerModal();
      await charger();
      toast('Chantier archivé');
    } catch (e) {
      toast(e.message, true);
    }
  });
  $('#btn-ajout-jalon').addEventListener('click', () => modalJalon(id));

  $$('#liste-jalons input[type="checkbox"]').forEach((cb) => {
    cb.addEventListener('change', async () => {
      await api('PATCH', `/api/jalons/${cb.dataset.id}`, { fait: cb.checked });
      await charger();
      modalChantier(id);
    });
  });
  $$('#liste-jalons [data-suppr-jalon]').forEach((b) => {
    b.addEventListener('click', async () => {
      if (!confirm('Supprimer ce jalon ?')) return;
      await api('DELETE', `/api/jalons/${b.dataset.supprJalon}`);
      await charger();
      modalChantier(id);
    });
  });

  // Historique chargé en différé
  try {
    const hist = await api('GET', `/api/chantiers/${id}/historique`);
    $('#historique').innerHTML = hist.length
      ? hist.map((h) => `
        <div class="historique-item">
          <div class="date-h"><span class="rag-pastille ${RAG[h.rag]?.classe || ''}"></span>${fmtDateHeure(h.created_at)}</div>
          ${esc(h.commentaire || '')}
        </div>`).join('')
      : '<div class="vide" style="padding:10px">Aucun point hebdo enregistré</div>';
  } catch {
    $('#historique').textContent = 'Historique indisponible.';
  }
}

// --- Modal jalon ---
function modalJalon(chantierIdParDefaut) {
  const opts = etat.chantiers
    .map((c) => `<option value="${c.id}" ${c.id === chantierIdParDefaut ? 'selected' : ''}>${esc(c.nom)}</option>`)
    .join('');
  ouvrirModal(`
    <h2>📍 Nouveau jalon</h2>
    <div class="champ"><label>Chantier</label><select id="j-chantier">${opts}</select></div>
    <div class="champ"><label>Intitulé</label><input type="text" id="j-titre" placeholder="Ex. : COPIL TF, livraison v1…"></div>
    <div class="champ"><label>Date cible</label><input type="date" id="j-date"></div>
    <div class="modal-actions">
      <div class="droite">
        <button class="btn btn-discret" id="btn-fermer">Annuler</button>
        <button class="btn btn-primaire" id="btn-creer">Créer le jalon</button>
      </div>
    </div>
  `);
  $('#btn-fermer').addEventListener('click', fermerModal);
  $('#j-titre').focus();
  $('#btn-creer').addEventListener('click', async () => {
    const titre = $('#j-titre').value.trim();
    if (!titre) { toast('L\'intitulé est requis', true); return; }
    try {
      await api('POST', '/api/jalons', {
        chantier_id: Number($('#j-chantier').value),
        titre,
        date_cible: $('#j-date').value || null,
      });
      fermerModal();
      await charger();
      toast('Jalon créé ✅');
    } catch (e) {
      toast(e.message, true);
    }
  });
}

// --- Modal tâche (création / édition) ---
function modalTache(tache, defauts = {}) {
  const t = tache || {
    chantier_id: defauts.chantier_id || etat.chantiers[0]?.id,
    titre: '', description: '', statut: defauts.statut || 'afaire',
    owner: '', priorite: 'normale', date_cible: null, checklist: [],
  };
  const checklist = (t.checklist || []).map((i) => ({ ...i }));
  const opts = etat.chantiers
    .map((c) => `<option value="${c.id}" ${c.id === t.chantier_id ? 'selected' : ''}>${esc(c.nom)}</option>`)
    .join('');

  ouvrirModal(`
    <h2>${tache ? '✏️ Modifier la tâche' : '➕ Nouvelle tâche'}</h2>
    <div class="champ"><label>Titre</label><input type="text" id="t-titre" value="${esc(t.titre)}"></div>
    <div class="rangee">
      <div class="champ"><label>Chantier</label><select id="t-chantier">${opts}</select></div>
      <div class="champ"><label>Statut</label>
        <select id="t-statut">${STATUTS.map(([c, l]) => `<option value="${c}" ${t.statut === c ? 'selected' : ''}>${l}</option>`).join('')}</select>
      </div>
    </div>
    <div class="rangee">
      <div class="champ"><label>Responsable</label><input type="text" id="t-owner" value="${esc(t.owner)}" list="liste-membres"></div>
      <div class="champ"><label>Priorité</label>
        <select id="t-prio">
          <option value="haute" ${t.priorite === 'haute' ? 'selected' : ''}>Haute</option>
          <option value="normale" ${t.priorite === 'normale' ? 'selected' : ''}>Normale</option>
          <option value="basse" ${t.priorite === 'basse' ? 'selected' : ''}>Basse</option>
        </select>
      </div>
      <div class="champ"><label>Date cible</label><input type="date" id="t-date" value="${t.date_cible || ''}"></div>
    </div>
    <div class="champ"><label>Description</label><textarea id="t-desc">${esc(t.description)}</textarea></div>

    <div class="section-modal">
      <h4>Checklist</h4>
      <div id="cl-liste"></div>
      <button class="btn-ajout-mini" id="btn-ajout-check">+ Ajouter un élément</button>
    </div>

    <div class="modal-actions">
      ${tache ? '<button class="btn btn-danger" id="btn-suppr-tache">Supprimer</button>' : '<span></span>'}
      <div class="droite">
        <button class="btn btn-discret" id="btn-fermer">Annuler</button>
        <button class="btn btn-primaire" id="btn-enregistrer">${tache ? 'Enregistrer' : 'Créer la tâche'}</button>
      </div>
    </div>
  `);

  function rendreChecklist() {
    const boite = $('#cl-liste');
    boite.innerHTML = checklist.map((item, i) => `
      <div class="item-check">
        <input type="checkbox" data-i="${i}" ${item.fait ? 'checked' : ''}>
        <input type="text" data-i="${i}" value="${esc(item.label)}" placeholder="Élément de checklist…">
        <button class="btn-x" data-i="${i}" title="Retirer">✕</button>
      </div>`).join('') || '';
    boite.querySelectorAll('input[type="checkbox"]').forEach((cb) => {
      cb.addEventListener('change', () => { checklist[Number(cb.dataset.i)].fait = cb.checked; });
    });
    boite.querySelectorAll('input[type="text"]').forEach((inp) => {
      inp.addEventListener('input', () => { checklist[Number(inp.dataset.i)].label = inp.value; });
    });
    boite.querySelectorAll('.btn-x').forEach((b) => {
      b.addEventListener('click', () => { checklist.splice(Number(b.dataset.i), 1); rendreChecklist(); });
    });
  }
  rendreChecklist();
  $('#btn-ajout-check').addEventListener('click', () => {
    checklist.push({ label: '', fait: false });
    rendreChecklist();
    const derniers = $$('#cl-liste input[type="text"]');
    derniers[derniers.length - 1]?.focus();
  });

  $('#btn-fermer').addEventListener('click', fermerModal);
  if (!tache) $('#t-titre').focus();

  $('#btn-enregistrer').addEventListener('click', async () => {
    const corps = {
      chantier_id: Number($('#t-chantier').value),
      titre: $('#t-titre').value.trim(),
      description: $('#t-desc').value.trim(),
      statut: $('#t-statut').value,
      owner: $('#t-owner').value.trim(),
      priorite: $('#t-prio').value,
      date_cible: $('#t-date').value || null,
      checklist: checklist.filter((i) => i.label.trim()),
    };
    if (!corps.titre) { toast('Le titre est requis', true); return; }
    try {
      if (tache) await api('PATCH', `/api/taches/${tache.id}`, corps);
      else await api('POST', '/api/taches', corps);
      fermerModal();
      await charger();
      toast(tache ? 'Tâche enregistrée ✅' : 'Tâche créée ✅');
    } catch (e) {
      toast(e.message, true);
    }
  });

  const suppr = $('#btn-suppr-tache');
  if (suppr) {
    suppr.addEventListener('click', async () => {
      if (!confirm('Supprimer cette tâche ?')) return;
      try {
        await api('DELETE', `/api/taches/${tache.id}`);
        fermerModal();
        await charger();
        toast('Tâche supprimée');
      } catch (e) {
        toast(e.message, true);
      }
    });
  }
}

// --- Modal nouveau chantier ---
function modalNouveauChantier() {
  ouvrirModal(`
    <h2>🏗️ Nouveau chantier</h2>
    <div class="champ"><label>Nom</label><input type="text" id="nc-nom" placeholder="Ex. : Veille IA, Data Platform…"></div>
    <div class="champ"><label>Pilote</label><input type="text" id="nc-pilote" list="liste-membres"></div>
    <div class="champ"><label>Description</label><textarea id="nc-desc"></textarea></div>
    <div class="modal-actions">
      <div class="droite">
        <button class="btn btn-discret" id="btn-fermer">Annuler</button>
        <button class="btn btn-primaire" id="btn-creer">Créer le chantier</button>
      </div>
    </div>
  `);
  $('#btn-fermer').addEventListener('click', fermerModal);
  $('#nc-nom').focus();
  $('#btn-creer').addEventListener('click', async () => {
    const nom = $('#nc-nom').value.trim();
    if (!nom) { toast('Le nom est requis', true); return; }
    try {
      await api('POST', '/api/chantiers', {
        nom,
        pilote: $('#nc-pilote').value.trim(),
        description: $('#nc-desc').value.trim(),
      });
      fermerModal();
      await charger();
      toast('Chantier créé ✅');
    } catch (e) {
      toast(e.message, true);
    }
  });
}

// ---------- Navigation & initialisation ----------
function changerVue(vue) {
  vueActive = vue;
  $$('.tab').forEach((b) => b.classList.toggle('actif', b.dataset.vue === vue));
  $$('.vue').forEach((v) => v.classList.toggle('cachee', v.id !== 'vue-' + vue));
}

function majDatalistMembres() {
  let dl = $('#liste-membres');
  if (!dl) {
    dl = document.createElement('datalist');
    dl.id = 'liste-membres';
    document.body.appendChild(dl);
  }
  dl.innerHTML = (etat?.membres || []).map((m) => `<option value="${esc(m)}">`).join('');
}

document.addEventListener('DOMContentLoaded', () => {
  $$('.tab').forEach((b) => b.addEventListener('click', () => changerVue(b.dataset.vue)));
  $('#btn-nouveau-chantier').addEventListener('click', modalNouveauChantier);
  $('#btn-nouvelle-tache').addEventListener('click', () => {
    if (!etat?.chantiers.length) { toast('Créez d\'abord un chantier', true); return; }
    modalTache(null, { chantier_id: Number(filtres.chantier) || etat.chantiers[0].id });
  });
  $('#btn-nouveau-jalon').addEventListener('click', () => {
    if (!etat?.chantiers.length) { toast('Créez d\'abord un chantier', true); return; }
    modalJalon(Number(filtres.chantier) || etat.chantiers[0].id);
  });
  $('#modal-fond').addEventListener('click', (e) => {
    if (e.target.id === 'modal-fond') fermerModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') fermerModal();
  });

  charger().then(majDatalistMembres);

  // Rafraîchissement léger toutes les 60 s (hors édition en cours)
  setInterval(() => {
    if ($('#modal-fond').classList.contains('cachee')) charger().then(majDatalistMembres);
  }, 60000);
});
