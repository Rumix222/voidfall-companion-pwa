/**
 * stockage.js — persistance locale des parties (JDS Parties)
 *
 * Tout reste sur l'appareil, dans le localStorage du navigateur
 * (clé STOCKAGE_CLE). Aucune donnée n'est envoyée ailleurs.
 * Sauvegarde / transfert entre appareils : export / import d'un fichier JSON.
 *
 * Format d'une partie :
 *   { id, jeu, date: 'AAAA-MM-JJ', duree: minutes|null, extensions: [ids],
 *     config: { idChamp: valeur }, resultat, score: nombre|null, notes,
 *     creeLe, modifieLe }
 */
(function (global) {
  'use strict';

  var STOCKAGE_CLE = 'jds-parties-v1';
  var FORMAT = 1;

  function lire() {
    try {
      var brut = localStorage.getItem(STOCKAGE_CLE);
      if (!brut) { return []; }
      var donnees = JSON.parse(brut);
      return Array.isArray(donnees.parties) ? donnees.parties : [];
    } catch (e) {
      console.error('Lecture des parties impossible', e);
      return [];
    }
  }

  function ecrire(parties) {
    localStorage.setItem(STOCKAGE_CLE, JSON.stringify({ format: FORMAT, parties: parties }));
  }

  function nouvelId() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  var Stockage = {
    toutes: function () {
      return lire().sort(function (a, b) {
        return (b.date || '').localeCompare(a.date || '') || (b.creeLe || 0) - (a.creeLe || 0);
      });
    },

    trouver: function (id) {
      return lire().filter(function (p) { return p.id === id; })[0] || null;
    },

    enregistrer: function (partie) {
      var parties = lire();
      var maintenant = Date.now();
      partie.modifieLe = maintenant;
      if (!partie.id) {
        partie.id = nouvelId();
        partie.creeLe = maintenant;
        parties.push(partie);
      } else {
        var i = parties.findIndex(function (p) { return p.id === partie.id; });
        if (i === -1) { parties.push(partie); } else { parties[i] = partie; }
      }
      ecrire(parties);
      return partie;
    },

    supprimer: function (id) {
      ecrire(lire().filter(function (p) { return p.id !== id; }));
    },

    exporter: function () {
      return JSON.stringify({ format: FORMAT, exporteLe: new Date().toISOString(), parties: lire() }, null, 2);
    },

    /** Fusionne un export : une partie de même id est remplacée si elle est plus récente. */
    importer: function (texte) {
      var donnees = JSON.parse(texte);
      var entrantes = Array.isArray(donnees) ? donnees : donnees.parties;
      if (!Array.isArray(entrantes)) { throw new Error('Fichier non reconnu'); }
      var parties = lire();
      var index = {};
      parties.forEach(function (p, i) { index[p.id] = i; });
      var ajoutees = 0, maj = 0;
      entrantes.forEach(function (p) {
        if (!p || !p.id || !p.jeu) { return; }
        if (index[p.id] === undefined) {
          index[p.id] = parties.length; parties.push(p); ajoutees++;
        } else if ((p.modifieLe || 0) > (parties[index[p.id]].modifieLe || 0)) {
          parties[index[p.id]] = p; maj++;
        }
      });
      ecrire(parties);
      return { ajoutees: ajoutees, maj: maj };
    },

    /** Demande au navigateur de ne pas effacer les données sous pression d'espace. */
    demanderPersistance: function () {
      if (navigator.storage && navigator.storage.persist) {
        navigator.storage.persist().catch(function () {});
      }
    }
  };

  global.Stockage = Stockage;
})(this);
