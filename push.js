// Collez ici l'adresse de votre Worker, sans / à la fin
const WORKER = 'https://lucky-cloud-3cb6.malea0707.workers.dev';

const base = 'https://www.gstatic.com/firebasejs/10.12.2/';
const P = await import(base + 'firebase-app.js'), A = await import(base + 'firebase-auth.js');
const utilisateur = async () => {
  if (!P.getApps().length) return null;
  const auth = A.getAuth(P.getApps()[0]);
  await auth.authStateReady();
  return auth.currentUser;
};

async function appeler(chemin, corps) {
  const u = await utilisateur();
  if (!u) throw new Error('Connectez-vous d’abord.');
  const r = await fetch(WORKER + chemin, { method:'POST', keepalive:true,
    headers:{ Authorization:'Bearer ' + await u.getIdToken(), 'Content-Type':'application/json' }, body:JSON.stringify(corps) });
  if (!r.ok) throw new Error('Le serveur de notifications a répondu ' + r.status);
  return r.json();
}

window.signaler = (cle, texte) => {
  const prenom = document.getElementById('prenom').value;
  if (WORKER) appeler('/changement', { cle, texte, prenom }).catch(console.error);
};

const bouton = document.getElementById('activer-notifs'), etat = document.getElementById('etat-notifs');
let clePublique;
const possible = 'serviceWorker' in navigator && 'PushManager' in window;
if (!WORKER) { bouton.hidden = true; }
else if (!possible) { bouton.hidden = true; etat.textContent = 'Sur iPhone, ajoutez l’appli à l’écran d’accueil et ouvrez-la depuis l’icône.'; }
else {
  navigator.serviceWorker.register('sw.js');
  fetch(WORKER + '/cle').then(r => r.json()).then(d => clePublique = d.cle).catch(console.error);
}
bouton.onclick = async () => {
  try {
    if (!clePublique) throw new Error('Serveur injoignable, réessayez.');
    if (await Notification.requestPermission() !== 'granted') throw new Error('Notifications refusées dans le téléphone.');
    const sw = await navigator.serviceWorker.ready;
    const cle = Uint8Array.from(atob(clePublique.replace(/-/g,'+').replace(/_/g,'/')), c => c.charCodeAt(0));
    const abo = await sw.pushManager.getSubscription() || await sw.pushManager.subscribe({ userVisibleOnly:true, applicationServerKey:cle });
    await appeler('/abonner', { ...abo.toJSON(), fuseau:Intl.DateTimeFormat().resolvedOptions().timeZone });
    etat.textContent = 'Notifications activées sur ce téléphone ✅';
  } catch (e) { etat.textContent = e.message; }
};

/* Historique, visible uniquement avec le compte de Matys (le Worker le vérifie aussi, par l’e-mail exact) */
const voir = Object.assign(document.createElement('button'), { type:'button', id:'voir-histo', textContent:'🔔', hidden:true });
voir.setAttribute('aria-label', 'Historique des notifications');
const fenetre = document.createElement('dialog');
fenetre.innerHTML = '<h2>Historique</h2><div id="histo-liste"></div><button type="button">Fermer</button>';
document.querySelector('#app header').append(voir);
document.body.append(fenetre);
fenetre.querySelector('button').onclick = () => fenetre.close();
const zone = fenetre.querySelector('#histo-liste');
voir.onclick = async () => {
  zone.textContent = 'Chargement…';
  fenetre.showModal();
  try {
    const { liste } = await appeler('/historique', {});
    zone.replaceChildren(...liste.map(h => {
      const ligne = document.createElement('p');
      const quand = Object.assign(document.createElement('small'), { textContent:new Date(h.date).toLocaleString('fr-FR', { dateStyle:'short', timeStyle:'short' }) });
      ligne.append(quand, document.createElement('br'), `${h.prenom} ${h.texte}`);
      return ligne;
    }));
    if (!liste.length) zone.textContent = 'Rien pour l’instant.';
  } catch (e) { zone.textContent = e.message; }
};
(function suivreCompte() {
  if (!P.getApps().length) return setTimeout(suivreCompte, 100);
  A.onAuthStateChanged(A.getAuth(P.getApps()[0]), u => {
    voir.hidden = !WORKER || u?.email?.toLowerCase() !== 'matys.romane@gmail.com';
    if (!u) { fenetre.close(); zone.textContent = ''; }
  });
})();

// Copie l'agenda sur le Worker pour les rappels de 9 h
let agendaEnvoye = '';
window.synchroAgenda = evenements => {
  const liste = evenements.map(({ titre, date, heure, emoji, rappel, annuel }) => ({ titre, date, heure, emoji, rappel, annuel }));
  const texte = JSON.stringify(liste);
  if (!WORKER || texte === agendaEnvoye) return;
  agendaEnvoye = texte;
  appeler('/agenda', { liste }).catch(e => { agendaEnvoye = ''; console.error(e); });
};

// Au retour sur l'appli, le Worker apprend le fuseau actuel (voyages)
let fuseauEnvoye = '';
async function majFuseau() {
  const fuseau = Intl.DateTimeFormat().resolvedOptions().timeZone;
  if (!WORKER || !possible || fuseau === fuseauEnvoye || !await utilisateur()) return;
  const abo = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
  if (!abo) return;
  await appeler('/abonner', { ...abo.toJSON(), fuseau });
  fuseauEnvoye = fuseau;
}
const essayerFuseau = () => majFuseau().catch(console.error);
setTimeout(essayerFuseau, 3000);
document.addEventListener('visibilitychange', essayerFuseau);

/* « Je pense à toi » : envoi immédiat */
const pensee = document.getElementById('pensee'), retour = document.getElementById('pensee-etat');
pensee.onsubmit = async e => {
  e.preventDefault();
  const envoi = pensee.querySelector('button');
  envoi.disabled = true; retour.textContent = 'Envoi…';
  try {
    if (!WORKER) throw new Error('Notifications non configurées.');
    const { envoyes } = await appeler('/pensee', { texte:pensee.mot.value, prenom:document.getElementById('prenom').value });
    retour.textContent = envoyes ? 'Envoyé 💗' : 'Aucun autre téléphone n’a pu être joint.';
    if (envoyes) pensee.mot.value = '';
  } catch (err) {
    retour.textContent = err.message.includes('429') ? 'Attendez 30 secondes avant de renvoyer.' : 'Envoi impossible, réessayez.';
  }
  envoi.disabled = false;
};
