// La marguerite : toucher le logo l'affiche, toucher un pétale l'effeuille.
const MOTS = ['un peu', 'beaucoup', 'passionnément', 'à la folie', 'à l’infini', 'pour toujours'];

const style = document.createElement('style');
style.textContent = `
.duo{cursor:pointer}
#marguerite{position:fixed;inset:0;z-index:100;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1rem;padding:1rem;background:#101820ee;color:#fff;text-align:center}
#marguerite[hidden]{display:none}
#marguerite svg{width:min(94vw,70vh,460px);height:auto}
#marguerite g{cursor:pointer;transition:transform .9s ease-in,opacity .9s}
#marguerite g.tombe{transform:translateY(260px) rotate(50deg);opacity:0;pointer-events:none}
#marguerite p{font:600 1.5rem 'Fraunces',serif;min-height:2.2rem;margin:0}
#marguerite button{width:auto}`;
document.head.append(style);

const petales = Array.from({ length:12 }, (_, i) => {
  const angle = i * 30, mot = MOTS[i % MOTS.length];
  // Sur la moitié gauche, le texte est retourné pour rester lisible
  const retourne = angle > 180 ? ' transform="rotate(180 128 0)"' : '';
  return `<g role="button" tabindex="0" data-mot="${mot}"><g transform="rotate(${angle - 90})">
    <ellipse cx="122" cy="0" rx="82" ry="27" fill="#fff" stroke="#d9d3c4"/>
    <text x="128" y="0"${retourne} text-anchor="middle" dominant-baseline="middle" font-size="15" fill="#5a2a44">${mot}</text></g></g>`;
}).join('');

const voile = document.createElement('div');
voile.id = 'marguerite';
voile.hidden = true;
voile.innerHTML = `<p aria-live="polite"></p>
  <svg viewBox="-210 -210 420 420">${petales}<circle r="48" fill="#f7c531"/><text text-anchor="middle" dominant-baseline="middle" font-size="17" font-weight="700" fill="#5a3b00">Je t’aime</text></svg>
  <button type="button">Fermer</button>`;
document.body.append(voile);

const phrase = voile.querySelector('p'), tous = [...voile.querySelectorAll('g[data-mot]')];
function effeuiller(p) {
  if (!p || p.classList.contains('tombe')) return;
  p.classList.add('tombe');
  phrase.textContent = `Je t’aime ${p.dataset.mot}`;
}
voile.onclick = e => {
  if (e.target.closest('button')) voile.hidden = true;
  effeuiller(e.target.closest('g[data-mot]'));
};
voile.onkeydown = e => {
  if (e.key === 'Escape') voile.hidden = true;
  if (e.key === 'Enter') effeuiller(e.target.closest('g[data-mot]'));
};

const logo = document.querySelector('.duo');
logo.removeAttribute('aria-hidden');
logo.setAttribute('role', 'button');
logo.setAttribute('aria-label', 'Afficher la marguerite');
logo.tabIndex = 0;
function ouvrir() {
  tous.forEach(p => p.classList.remove('tombe'));
  phrase.textContent = 'Effeuille-moi';
  voile.hidden = false;
}
logo.onclick = ouvrir;
logo.onkeydown = e => { if (e.key === 'Enter') ouvrir(); };
