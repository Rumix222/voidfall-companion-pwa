/**
 * feuille.js — feuille de score multi-colonnes (JDS Parties)
 *
 * Composant de champ : JDS_COMPOSANTS.feuille. Un tableau « une ligne par source
 * de points, une colonne par joueur » (toi + adversaires automatisés), avec
 * sous-totaux par groupe et total général.
 *
 * Définition dans jeux.js :
 *   { id, libelle, type: 'feuille', section: 'resultat',
 *     colonnes: [{ nom: 'Toi' }, { nom: 'Rival 1', champ: 'rival1_chef' }, ...],
 *                  (`champ` : en-tête remplacé par la valeur de ce champ si remplie)
 *     groupes: [{ titre, sousTotal?, info?, lignes: [{ id, libelle, type?: 'case', colonnes?: [1, 2], signe?: -1 }] }] }
 *   `signe: -1` : points saisis en positif et retirés du total (le pavé numérique iOS n'a pas de signe moins).
 *   `colonnes` d'une ligne = index des colonnes concernées (défaut : toutes).
 *   Un groupe `info` (cases à cocher) n'entre pas dans les totaux.
 *
 * Valeur enregistrée : { <idLigne>: [valeur colonne 0, colonne 1, ...] }
 * JDS_Feuille.totaux(champ, valeur) -> [total colonne 0, ...]
 */
(function (global) {
  'use strict';

  var definitions = {}; // nom du champ -> définition, pour maj()

  function esc(s) {
    return String(s === undefined || s === null ? '' : s)
      .replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  }
  function n(v) { var x = Number(v); return isFinite(x) ? x : 0; }
  function concerne(ligne, i) { return !ligne.colonnes || ligne.colonnes.indexOf(i) !== -1; }

  function sommeGroupe(champ, g, valeur, i) {
    if (g.info) { return 0; }
    return g.lignes.reduce(function (s, l) {
      return s + (l.signe || 1) * (concerne(l, i) && valeur && valeur[l.id] ? n(valeur[l.id][i]) : 0);
    }, 0);
  }

  function totaux(champ, valeur) {
    return champ.colonnes.map(function (col, i) {
      return champ.groupes.reduce(function (s, g) { return s + sommeGroupe(champ, g, valeur, i); }, 0);
    });
  }

  function rendre(champ, valeur, nom) {
    definitions[nom] = champ;
    valeur = valeur || {};
    var nb = champ.colonnes.length;
    var html = '<div class="feuille" data-feuille="' + esc(nom) + '">'
      + '<input type="hidden" name="' + esc(nom) + '" value="1">'
      + '<table><thead><tr><th scope="col"></th>'
      + champ.colonnes.map(function (c, i) { return '<th scope="col" data-entete="' + i + '">' + esc(c.nom) + '</th>'; }).join('')
      + '</tr></thead>';
    champ.groupes.forEach(function (g, gi) {
      html += '<tbody' + (g.info ? ' class="info"' : '') + '>'
        + '<tr class="feuille-groupe"><th colspan="' + (nb + 1) + '" scope="rowgroup">' + esc(g.titre) + '</th></tr>';
      g.lignes.forEach(function (l) {
        html += '<tr><th scope="row">' + esc(l.libelle) + '</th>';
        for (var i = 0; i < nb; i++) {
          var v = valeur[l.id] ? valeur[l.id][i] : '';
          var cle = nom + '|' + l.id + '|' + i;
          if (!concerne(l, i)) { html += '<td class="vide"></td>'; continue; }
          html += l.type === 'case'
            ? '<td><input type="checkbox" class="feuille-case" name="' + esc(cle) + '"' + (v ? ' checked' : '') + ' aria-label="' + esc(l.libelle) + '"></td>'
            : '<td><input type="number" class="feuille-nb" inputmode="numeric" name="' + esc(cle) + '" value="' + esc(v) + '" aria-label="' + esc(l.libelle) + '"></td>';
        }
        html += '</tr>';
      });
      if (g.sousTotal) {
        html += '<tr class="feuille-sous-total"><th scope="row">' + esc(g.sousTotal) + '</th>'
          + champ.colonnes.map(function (c, i) { return '<td data-sous-total="' + gi + '|' + i + '"></td>'; }).join('') + '</tr>';
      }
      html += '</tbody>';
    });
    html += '<tfoot><tr class="feuille-total"><th scope="row">Total</th>'
      + champ.colonnes.map(function (c, i) { return '<td data-total="' + i + '"></td>'; }).join('')
      + '</tr></tfoot></table></div>';
    return html;
  }

  function lire(form, champ, nom) {
    var valeur = {}, rempli = false;
    champ.groupes.forEach(function (g) {
      g.lignes.forEach(function (l) {
        var t = champ.colonnes.map(function (c, i) {
          var el = form.elements[nom + '|' + l.id + '|' + i];
          if (!el) { return null; }
          if (l.type === 'case') { if (el.checked) { rempli = true; } return el.checked || null; }
          if (el.value === '') { return null; }
          rempli = true;
          return Number(el.value);
        });
        if (t.some(function (x) { return x !== null; })) { valeur[l.id] = t; }
      });
    });
    return rempli ? valeur : undefined;
  }

  function maj(form) {
    Array.prototype.forEach.call(form.querySelectorAll('[data-feuille]'), function (bloc) {
      var nom = bloc.getAttribute('data-feuille'), champ = definitions[nom];
      if (!champ) { return; }
      var valeur = lire(form, champ, nom) || {};
      champ.colonnes.forEach(function (c, i) {
        var source = c.champ && form.elements['c_' + c.champ];
        bloc.querySelector('[data-entete="' + i + '"]').textContent = source && source.value && source.value !== '__autre__' ? source.value : c.nom;
      });
      champ.groupes.forEach(function (g, gi) {
        champ.colonnes.forEach(function (c, i) {
          var td = bloc.querySelector('[data-sous-total="' + gi + '|' + i + '"]');
          if (td) { td.textContent = sommeGroupe(champ, g, valeur, i); }
        });
      });
      var t = totaux(champ, valeur), max = Math.max.apply(null, t);
      t.forEach(function (x, i) {
        var td = bloc.querySelector('[data-total="' + i + '"]');
        td.textContent = x;
        td.classList.toggle('meilleur', x === max && x > 0);
      });
    });
  }

  function brancher() { /* tout passe par les écouteurs du formulaire (app.js) */ }

  global.JDS_Feuille = { totaux: totaux };
  global.JDS_COMPOSANTS = global.JDS_COMPOSANTS || {};
  global.JDS_COMPOSANTS.feuille = { rendre: rendre, brancher: brancher, maj: maj, lire: lire };
})(this);
