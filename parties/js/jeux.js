/**
 * jeux.js — catalogue de la ludothèque (JDS Parties)
 *
 * C'est LE fichier à modifier quand un jeu ou une extension arrive :
 * la liste des jeux possédés est figée dans le code, pas saisie dans l'appli.
 * Les parties déjà enregistrées ne sont pas touchées par une modification
 * ici (elles gardent leurs valeurs), tant que l'`id` du jeu ne change pas.
 *
 * Structure d'un jeu :
 *   id           identifiant stable (ne JAMAIS le changer une fois des parties saisies)
 *   nom          nom affiché
 *   couleur      teinte de la vignette
 *   image        (facultatif) photo de la boîte, ex. 'images/<id du jeu>.webp' — fichier
 *                dans parties/images/, à ajouter aussi à la liste du service-worker.js.
 *                Sans image, une illustration SVG est dessinée (js/visuels.js).
 *   extensions   [{ id, nom }] — extensions possédées, cochables par partie
 *   resultats    issues possibles (défaut : Victoire / Défaite). Le 1er = victoire.
 *   enCours      issues qui ne sont pas une fin de partie (ex. 'Sauvegardée') :
 *                exclues du taux de victoire.
 *   score        null si le jeu n'a pas de score, sinon :
 *                  { libelle, sens: 'haut' | 'bas' (bas = plus petit est meilleur),
 *                    negatif: true si le score peut être négatif (clavier avec signe moins),
 *                    auto: function (config, resultat) -> nombre | null }
 *                `auto` calcule le score à partir des champs ; il reste modifiable.
 *   champs       configuration spécifique, chaque champ :
 *                  { id, libelle, type, options?, ext?, aide?, min?, max? }
 *                type :
 *                  'liste'       menu déroulant à options fixes
 *                  'suggestion'  menu (options + valeurs déjà saisies) avec « Autre… »
 *                                pour taper une nouvelle valeur
 *                  'multi'       cases à cocher (plusieurs valeurs)
 *                  'nombre'      nombre (entier, ou pas de `step` si précisé, ex. 0.5)
 *                  'texte'       texte libre (pas de stats)
 *                  'case'        oui / non
 *                Une option peut être { v: 'Nom', ext: 'id-extension' } : elle
 *                n'est proposée que si cette extension est cochée pour la partie.
 *                Un champ entier peut aussi porter `ext`.
 *                Un champ 'nombre' peut porter `auto: function (config, partie)
 *                -> { valeur, detail } | null` : il est alors rempli tout seul
 *                (une saisie manuelle reste prioritaire), `autoAttente` étant le
 *                message affiché tant que le calcul est impossible.
 *                `section: 'resultat'` place le champ dans le bloc Résultat
 *                (sous le titre `titreResultat` du jeu) au lieu de Configuration.
 *   resultatAuto function (config, score) -> { resultat, detail } | null :
 *                résultat déduit de la saisie (ex. Voidfall contre le Néant),
 *                appliqué quand le verdict change ; `resultatAutoAttente` = message d'attente.
 *   stats       ids des champs ventilés dans les statistiques du jeu
 *                (défaut : tous les champs liste / suggestion / multi / case)
 */
