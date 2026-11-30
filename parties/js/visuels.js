/**
 * visuels.js — illustrations des jeux (JDS Parties)
 *
 * Chaque jeu a une petite illustration originale en SVG (motif évoquant son
 * thème, sur un dégradé de sa couleur). Pour utiliser une vraie photo de la
 * boîte à la place, déposer un fichier dans parties/images/ et renseigner
 * `image: 'images/<fichier>'` sur le jeu dans jeux.js.
 *
 * JDS_Visuels.couverture(jeu, classe) -> html (image si fournie, sinon SVG)
 */
(function (global) {
  'use strict';

  var B = 'fill="none" stroke="rgba(255,255,255,.85)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"';
  var P = 'fill="rgba(255,255,255,.85)"';
  var D = 'fill="rgba(255,255,255,.18)"';

  // Motifs dessinés dans une zone 160 × 100.
  var MOTIFS = {
    'spirit-island':
      '<path ' + D + ' d="M18 78c18-10 34-14 52-10s30 2 44-6 26-6 32 2v36H18z"/>'
      + '<path ' + B + ' d="M80 50a6 6 0 1 1 6 6 12 12 0 1 1-12-12 18 18 0 1 1 18 18"/>'
      + '<path ' + B + ' d="M30 82c14-6 26-8 40-5"/>',
    'dune-imperium-insurrection':
      '<circle cx="112" cy="34" r="14" ' + P + '/>'
      + '<path ' + D + ' d="M0 72c24-14 48-14 72-2s52 10 88-6v36H0z"/>'
      + '<path ' + B + ' d="M10 84c28-12 52-10 76 0s46 6 66-4"/>',
    'voidfall':
      '<circle cx="80" cy="50" r="18" ' + D + ' stroke="rgba(255,255,255,.85)" stroke-width="3"/>'
      + '<ellipse cx="80" cy="50" rx="40" ry="11" ' + B + ' transform="rotate(-18 80 50)"/>'
      + '<circle cx="30" cy="22" r="2" ' + P + '/><circle cx="132" cy="80" r="2.5" ' + P + '/><circle cx="140" cy="20" r="1.5" ' + P + '/>',
    'ark-nova':
      '<ellipse cx="80" cy="62" rx="16" ry="13" ' + P + '/>'
      + '<ellipse cx="58" cy="42" rx="7" ry="9" ' + P + '/><ellipse cx="72" cy="32" rx="7" ry="9" ' + P + '/>'
      + '<ellipse cx="88" cy="32" rx="7" ry="9" ' + P + '/><ellipse cx="102" cy="42" rx="7" ry="9" ' + P + '/>',
    'under-falling-skies':
      '<ellipse cx="80" cy="30" rx="34" ry="9" ' + P + '/><path ' + D + ' d="M62 28a18 12 0 0 1 36 0z"/>'
      + '<path ' + B + ' d="M60 40l-8 14M80 40v16M100 40l8 14"/>'
      + '<path ' + D + ' d="M10 100V76h14v-8h12v14h10V70h16v30zM98 100V72h12v-6h14v12h10v-8h16v30z"/>',
    'sda-destin-communaute':
      '<ellipse cx="80" cy="54" rx="26" ry="22" ' + B + ' stroke-width="7" stroke="rgba(255,230,160,.9)"/>'
      + '<path fill="none" stroke="rgba(255,255,255,.35)" stroke-width="1.5" d="M60 54c8-4 32-4 40 0"/>',
    '7e-continent':
      '<path ' + D + ' d="M10 90l34-44 20 22 22-34 32 56z"/>'
      + '<circle cx="124" cy="32" r="16" ' + B + '/><path ' + P + ' d="M124 20l4 12-4 12-4-12z"/>',
    'sda-jce':
      '<path ' + B + ' d="M80 14v58M66 70h28M80 72v14"/><path ' + P + ' d="M76 14h8v52l-4 6-4-6z"/>'
      + '<path ' + B + ' d="M40 82l16-16M120 82l-16-16"/>',
    'ravel':
      '<rect x="40" y="26" width="34" height="34" rx="7" ' + P + '/><rect x="86" y="40" width="34" height="34" rx="7" ' + D + ' stroke="rgba(255,255,255,.85)" stroke-width="3"/>'
      + '<circle cx="50" cy="36" r="3.5" fill="#0006"/><circle cx="64" cy="50" r="3.5" fill="#0006"/>'
      + '<circle cx="96" cy="50" r="3.5" ' + P + '/><circle cx="110" cy="64" r="3.5" ' + P + '/><circle cx="103" cy="57" r="3.5" ' + P + '/>',
    'turing-machine':
      '<path ' + P + ' d="M38 66l14-26 14 26z"/><rect x="72" y="40" width="26" height="26" rx="3" ' + P + '/>'
      + '<circle cx="118" cy="53" r="13" ' + P + '/>'
      + '<path ' + B + ' d="M30 80h100"/><path fill="none" stroke="rgba(255,255,255,.4)" stroke-width="3" stroke-dasharray="4 6" d="M30 26h100"/>',
    'warps-edge':
      '<path ' + P + ' d="M80 18l12 40-12 8-12-8z"/><path ' + B + ' d="M68 50l-18 16M92 50l18 16"/>'
      + '<path fill="none" stroke="rgba(255,255,255,.45)" stroke-width="2" stroke-dasharray="2 8" d="M74 72v20M86 72v20"/>'
      + '<circle cx="28" cy="30" r="2" ' + P + '/><circle cx="134" cy="24" r="2" ' + P + '/>',
    'anachrony':
      '<path ' + B + ' d="M62 18h36M62 82h36M66 18c0 22 28 22 28 32s-28 10-28 32M94 18c0 22-28 22-28 32s28 10 28 32"/>'
      + '<path ' + P + ' d="M72 76c2-8 14-8 16 0z"/>'
  };

  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;'); }

  function couverture(jeu, classe) {
    classe = 'couverture ' + (classe || '');
    if (jeu.image) {
      // Boîte affichée en entier (format portrait, carré ou paysage), sur un fond
      // flou tiré de la même image pour remplir le cadre sans la rogner.
      var src = esc(jeu.image);
      return '<span class="' + classe + ' photo"><img class="flou" src="' + src + '" alt="" aria-hidden="true">'
        + '<img class="net" src="' + src + '" alt=""></span>';
    }
    var gid = 'g-' + jeu.id;
    return '<span class="' + classe + '" aria-hidden="true"><svg viewBox="0 0 160 100" preserveAspectRatio="xMidYMid slice">'
      + '<defs><linearGradient id="' + gid + '" x1="0" y1="0" x2="1" y2="1">'
      + '<stop offset="0" stop-color="' + jeu.couleur + '"/><stop offset="1" stop-color="#0d0f1a"/></linearGradient></defs>'
      + '<rect width="160" height="100" fill="url(#' + gid + ')"/>'
      + (MOTIFS[jeu.id] || '<circle cx="80" cy="50" r="20" ' + D + '/>')
      + '</svg></span>';
  }

  global.JDS_Visuels = { couverture: couverture };
})(this);
