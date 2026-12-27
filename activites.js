// Onglet « Activités » : films à voir et questions pour le couple
const $ = s => document.querySelector(s);
const base = 'https://www.gstatic.com/firebasejs/10.12.2/';
const [P, A, fs] = await Promise.all(['app', 'auth', 'firestore'].map(n => import(`${base}firebase-${n}.js`)));

// Questions : [texte, propositions éventuelles]
const NORMALES = [
  ['Ton date idéal avec moi ?', ['Pique-nique au coucher du soleil', 'Resto puis balade', 'Soirée film sous la couette', 'Parc d’attractions']],
  ['Notre premier voyage à deux ?', ['La mer', 'La montagne', 'Une grande ville', 'Un road trip']],
  ['Le geste qui te touche le plus ?', ['Des mots doux', 'Du temps ensemble', 'Un câlin', 'Une petite surprise']],
  ['Quel moment avec moi tu voudrais revivre ?'],
  ['Qu’est-ce que tu as envie qu’on fasse en premier quand on se retrouve ?']
];
const HOT = [
  ['Qu’est-ce qui te fait craquer chez moi, physiquement ?'],
  ['Où préfères-tu que je t’embrasse ?', ['Dans le cou', 'Sur les lèvres', 'Dans le dos', 'Surprends-moi']],
  ['Ton ambiance pour une nuit à deux ?', ['Lente et tendre', 'Passionnée', 'Joueuse', 'Un peu de tout']],
  ['Qui prend les devants ?', ['Moi', 'Toi', 'Chacun son tour']],
  ['Raconte un fantasme que tu aimerais me confier.'],
  ['Qu’est-ce que tu veux essayer avec moi, et qu’est-ce qui est non pour toi ?']
];

let db, uid, docs = [], rub = 'cine', majeur = false;
try { majeur = localStorage.majeur === 'oui'; } catch {}
const echec = e => $('#alerte').textContent = e.code === 'permission-denied'
  ? 'Accès refusé : ajoutez « activites » aux règles Firestore.' : 'La synchronisation a échoué.';
const col = () => fs.collection(db, 'activites');
const el = (balise, texte, parent) => {
  const n = document.createElement(balise); n.textContent = texte; parent.append(n); return n;
};
const bouton = (texte, parent, action) => {
  const b = el('button', texte, parent); b.type = 'button'; b.onclick = action; return b;
};

function question(id, texte, choix, zone) {
  const carte = el('section', '', zone); carte.className = 'carte';
  el('h3', texte, carte);
  const rep = docs.filter(d => d.type === 'rep' && d.q === id);
  const moi = rep.find(d => d.uid === uid), autre = rep.find(d => d.uid !== uid);
  const envoyer = valeur => valeur.trim() && fs.setDoc(fs.doc(db, 'activites', `${id}_${uid}`),
    { type: 'rep', q: id, uid, valeur: valeur.trim() }).catch(echec);
  if (choix) choix.forEach(c => bouton(c, carte, () => envoyer(c)).className = moi?.valeur === c ? 'principal' : '');
  else {
    const champ = el('textarea', '', carte); champ.value = moi?.valeur ?? ''; champ.maxLength = 1000;
    bouton('Répondre', carte, () => envoyer(champ.value)).className = 'principal';
  }
  if (moi) el('p', 'Toi : ' + moi.valeur, carte);
  el('p', !autre ? 'Pas encore de réponse de l’autre.' : moi ? 'L’autre : ' + autre.valeur : 'Réponds pour découvrir sa réponse 👀', carte);
}

function afficher() {
  $('#video-zone').hidden = rub !== 'cine';
  document.querySelectorAll('#rubriques button').forEach(b => b.classList.toggle('actif', b.dataset.rub === rub));
  // On ne redessine pas pendant que quelqu’un écrit
  const zone = $('#contenu');
  if (zone.contains(document.activeElement) && document.activeElement.matches('input,textarea')) return;
  zone.replaceChildren();
  if (rub === 'hot' && !majeur) {
    const c = el('section', '', zone); c.className = 'carte';
    el('p', 'Questions intimes, réservées aux adultes. On répond seulement si on en a envie.', c);
    bouton('J’ai 18 ans ou plus, afficher', c, () => { majeur = true; try { localStorage.majeur = 'oui'; } catch {} afficher(); }).className = 'principal';
    return;
  }
  if (rub === 'normales') NORMALES.forEach(([t, c], i) => question('n' + i, t, c, zone));
  if (rub === 'hot') HOT.forEach(([t, c], i) => question('h' + i, t, c, zone));
  if (rub === 'nouvelles' || rub === 'cine') {
    const film = rub === 'cine', type = film ? 'film' : 'q';
    const form = el('form', '', zone); form.className = 'carte';
    el('h3', film ? 'Films à voir' : 'Poser une nouvelle question', form);
    const champ = el('input', '', form); champ.required = true; champ.maxLength = 200;
    el('button', 'Ajouter', form).className = 'principal';
    form.onsubmit = e => {
      e.preventDefault();
      const texte = champ.value.trim(); if (!texte) return;
      champ.value = ''; champ.blur();
      fs.addDoc(col(), { type, texte, vu: false, cree: Date.now() }).catch(echec);
    };
    docs.filter(d => d.type === type).sort((a, b) => b.cree - a.cree).forEach(d => {
      if (!film) return question(d.id, d.texte, null, zone);
      const ligne = el('p', '', form);
      bouton((d.vu ? '✅ ' : '⬜ ') + d.texte, ligne, () => fs.updateDoc(fs.doc(db, 'activites', d.id), { vu: !d.vu }).catch(echec));
      bouton('✕', ligne, () => fs.deleteDoc(fs.doc(db, 'activites', d.id)).catch(echec)).ariaLabel = 'Retirer';
    });
  }
}
document.querySelectorAll('#rubriques button').forEach(b => b.onclick = () => { rub = b.dataset.rub; afficher(); });

// app.js initialise Firebase : on attend qu’il ait terminé
function brancher() {
  if (!P.getApps().length) return setTimeout(brancher, 100);
  const app = P.getApp();
  let stop;
  A.onAuthStateChanged(A.getAuth(app), user => {
    stop?.(); docs = []; uid = user?.uid;
    if (!user) return $('#contenu').replaceChildren();
    db = fs.getFirestore(app);
    stop = fs.onSnapshot(col(), s => { docs = s.docs.map(d => ({ id: d.id, ...d.data() })); afficher(); }, echec);
  });
}
brancher();
