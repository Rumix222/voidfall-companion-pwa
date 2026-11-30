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
 *   extensions   [{ id, nom }] — extensions possédées, cochables par partie
 *   resultats    issues possibles (défaut : Victoire / Défaite). Le 1er = victoire.
 *   enCours      issues qui ne sont pas une fin de partie (ex. 'Sauvegardée') :
 *                exclues du taux de victoire.
 *   score        null si le jeu n'a pas de score, sinon :
 *                  { libelle, sens: 'haut' | 'bas' (bas = plus petit est meilleur),
 *                    auto: function (config, resultat) -> nombre | null }
 *                `auto` calcule le score à partir des champs ; il reste modifiable.
 *   champs       configuration spécifique, chaque champ :
 *                  { id, libelle, type, options?, ext?, aide?, min?, max? }
 *                type :
 *                  'liste'       menu déroulant à options fixes
 *                  'suggestion'  texte libre + suggestions (options + valeurs déjà saisies)
 *                  'multi'       cases à cocher (plusieurs valeurs)
 *                  'nombre'      entier
 *                  'texte'       texte libre (pas de stats)
 *                  'case'        oui / non
 *                Une option peut être { v: 'Nom', ext: 'id-extension' } : elle
 *                n'est proposée que si cette extension est cochée pour la partie.
 *                Un champ entier peut aussi porter `ext`.
 *   stats        ids des champs ventilés dans les statistiques du jeu
 *                (défaut : tous les champs liste / suggestion / multi / case)
 */
(function (global) {
  'use strict';

  function n(v) { var x = Number(v); return isFinite(x) ? x : 0; }
  function rempli(v) { return v !== undefined && v !== null && v !== ''; }

  var JEUX = [
    {
      id: 'spirit-island',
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
        { id: 'plateau', libelle: 'Plateau', type: 'liste', options: [
          'A', 'B', 'C', 'D', { v: 'E', ext: 'jagged-earth' }, { v: 'F', ext: 'jagged-earth' }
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
          aide: 'Difficulté de l\'adversaire au niveau joué + modificateur du scénario.' },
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
      nom: 'Dune Imperium : Insurrection',
      couleur: '#b9792f',
      extensions: [{ id: 'lignee', nom: 'Lignée' }],
      score: { libelle: 'Points de victoire', sens: 'haut' },
      champs: [
        { id: 'chef', libelle: 'Chef', type: 'suggestion', options: [],
          aide: 'La liste se complète avec les chefs déjà saisis.' },
        { id: 'difficulte', libelle: 'Difficulté des rivaux', type: 'suggestion', options: [] },
        { id: 'rival1', libelle: 'Score rival 1', type: 'nombre', min: 0 },
        { id: 'rival2', libelle: 'Score rival 2', type: 'nombre', min: 0 },
        { id: 'manches', libelle: 'Manches jouées', type: 'nombre', min: 1 }
      ],
      stats: ['chef', 'difficulte']
    },

    {
      id: 'voidfall',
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
        { id: 'difficulte', libelle: 'Difficulté', type: 'suggestion', options: [] },
        { id: 'companion', libelle: 'Joué avec Voidfall Companion', type: 'case' }
      ],
      stats: ['maison', 'scenario', 'difficulte']
    },

    {
      id: 'ark-nova',
      nom: 'Ark Nova',
      couleur: '#2f8a7e',
      extensions: [],
      score: { libelle: 'Points', sens: 'haut',
        aide: 'Écart entre les pistes Conservation et Attrait.' },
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
      nom: 'Under Falling Skies',
      couleur: '#7d4f9e',
      extensions: [],
      score: null,
      champs: [
        { id: 'mode', libelle: 'Mode', type: 'liste', options: ['Partie simple', 'Campagne'] },
        { id: 'ville', libelle: 'Ville', type: 'suggestion', options: [] },
        { id: 'difficulte', libelle: 'Niveau de difficulté', type: 'nombre', min: 0 },
        { id: 'chapitre', libelle: 'Chapitre de campagne', type: 'nombre', min: 1 }
      ],
      stats: ['mode', 'ville', 'difficulte']
    },

    {
      id: 'sda-destin-communaute',
      nom: 'Le Seigneur des Anneaux : Le Destin de la Communauté',
      couleur: '#8a6a2c',
      extensions: [],
      score: null,
      champs: [
        { id: 'difficulte', libelle: 'Difficulté', type: 'suggestion', options: [] },
        { id: 'objectifs', libelle: 'Objectifs', type: 'texte' },
        { id: 'personnages', libelle: 'Personnages', type: 'texte' }
      ],
      stats: ['difficulte']
    },

    {
      id: '7e-continent',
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
      nom: 'Turing Machine',
      couleur: '#3c6d9e',
      extensions: [],
      resultats: ['Code trouvé', 'Échec'],
      score: { libelle: 'Vérifications utilisées', sens: 'bas' },
      champs: [
        { id: 'probleme', libelle: 'N° de problème', type: 'texte' },
        { id: 'mode', libelle: 'Mode', type: 'liste', options: ['Classique', 'Extrême', 'Cauchemar'] },
        { id: 'difficulte', libelle: 'Difficulté', type: 'liste', options: ['Facile', 'Standard', 'Difficile'] },
        { id: 'verificateurs', libelle: 'Vérificateurs', type: 'liste', options: ['4', '5', '6'] },
        { id: 'manches', libelle: 'Manches', type: 'nombre', min: 1 }
      ],
      stats: ['mode', 'difficulte', 'verificateurs']
    },

    {
      id: 'warps-edge',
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
      nom: 'Anachrony',
      couleur: '#7a7f8e',
      extensions: [{ id: 'fracture-du-temps', nom: 'Fracture of Time' }],
      score: { libelle: 'Points de victoire', sens: 'haut' },
      champs: [
        { id: 'voie', libelle: 'Voie', type: 'liste', options: ['Harmonie', 'Domination', 'Progrès', 'Salut'] },
        { id: 'chef', libelle: 'Chef', type: 'suggestion', options: [] },
        { id: 'face', libelle: 'Face du plateau', type: 'liste', options: ['A', 'B'] },
        { id: 'chronobot', libelle: 'Difficulté du Chronobot', type: 'suggestion', options: [] },
        { id: 'score_chronobot', libelle: 'Score du Chronobot', type: 'nombre', min: 0 }
      ],
      stats: ['voie', 'chef', 'chronobot']
    }
  ];

  global.JEUX = JEUX;
})(this);
