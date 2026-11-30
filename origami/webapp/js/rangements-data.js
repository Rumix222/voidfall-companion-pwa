/*
 * Rangements de jeux : description des boîtes et des éléments origami qu'on y range.
 *
 * Repère (en mm), boîte vue de dessus :
 *   x : le long de la LONGUEUR de la boîte (0 = paroi de largeur côté gauche)
 *   y : le long de la LARGEUR de la boîte  (0 = paroi du fond)
 *   z : la hauteur (0 = fond de la boîte)
 *
 * Chaque élément :
 *   nom       — libellé court
 *   contenu   — ce qu'on range dedans
 *   origami   — type de gabarit ('modamasu' ou 'pochette' ; null si l'élément
 *               n'est pas un origami, ex. un livret ou un plateau posé à plat)
 *   couvercle — true si on plie aussi un couvercle ModaMasu
 *   dims      — { l, w, h } dimensions de l'élément fini, l suivant x, w suivant y
 *   pos       — { x, y, z } coin bas-avant-gauche de l'élément dans la boîte
 *   etage     — numéro d'étage (1 = fond)
 */
(function (global) {
  'use strict';

  // Petite aide pour aligner N éléments identiques à la suite le long d'un axe.
  function enLigne(n, modele, axe, depart) {
    const pas = axe === 'x' ? modele.dims.l : modele.dims.w;
    const out = [];
    for (let i = 0; i < n; i++) {
      const pos = Object.assign({}, modele.pos);
      pos[axe] = depart + i * pas;
      out.push(Object.assign({}, modele, { id: `${modele.id}-${i + 1}`, nom: `${modele.nom} ${i + 1}`, pos }));
    }
    return out;
  }

  const RANGEMENTS = [
    {
      id: 'anachrony',
      nom: 'Anachrony',
      boite: { longueur: 340, largeur: 253, hauteur: 55 },
      enCours: true,
      notes: [
        'Description en cours : seul le premier étage est commencé.',
        'Les 3 boîtes de bâtiments sont alignées sur toute la largeur, côté 84 mm contre la paroi : 3 x 84 = 252 mm pour 253 mm disponibles (1 mm de jeu), 50 mm de profondeur.',
      ],
      elements: [
        ...enLigne(3, {
          id: 'batiments',
          nom: 'Bâtiments',
          contenu: 'Bâtiments',
          origami: 'modamasu',
          couvercle: false,
          dims: { l: 50, w: 84, h: 35 },
          pos: { x: 0, y: 0, z: 0 },
          etage: 1,
          couleur: '#c98a3d',
        }, 'y', 0),
      ],
    },
    { id: 'dune-insurrection', nom: 'Dune Imperium Insurrection', aVenir: true },
    { id: 'voidfall', nom: 'Voidfall', aVenir: true },
  ];

  global.OrigamiRangements = RANGEMENTS;
})(window);
