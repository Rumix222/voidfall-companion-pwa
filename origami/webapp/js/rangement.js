/*
 * Écran "Rangement de jeux" : pour chaque jeu, la liste des pièces origami à
 * plier, le plan de chaque étage (vue de dessus) et une petite vue 3D du
 * rangement (SVG, projection orthogonale, rotation à la souris / au doigt).
 *
 * Données : js/rangements-data.js (window.OrigamiRangements).
 */
(function (global) {
  'use strict';

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const PALETTE = ['#c98a3d', '#4f7cac', '#6a9f58', '#a8577e', '#7a6bb0', '#c4643c', '#3f8f8f', '#8c7a4f'];
  const NOMS_ORIGAMI = { modamasu: 'ModaMasu', pochette: 'Pochette V' };

  const state = {
    jeuId: null,
    yaw: -35,       // degrés, rotation autour de la verticale
    pitch: 55,      // degrés, inclinaison (90 = vue de dessus)
    eclatement: 0,  // mm ajoutés entre deux étages dans la vue 3D
    etagesMasques: new Set(),
    survol: null,   // id de l'élément survolé
  };

  let racine = null;

  function el(tag, attrs, enfants) {
    const n = document.createElement(tag);
    if (attrs) Object.entries(attrs).forEach(([k, v]) => {
      if (k === 'text') n.textContent = v;
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v);
    });
    (enfants || []).forEach((c) => c && n.appendChild(c));
    return n;
  }
  function sv(tag, attrs) {
    const n = document.createElementNS(SVG_NS, tag);
    Object.entries(attrs || {}).forEach(([k, v]) => n.setAttribute(k, v));
    return n;
  }
  const fmt = (v) => String(Math.round(v * 10) / 10).replace('.', ',');
  const fmtDims = (d) => `${fmt(d.l)} x ${fmt(d.w)} x ${fmt(d.h)} mm`;

  function jeuCourant() {
    return global.OrigamiRangements.find((j) => j.id === state.jeuId);
  }
  function couleurDe(jeu, elt) {
    return elt.couleur || PALETTE[jeu.elements.indexOf(elt) % PALETTE.length];
  }

  // --- Calculs ---------------------------------------------------------------

  function etagesDe(jeu) {
    const map = new Map();
    jeu.elements.forEach((e) => {
      if (!map.has(e.etage)) map.set(e.etage, []);
      map.get(e.etage).push(e);
    });
    return Array.from(map.entries()).sort((a, b) => a[0] - b[0]).map(([num, elts]) => {
      const zMin = Math.min(...elts.map((e) => e.pos.z));
      const zMax = Math.max(...elts.map((e) => e.pos.z + e.dims.h));
      const surface = elts.reduce((s, e) => s + e.dims.l * e.dims.w, 0);
      return { num, elts, zMin, zMax, surface };
    });
  }

  function verifier(jeu) {
    const b = jeu.boite;
    const alertes = [];
    jeu.elements.forEach((e) => {
      const p = e.pos, d = e.dims;
      if (p.x < 0 || p.y < 0 || p.z < 0 || p.x + d.l > b.longueur + 0.01 || p.y + d.w > b.largeur + 0.01 || p.z + d.h > b.hauteur + 0.01) {
        alertes.push(`« ${e.nom} » dépasse de la boîte.`);
      }
    });
    for (let i = 0; i < jeu.elements.length; i++) {
      for (let k = i + 1; k < jeu.elements.length; k++) {
        const a = jeu.elements[i], c = jeu.elements[k];
        const chevauche = (a1, la, c1, lc) => a1 < c1 + lc - 0.01 && c1 < a1 + la - 0.01;
        if (chevauche(a.pos.x, a.dims.l, c.pos.x, c.dims.l) && chevauche(a.pos.y, a.dims.w, c.pos.y, c.dims.w) && chevauche(a.pos.z, a.dims.h, c.pos.z, c.dims.h)) {
          alertes.push(`« ${a.nom} » et « ${c.nom} » se chevauchent.`);
        }
      }
    }
    return alertes;
  }

  // Regroupe les éléments origami identiques (même gabarit, mêmes dimensions).
  function listeOrigami(jeu) {
    const groupes = new Map();
    jeu.elements.filter((e) => e.origami).forEach((e) => {
      const cle = `${e.origami}|${e.dims.l}|${e.dims.w}|${e.dims.h}|${!!e.couvercle}|${e.contenu}`;
      if (!groupes.has(cle)) groupes.set(cle, { modele: e, quantite: 0 });
      groupes.get(cle).quantite++;
    });
    return Array.from(groupes.values());
  }

  function papierModamasu(d) {
    try { return global.OrigamiGeometry.modamasu(d.l, d.w, d.h).paper.size.width; } catch (e) { return null; }
  }

  // --- Rendu : sélection du jeu -------------------------------------------------

  function rendreListeJeux() {
    const nav = el('div', { class: 'rg-jeux' });
    global.OrigamiRangements.forEach((j) => {
      const b = el('button', {
        type: 'button',
        class: 'rg-jeu-btn' + (j.id === state.jeuId ? ' active' : ''),
        text: j.nom + (j.aVenir ? ' (à venir)' : ''),
        onclick: () => { if (!j.aVenir) { state.jeuId = j.id; state.etagesMasques.clear(); rendre(); } },
      });
      if (j.aVenir) b.disabled = true;
      nav.appendChild(b);
    });
    return nav;
  }

  // --- Rendu : liste des pièces origami ----------------------------------------

  function rendreListeOrigami(jeu) {
    const bloc = el('div', { class: 'preview-block' }, [el('h2', { text: 'Pièces origami à plier' })]);
    const groupes = listeOrigami(jeu);
    if (!groupes.length) {
      bloc.appendChild(el('p', { class: 'hint', text: 'Aucune pièce origami pour l\'instant.' }));
      return bloc;
    }
    const table = el('table', { class: 'rg-table' });
    table.appendChild(el('tr', null, ['Qté', 'Pièce', 'Gabarit', 'Dimensions finies', 'Papier', ''].map((t) => el('th', { text: t }))));
    let total = 0;
    groupes.forEach(({ modele: e, quantite }) => {
      const cote = e.origami === 'modamasu' ? papierModamasu(e.dims) : null;
      let papier = cote ? `${fmt(cote)} mm de côté` : '—';
      let gabarit = NOMS_ORIGAMI[e.origami] || e.origami;
      if (e.origami === 'modamasu' && e.couvercle) {
        gabarit += ' + couvercle';
        const coteCouv = papierModamasu({ l: e.dims.l + 4, w: e.dims.w + 4, h: e.dims.h - 1.5 });
        if (coteCouv) papier += ` (couvercle ${fmt(coteCouv)} mm)`;
      }
      total += quantite * (e.origami === 'modamasu' && e.couvercle ? 2 : 1);
      const btn = e.origami === 'modamasu'
        ? el('button', { type: 'button', class: 'rg-mini-btn', text: 'Ouvrir le gabarit', onclick: () => global.OrigamiApp.ouvrirModamasu(e.dims.l, e.dims.w, e.dims.h, !!e.couvercle) })
        : null;
      // Souris : survol. Doigt : un appui sur la ligne allume/éteint la mise en évidence.
      const souris = () => matchMedia('(hover: hover)').matches;
      const tr = el('tr', {
        class: state.survol === e.contenu ? 'rg-actif' : '',
        onmouseenter: () => { if (!souris()) return; state.survol = e.contenu; rendreVues(); },
        onmouseleave: () => { if (!souris()) return; state.survol = null; rendreVues(); },
        onclick: (ev) => {
          if (souris() || ev.target.closest('button')) return;
          state.survol = state.survol === e.contenu ? null : e.contenu;
          table.querySelectorAll('tr').forEach((r) => r.classList.remove('rg-actif'));
          if (state.survol) tr.classList.add('rg-actif');
          rendreVues();
        },
      }, [
        el('td', { 'data-label': 'Quantité', text: `${quantite} x` }),
        el('td', null, [el('span', { class: 'rg-pastille', style: `background:${couleurDe(jeu, e)}` }), document.createTextNode(e.contenu)]),
        el('td', { 'data-label': 'Gabarit', text: gabarit }),
        el('td', { 'data-label': 'Dimensions', text: fmtDims(e.dims) }),
        el('td', { 'data-label': 'Papier', text: papier }),
        el('td', null, [btn]),
      ]);
      table.appendChild(tr);
    });
    bloc.appendChild(table);
    const avecCouvercle = groupes.some(({ modele }) => modele.origami === 'modamasu' && modele.couvercle);
    bloc.appendChild(el('p', { class: 'hint', text: `${total} feuille(s) à plier au total.` + (avecCouvercle ? ' Le couvercle ModaMasu utilise les écarts par défaut (+4 mm sur les côtés, -1,5 mm en hauteur).' : '') }));
    return bloc;
  }

  // --- Rendu : plan par étage (vue de dessus) ----------------------------------

  function rendrePlanEtage(jeu, etage) {
    const b = jeu.boite;
    const pad = 6;
    const svg = sv('svg', { viewBox: `${-pad} ${-pad} ${b.longueur + 2 * pad} ${b.largeur + 2 * pad}`, class: 'rg-plan' });
    svg.appendChild(sv('rect', { x: 0, y: 0, width: b.longueur, height: b.largeur, fill: '#f4efe2', stroke: '#555', 'stroke-width': 1.5 }));
    // Quadrillage 1 cm
    for (let x = 10; x < b.longueur; x += 10) svg.appendChild(sv('line', { x1: x, y1: 0, x2: x, y2: b.largeur, stroke: x % 50 ? '#e6dfcc' : '#d8cfb6', 'stroke-width': 0.4 }));
    for (let y = 10; y < b.largeur; y += 10) svg.appendChild(sv('line', { x1: 0, y1: y, x2: b.longueur, y2: y, stroke: y % 50 ? '#e6dfcc' : '#d8cfb6', 'stroke-width': 0.4 }));
    // Éléments des étages inférieurs, en fantôme
    jeu.elements.filter((e) => e.etage < etage.num).forEach((e) => {
      svg.appendChild(sv('rect', { x: e.pos.x, y: e.pos.y, width: e.dims.l, height: e.dims.w, fill: 'none', stroke: '#b9ae93', 'stroke-dasharray': '3 2', 'stroke-width': 0.8 }));
    });
    etage.elts.forEach((e) => {
      const g = sv('g', {});
      const actif = state.survol === e.contenu;
      g.appendChild(sv('rect', { x: e.pos.x, y: e.pos.y, width: e.dims.l, height: e.dims.w, fill: couleurDe(jeu, e), 'fill-opacity': actif ? 1 : 0.8, stroke: actif ? '#111' : '#3a3220', 'stroke-width': actif ? 2 : 0.8 }));
      // Texte pivoté dans les éléments plus hauts que larges : on peut écrire plus gros
      // (lisible sur téléphone, où le plan fait ~350 px de large).
      const vertical = e.dims.w > e.dims.l * 1.2;
      const long = vertical ? e.dims.w : e.dims.l, court = vertical ? e.dims.l : e.dims.w;
      const taille = Math.max(6, Math.min(14, court / 3.6, long / 6.5));
      const cx = e.pos.x + e.dims.l / 2, cy = e.pos.y + e.dims.w / 2;
      const rot = vertical ? `rotate(-90 ${cx} ${cy})` : '';
      const t = sv('text', { x: cx, y: cy - taille * 0.2, 'font-size': taille, 'text-anchor': 'middle', fill: '#fff', 'font-weight': 600, transform: rot });
      t.textContent = e.nom;
      g.appendChild(t);
      const t2 = sv('text', { x: cx, y: cy + taille * 0.95, 'font-size': taille * 0.75, 'text-anchor': 'middle', fill: '#fff', transform: rot });
      t2.textContent = `${fmt(e.dims.l)}x${fmt(e.dims.w)}x${fmt(e.dims.h)}`;
      g.appendChild(t2);
      const titre = sv('title', {});
      titre.textContent = `${e.nom} — ${e.contenu} — ${fmtDims(e.dims)} — position x ${fmt(e.pos.x)}, y ${fmt(e.pos.y)}, z ${fmt(e.pos.z)}`;
      g.appendChild(titre);
      svg.appendChild(g);
    });
    // Cotes de la boîte
    const cote = (x, y, txt, rot) => {
      const t = sv('text', { x, y, 'font-size': 7, fill: '#666', 'text-anchor': 'middle', transform: rot ? `rotate(-90 ${x} ${y})` : '' });
      t.textContent = txt;
      svg.appendChild(t);
    };
    cote(b.longueur / 2, b.largeur + 5.5, `${fmt(b.longueur)} mm`);
    cote(-1.5, b.largeur / 2, `${fmt(b.largeur)} mm`, true);
    return svg;
  }

  function rendrePlans(jeu) {
    const bloc = el('div', { class: 'preview-block' }, [el('h2', { text: 'Emplacement par étage (vue de dessus)' })]);
    const b = jeu.boite;
    etagesDe(jeu).forEach((etage) => {
      const pct = Math.round((etage.surface / (b.longueur * b.largeur)) * 100);
      bloc.appendChild(el('h3', { class: 'rg-etage-titre', text: `Étage ${etage.num} — hauteur ${fmt(etage.zMin)} à ${fmt(etage.zMax)} mm — ${pct} % de la surface occupée` }));
      bloc.appendChild(el('div', { class: 'rg-plan-wrap' }, [rendrePlanEtage(jeu, etage)]));
    });
    return bloc;
  }

  // --- Rendu : vue 3D ------------------------------------------------------------

  // Projection orthogonale : rotation "yaw" autour de z, puis inclinaison "pitch".
  function projecteur(jeu) {
    const b = jeu.boite;
    const ty = (state.yaw * Math.PI) / 180, tp = (state.pitch * Math.PI) / 180;
    const cy = Math.cos(ty), sy = Math.sin(ty), cp = Math.cos(tp), sp = Math.sin(tp);
    const hTot = b.hauteur + state.eclatement * Math.max(0, etagesDe(jeu).length - 1);
    return {
      point(x, y, z) {
        const px = x - b.longueur / 2, py = y - b.largeur / 2, pz = z - hTot / 2;
        const x1 = px * cy - py * sy, y1 = px * sy + py * cy;
        return { sx: x1, sy: -(y1 * sp + pz * cp), prof: y1 * cp - pz * sp };
      },
      // < 0 : la face est tournée vers l'observateur
      visible(nx, ny, nz) {
        const n1y = nx * sy + ny * cy;
        return n1y * cp - nz * sp < 0;
      },
      rayon: Math.sqrt(b.longueur ** 2 + b.largeur ** 2 + hTot ** 2) / 2,
    };
  }

  function teinte(hex, f) {
    const n = parseInt(hex.slice(1), 16);
    const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(Math.min(255, v * f)));
    return `rgb(${c.join(',')})`;
  }

  const FACES = [
    { n: [0, 0, 1], c: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], lum: 1.12 },
    { n: [0, 0, -1], c: [[0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]], lum: 0.5 },
    { n: [1, 0, 0], c: [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]], lum: 0.85 },
    { n: [-1, 0, 0], c: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], lum: 0.72 },
    { n: [0, 1, 0], c: [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]], lum: 0.78 },
    { n: [0, -1, 0], c: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], lum: 0.92 },
  ];

  function dessinerPave(g, proj, p0, d, couleur, opts) {
    FACES.forEach((f) => {
      if (!proj.visible(...f.n)) return;
      const pts = f.c.map(([a, b2, c]) => {
        const q = proj.point(p0.x + a * d.l, p0.y + b2 * d.w, p0.z + c * d.h);
        return `${q.sx.toFixed(1)},${q.sy.toFixed(1)}`;
      }).join(' ');
      g.appendChild(sv('polygon', Object.assign({ points: pts, fill: teinte(couleur, f.lum), stroke: '#2a2418', 'stroke-width': 0.7, 'stroke-linejoin': 'round' }, opts || {})));
    });
  }

  function aretesBoite(g, proj, b, hTot, devant) {
    // Arêtes de la boîte du jeu : celles de derrière avant les éléments,
    // celles de devant par-dessus (pointillées).
    const coins = [];
    [0, b.longueur].forEach((x) => [0, b.largeur].forEach((y) => [0, hTot].forEach((z) => coins.push({ x, y, z }))));
    const centre = proj.point(b.longueur / 2, b.largeur / 2, hTot / 2).prof;
    for (let i = 0; i < coins.length; i++) {
      for (let k = i + 1; k < coins.length; k++) {
        const a = coins[i], c = coins[k];
        const diff = (a.x !== c.x) + (a.y !== c.y) + (a.z !== c.z);
        if (diff !== 1) continue;
        const pa = proj.point(a.x, a.y, a.z), pc = proj.point(c.x, c.y, c.z);
        const estDevant = (pa.prof + pc.prof) / 2 < centre;
        if (estDevant !== devant) continue;
        g.appendChild(sv('line', { x1: pa.sx, y1: pa.sy, x2: pc.sx, y2: pc.sy, stroke: '#6b6050', 'stroke-width': 1, 'stroke-dasharray': devant ? '4 3' : '', opacity: devant ? 0.7 : 1 }));
      }
    }
  }

  function rendre3D(jeu, svg) {
    svg.innerHTML = '';
    const b = jeu.boite;
    const proj = projecteur(jeu);
    const r = proj.rayon * 1.08;
    svg.setAttribute('viewBox', `${-r} ${-r * 0.82} ${2 * r} ${r * 1.64}`);
    const etages = etagesDe(jeu);
    const decalage = (num) => state.eclatement * etages.findIndex((e) => e.num === num);
    const hTot = b.hauteur + state.eclatement * Math.max(0, etages.length - 1);

    const g = sv('g', {});
    // Fond de la boîte
    const fond = [[0, 0], [b.longueur, 0], [b.longueur, b.largeur], [0, b.largeur]].map(([x, y]) => {
      const q = proj.point(x, y, 0);
      return `${q.sx.toFixed(1)},${q.sy.toFixed(1)}`;
    }).join(' ');
    g.appendChild(sv('polygon', { points: fond, fill: '#e9e1cc', stroke: '#6b6050', 'stroke-width': 1 }));
    aretesBoite(g, proj, b, hTot, false);

    // Tri par profondeur du centre (peintre) : les plus lointains d'abord.
    const visibles = jeu.elements.filter((e) => !state.etagesMasques.has(e.etage)).map((e) => {
      const p0 = Object.assign({}, e.pos, { z: e.pos.z + decalage(e.etage) });
      const c = proj.point(p0.x + e.dims.l / 2, p0.y + e.dims.w / 2, p0.z + e.dims.h / 2);
      return { e, p0, prof: c.prof };
    }).sort((a, c) => c.prof - a.prof);
    visibles.forEach(({ e, p0 }) => {
      const sousGroupe = sv('g', {});
      const actif = state.survol === e.contenu;
      dessinerPave(sousGroupe, proj, p0, e.dims, couleurDe(jeu, e), actif ? { stroke: '#000', 'stroke-width': 1.8 } : null);
      const titre = sv('title', {});
      titre.textContent = `${e.nom} — ${e.contenu} — ${fmtDims(e.dims)}`;
      sousGroupe.appendChild(titre);
      g.appendChild(sousGroupe);
    });
    aretesBoite(g, proj, b, hTot, true);
    svg.appendChild(g);
  }

  function rendreBloc3D(jeu) {
    const svg = sv('svg', { class: 'rg-3d' });
    const bloc = el('div', { class: 'preview-block' }, [
      el('h2', { text: 'Vue 3D du rangement' }),
      el('p', { class: 'hint' }, [
        el('span', { class: 'rg-3d-aide-souris', text: 'Faites glisser pour tourner la vue.' }),
        el('span', { class: 'rg-3d-aide-tactile', text: "Glissez horizontalement pour tourner ; Dessus / Face / 3/4 pour l'inclinaison." }),
      ]),
    ]);
    const wrap = el('div', { class: 'rg-3d-wrap' });
    wrap.appendChild(svg);
    bloc.appendChild(wrap);

    // Rotation à la souris / au doigt
    let drag = null;
    svg.addEventListener('pointerdown', (ev) => { drag = { x: ev.clientX, y: ev.clientY, yaw: state.yaw, pitch: state.pitch }; svg.setPointerCapture(ev.pointerId); });
    svg.addEventListener('pointermove', (ev) => {
      if (!drag) return;
      state.yaw = drag.yaw - (ev.clientX - drag.x) * 0.5;
      state.pitch = Math.max(5, Math.min(90, drag.pitch + (ev.clientY - drag.y) * 0.4));
      rendre3D(jeu, svg);
    });
    const fin = () => { drag = null; };
    svg.addEventListener('pointerup', fin);
    svg.addEventListener('pointercancel', fin);

    // Commandes
    const etages = etagesDe(jeu);
    const cmd = el('div', { class: 'rg-3d-cmd' });
    const curseur = el('input', { type: 'range', min: 0, max: 60, step: 1, value: state.eclatement });
    curseur.addEventListener('input', () => { state.eclatement = parseFloat(curseur.value); rendre3D(jeu, svg); });
    cmd.appendChild(el('label', { class: 'rg-inline', text: 'Écarter les étages ' }, [curseur]));
    etages.forEach((et) => {
      const cb = el('input', { type: 'checkbox' });
      cb.checked = !state.etagesMasques.has(et.num);
      cb.addEventListener('change', () => { cb.checked ? state.etagesMasques.delete(et.num) : state.etagesMasques.add(et.num); rendre3D(jeu, svg); });
      cmd.appendChild(el('label', { class: 'rg-inline' }, [cb, document.createTextNode(` Étage ${et.num}`)]));
    });
    [['Dessus', -0, 90], ['Face', 0, 12], ['3/4', -35, 55]].forEach(([nom, yaw, pitch]) => {
      cmd.appendChild(el('button', { type: 'button', class: 'rg-mini-btn', text: nom, onclick: () => { state.yaw = yaw; state.pitch = pitch; rendre3D(jeu, svg); } }));
    });
    bloc.appendChild(cmd);

    rendre3D(jeu, svg);
    bloc.__svg3d = svg;
    return bloc;
  }

  // --- Assemblage ----------------------------------------------------------------

  let zoneVues = null;
  let bloc3D = null;

  // Re-rendu léger (survol) : plans + 3D, sans reconstruire la liste.
  function rendreVues() {
    const jeu = jeuCourant();
    if (!jeu || !zoneVues) return;
    const plans = rendrePlans(jeu);
    zoneVues.replaceChildren(plans);
    if (bloc3D) rendre3D(jeu, bloc3D.__svg3d);
  }

  function rendre() {
    if (!racine) return;
    racine.innerHTML = '';
    const panneau = el('section', { class: 'panel-form rg-panneau' }, [
      el('h2', { class: 'rg-titre', text: 'Boîtes de jeux' }),
      rendreListeJeux(),
    ]);
    const jeu = jeuCourant();
    const apercu = el('section', { class: 'panel-preview' });
    if (jeu) {
      const b = jeu.boite;
      panneau.appendChild(el('p', { class: 'dim-info', text: `Boîte : ${fmt(b.longueur)} x ${fmt(b.largeur)} x ${fmt(b.hauteur)} mm (longueur x largeur x hauteur).` }));
      const etages = etagesDe(jeu);
      const occupe = etages.length ? Math.max(...etages.map((e) => e.zMax)) : 0;
      panneau.appendChild(el('p', { class: 'dim-info', text: `${jeu.elements.length} élément(s) placé(s) sur ${etages.length} étage(s). Hauteur restante au-dessus : ${fmt(b.hauteur - occupe)} mm.` }));
      (jeu.notes || []).forEach((n) => panneau.appendChild(el('p', { class: 'hint', text: n })));
      verifier(jeu).forEach((a) => panneau.appendChild(el('p', { class: 'warning', text: a })));

      apercu.appendChild(rendreListeOrigami(jeu));
      bloc3D = rendreBloc3D(jeu);
      apercu.appendChild(bloc3D);
      zoneVues = el('div', { class: 'rg-vues' });
      apercu.appendChild(zoneVues);
      rendreVues();
    } else {
      panneau.appendChild(el('p', { class: 'hint', text: 'Choisissez un jeu.' }));
    }
    racine.appendChild(panneau);
    racine.appendChild(apercu);
  }

  global.OrigamiRangement = {
    monter(conteneur) {
      racine = conteneur;
      if (!state.jeuId) {
        const premier = global.OrigamiRangements.find((j) => !j.aVenir);
        state.jeuId = premier ? premier.id : null;
      }
      rendre();
    },
  };
})(window);
