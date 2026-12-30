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
    await appeler('/abonner', abo.toJSON());
    etat.textContent = 'Notifications activées sur ce téléphone ✅';
  } catch (e) { etat.textContent = e.message; }
};
