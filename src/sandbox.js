// Retire ce qui ressemble à une adresse sans en être une : les espaces de noms SVG.
// Un <svg xmlns="http://www.w3.org/2000/svg"> contient une URL par nature ; ce n'est pas
// une ressource distante. On nettoie aussi la forme encodée dans un data URI (%22…%22).
export function sansEspacesDeNoms(texte) {
  return String(texte || '')
    .replace(/xmlns(:\w+)?\s*=\s*(?:"[^"]*"|'[^']*')/gi, '')
    .replace(/xmlns(:\w+)?%3D%22[^%]*%22/gi, '')
    .replace(/https?:\/\/www\.w3\.org\/[^\s"')%]+/gi, '');
}
