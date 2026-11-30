/**
 * app.js — interface de JDS Parties
 *
 * Routage par ancre :
 *   #parties              historique (défaut)
 *   #nouvelle[/idJeu]     nouvelle partie
 *   #partie/<id>          modifier une partie
 *   #jeux                 ludothèque
 *   #jeu/<idJeu>          fiche et statistiques d'un jeu
 *   #stats                statistiques globales
 */
(function () {
  'use strict';

  var vue = document.getElementById('vue');
  var JEU_PAR_ID = {};
  JEUX.forEach(function (j) { JEU_PAR_ID[j.id] = j; });

  // ---------- utilitaires ----------
  function esc(s) {
    return String(s === undefined || s === null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function rempli(v) { return v !== undefined && v !== null && v !== '' && !(Array.isArray(v) && !v.length); }
  function aujourdhui() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function dateLisible(iso) {
    if (!iso) { return ''; }
    var p = iso.split('-');
    return new Date(+p[0], +p[1] - 1, +p[2]).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
  }
  function dureeLisible(min) {
    if (!rempli(min)) { return ''; }
    min = Number(min);
    var h = Math.floor(min / 60), m = min % 60;
    return h ? h + ' h' + (m ? ' ' + String(m).padStart(2, '0') : '') : m + ' min';
  }
  function pct(a, b) { return b ? Math.round(100 * a / b) + ' %' : '—'; }
  function arrondi(x) { return Math.round(x * 10) / 10; }
  function toast(msg) {
    var t = document.getElementById('toast');
    t.textContent = msg; t.classList.add('visible');
    clearTimeout(toast.minuteur);
    toast.minuteur = setTimeout(function () { t.classList.remove('visible'); }, 2600);
  }

  /** Champ à rendu spécifique (ex. type 'turing', voir js/turing.js). */
  function composantDe(champ) {
    return (window.JDS_COMPOSANTS || {})[champ.type] || null;
  }

  function couverture(jeu, classe) { return window.JDS_Visuels.couverture(jeu, classe); }

  /** Grande bannière illustrée en tête d'écran. */
  function banniere(jeu, sousTitre) {
    return '<header class="banniere' + (jeu.image ? ' avec-photo' : '') + '" style="--teinte:' + jeu.couleur + '">' + couverture(jeu, 'fond')
      + (jeu.image ? '<img class="banniere-boite" src="' + esc(jeu.image) + '" alt="">' : '')
      + '<div class="banniere-texte"><h2>' + esc(jeu.nom) + '</h2>'
      + (sousTitre ? '<p>' + esc(sousTitre) + '</p>' : '') + '</div></header>';
  }

  function resultats(jeu) { return jeu.resultats || ['Victoire', 'Défaite']; }
  function estVictoire(jeu, partie) { return partie.resultat === resultats(jeu)[0]; }
  function estEnCours(jeu, partie) { return (jeu.enCours || []).indexOf(partie.resultat) !== -1; }
  function valeurOption(o) { return typeof o === 'string' ? o : o.v; }
  function optionDisponible(o, exts) { return typeof o === 'string' || !o.ext || exts.indexOf(o.ext) !== -1; }
  function champDisponible(c, exts) { return !c.ext || exts.indexOf(c.ext) !== -1; }
  function nomJeu(id) { return JEU_PAR_ID[id] ? JEU_PAR_ID[id].nom : id + ' (jeu retiré du catalogue)'; }

  /** Résumé court de la configuration pour la liste. */
  function resumeConfig(jeu, partie) {
    if (!jeu) { return ''; }
    var morceaux = [];
    jeu.champs.forEach(function (c) {
      var v = partie.config && partie.config[c.id];
      if (!rempli(v) || c.type === 'nombre' || c.type === 'texte' || c.type === 'feuille') { return; }
      if (c.type === 'case') { if (v) { morceaux.push(c.libelle); } return; }
      morceaux.push(Array.isArray(v) ? v.join(', ') : v);
    });
    return morceaux.slice(0, 4).join(' · ');
  }

  /** Valeurs déjà saisies pour un champ (suggestions qui s'enrichissent). */
  function valeursConnues(jeuId, champId) {
    var vus = {};
    Stockage.toutes().forEach(function (p) {
      if (p.jeu !== jeuId || !p.config) { return; }
      var v = p.config[champId];
      (Array.isArray(v) ? v : [v]).forEach(function (x) { if (rempli(x)) { vus[x] = true; } });
    });
    return Object.keys(vus);
  }

  // ---------- onglets ----------
  function activerOnglet(nom) {
    document.querySelectorAll('.onglets a').forEach(function (a) {
      a.classList.toggle('actif', a.getAttribute('data-onglet') === nom);
    });
  }

  // ---------- historique ----------
  function vueHistorique() {
    activerOnglet('parties');
    var parties = Stockage.toutes();
    var filtre = sessionStorage.getItem('jds-parties-filtre') || '';
    var visibles = filtre ? parties.filter(function (p) { return p.jeu === filtre; }) : parties;

    var html = '<div class="barre-outils">'
      + '<select id="filtre-jeu" aria-label="Filtrer par jeu"><option value="">Tous les jeux (' + parties.length + ')</option>'
      + JEUX.map(function (j) {
        var nb = parties.filter(function (p) { return p.jeu === j.id; }).length;
        return '<option value="' + j.id + '"' + (filtre === j.id ? ' selected' : '') + '>' + esc(j.nom) + ' (' + nb + ')</option>';
      }).join('') + '</select></div>';

    if (!parties.length) {
      html += '<div class="vide"><p>Aucune partie enregistrée.</p>'
        + '<p><a class="bouton" href="#nouvelle">Enregistrer une partie</a></p>'
        + '<p class="discret">Les données restent sur cet appareil. Pensez à exporter une sauvegarde de temps en temps (onglet Statistiques).</p></div>';
    } else if (!visibles.length) {
      html += '<div class="vide"><p>Aucune partie pour ce jeu.</p></div>';
    } else {
      html += '<ul class="liste-parties">' + visibles.map(function (p) {
        var jeu = JEU_PAR_ID[p.jeu];
        var victoire = jeu && estVictoire(jeu, p);
        var enCours = jeu && estEnCours(jeu, p);
        return '<li><a class="carte-partie" href="#partie/' + p.id + '" style="--teinte:' + (jeu ? jeu.couleur : '#555') + '">'
          + (jeu ? couverture(jeu, 'mini') : '<span class="couverture mini"></span>')
          + '<div class="cp-corps"><div class="cp-haut"><strong>' + esc(nomJeu(p.jeu)) + '</strong>'
          + '<span class="badge ' + (enCours ? 'badge-neutre' : victoire ? 'badge-ok' : 'badge-ko') + '">' + (enCours ? '⏸ ' : victoire ? '✓ ' : '✗ ') + esc(p.resultat) + '</span></div>'
          + '<div class="cp-bas"><span>' + dateLisible(p.date) + (p.duree ? ' · ' + dureeLisible(p.duree) : '') + '</span>'
          + (rempli(p.score) && jeu && jeu.score ? '<span class="cp-score">' + esc(p.score) + ' <small>' + esc(jeu.score.libelle) + '</small></span>' : '')
          + '</div>'
          + '<div class="cp-config">' + esc(resumeConfig(jeu, p)) + '</div></div>'
          + '</a></li>';
      }).join('') + '</ul>';
    }
    vue.innerHTML = html;
    document.getElementById('filtre-jeu').addEventListener('change', function (e) {
      sessionStorage.setItem('jds-parties-filtre', e.target.value);
      vueHistorique();
    });
  }

  // ---------- formulaire de partie ----------
  function vueFormulaire(partieExistante, jeuIdInitial) {
    activerOnglet('');
    var partie = partieExistante ? JSON.parse(JSON.stringify(partieExistante)) : {
      jeu: jeuIdInitial || '', date: aujourdhui(), duree: null, extensions: null,
      config: {}, resultat: '', score: null, notes: ''
    };

    if (!partie.jeu) {
      vue.innerHTML = '<h2 class="titre-vue">Nouvelle partie</h2><p class="discret">Quel jeu ?</p>'
        + '<div class="grille-jeux">' + JEUX.map(function (j) {
          return '<a class="tuile-jeu" href="#nouvelle/' + j.id + '" style="--teinte:' + j.couleur + '">'
            + couverture(j, 'tuile') + '<span>' + esc(j.nom) + '</span></a>';
        }).join('') + '</div>';
      return;
    }

    var jeu = JEU_PAR_ID[partie.jeu];
    if (!jeu) {
      vue.innerHTML = '<p>Ce jeu n\'est plus dans le catalogue (jeux.js). La partie est conservée mais ne peut pas être modifiée ici.</p>'
        + '<p><button class="bouton danger" id="suppr">Supprimer cette partie</button></p>';
      document.getElementById('suppr').onclick = function () { supprimer(partie); };
      return;
    }
    if (!partie.extensions) { partie.extensions = jeu.extensions.map(function (e) { return e.id; }); }
    if (!partie.resultat) { partie.resultat = resultats(jeu)[0]; }
    // Valeurs par défaut (`defaut` dans jeux.js) pour une nouvelle partie.
    if (!partieExistante) {
      jeu.champs.forEach(function (c) {
        if (c.defaut !== undefined && partie.config[c.id] === undefined) {
          partie.config[c.id] = Array.isArray(c.defaut) ? c.defaut.slice() : c.defaut;
        }
      });
    }
    // Si le score était calculé automatiquement, on continue de le recalculer.
    var scoreManuel = !!(partieExistante && jeu.score && jeu.score.auto
      && rempli(partie.score) && jeu.score.auto(partie.config, partie.resultat) !== Number(partie.score));
    // Champs calculés (ex. difficulté totale) : même principe, saisie manuelle prioritaire.
    var manuels = {};
    // Verdict calculé au dernier rendu : pour une partie existante, on part du
    // verdict actuel afin de ne pas écraser le résultat enregistré à l'ouverture.
    var dernierVerdict = null;
    if (partieExistante && jeu.resultatAuto) {
      var v0 = jeu.resultatAuto(partie.config, partie.score);
      dernierVerdict = v0 ? v0.resultat : null;
    }
    jeu.champs.forEach(function (c) {
      if (!c.auto || !partieExistante || !rempli(partie.config[c.id])) { return; }
      var r = c.auto(partie.config, partie);
      manuels[c.id] = !r || r.valeur !== Number(partie.config[c.id]);
    });
    // Champs conditionnels : `si: { champ, valeur }` -> affiché seulement si config[champ] === valeur.
    var declencheurs = {};
    jeu.champs.forEach(function (c) { if (c.si) { declencheurs['c_' + c.si.champ] = true; } });
    function visible(c) {
      return champDisponible(c, partie.extensions) && (!c.si || partie.config[c.si.champ] === c.si.valeur);
    }
    function champParNom(nom) {
      return jeu.champs.filter(function (c) { return 'c_' + c.id === nom; })[0];
    }

    function rendre() {
      var exts = partie.extensions;
      var html = banniere(jeu, partieExistante ? 'Modifier la partie' : 'Nouvelle partie')
        + '<form id="form-partie" class="formulaire" autocomplete="off">'
        + '<fieldset><legend>Partie</legend><div class="rangee">'
        + '<label>Date<input type="date" name="date" value="' + esc(partie.date) + '" required></label>'
        + '<label>Durée (min)<input type="number" name="duree" min="0" step="5" inputmode="numeric" value="' + esc(partie.duree) + '"></label>'
        + '</div></fieldset>';

      if (jeu.extensions.length) {
        html += '<fieldset><legend>Extensions utilisées</legend><div class="cases">'
          + jeu.extensions.map(function (e) {
            return '<label class="case"><input type="checkbox" name="ext" value="' + e.id + '"'
              + (exts.indexOf(e.id) !== -1 ? ' checked' : '') + '> ' + esc(e.nom) + '</label>';
          }).join('') + '</div></fieldset>';
      }

      // Champs `section: 'resultat'` : affichés dans le bloc Résultat (ex. Influence du Néant).
      var champsVisibles = jeu.champs.filter(function (c) { return visible(c) && c.section !== 'resultat'; });
      var champsResultat = jeu.champs.filter(function (c) { return visible(c) && c.section === 'resultat'; });
      if (champsVisibles.length) {
        html += '<fieldset><legend>Configuration</legend><div class="champs">'
          + champsVisibles.map(function (c) { return rendreChamp(c, exts); }).join('') + '</div></fieldset>';
      }

      html += '<fieldset><legend>Résultat</legend><div class="choix-resultat">'
        + resultats(jeu).map(function (r, i) {
          return '<label class="pastille ' + (i === 0 ? 'pastille-ok' : 'pastille-ko') + '"><input type="radio" name="resultat" value="' + esc(r) + '"'
            + (partie.resultat === r ? ' checked' : '') + '><span>' + esc(r) + '</span></label>';
        }).join('') + '</div>'
        + (jeu.resultatAuto ? '<p class="aide verdict" id="aide-resultat"></p>' : '');
      if (jeu.score) {
        html += '<label class="champ-score">' + esc(jeu.score.libelle)
          + (jeu.score.sens === 'bas' ? ' <small>(plus bas = meilleur)</small>' : '')
          + '<input type="number" name="score"' + (jeu.score.negatif ? '' : ' inputmode="numeric"') + ' value="' + esc(partie.score) + '">'
          + (jeu.score.auto ? '<small class="aide" id="aide-score"></small>' : '')
          + (jeu.score.aide ? '<small class="aide">' + esc(jeu.score.aide) + '</small>' : '')
          + '</label>';
      }
      if (champsResultat.length) {
        html += (jeu.titreResultat ? '<h3 class="sous-titre">' + esc(jeu.titreResultat) + '</h3>' : '')
          + '<div class="champs">' + champsResultat.map(function (c) { return rendreChamp(c, exts); }).join('') + '</div>';
      }
      html += '</fieldset>'
        + '<fieldset><legend>Notes</legend><textarea name="notes" rows="3">' + esc(partie.notes) + '</textarea></fieldset>'
        + (partieExistante ? '<p class="zone-danger"><button type="button" class="bouton danger" id="suppr">Supprimer cette partie</button></p>' : '')
        + '<div class="actions actions-form">'
        + '<a class="bouton secondaire" href="#parties">Annuler</a>'
        + '<button type="submit" class="bouton">Enregistrer</button></div>'
        + '</form>';
      vue.innerHTML = html;

      var form = document.getElementById('form-partie');
      form.addEventListener('change', function (e) {
        if (e.target.value === '__autre__') { passerEnSaisieLibre(e.target); return; }
        var champ = champParNom(e.target.name);
        if (champ && champ.auto) { manuels[champ.id] = rempli(e.target.value); }
        lireFormulaire(form);
        if (e.target.name === 'ext' || declencheurs[e.target.name]) { rendre(); return; }
        if (e.target.name === 'score') { scoreManuel = rempli(partie.score); }
        majTout(form);
      });
      form.addEventListener('input', function (e) {
        if (e.target.name === 'score') {
          scoreManuel = rempli(e.target.value);
          lireFormulaire(form); majResultatAuto(form);
          return;
        }
        var champ = champParNom(e.target.name);
        if (champ && champ.auto) { manuels[champ.id] = rempli(e.target.value); }
        if (e.target.type === 'number') { lireFormulaire(form); majTout(form); }
      });
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        lireFormulaire(form);
        Stockage.enregistrer(partie);
        Stockage.demanderPersistance();
        toast(partieExistante ? 'Partie modifiée' : 'Partie enregistrée');
        location.hash = '#parties';
      });
      var suppr = document.getElementById('suppr');
      if (suppr) { suppr.onclick = function () { supprimer(partie); }; }
      jeu.champs.forEach(function (c) {
        var composant = composantDe(c);
        if (composant && form.elements['c_' + c.id]) {
          composant.brancher(form, {
            dejaJoues: function () { return valeursConnues(partie.jeu, c.id); },
            toast: toast
          });
        }
      });
      majTout(form);
    }

    function majTout(form) {
      jeu.champs.forEach(function (c) {
        var composant = composantDe(c);
        if (composant && form.elements['c_' + c.id]) { composant.maj(form); }
      });
      majAutos(form);
      majScoreAuto(form);
      majResultatAuto(form);
    }

    /**
     * Résultat déduit de la saisie (ex. Voidfall : score contre Influence du Néant).
     * Il n'est appliqué que lorsque le verdict calculé change, pour qu'un choix
     * manuel du résultat ne soit pas écrasé à chaque frappe.
     */
    function majResultatAuto(form) {
      if (!jeu.resultatAuto) { return; }
      var aide = document.getElementById('aide-resultat');
      var r = jeu.resultatAuto(partie.config, partie.score);
      if (!r) { aide.textContent = jeu.resultatAutoAttente || ''; dernierVerdict = null; return; }
      aide.textContent = r.detail;
      if (r.resultat && r.resultat !== dernierVerdict) {
        dernierVerdict = r.resultat;
        var radio = Array.prototype.filter.call(form.elements.resultat, function (x) { return x.value === r.resultat; })[0];
        if (radio && !radio.checked) { radio.checked = true; partie.resultat = r.resultat; majScoreAuto(form); }
      }
    }

    /** « Autre… » choisi dans un menu de suggestions : remplace le menu par un champ texte. */
    function passerEnSaisieLibre(select) {
      var input = document.createElement('input');
      input.name = select.name;
      input.placeholder = 'Saisir une valeur';
      select.replaceWith(input);
      input.focus();
    }

    function majAutos(form) {
      jeu.champs.forEach(function (c) {
        if (!c.auto || !form.elements['c_' + c.id]) { return; }
        var aide = document.getElementById('aide-auto-' + c.id);
        var r = c.auto(partie.config, partie);
        if (!r) {
          aide.textContent = c.autoAttente || 'Calcul automatique indisponible : complétez la configuration.';
          return;
        }
        if (!manuels[c.id]) {
          form.elements['c_' + c.id].value = r.valeur;
          partie.config[c.id] = r.valeur;
          aide.textContent = 'Calculé : ' + r.detail;
        } else {
          aide.innerHTML = 'Calcul automatique : ' + esc(r.valeur) + ' (' + esc(r.detail) + ') — <button type="button" class="lien">utiliser</button>';
          aide.querySelector('button').onclick = function () {
            manuels[c.id] = false; majTout(form);
          };
        }
      });
    }

    function rendreChamp(c, exts) {
      var v = partie.config[c.id];
      var nom = 'c_' + c.id;
      var composant = composantDe(c);
      if (composant) { return composant.rendre(c, v, nom); }
      var aide = c.aide ? '<small class="aide">' + esc(c.aide) + '</small>' : '';
      var options = (c.options || []).filter(function (o) { return optionDisponible(o, exts); }).map(valeurOption);
      switch (c.type) {
        case 'liste':
          if (rempli(v) && options.indexOf(v) === -1) { options.push(v); }
          return '<label>' + esc(c.libelle) + '<select name="' + nom + '"><option value=""></option>'
            + options.map(function (o) { return '<option' + (o === v ? ' selected' : '') + '>' + esc(o) + '</option>'; }).join('')
            + '</select>' + aide + '</label>';
        case 'suggestion':
          // Menu (options du catalogue + valeurs déjà saisies) avec « Autre… » pour une saisie libre.
          valeursConnues(partie.jeu, c.id).forEach(function (x) { if (options.indexOf(x) === -1) { options.push(x); } });
          if (rempli(v) && options.indexOf(v) === -1) { options.push(v); }
          if (!options.length) {
            return '<label>' + esc(c.libelle) + '<input name="' + nom + '" value="' + esc(v) + '" placeholder="Saisir une valeur">' + aide + '</label>';
          }
          return '<label>' + esc(c.libelle) + '<select name="' + nom + '"><option value=""></option>'
            + options.map(function (o) { return '<option' + (o === v ? ' selected' : '') + '>' + esc(o) + '</option>'; }).join('')
            + '<option value="__autre__">Autre…</option></select>' + aide + '</label>';
        case 'multi':
          v = v || [];
          return '<div class="champ-multi"><span>' + esc(c.libelle) + '</span><div class="cases">'
            + options.map(function (o) {
              return '<label class="case"><input type="checkbox" name="' + nom + '" value="' + esc(o) + '"' + (v.indexOf(o) !== -1 ? ' checked' : '') + '> ' + esc(o) + '</label>';
            }).join('') + '</div>' + aide + '</div>';
        case 'nombre':
          return '<label>' + esc(c.libelle) + '<input type="number" inputmode="numeric" name="' + nom + '"' + (c.step ? ' step="' + c.step + '"' : '')
            + (c.min !== undefined ? ' min="' + c.min + '"' : '') + (c.max !== undefined ? ' max="' + c.max + '"' : '')
            + ' value="' + esc(v) + '">' + aide
            + (c.auto ? '<small class="aide" id="aide-auto-' + c.id + '"></small>' : '') + '</label>';
        case 'case':
          return '<label class="case case-seule"><input type="checkbox" name="' + nom + '"' + (v ? ' checked' : '') + '> ' + esc(c.libelle) + aide + '</label>';
        default:
          return '<label class="large">' + esc(c.libelle) + '<input name="' + nom + '" value="' + esc(v) + '">' + aide + '</label>';
      }
    }

    function lireFormulaire(form) {
      var fd = new FormData(form);
      partie.date = fd.get('date') || aujourdhui();
      partie.duree = fd.get('duree') ? Number(fd.get('duree')) : null;
      if (jeu.extensions.length) { partie.extensions = fd.getAll('ext'); }
      partie.resultat = fd.get('resultat') || resultats(jeu)[0];
      partie.notes = (fd.get('notes') || '').trim();
      if (jeu.score) { partie.score = fd.get('score') !== '' && fd.get('score') !== null ? Number(fd.get('score')) : null; }
      // On ne lit que les champs affichés ; les champs masqués (extension décochée) sont vidés.
      var config = {};
      jeu.champs.forEach(function (c) {
        if (!champDisponible(c, partie.extensions)) { return; }
        var nom = 'c_' + c.id;
        var composant = composantDe(c);
        if (composant && composant.lire) {
          var lu = composant.lire(form, c, nom);
          if (lu !== undefined) { config[c.id] = lu; }
          return;
        }
        if (c.type === 'multi') { var t = fd.getAll(nom); if (t.length) { config[c.id] = t; } return; }
        if (c.type === 'case') { if (fd.get(nom)) { config[c.id] = true; } return; }
        var val = (fd.get(nom) || '').trim();
        if (val === '' || val === '__autre__') { return; }
        config[c.id] = c.type === 'nombre' ? Number(val) : val;
      });
      jeu.champs.forEach(function (c) {
        if (c.si && config[c.si.champ] !== c.si.valeur) { delete config[c.id]; }
      });
      partie.config = config;
    }

    function majScoreAuto(form) {
      if (!jeu.score || !jeu.score.auto) { return; }
      var calcule = jeu.score.auto(partie.config, partie.resultat);
      var aide = document.getElementById('aide-score');
      if (calcule === null) {
        aide.textContent = 'Calcul automatique : remplissez les champs de score de la configuration.';
        return;
      }
      if (!scoreManuel) {
        form.elements.score.value = calcule;
        partie.score = calcule;
        aide.textContent = 'Calculé automatiquement.';
      } else {
        aide.innerHTML = 'Calcul automatique : ' + calcule + ' — <button type="button" class="lien" id="utiliser-auto">utiliser</button>';
        document.getElementById('utiliser-auto').onclick = function () {
          scoreManuel = false; majScoreAuto(form);
        };
      }
    }

    rendre();
  }

  function supprimer(partie) {
    if (!confirm('Supprimer définitivement cette partie de ' + nomJeu(partie.jeu) + ' du ' + dateLisible(partie.date) + ' ?')) { return; }
    Stockage.supprimer(partie.id);
    toast('Partie supprimée');
    location.hash = '#parties';
  }

  // ---------- calculs de statistiques ----------
  function bilan(jeu, parties) {
    // termines : parties finies (dénominateur du taux de victoire)
    var b = { nb: parties.length, termines: 0, victoires: 0, duree: 0, scores: [], derniere: '' };
    parties.forEach(function (p) {
      if (!estEnCours(jeu, p)) { b.termines++; }
      if (estVictoire(jeu, p)) { b.victoires++; }
      if (p.duree) { b.duree += Number(p.duree); }
      if (rempli(p.score)) { b.scores.push(Number(p.score)); }
      if ((p.date || '') > b.derniere) { b.derniere = p.date; }
    });
    if (b.scores.length && jeu.score) {
      var tri = b.scores.slice().sort(function (x, y) { return x - y; });
      b.meilleur = jeu.score.sens === 'bas' ? tri[0] : tri[tri.length - 1];
      b.moyenne = arrondi(b.scores.reduce(function (s, x) { return s + x; }, 0) / b.scores.length);
    }
    return b;
  }

  /** Barre de proportion à une seule teinte (taux de victoire). */
  function barre(ratio) {
    return '<span class="barre" aria-hidden="true"><span style="width:' + Math.round(ratio * 100) + '%"></span></span>';
  }

  function tableauVentilation(jeu, parties, champ) {
    var groupes = {};
    parties.forEach(function (p) {
      var v = p.config ? p.config[champ.id] : undefined;
      var cles = champ.type === 'case' ? [v ? 'Oui' : 'Non']
        : Array.isArray(v) ? v : [rempli(v) ? String(v) : null];
      cles.forEach(function (k) {
        if (k === null) { return; }
        (groupes[k] = groupes[k] || []).push(p);
      });
    });
    var cles = Object.keys(groupes);
    if (!cles.length) { return ''; }
    cles.sort(function (a, b) { return groupes[b].length - groupes[a].length || a.localeCompare(b, 'fr', { numeric: true }); });
    return '<section class="bloc"><h3>Par ' + esc(champ.libelle.toLowerCase()) + '</h3>'
      + '<table class="tableau"><thead><tr><th>' + esc(champ.libelle) + '</th><th class="num">Parties</th><th>Victoires</th>'
      + (jeu.score ? '<th class="num">Moy.</th><th class="num">Record</th>' : '') + '</tr></thead><tbody>'
      + cles.map(function (k) {
        var b = bilan(jeu, groupes[k]);
        return '<tr><td>' + esc(k) + '</td><td class="num">' + b.nb + '</td>'
          + '<td class="taux">' + (b.termines ? barre(b.victoires / b.termines) + '<span>' + pct(b.victoires, b.termines) + '</span>' : '—') + '</td>'
          + (jeu.score ? '<td class="num">' + (b.moyenne !== undefined ? b.moyenne : '—') + '</td><td class="num">' + (b.meilleur !== undefined ? b.meilleur : '—') + '</td>' : '')
          + '</tr>';
      }).join('') + '</tbody></table></section>';
  }

  function tuiles(items) {
    return '<div class="tuiles">' + items.map(function (t) {
      return '<div class="tuile"><span class="tuile-val">' + t[1] + '</span><span class="tuile-lib">' + t[0] + '</span></div>';
    }).join('') + '</div>';
  }

  /** Activité des 12 derniers mois : une série, une teinte, info-bulle au survol. */
  function activiteMensuelle(parties) {
    var mois = [], d = new Date();
    for (var i = 11; i >= 0; i--) {
      var m = new Date(d.getFullYear(), d.getMonth() - i, 1);
      mois.push({ cle: m.getFullYear() + '-' + String(m.getMonth() + 1).padStart(2, '0'),
        lib: m.toLocaleDateString('fr-FR', { month: 'short' }).replace('.', ''),
        long: m.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }), nb: 0 });
    }
    parties.forEach(function (p) {
      var cle = (p.date || '').slice(0, 7);
      mois.forEach(function (m) { if (m.cle === cle) { m.nb++; } });
    });
    var max = Math.max.apply(null, mois.map(function (m) { return m.nb; }).concat([1]));
    return '<section class="bloc"><h3>Parties sur 12 mois</h3><div class="histo" role="img" aria-label="Nombre de parties par mois">'
      + mois.map(function (m) {
        return '<div class="histo-col" title="' + esc(m.long) + ' : ' + m.nb + ' partie' + (m.nb > 1 ? 's' : '') + '">'
          + '<span class="histo-val">' + (m.nb || '') + '</span>'
          + '<span class="histo-barre" style="height:' + (m.nb ? Math.max(4, Math.round(100 * m.nb / max)) : 0) + '%"></span>'
          + '<span class="histo-lib">' + esc(m.lib) + '</span></div>';
      }).join('') + '</div></section>';
  }

  // ---------- ludothèque ----------
  function vueLudotheque() {
    activerOnglet('jeux');
    var parties = Stockage.toutes();
    vue.innerHTML = '<p class="discret">Les jeux possédés sont définis dans <code>parties/js/jeux.js</code>.</p>'
      + '<ul class="liste-jeux">' + JEUX.map(function (j) {
        var pj = parties.filter(function (p) { return p.jeu === j.id; });
        var b = bilan(j, pj);
        return '<li><a class="carte-jeu" href="#jeu/' + j.id + '" style="--teinte:' + j.couleur + '">'
          + couverture(j, 'bandeau')
          + '<span class="cj-corps"><strong>' + esc(j.nom) + '</strong>'
          + (j.extensions.length ? '<small>+ ' + esc(j.extensions.map(function (e) { return e.nom; }).join(', ')) + '</small>' : '')
          + '<span class="cj-stats">' + (b.nb ? b.nb + ' partie' + (b.nb > 1 ? 's' : '') + ' · ' + pct(b.victoires, b.termines) + ' de victoires · ' + dateLisible(b.derniere) : 'Jamais joué') + '</span></span>'
          + '</a></li>';
      }).join('') + '</ul>';
  }

  function vueJeu(id) {
    activerOnglet('jeux');
    var jeu = JEU_PAR_ID[id];
    if (!jeu) { location.hash = '#jeux'; return; }
    var parties = Stockage.toutes().filter(function (p) { return p.jeu === id; });
    var b = bilan(jeu, parties);
    var html = banniere(jeu, jeu.extensions.length ? '+ ' + jeu.extensions.map(function (e) { return e.nom; }).join(', ') : '')
      + '<p><a class="bouton" href="#nouvelle/' + id + '">+ Nouvelle partie</a></p>';
    if (!b.nb) { vue.innerHTML = html + '<p class="discret">Aucune partie pour l\'instant.</p>'; return; }

    var t = [['Parties', b.nb], ['Victoires', pct(b.victoires, b.termines)]];
    if (b.duree) { t.push(['Temps de jeu', dureeLisible(b.duree)]); }
    if (b.meilleur !== undefined) {
      t.push(['Record (' + esc(jeu.score.libelle.toLowerCase()) + ')', b.meilleur]);
      t.push(['Moyenne', b.moyenne]);
    }
    html += tuiles(t);

    if (jeu.extensions.length) {
      html += tableauVentilation(jeu, parties.map(function (p) {
        return { resultat: p.resultat, score: p.score, config: { _ext: (p.extensions || []).map(function (e) {
          var x = jeu.extensions.filter(function (y) { return y.id === e; })[0]; return x ? x.nom : e;
        }).concat((p.extensions || []).length ? [] : ['Jeu de base seul']) } };
      }), { id: '_ext', libelle: 'Extensions', type: 'multi' });
    }
    var idsStats = jeu.stats || jeu.champs.filter(function (c) { return ['liste', 'suggestion', 'multi', 'case'].indexOf(c.type) !== -1; }).map(function (c) { return c.id; });
    idsStats.forEach(function (cid) {
      var c = jeu.champs.filter(function (x) { return x.id === cid; })[0];
      if (c) { html += tableauVentilation(jeu, parties, c); }
    });
    html += '<section class="bloc"><h3>Dernières parties</h3><ul class="liste-simple">'
      + parties.slice(0, 10).map(function (p) {
        return '<li><a href="#partie/' + p.id + '"><span>' + dateLisible(p.date) + '</span><span>' + esc(resumeConfig(jeu, p)) + '</span>'
          + '<span class="' + (estEnCours(jeu, p) ? '' : estVictoire(jeu, p) ? 'txt-ok' : 'txt-ko') + '">' + esc(p.resultat) + (rempli(p.score) ? ' · ' + esc(p.score) : '') + '</span></a></li>';
      }).join('') + '</ul></section>';
    vue.innerHTML = html;
  }

  // ---------- statistiques globales ----------
  function vueStats() {
    activerOnglet('stats');
    var parties = Stockage.toutes();
    var victoires = 0, termines = 0, duree = 0, joues = {};
    parties.forEach(function (p) {
      var j = JEU_PAR_ID[p.jeu];
      if (j && !estEnCours(j, p)) { termines++; }
      if (j && estVictoire(j, p)) { victoires++; }
      if (p.duree) { duree += Number(p.duree); }
      joues[p.jeu] = true;
    });
    var html = tuiles([
      ['Parties', parties.length],
      ['Victoires', pct(victoires, termines)],
      ['Temps de jeu', duree ? dureeLisible(duree) : '—'],
      ['Jeux joués', Object.keys(joues).length + ' / ' + JEUX.length]
    ]);
    if (parties.length) {
      html += activiteMensuelle(parties);
      var lignes = JEUX.map(function (j) { return { jeu: j, b: bilan(j, parties.filter(function (p) { return p.jeu === j.id; })) }; })
        .sort(function (x, y) { return y.b.nb - x.b.nb || x.jeu.nom.localeCompare(y.jeu.nom); });
      html += '<section class="bloc"><h3>Par jeu</h3><table class="tableau"><thead><tr><th>Jeu</th><th class="num">Parties</th><th>Victoires</th><th class="num">Temps</th><th>Dernière</th></tr></thead><tbody>'
        + lignes.map(function (l) {
          return '<tr><td><a href="#jeu/' + l.jeu.id + '">' + esc(l.jeu.nom) + '</a></td><td class="num">' + l.b.nb + '</td>'
            + '<td class="taux">' + (l.b.termines ? barre(l.b.victoires / l.b.termines) + '<span>' + pct(l.b.victoires, l.b.termines) + '</span>' : '—') + '</td>'
            + '<td class="num">' + (l.b.duree ? dureeLisible(l.b.duree) : '—') + '</td>'
            + '<td>' + (l.b.derniere ? dateLisible(l.b.derniere) : '—') + '</td></tr>';
        }).join('') + '</tbody></table></section>';
    }
    html += '<section class="bloc"><h3>Sauvegarde</h3>'
      + '<p class="discret">Les parties sont enregistrées uniquement dans ce navigateur, sur cet appareil. Exportez un fichier pour les sauvegarder ou les transférer.</p>'
      + '<div class="actions gauche"><button class="bouton" id="exporter">Exporter (JSON)</button>'
      + '<label class="bouton secondaire">Importer…<input type="file" id="importer" accept="application/json,.json" hidden></label></div></section>';
    vue.innerHTML = html;

    document.getElementById('exporter').onclick = function () {
      var blob = new Blob([Stockage.exporter()], { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'jds-parties-' + aujourdhui() + '.json';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    };
    document.getElementById('importer').onchange = function (e) {
      var f = e.target.files[0];
      if (!f) { return; }
      f.text().then(function (texte) {
        var r = Stockage.importer(texte);
        toast(r.ajoutees + ' partie(s) ajoutée(s), ' + r.maj + ' mise(s) à jour');
        vueStats();
      }).catch(function () { toast('Fichier illisible'); });
    };
  }

  // ---------- routeur ----------
  function router() {
    var h = location.hash.replace(/^#/, '');
    var morceaux = h.split('/');
    document.body.classList.toggle('sans-ajout', morceaux[0] === 'nouvelle' || morceaux[0] === 'partie');
    window.scrollTo(0, 0);
    switch (morceaux[0]) {
      case 'nouvelle': return vueFormulaire(null, morceaux[1]);
      case 'partie': {
        var p = Stockage.trouver(morceaux[1]);
        return p ? vueFormulaire(p) : (location.hash = '#parties');
      }
      case 'jeux': return vueLudotheque();
      case 'jeu': return vueJeu(morceaux[1]);
      case 'stats': return vueStats();
      default: return vueHistorique();
    }
  }
  window.addEventListener('hashchange', router);
  router();
})();
