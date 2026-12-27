// Onglet « Activités » : liste des films à voir
const $ = s => document.querySelector(s);
const base = 'https://www.gstatic.com/firebasejs/10.12.2/';
const [P, A, fs] = await Promise.all(['app', 'auth', 'firestore'].map(n => import(`${base}firebase-${n}.js`)));

let db, uid, docs = [];
const echec = e => $('#alerte').textContent = e.code === 'permission-denied'
  ? 'Accès refusé : ajoutez « activites » aux règles Firestore.' : 'La synchronisation a échoué.';
const col = () => fs.collection(db, 'activites');
const el = (balise, texte, parent) => {
  const n = document.createElement(balise); n.textContent = texte; parent.append(n); return n;
};
const bouton = (texte, parent, action) => {
  const b = el('button', texte, parent); b.type = 'button'; b.onclick = action; return b;
};

function afficher() {
  const zone = $('#contenu');
  // On ne redessine pas pendant que quelqu’un écrit
  if (zone.contains(document.activeElement) && document.activeElement.matches('input')) return;
  zone.replaceChildren();
  const form = el('form', '', zone); form.className = 'carte';
  el('h3', 'Films à voir', form);
  const champ = el('input', '', form); champ.required = true; champ.maxLength = 200;
  el('button', 'Ajouter', form).className = 'principal';
  form.onsubmit = e => {
    e.preventDefault();
    const texte = champ.value.trim(); if (!texte) return;
    champ.value = ''; champ.blur();
    fs.addDoc(col(), { type: 'film', texte, vu: false, cree: Date.now() }).catch(echec);
  };
  docs.filter(d => d.type === 'film').sort((a, b) => b.cree - a.cree).forEach(d => {
    const ligne = el('p', '', form);
    bouton((d.vu ? '✅ ' : '⬜ ') + d.texte, ligne, () => fs.updateDoc(fs.doc(db, 'activites', d.id), { vu: !d.vu }).catch(echec));
    bouton('✕', ligne, () => fs.deleteDoc(fs.doc(db, 'activites', d.id)).catch(echec)).ariaLabel = 'Retirer';
  });
}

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
