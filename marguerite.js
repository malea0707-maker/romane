// La marguerite : toucher le logo l'affiche, chaque pétale cache un mot à découvrir.
const MOTS = ['un peu', 'beaucoup', 'passionnément', 'à la folie', 'à l’infini', 'pour toujours',
  'plus qu’hier', 'moins que demain', 'de tout mon cœur', 'jusqu’à la lune', 'même quand tu boudes', 'comme au premier jour'];

const style = document.createElement('style');
style.textContent = `
.duo{cursor:pointer}
#marguerite{position:fixed;inset:0;z-index:100;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1rem;padding:1rem;background:radial-gradient(circle at 50% 45%,#5b2a4a,#140b17 75%);color:#fff;text-align:center}
#marguerite[hidden]{display:none}
#marguerite svg{width:min(94vw,62vh,430px);height:auto;overflow:visible}
#marguerite .petale{cursor:pointer;transition:transform 1.1s cubic-bezier(.5,0,.9,.6),opacity 1.1s}
#marguerite .petale.tombe{transform:translate(var(--x),330px) rotate(var(--r));opacity:0;pointer-events:none}
#marguerite p{font:600 1.7rem 'Fraunces',serif;min-height:4.6rem;margin:0;display:flex;align-items:center}
#marguerite p.pop{animation:mg-pop .5s ease-out}
@keyframes mg-pop{from{transform:scale(.4);opacity:0}70%{transform:scale(1.1)}}
#marguerite button{width:auto}
#marguerite .coeur{position:absolute;bottom:-3rem;font-size:1.8rem;pointer-events:none;animation:mg-monte 3s ease-out forwards}
@keyframes mg-monte{to{transform:translateY(-105vh);opacity:0}}`;
document.head.append(style);

const FORME = 'M30,0 C55,-34 135,-38 172,-16 Q186,0 172,16 C135,38 55,34 30,0Z';
const fleurs = Array.from({ length:12 }, (_, i) =>
  `<path d="${FORME}" fill="#f3dbe6" transform="rotate(${i*30+15}) scale(.86)"/>`).join('');
const petales = Array.from({ length:12 }, (_, i) =>
  `<g class="petale" role="button" tabindex="0" aria-label="Pétale ${i+1}"><g transform="rotate(${i*30-90})">
    <path d="${FORME}" fill="url(#mg-blanc)" stroke="#e7b9cd"/><path d="M58,0 H135" stroke="#ecc9d8" stroke-width="2" stroke-linecap="round"/></g></g>`).join('');

const voile = document.createElement('div');
voile.id = 'marguerite';
voile.hidden = true;
voile.innerHTML = `<p aria-live="polite"></p>
  <svg viewBox="-190 -190 380 380"><defs><radialGradient id="mg-blanc" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="180">
    <stop offset=".2" stop-color="#ffd3e4"/><stop offset=".65" stop-color="#fff"/></radialGradient></defs>
    ${fleurs}${petales}<circle r="46" fill="#f7b92b"/><circle r="36" fill="#ffd34d" stroke="#e29a12" stroke-width="5" stroke-dasharray="1 9" stroke-linecap="round"/></svg>
  <button type="button">Fermer</button>`;
document.body.append(voile);

const phrase = voile.querySelector('p'), tous = [...voile.querySelectorAll('.petale')];
let mots = [];
function dire(texte) {
  phrase.textContent = texte;
  phrase.classList.remove('pop'); void phrase.offsetWidth; phrase.classList.add('pop');
}
function effeuiller(p) {
  if (!p || p.classList.contains('tombe')) return;
  p.style.setProperty('--x', `${Math.random()*160-80}px`);
  p.style.setProperty('--r', `${Math.random()*120-60}deg`);
  p.classList.add('tombe');
  navigator.vibrate?.(20);
  if (mots.length) return dire(`Je t’aime ${mots.pop()}`);
  dire('Pas de « pas du tout » ici 💖');
  for (let i = 0; i < 24; i++) {
    const c = Object.assign(document.createElement('span'), { className:'coeur', textContent:['💖','💕','🌸'][i%3] });
    c.style.cssText = `left:${Math.random()*92}%;animation-delay:${Math.random()}s`;
    c.onanimationend = () => c.remove();
    voile.append(c);
  }
}
function ouvrir() {
  tous.forEach(p => p.classList.remove('tombe'));
  // 11 mots tirés au hasard ; le dernier pétale garde la surprise
  mots = [...MOTS].sort(() => Math.random() - .5).slice(0, tous.length - 1);
  dire('Touche un pétale…');
  voile.hidden = false;
}
voile.onclick = e => {
  if (e.target.closest('button')) voile.hidden = true;
  effeuiller(e.target.closest('.petale'));
};
voile.onkeydown = e => {
  if (e.key === 'Escape') voile.hidden = true;
  if (e.key === 'Enter') effeuiller(e.target.closest('.petale'));
};

const logo = document.querySelector('.duo');
logo.removeAttribute('aria-hidden');
logo.setAttribute('role', 'button');
logo.setAttribute('aria-label', 'Afficher la marguerite');
logo.tabIndex = 0;
logo.onclick = ouvrir;
logo.onkeydown = e => { if (e.key === 'Enter') ouvrir(); };
