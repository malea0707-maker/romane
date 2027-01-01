// Lettres « Ouvre quand… » : l’auteur peut la relire, seules les ouvertures de l’autre sont notées
const base = 'https://www.gstatic.com/firebasejs/10.12.2/';
const P = await import(base + 'firebase-app.js'), A = await import(base + 'firebase-auth.js'), F = await import(base + 'firebase-firestore.js');
const estMatys = u => u.email?.toLowerCase() === 'matys.romane@gmail.com';
const h = s => String(s ?? '').replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);

const bouton = Object.assign(document.createElement('button'), { type:'button', id:'voir-lettres', textContent:'💝', hidden:true });
bouton.setAttribute('aria-label', 'Lettres Ouvre quand');
const fenetre = document.createElement('dialog');
fenetre.id = 'lettres';
fenetre.innerHTML = `<h2>Ouvre quand… 💌</h2><div class="l-corps">
  <form><input name="titre" maxlength="100" placeholder="Ouvre quand… (tu es triste)" aria-label="Quand l’ouvrir" required>
    <textarea name="texte" rows="4" maxlength="3000" placeholder="Ton message caché" aria-label="Message" required></textarea>
    <button class="principal">Cacher ce mot</button></form>
  <p class="erreur" role="alert"></p><article hidden></article><div class="l-liste"></div><div class="l-histo"></div>
  </div><button type="button" class="l-fermer">Fermer</button>`;
const apres = document.getElementById('voir-bilan');
apres ? apres.after(bouton) : document.querySelector('#app header').append(bouton);
document.body.append(fenetre);

const q = s => fenetre.querySelector(s);
const form = q('form'), erreur = q('.erreur'), lecture = q('article'), liste = q('.l-liste'), histo = q('.l-histo');
let db, moi, docs = [], arret;
const echec = e => { console.error(e); erreur.textContent = 'Action impossible, réessayez.'; };
const date = t => new Date(t).toLocaleString('fr-FR', { dateStyle:'short', timeStyle:'short' });

function afficher() {
  const lettres = docs.filter(d => d.type === 'lettre').sort((a,b) => b.cree - a.cree);
  liste.innerHTML = lettres.map(l => {
    const mienne = l.de === moi.uid;
    return `<div class="l-ligne"><button type="button" data-ouvrir="${l.id}">${mienne ? '✍️' : '💌'} Ouvre quand ${h(l.titre)}<small>${mienne ? 'Ton mot, pour l’autre (tu peux le relire)' : 'Pour toi'}</small></button>${mienne ? `<button type="button" data-titre="${l.id}" aria-label="Modifier le titre">✏️</button><button type="button" data-jeter="${l.id}" aria-label="Supprimer">✕</button>` : ''}</div>`;
  }).join('') || '<p class="discret">Aucun mot caché pour l’instant.</p>';
  // Historique des ouvertures : affiché seulement sur le compte de Matys
  if (!estMatys(moi)) return histo.replaceChildren();
  const ouvertures = docs.filter(d => d.type === 'ouverture' && d.par === 'Romane'
    // ignore les relectures de ses propres mots déjà enregistrées
    && (lettres.find(l => l.id === d.lettre)?.de ?? moi.uid) === moi.uid).sort((a,b) => b.date - a.date);
  histo.innerHTML = `<details><summary>Lectures de Romane (${ouvertures.length})</summary>${ouvertures.map(o => `<p><small>${date(o.date)}</small><br>${h(o.par)} a ouvert « Ouvre quand ${h(o.titre)} »</p>`).join('')}</details>`;
}

form.onsubmit = e => {
  e.preventDefault();
  const titre = form.titre.value.trim(), texte = form.texte.value.trim();
  if (!titre || !texte) return;
  erreur.textContent = '';
  F.addDoc(F.collection(db, 'activites'), { type:'lettre', titre, texte, de:moi.uid, cree:Date.now() }).catch(echec);
  form.reset();
};
fenetre.onclick = e => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.classList.contains('l-fermer')) return fenetre.close();
  const l = docs.find(d => d.id === (b.dataset.ouvrir || b.dataset.jeter || b.dataset.titre));
  if (!l) return;
  if (b.dataset.titre) {
    const titre = prompt('Ouvre quand…', l.titre)?.trim().slice(0,100);
    if (titre && l.de === moi.uid) F.updateDoc(F.doc(db, 'activites', l.id), { titre }).catch(echec);
    return;
  }
  if (b.dataset.jeter) {
    // Deux touches pour supprimer, sans boîte de dialogue
    if (b.textContent !== 'Sûr ?') return b.textContent = 'Sûr ?';
    return F.deleteDoc(F.doc(db, 'activites', l.id)).catch(echec);
  }
  lecture.innerHTML = `<h3>Ouvre quand ${h(l.titre)}</h3><p>${h(l.texte)}</p>`;
  lecture.hidden = false;
  lecture.scrollIntoView({ behavior:'smooth' });
  // Seul le compte de Romane est noté, quel que soit le prénom réglé sur le téléphone
  if (!estMatys(moi) && l.de !== moi.uid) F.addDoc(F.collection(db, 'activites'), { type:'ouverture', lettre:l.id, titre:l.titre, par:'Romane', date:Date.now() }).catch(echec);
};
fenetre.onclose = () => { lecture.hidden = true; lecture.innerHTML = ''; };
bouton.onclick = () => fenetre.showModal();

(function attendre() {
  if (!P.getApps().length) return setTimeout(attendre, 100);
  const app = P.getApps()[0];
  A.onAuthStateChanged(A.getAuth(app), u => {
    arret?.(); moi = u; docs = []; bouton.hidden = !u;
    if (!u) return fenetre.close();
    db = F.getFirestore(app);
    arret = F.onSnapshot(F.collection(db, 'activites'), s => { docs = s.docs.map(d => ({ id:d.id, ...d.data() })); afficher(); }, echec);
  });
})();
