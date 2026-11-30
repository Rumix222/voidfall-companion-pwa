/**
 * turing.js — champ « Problème » de Turing Machine (JDS Parties)
 *
 * Propose un problème de la compilation (data/turing-machine-problemes.js)
 * selon la difficulté et le nombre de vérificateurs choisis, en évitant les
 * problèmes déjà joués, et affiche les cartes à poser pour chaque vérificateur.
 * Un id peut aussi être tapé directement (les espaces et la casse sont ignorés).
 *
 * S'enregistre comme composant de champ : JDS_COMPOSANTS.turing
 *   rendre(champ, valeur, nom) -> html
 *   brancher(form, outils)     -> écouteurs (outils.dejaJoues, outils.majTout)
 *   maj(form)                  -> rafraîchit l'affichage des cartes
 */
(function (global) {
  'use strict';

  var DIFFICULTES = { A: 'Facile', B: 'Standard', C: 'Difficile' };
  var LETTRES = 'ABCDEF';

  function normaliser(id) { return String(id || '').toUpperCase().replace(/\s+/g, ''); }

  var index = {};
  var liste = (global.TM_PROBLEMES || []).map(function (t) {
    var p = {
      id: t[0], machine: t[1], criteres: t[2], verifications: t[3],
      difficulte: DIFFICULTES[t[0].charAt(0)] || '', verificateurs: t[0].charAt(1)
    };
    index[normaliser(p.id)] = p;
    return p;
  });

  function trouver(id) { return index[normaliser(id)] || null; }

  function esc(s) {
    return String(s === undefined || s === null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function rendre(champ, valeur, nom) {
    return '<div class="tm-bloc">'
      + '<label>' + esc(champ.libelle)
      + '<span class="tm-saisie"><input name="' + nom + '" value="' + esc(valeur) + '" placeholder="ex. A46 MQL"'
      + ' autocapitalize="characters" autocomplete="off" spellcheck="false">'
      + '<button type="button" class="bouton secondaire" data-tm-proposer>🎲 Proposer</button></span></label>'
      + '<div class="tm-cartes" data-tm-cartes></div></div>';
  }

  function maj(form) {
    var zone = form.querySelector('[data-tm-cartes]');
    if (!zone) { return; }
    var saisie = form.elements.c_probleme.value;
    var p = trouver(saisie);
    if (!p) {
      zone.innerHTML = saisie.trim()
        ? '<p class="aide">Problème absent de la compilation : il sera enregistré tel quel.</p>'
        : '<p class="aide">Choisis la difficulté et le nombre de vérificateurs, puis « Proposer » ('
          + liste.length + ' problèmes disponibles).</p>';
      return;
    }
    var m = p.machine ? p.machine.split('/') : null;
    zone.innerHTML = '<p class="tm-entete"><strong>' + esc(p.id) + '</strong> · ' + esc(p.difficulte)
      + ' · ' + p.verificateurs + ' vérificateurs'
      + (m ? ' · Machine : ' + m[0] + ' manches / ' + m[1] + ' questions' : '') + '</p>'
      + '<div class="tm-grille">' + p.criteres.map(function (c, i) {
        return '<div class="tm-carte"><span class="tm-lettre">' + LETTRES.charAt(i) + '</span>'
          + '<span class="tm-critere" title="Carte Critère">' + c + '</span>'
          + '<span class="tm-verif" title="Carte Vérification">' + p.verifications[i] + '</span></div>';
      }).join('') + '</div>'
      + '<p class="aide">Carte Critère (carré) puis carte Vérification pour chaque lettre.</p>';
  }

  function choisir(form, valeur) {
    form.elements.c_probleme.value = valeur;
    form.elements.c_probleme.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function brancher(form, outils) {
    var bouton = form.querySelector('[data-tm-proposer]');
    if (!bouton) { return; }
    bouton.addEventListener('click', function () {
      var diff = form.elements.c_difficulte.value;
      var nb = form.elements.c_verificateurs.value;
      var dejaJoues = {};
      outils.dejaJoues().forEach(function (id) { dejaJoues[normaliser(id)] = true; });
      var candidats = liste.filter(function (p) {
        return (!diff || p.difficulte === diff) && (!nb || p.verificateurs === nb);
      });
      var neufs = candidats.filter(function (p) { return !dejaJoues[normaliser(p.id)]; });
      var pool = neufs.length ? neufs : candidats;
      if (!pool.length) { return; }
      var p = pool[Math.floor(Math.random() * pool.length)];
      if (!form.elements.c_mode.value) { form.elements.c_mode.value = 'Classique'; }
      choisir(form, p.id);
      outils.toast(neufs.length ? 'Problème proposé (' + neufs.length + ' jamais joués)' : 'Tous joués : problème déjà vu proposé');
    });
    // Un id saisi à la main règle la difficulté et le nombre de vérificateurs.
    form.elements.c_probleme.addEventListener('change', function () {
      var p = trouver(form.elements.c_probleme.value);
      if (!p) { return; }
      form.elements.c_probleme.value = p.id;
      form.elements.c_difficulte.value = p.difficulte;
      form.elements.c_verificateurs.value = p.verificateurs;
    });
  }

  global.JDS_Turing = { trouver: trouver, liste: liste };
  global.JDS_COMPOSANTS = global.JDS_COMPOSANTS || {};
  global.JDS_COMPOSANTS.turing = { rendre: rendre, brancher: brancher, maj: maj };
})(this);
