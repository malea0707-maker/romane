// Thèmes des grandes dates : ils passent par-dessus le thème et la couleur choisis, le jour J.
// Pour tester : ajouter ?fete=amour (ou romane, matys, nous, mois, noel, an) à la fin de l'adresse.

// mois et jour : [mois, jour]. La première fête qui correspond l'emporte.
const FETES = {
  amour:  { jour:[2,14],  titre:'Joyeuse Saint-Valentin 💘', emojis:['❤️','💕','🌹'], c:'#e0245e', fond:'#2a0a16', carte:'#43101f' },
  matys:  { jour:[1,14],  titre:'Joyeux anniversaire Matys 🎂', emojis:['🎂','🎈','🎉'], c:'#2f6bff', fond:'#081331', carte:'#11214d' },
  romane: { jour:[10,13], titre:'Joyeux anniversaire Romane 🎂', emojis:['🎂','🌸','🎉'], c:'#c0469b', fond:'#270b20', carte:'#421336' },
  nous:   { jour:[11,29], titre:'Joyeux anniversaire à nous 💞', emojis:['💞','✨','🥂'], c:'#9b59d0', fond:'#180c2b', carte:'#2a1648' },
  noel:   { jour:[12,25], titre:'Joyeux Noël 🎄', emojis:['❄️','🎄','🎁'], c:'#c62b3b', fond:'#08221a', carte:'#10382b' },
  an:     { jour:[1,1],   titre:'Bonne année 🥳', emojis:['🎆','✨','🥂'], c:'#b8860b', fond:'#14110a', carte:'#2a2313' },
  // Le 29 de chaque mois (ou le dernier jour de février). Supprimez cette ligne si vous n'en voulez pas.
  mois:   { jour:null,    titre:'Un mois de plus ensemble 💗', emojis:['💗','✨'], c:'#d9577f', fond:'#24101a', carte:'#3a1a2a' },
};

function feteDuJour(d = new Date()) {
  const essai = new URLSearchParams(globalThis.location?.search).get('fete');
  if (essai && Object.hasOwn(FETES, essai)) return essai;
  const m = d.getMonth() + 1, j = d.getDate();
  const dernier = new Date(d.getFullYear(), m, 0).getDate();
  return Object.keys(FETES).find(cle => {
    const f = FETES[cle];
    return f.jour ? f.jour[0] === m && f.jour[1] === j : d >= new Date(2026, 11, 1) && j === Math.min(29, dernier);
  }) ?? null;
}

const style = document.createElement('style');
style.textContent = `
:root[data-fete]{color-scheme:dark!important;--texte:#fff!important;--doux:#e3d3dc!important;--sur:#fff!important;
  --c:color-mix(in srgb,var(--f) 55%,white)!important;--bouton:var(--f)!important;--bord:color-mix(in srgb,var(--f) 45%,transparent)!important;
  --fond:var(--f-fond)!important;--carte:var(--f-carte)!important;--romane:var(--f)!important;--matys:var(--f)!important}
#fete-titre{text-align:center;font:600 1.25rem 'Fraunces',serif;margin:.6rem 0 0;padding:.8rem;border-radius:22px;background:var(--f);color:#fff}
#fete-pluie{position:fixed;inset:0;pointer-events:none;overflow:hidden;z-index:50}
#fete-pluie span{position:absolute;top:-10%;animation:fete-chute linear infinite;opacity:.75}
@keyframes fete-chute{to{transform:translateY(120vh) rotate(360deg)}}
@media (prefers-reduced-motion:reduce){#fete-pluie{display:none}}`;
document.head.append(style);

const racine = document.documentElement;
const meta = document.querySelector('meta[name=theme-color]');
let active, couleurNormale = meta.content;

function appliquer() {
  const cle = feteDuJour();
  if (cle === active) return;
  active = cle;
  document.getElementById('fete-titre')?.remove();
  document.getElementById('fete-pluie')?.remove();
  if (!cle) { delete racine.dataset.fete; meta.content = couleurNormale; return; }

  const f = FETES[cle];
  racine.dataset.fete = cle;
  racine.style.setProperty('--f', f.c);
  racine.style.setProperty('--f-fond', f.fond);
  racine.style.setProperty('--f-carte', f.carte);
  meta.content = f.fond;

  const titre = Object.assign(document.createElement('p'), { id:'fete-titre', textContent:f.titre });
  document.querySelector('#app header').append(titre);

  const pluie = Object.assign(document.createElement('div'), { id:'fete-pluie', ariaHidden:'true' });
  for (let i = 0; i < 18; i++) {
    const s = document.createElement('span');
    s.textContent = f.emojis[i % f.emojis.length];
    s.style.cssText = `left:${Math.random()*95}%;font-size:${1 + Math.random()}rem;animation-duration:${7 + Math.random()*7}s;animation-delay:-${Math.random()*14}s`;
    pluie.append(s);
  }
  document.getElementById('app').append(pluie);
}

// L'application remet la couleur de la barre du téléphone quand on change de thème : on la garde en mode fête
new MutationObserver(() => {
  const fond = active && FETES[active].fond;
  if (fond && meta.content !== fond) { couleurNormale = meta.content; meta.content = fond; }
}).observe(meta, { attributes:true, attributeFilter:['content'] });

appliquer();
// Passage à minuit et retour sur l'application
setInterval(appliquer, 60000);
document.addEventListener('visibilitychange', appliquer);

/* ---------- Icône du jour (modifiable ici) ---------- */
const ICONES = { amour:'amour', matys:'anniversaire', romane:'anniversaire', nous:'nous', noel:'noel', an:'an', mois:'mois', anniversaire:'anniversaire', evenement:'evenement' };
const liens = [...document.querySelectorAll('link[rel="apple-touch-icon"], link[rel="icon"]')];
if (!liens.some(l => l.rel === 'icon')) liens.push(document.head.appendChild(Object.assign(document.createElement('link'), { rel:'icon' })));
const logoJour = document.createElement('img');
logoJour.id = 'icone-jour'; logoJour.alt = 'Événement du jour'; logoJour.width = logoJour.height = 36; logoJour.style.borderRadius = '9px';
document.querySelector('.duo').after(logoJour);

window.majIcone = () => {
  const d = new Date(), p = n => String(n).padStart(2, '0');
  const jour = `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}`;
  const essai = new URLSearchParams(location.search).get('fete');
  const ev = (window.agenda ?? []).find(e => e.annuel ? e.date <= jour && e.date.slice(5) === jour.slice(5) : e.date === jour);
  const type = Object.hasOwn(ICONES, essai ?? '') ? essai : feteDuJour(d) ?? (ev ? (ev.emoji === '🎂' || /anniv/i.test(ev.titre) ? 'anniversaire' : 'evenement') : null);
  const nom = type && ICONES[type];
  for (const l of liens) l.href = nom ? `icones/${nom}-180.png` : 'icone-180.png';
  logoJour.hidden = !nom;
  if (nom) logoJour.src = `icones/${nom}-180.png`;
  (nom ? navigator.setAppBadge?.(1) : navigator.clearAppBadge?.())?.catch(() => {});
};
window.majIcone();
setInterval(window.majIcone, 60000);
document.addEventListener('visibilitychange', window.majIcone);