(function (global) {
  'use strict';

  function n(v) { var x = Number(v); return isFinite(x) ? x : 0; }
  function rempli(v) { return v !== undefined && v !== null && v !== ''; }

  // Spirit Island — difficulté par niveau (0 à 6), d'après les panneaux d'adversaire.
  // À vérifier sur tes panneaux : les tables trouvées en ligne ne concordent pas toutes.
  var SI_DIFF_ADVERSAIRE = {
    'Brandenburg-Prussia': [1, 2, 4, 6, 7, 9, 10],
    'England':             [1, 3, 4, 6, 7, 9, 11],
    'Sweden':              [1, 2, 3, 5, 6, 7, 8],
    'France':              [2, 3, 5, 7, 8, 9, 10],
    'Habsburg Monarchy':   [2, 3, 5, 6, 8, 9, 10],
    'Russia':              [1, 3, 4, 6, 7, 9, 11]
  };
  // Modificateur de difficulté des scénarios (Second Wave : ±1 selon la partie précédente, compté +1).
  var SI_DIFF_SCENARIO = {
    'Aucun': 0, 'Blitz': 0, 'Guard the Isle\'s Heart': 0, 'Rituals of Terror': 3,
    'Dahan Insurrection': 4, 'Second Wave': 1, 'Powers Long Forgotten': 1, 'Ward the Shores': 2,
    'Rituals of the Destroying Flame': 3, 'Elemental Invocation': 1, 'Despicable Theft': 2,
    'The Great River': 3
  };
  var SI_THEMATIQUE = 'Thématique Nord-Est';

  // Le Destin de la Communauté — 13 personnages et 24 objectifs (règles du jeu, 2025)
  var SDA_FRODON = 'Frodon & Sam';
  var SDA_PERSONNAGES = ['Aragorn', 'Arwen', 'Boromir', 'Éomer', 'Éowyn', 'Faramir', SDA_FRODON,
    'Galadriel', 'Gandalf', 'Gimli', 'Gollum', 'Legolas', 'Merry & Pippin'];
  var SDA_OBJECTIFS = ['Destroy the One Ring', 'Attain the Blessing of the Elves', '"Saruman, Your Staff Is Broken"',
    'Challenge Sauron', 'Confront the Balrog', 'Oathbreakers Fulfill Their Duty', 'Subdue Umbar',
    'Ride with the Éored', 'Free Théoden\'s Mind', 'Deal with Freca\'s Heirs', 'Shieldmaiden No Longer',
    '"That Makes Six!"', 'Arwen Unfurls the Banner', 'Lay Bare the Pits', 'Bring Light to Mirkwood',
    'Boromir Reclaims His Honor', 'Secure the Crossing of the Anduin', 'Unseat Denethor',
    'Infiltrate Minas Morgul', 'Avenge Balin!', 'Lift Shadow from Dwarven Lands', 'Rangers Secure Eriador',
    'Hobbits Pledge Their Loyalty', 'Shelob\'s Lair'];
  var SDA_VRAI_SOLO = 'Vrai solo (Frodon & Sam + 4)';
  var SDA_DEUX_MAINS = 'Deux mains (2 × 2 personnages)';

  // Feuille de score (js/feuille.js) : la 1re colonne est la tienne, les suivantes les adversaires.
  function scoreFeuille(def) {
    return function (c) { return c[def.id] ? global.JDS_Feuille.totaux(def, c[def.id])[0] : null; };
  }
  // Victoire si ton total dépasse celui de chaque adversaire ; égalité : à départager à la main.
  function verdictFeuille(def, departage) {
    return function (c) {
      if (!c[def.id]) { return null; }
      var t = global.JDS_Feuille.totaux(def, c[def.id]);
      var moi = t[0], autres = t.slice(1), meilleur = Math.max.apply(null, autres);
      var detail = 'Toi ' + moi + ', ' + (autres.length > 1 ? 'rivaux ' + autres.join(' et ') : 'adversaire ' + autres[0]) + ' : ';
      if (moi > meilleur) { return { resultat: 'Victoire', detail: detail + 'victoire.' }; }
      if (moi < meilleur) { return { resultat: 'Défaite', detail: detail + 'défaite.' }; }
      return { resultat: null, detail: detail + 'égalité, ' + departage };
    };
  }

  // Anachrony — feuille de score solo (toi contre le Chronobot ou le Chronossus).
  var ANACHRONY_FEUILLE = {
    id: 'feuille', libelle: 'Feuille de score', type: 'feuille', section: 'resultat',
    colonnes: [{ nom: 'Toi' }, { nom: 'Adversaire', champ: 'adversaire' }],
    groupes: [
      { titre: 'Points', sousTotal: 'Sous-total', lignes: [
        { id: 'batiments', libelle: 'Bâtiments' },
        { id: 'superprojets', libelle: 'Superprojets' },
        { id: 'anomalies', libelle: 'Anomalies' },
        { id: 'voyage', libelle: 'Voyage temporel' },
        { id: 'moral', libelle: 'Moral' },
        { id: 'percees', libelle: 'Percées' },
        { id: 'jetons_pv', libelle: 'Jetons PV' },
        { id: 'distorsion', libelle: 'Tuiles de distorsion (points retirés)', signe: -1 }
      ] },
      { titre: 'Conditions de fin de partie', sousTotal: 'Sous-total', lignes: [
        { id: 'fin1', libelle: 'Condition 1' },
        { id: 'fin2', libelle: 'Condition 2' },
        { id: 'fin3', libelle: 'Condition 3' },
        { id: 'fin4', libelle: 'Condition 4' },
        { id: 'fin5', libelle: 'Condition 5' }
      ] }
    ]
  };

  // Dune Imperium : Insurrection — chefs (Insurrection + Lignée), pour toi comme pour les rivaux
  var DUNE_CHEFS = [
    // Insurrection (9 chefs)
    'Muad\'Dib', 'Empereur Shaddam Corrino IV', 'Princesse Irulan', 'Dame Margot Fenring',
    'Feyd-Rautha Harkonnen', 'Gurney Halleck', 'Dame Jessica', 'Dame Amber Metulli', 'Staban Tuek',
    // Lignée (9 chefs, dont Kota Odax réservé au module Tech)
    { v: 'Chani', ext: 'lignee' },
    { v: 'Comte Hasimir Fenring', ext: 'lignee' },
    { v: 'Duncan Idaho', ext: 'lignee' },
    { v: 'Esmar Tuek', ext: 'lignee' },
    { v: 'Gaius Helen Mohiam', ext: 'lignee' },
    { v: 'Kota Odax of Ix', ext: 'lignee' },
    { v: 'Liet Kynes', ext: 'lignee' },
    { v: 'Piter De Vries', ext: 'lignee' },
    { v: 'Steersman Y\'rkoon', ext: 'lignee' }
  ];
  // Feuille de score : une colonne pour toi, une par rival (voir js/feuille.js).
  var DUNE_FEUILLE = {
    id: 'feuille', libelle: 'Feuille de score', type: 'feuille', section: 'resultat',
    colonnes: [{ nom: 'Toi' }, { nom: 'Rival 1', champ: 'rival1_chef' }, { nom: 'Rival 2', champ: 'rival2_chef' }],
    groupes: [
      { titre: 'Piste de score', sousTotal: 'Sous-total piste', lignes: [
        { id: 'influence', libelle: 'Factions à 2 d\'Influence' },
        { id: 'alliances', libelle: 'Alliances de faction' },
        { id: 'epice', libelle: 'L\'Épice doit couler' },
        { id: 'conflits', libelle: 'Récompenses de conflit' },
        { id: 'icones', libelle: 'Icônes de bataille' },
        { id: 'intrigues', libelle: 'Effets d\'Intrigue' },
        { id: 'imperium', libelle: 'Effets de cartes Imperium' },
        { id: 'autres', libelle: 'Autres' }
      ] },
      { titre: 'Rivaux uniquement', lignes: [
        { id: 'depense', libelle: 'Dépense de ressources', colonnes: [1, 2] }
      ] },
      { titre: 'Fin de partie', sousTotal: 'Sous-total fin de partie', lignes: [
        { id: 'icone_joker', libelle: 'Icône de bataille joker' },
        { id: 'intrigues_fin', libelle: 'Intrigues de fin de partie' }
      ] },
      { titre: 'Informations', info: true, lignes: [
        { id: 'maitre_armes', libelle: 'Maître d\'armes', type: 'case' },
        { id: 'haut_conseil', libelle: 'Haut Conseil', type: 'case' }
      ] }
    ]
  };

  // Voidfall — barème de l'Influence du Néant en fin de partie solo
  // (repris de voidfall/js/scoreService.js, BAREME, et scoreVueService.js pour les libellés).
  var VF_POSTES_NEANT = [
    { id: 'secteurs_faille', libelle: 'Secteurs de Faille sur le plateau', court: 'Failles', points: 30 },
    { id: 'refuges_incomplets', libelle: 'Refuges incomplets', court: 'Refuges', points: 20 },
    { id: 'catastrophes', libelle: 'Jetons Catastrophe (plateau Crise)', court: 'Catastrophes', points: 20 },
    { id: 'gardiens', libelle: 'Jetons Gardien (plateau central)', court: 'Gardiens', points: 10 },
    { id: 'technologies_consumees', libelle: 'Cartes Technologie Consumée', court: 'Technologies', points: 5 },
    { id: 'crises_permanentes', libelle: 'Cartes Crise permanente', court: 'Crises', points: 5 },
    { id: 'maisons_dechues', libelle: 'Cartes Maison Déchue sur des secteurs', court: 'Maisons déchues', points: 3 },
    { id: 'corruption', libelle: 'Jetons Corruption (tous emplacements)', court: 'Corruption', points: 2 },
    { id: 'population_neant', libelle: 'Population dans les secteurs du Néant', court: 'Population', points: 1 }
  ];

  var JEUX = [
    {
      id: 'spirit-island',
      image: 'images/spirit-island.webp',
      nom: 'Spirit Island',
      couleur: '#3f7a4a',
      extensions: [
        { id: 'branches-griffes', nom: 'Branches et Griffes' },
        { id: 'jagged-earth', nom: 'Jagged Earth' }
      ],
      score: {
        libelle: 'Score',
        sens: 'haut',
        // Règle officielle de score (solo) :
        //  victoire : 5 × difficulté + 10 + 2 × cartes Invasion restant dans le paquet
        //  défaite  : 2 × difficulté + 1 × carte Invasion hors du paquet
        //  puis + 1 par Dahan, − 1 par Fléau sur l'île
        auto: function (c, resultat) {
          if (!rempli(c.difficulte)) { return null; }
          var base = resultat === 'Victoire'
            ? 5 * n(c.difficulte) + 10 + 2 * n(c.cartes_restantes)
            : 2 * n(c.difficulte) + n(c.cartes_jouees);
          return base + n(c.dahan) - n(c.fleau);
        }
      },
      champs: [
        { id: 'esprit', libelle: 'Esprit', type: 'suggestion', options: [
          'Lightning\'s Swift Strike', 'River Surges in Sunlight', 'Vital Strength of the Earth',
          'Shadows Flicker Like Flame', 'Thunderspeaker', 'A Spread of Rampant Green',
          'Ocean\'s Hungry Grasp', 'Bringer of Dreams and Nightmares',
          { v: 'Keeper of the Forbidden Wilds', ext: 'branches-griffes' },
          { v: 'Sharp Fangs Behind the Leaves', ext: 'branches-griffes' },
          { v: 'Volcano Looming High', ext: 'jagged-earth' },
          { v: 'Shifting Memory of Ages', ext: 'jagged-earth' },
          { v: 'Stone\'s Unyielding Defiance', ext: 'jagged-earth' },
          { v: 'Vengeance as a Burning Plague', ext: 'jagged-earth' },
          { v: 'Lure of the Deep Wilderness', ext: 'jagged-earth' },
          { v: 'Many Minds Move as One', ext: 'jagged-earth' },
          { v: 'Grinning Trickster Stirs Up Trouble', ext: 'jagged-earth' },
          { v: 'Shroud of Silent Mist', ext: 'jagged-earth' },
          { v: 'Starlight Seeks Its Form', ext: 'jagged-earth' },
          { v: 'Fractured Days Split the Sky', ext: 'jagged-earth' }
        ] },
        // Plateaux thématiques : en solo, seule la configuration Nord-Est est prévue par les règles.
        { id: 'plateau', libelle: 'Plateau', type: 'liste', options: [
          'A', 'B', 'C', 'D', { v: 'E', ext: 'jagged-earth' }, { v: 'F', ext: 'jagged-earth' },
          SI_THEMATIQUE
        ] },
        { id: 'adversaire', libelle: 'Adversaire', type: 'liste', options: [
          'Aucun', 'Brandenburg-Prussia', 'England', 'Sweden',
          { v: 'France', ext: 'branches-griffes' },
          { v: 'Habsburg Monarchy', ext: 'jagged-earth' },
          { v: 'Russia', ext: 'jagged-earth' }
        ] },
        { id: 'niveau', libelle: 'Niveau d\'adversaire', type: 'nombre', min: 0, max: 6 },
        { id: 'scenario', libelle: 'Scénario', type: 'liste', options: [
          'Aucun', 'Blitz', 'Guard the Isle\'s Heart', 'Rituals of Terror', 'Dahan Insurrection',
          { v: 'Second Wave', ext: 'branches-griffes' },
          { v: 'Powers Long Forgotten', ext: 'branches-griffes' },
          { v: 'Ward the Shores', ext: 'branches-griffes' },
          { v: 'Rituals of the Destroying Flame', ext: 'branches-griffes' },
          { v: 'Elemental Invocation', ext: 'jagged-earth' },
          { v: 'Despicable Theft', ext: 'jagged-earth' },
          { v: 'The Great River', ext: 'jagged-earth' }
        ] },
        { id: 'evenements', libelle: 'Cartes Événement', type: 'case', ext: 'branches-griffes' },
        { id: 'difficulte', libelle: 'Difficulté totale', type: 'nombre', min: 0,
          autoAttente: 'Calcul automatique : choisissez l\'adversaire (et son niveau).',
          // Adversaire au niveau joué + scénario + plateau thématique
          // (+1 avec Branches et Griffes, +3 sans).
          auto: function (c, partie) {
            if (!c.adversaire) { return null; }
            var morceaux = [], total = 0;
            if (c.adversaire === 'Aucun') {
              morceaux.push('sans adversaire 0');
            } else {
              var table = SI_DIFF_ADVERSAIRE[c.adversaire];
              if (!table || !rempli(c.niveau) || c.niveau < 0 || c.niveau > 6) { return null; }
              total += table[c.niveau];
              morceaux.push(c.adversaire + ' niv. ' + c.niveau + ' = ' + table[c.niveau]);
            }
            if (c.scenario && SI_DIFF_SCENARIO[c.scenario]) {
              total += SI_DIFF_SCENARIO[c.scenario];
              morceaux.push(c.scenario + ' +' + SI_DIFF_SCENARIO[c.scenario]);
            }
            if (c.plateau === SI_THEMATIQUE) {
              var bonus = partie && (partie.extensions || []).indexOf('branches-griffes') !== -1 ? 1 : 3;
              total += bonus;
              morceaux.push('thématique +' + bonus);
            }
            return { valeur: total, detail: morceaux.join(', ') };
          } },
        { id: 'cartes_restantes', libelle: 'Cartes Invasion restant dans le paquet', type: 'nombre', min: 0,
          aide: 'Pour le score en cas de victoire.' },
        { id: 'cartes_jouees', libelle: 'Cartes Invasion hors du paquet', type: 'nombre', min: 0,
          aide: 'Pour le score en cas de défaite (défausse + plateau).' },
        { id: 'dahan', libelle: 'Dahan sur l\'île', type: 'nombre', min: 0 },
        { id: 'fleau', libelle: 'Fléau sur l\'île', type: 'nombre', min: 0 }
      ],
      stats: ['esprit', 'adversaire', 'niveau', 'scenario', 'plateau']
    },

    {
      id: 'dune-imperium-insurrection',
      image: 'images/dune-imperium-insurrection.webp',
      nom: 'Dune Imperium : Insurrection',
      couleur: '#b9792f',
      extensions: [{ id: 'lignee', nom: 'Lignée' }],
      score: {
        libelle: 'Points de victoire', sens: 'haut',
        auto: scoreFeuille(DUNE_FEUILLE)
      },
      champs: [
        { id: 'chef', libelle: 'Ton chef', type: 'suggestion', options: DUNE_CHEFS },
        { id: 'rival1_chef', libelle: 'Rival 1', type: 'suggestion', options: DUNE_CHEFS },
        { id: 'rival2_chef', libelle: 'Rival 2', type: 'suggestion', options: DUNE_CHEFS },
        { id: 'difficulte', libelle: 'Difficulté des rivaux', type: 'suggestion', options: [] },
        { id: 'manches', libelle: 'Manches jouées', type: 'nombre', min: 1 },
        DUNE_FEUILLE
      ],
      titreResultat: 'Feuille de score',
      resultatAuto: verdictFeuille(DUNE_FEUILLE, 'départage à l\'Épice, puis Solari, Eau, troupes en garnison.'),
      resultatAutoAttente: 'Le résultat se déduit des totaux de la feuille de score.',
      stats: ['chef', 'rival1_chef', 'rival2_chef', 'difficulte']
    },

    {
      id: 'voidfall',
      image: 'images/voidfall.webp',
      nom: 'Voidfall',
      couleur: '#4b5bb0',
      extensions: [],
      score: { libelle: 'Influence', sens: 'haut' },
      champs: [
        { id: 'maison', libelle: 'Maison', type: 'liste', options: [
          'Thegwyn', 'Valnis', 'Zenor', 'Yarvek', 'Astoran', 'Cortozaar', 'Fenrax',
          'Shiveus', 'Nervo', 'Novaris', 'Belitan', 'Dunlork', 'Kradmor', 'Marqualos'
        ] },
        { id: 'scenario', libelle: 'Scénario', type: 'liste', options: ['Première ligne', 'Ultime résistance'] },
        { id: 'difficulte', libelle: 'Difficulté (Influence de base du Néant)', type: 'liste', options: ['60', '100', '140'] },
        { id: 'companion', libelle: 'Joué avec Voidfall Companion', type: 'case' }
      ].concat(VF_POSTES_NEANT.map(function (p) {
        return { id: p.id, libelle: p.libelle + ' (×' + p.points + ')', type: 'nombre', min: 0, section: 'resultat' };
      })).concat([
        { id: 'influence_neant', libelle: 'Influence du Néant', type: 'nombre', min: 0, section: 'resultat',
          autoAttente: 'Calcul automatique : choisissez la difficulté dans la configuration.',
          auto: function (c) {
            if (!rempli(c.difficulte)) { return null; }
            var total = n(c.difficulte), morceaux = ['base ' + total];
            VF_POSTES_NEANT.forEach(function (p) {
              if (n(c[p.id])) { total += n(c[p.id]) * p.points; morceaux.push(p.court + ' ' + n(c[p.id]) * p.points); }
            });
            return { valeur: total, detail: morceaux.join(' + ') };
          } }
      ]),
      titreResultat: 'Influence du Néant',
      // Règle solo : il faut STRICTEMENT dépasser l'Influence du Néant (égalité = défaite).
      resultatAuto: function (c, score) {
        if (!rempli(c.influence_neant) || !rempli(score)) { return null; }
        var gagne = Number(score) > Number(c.influence_neant);
        return {
          resultat: gagne ? 'Victoire' : 'Défaite',
          detail: 'Ton Influence ' + score + ' contre ' + c.influence_neant + ' pour le Néant : '
            + (gagne ? 'victoire.' : Number(score) === Number(c.influence_neant) ? 'égalité, donc défaite.' : 'défaite.')
        };
      },
      resultatAutoAttente: 'Le résultat se déduit de ton Influence et de celle du Néant.',
      stats: ['maison', 'scenario', 'difficulte']
    },

    {
      id: 'ark-nova',
      image: 'images/ark-nova.webp',
      nom: 'Ark Nova',
      couleur: '#2f8a7e',
      extensions: [],
      score: { libelle: 'Points', sens: 'haut', negatif: true,
        aide: 'Écart entre les pistes Conservation et Attrait (peut être négatif).' },
      champs: [
        { id: 'plan', libelle: 'Plan de zoo', type: 'liste', options: [
          'Plan A', 'Plan 0', 'Plan 1', 'Plan 2', 'Plan 3', 'Plan 4', 'Plan 5', 'Plan 6', 'Plan 7', 'Plan 8'
        ] },
        { id: 'attrait', libelle: 'Attrait final', type: 'nombre', min: 0 },
        { id: 'conservation', libelle: 'Conservation finale', type: 'nombre', min: 0 },
        { id: 'manches', libelle: 'Manches jouées', type: 'nombre', min: 1 }
      ],
      stats: ['plan']
    },

    {
      id: 'under-falling-skies',
      image: 'images/under-falling-skies.webp',
      nom: 'Under Falling Skies',
      couleur: '#7d4f9e',
      extensions: [],
      score: null,
      // Le livret de règles ne nomme que les 3 villes de départ : les villes,
      // personnages et scénarios de campagne sont dans les paquets scellés.
      // Ils s'ajoutent au menu dès qu'on les saisit une fois (« Autre… »).
      champs: [
        { id: 'mode', libelle: 'Mode', type: 'liste', options: ['Partie simple', 'Campagne'] },
        { id: 'chapitre', libelle: 'Chapitre de campagne', type: 'liste', options: ['1', '2', '3', '4'] },
        { id: 'campagne', libelle: 'Nom de la campagne', type: 'suggestion', options: [] },
        { id: 'ville', libelle: 'Ville', type: 'suggestion', options: ['Roswell', 'New York', 'Washington'] },
        { id: 'ville_endommagee', libelle: 'Ville endommagée (2e essai)', type: 'case' },
        { id: 'scenario', libelle: 'Scénario', type: 'suggestion', options: [] },
        { id: 'personnage', libelle: 'Personnage', type: 'suggestion', options: [] },
        { id: 'personnages_ameliores', libelle: 'Personnages côté amélioré', type: 'nombre', min: 0 },
        { id: 'personnages_normaux', libelle: 'Personnages côté normal', type: 'nombre', min: 0 },
        { id: 'menace', libelle: 'Niveau de menace (tuiles Ciel côté Menace)', type: 'nombre', min: 0,
          aide: '0 = facile, 1 = standard, jusqu\'à 4. En comptant les tuiles avancées : nombre d\'étoiles noires du ciel.' },
        { id: 'difficulte', libelle: 'Difficulté', type: 'nombre', step: 0.5,
          autoAttente: 'Calcul automatique : renseignez le niveau de menace.',
          // Règle « Pimentez vos parties » : étoiles noires (ciel + 1 par scénario)
          // − étoiles jaunes (1 par personnage amélioré, ½ par ville endommagée
          // et par personnage non amélioré).
          auto: function (c) {
            if (!rempli(c.menace)) { return null; }
            var total = n(c.menace), morceaux = ['menace ' + n(c.menace)];
            if (rempli(c.scenario)) { total += 1; morceaux.push('scénario +1'); }
            if (n(c.personnages_ameliores)) { total -= n(c.personnages_ameliores); morceaux.push('améliorés −' + n(c.personnages_ameliores)); }
            if (n(c.personnages_normaux)) { total -= n(c.personnages_normaux) / 2; morceaux.push('normaux −' + n(c.personnages_normaux) / 2); }
            if (c.ville_endommagee) { total -= 0.5; morceaux.push('ville endommagée −0,5'); }
            return { valeur: total, detail: morceaux.join(', ') };
          } }
      ],
      stats: ['mode', 'ville', 'menace', 'scenario', 'personnage', 'chapitre']
    },

    {
      id: 'sda-destin-communaute',
      image: 'images/sda-destin-communaute.webp',
      nom: 'Le Seigneur des Anneaux : Le Destin de la Communauté',
      couleur: '#8a6a2c',
      extensions: [],
      score: null,
      // Modes solo : « Vrai solo » (règle officielle : Frodon & Sam + 4 personnages,
      // jeton solo) ou « Deux mains » (règles à 2 joueurs jouées seul : 2 × 2 personnages).
      // Noms des objectifs laissés en anglais (noms français officiels non vérifiés).
      champs: [
        { id: 'mode', libelle: 'Mode solo', type: 'liste', options: [SDA_VRAI_SOLO, SDA_DEUX_MAINS], defaut: SDA_VRAI_SOLO },
        { id: 'difficulte', libelle: 'Difficulté', type: 'liste',
          options: ['Introduction', 'Standard', 'Héroïque', 'Épique', 'Légendaire'],
          aide: 'Introduction/Standard : 4 objectifs · Héroïque/Épique : 5 · Légendaire : 6.' },
        { id: 'scenario', libelle: 'Scénario', type: 'suggestion', options: [
          'First Game', 'Keep the Darkness at Bay', 'Riders of Rohan', 'Fate of the Elves',
          'Sons of the Steward', 'No Hero Too Small', 'Objectifs tirés au hasard'
        ] },
        { id: 'personnages_solo', libelle: 'Personnages (en plus de Frodon & Sam)', type: 'multi',
          options: SDA_PERSONNAGES.filter(function (p) { return p !== SDA_FRODON; }),
          si: { champ: 'mode', valeur: SDA_VRAI_SOLO },
          aide: 'Frodon & Sam sont toujours joués : coche les 4 autres personnages.' },
        { id: 'main1', libelle: 'Main 1 (2 personnages)', type: 'multi', options: SDA_PERSONNAGES,
          si: { champ: 'mode', valeur: SDA_DEUX_MAINS } },
        { id: 'main2', libelle: 'Main 2 (2 personnages)', type: 'multi', options: SDA_PERSONNAGES,
          si: { champ: 'mode', valeur: SDA_DEUX_MAINS },
          aide: 'Frodon & Sam doivent être dans l\'une des mains (objectif Destroy the One Ring).' },
        { id: 'objectifs', libelle: 'Objectifs', type: 'multi', options: SDA_OBJECTIFS,
          defaut: ['Destroy the One Ring'] }
      ],
      stats: ['mode', 'difficulte', 'scenario', 'personnages_solo', 'objectifs']
    },

    {
      id: '7e-continent',
      image: 'images/7e-continent.webp',
      nom: 'The 7th Continent',
      couleur: '#4d7f2b',
      extensions: [],
      resultats: ['Malédiction levée', 'Échec', 'Abandon', 'Sauvegardée'],
      enCours: ['Sauvegardée'],
      score: null,
      champs: [
        { id: 'malediction', libelle: 'Malédiction', type: 'suggestion', options: [] },
        { id: 'personnage', libelle: 'Personnage', type: 'suggestion', options: [] },
        { id: 'difficulte', libelle: 'Difficulté', type: 'liste', options: ['Normale', 'Facile (cartes Action en plus)'] },
        { id: 'sessions', libelle: 'Nombre de sessions', type: 'nombre', min: 1 }
      ],
      stats: ['malediction', 'personnage']
    },

    {
      id: 'sda-jce',
      image: 'images/sda-jce.webp',
      nom: 'Le Seigneur des Anneaux : JCE',
      couleur: '#6b5a3a',
      extensions: [],
      score: {
        libelle: 'Score', sens: 'bas',
        // Règle officielle : menace finale + coût de menace des héros éliminés
        //  + dégâts sur les héros restants + 10 × manches − points de victoire.
        auto: function (c) {
          if (!rempli(c.menace) || !rempli(c.manches)) { return null; }
          return n(c.menace) + n(c.cout_heros_morts) + n(c.degats_heros)
            + 10 * n(c.manches) - n(c.points_victoire);
        }
      },
      champs: [
        { id: 'scenario', libelle: 'Scénario', type: 'suggestion', options: [] },
        { id: 'mode', libelle: 'Mode', type: 'liste', options: ['Normal', 'Facile', 'Cauchemar'] },
        { id: 'heros', libelle: 'Héros', type: 'texte' },
        { id: 'deck', libelle: 'Deck', type: 'suggestion', options: [] },
        { id: 'menace', libelle: 'Menace finale', type: 'nombre', min: 0 },
        { id: 'cout_heros_morts', libelle: 'Coût de menace des héros éliminés', type: 'nombre', min: 0 },
        { id: 'degats_heros', libelle: 'Dégâts sur les héros restants', type: 'nombre', min: 0 },
        { id: 'manches', libelle: 'Manches', type: 'nombre', min: 1 },
        { id: 'points_victoire', libelle: 'Points de victoire', type: 'nombre', min: 0 }
      ],
      stats: ['scenario', 'mode', 'deck']
    },

    {
      id: 'ravel',
      image: 'images/ravel.webp',
      nom: 'R.A.V.E.L.',
      couleur: '#a8483f',
      extensions: [],
      resultats: ['Résolu', 'Non résolu'],
      score: null,
      champs: [
        { id: 'puzzle', libelle: 'Puzzle / défi', type: 'suggestion', options: [] },
        { id: 'difficulte', libelle: 'Difficulté', type: 'suggestion', options: [] },
        { id: 'coups', libelle: 'Coups', type: 'nombre', min: 0 }
      ],
      stats: ['difficulte']
    },

    {
      id: 'turing-machine',
      image: 'images/turing-machine.webp',
      nom: 'Turing Machine',
      couleur: '#3c6d9e',
      extensions: [],
      resultats: ['Code trouvé', 'Échec'],
      score: { libelle: 'Questions posées', sens: 'bas',
        aide: 'Nombre total de vérifications (questions) utilisées.' },
      // Le champ 'turing' (js/turing.js) propose un problème de la compilation
      // selon la difficulté et le nombre de vérificateurs, et affiche les cartes.
      champs: [
        { id: 'difficulte', libelle: 'Difficulté', type: 'liste', options: ['Facile', 'Standard', 'Difficile'] },
        { id: 'verificateurs', libelle: 'Vérificateurs (cartes)', type: 'liste', options: ['4', '5', '6'] },
        { id: 'mode', libelle: 'Mode', type: 'liste', options: ['Classique', 'Extrême', 'Cauchemar'] },
        { id: 'probleme', libelle: 'Problème', type: 'turing' },
        { id: 'manches', libelle: 'Manches jouées', type: 'nombre', min: 1, section: 'resultat' }
      ],
      titreResultat: 'Contre la Machine',
      // On bat la Machine en trouvant le code en moins de manches,
      // ou à manches égales avec moins de questions.
      resultatAuto: function (c, score) {
        var p = global.JDS_Turing && global.JDS_Turing.trouver(c.probleme);
        if (!p || !p.machine || !rempli(c.manches) || !rempli(score)) { return null; }
        var m = p.machine.split('/').map(Number);
        var bat = c.manches < m[0] || (c.manches === m[0] && score < m[1]);
        var egal = c.manches === m[0] && score === m[1];
        return { resultat: null, detail: 'Machine : ' + m[0] + ' manches / ' + m[1] + ' questions. Toi : '
          + c.manches + ' / ' + score + ' → ' + (bat ? 'Machine battue !' : egal ? 'égalité avec la Machine.' : 'la Machine fait mieux.') };
      },
      resultatAutoAttente: 'Renseigne tes manches et tes questions pour te comparer à la Machine.',
      stats: ['difficulte', 'verificateurs', 'mode']
    },

    {
      id: 'warps-edge',
      image: 'images/warps-edge.webp',
      nom: 'Warp\'s Edge',
      couleur: '#2b7fa8',
      extensions: [
        { id: 'viren-invasion', nom: 'Viren Invasion' },
        { id: 'anomaly', nom: 'Anomaly' }
      ],
      score: null,
      champs: [
        { id: 'vaisseau', libelle: 'Chasseur stellaire', type: 'suggestion', options: [] },
        { id: 'vaisseau_mere', libelle: 'Vaisseau-mère', type: 'suggestion', options: [] },
        { id: 'difficulte', libelle: 'Difficulté', type: 'suggestion', options: [] },
        { id: 'defis', libelle: 'Cartes Défi', type: 'texte', ext: 'anomaly' },
        { id: 'boucles', libelle: 'Boucles temporelles utilisées', type: 'nombre', min: 0 }
      ],
      stats: ['vaisseau', 'vaisseau_mere', 'difficulte']
    },

    {
      id: 'anachrony',
      image: 'images/anachrony.webp',
      nom: 'Anachrony',
      couleur: '#7a7f8e',
      extensions: [{ id: 'fracture-du-temps', nom: 'Fracture of Time' }],
      score: { libelle: 'Points de victoire', sens: 'haut', auto: scoreFeuille(ANACHRONY_FEUILLE) },
      champs: [
        { id: 'adversaire', libelle: 'Adversaire', type: 'liste', options: ['Chronobot', 'Chronossus'], defaut: 'Chronobot' },
        { id: 'voie', libelle: 'Voie', type: 'liste', options: ['Harmonie', 'Domination', 'Progrès', 'Salut'] },
        { id: 'chef', libelle: 'Chef', type: 'suggestion', options: [] },
        { id: 'face', libelle: 'Face du plateau', type: 'liste', options: ['A', 'B'] },
        // id historique « chronobot » conservé : vaut pour les deux adversaires.
        { id: 'chronobot', libelle: 'Difficulté de l\'adversaire', type: 'suggestion', options: [] },
        ANACHRONY_FEUILLE
      ],
      titreResultat: 'Feuille de score',
      resultatAuto: verdictFeuille(ANACHRONY_FEUILLE, 'à départager selon les règles.'),
      resultatAutoAttente: 'Le résultat se déduit des totaux de la feuille de score.',
      stats: ['adversaire', 'voie', 'chef', 'chronobot']
    }
  ];

  global.JEUX = JEUX;
})(this);
