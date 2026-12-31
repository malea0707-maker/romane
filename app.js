import { firebaseConfig } from './firebase-config.js';

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const SYMPTOMES = ['Fatigue','Crampes','Maux de tête','Bonne humeur','Sensibilité','Envies particulières','Irritabilité','Ballonnements'];
// Infos par phase : [nom, message pour Romane, conseil pour Matys]
const PHASES = {
  m: ['Phase menstruelle','Le corps travaille : repos, chaleur et douceur sont les bienvenus.','Un message réconfortant ou une livraison de son en-cas préféré peut beaucoup compter.'],
  f: ['Phase folliculaire','L’énergie remonte souvent peu à peu.','C’est peut-être un bon moment pour prévoir un appel animé ou parler de vos projets.'],
  o: ['Phase ovulatoire','Certaines personnes se sentent plus dynamiques ces jours-ci.','Chaque personne est différente : demande-lui simplement comment elle se sent.'],
  l: ['Phase lutéale','Fatigue ou sensibilité peuvent apparaître. Allez-y en douceur.','Patience et écoute : évite d’attribuer ses émotions au cycle.']
};
let envies = [], surnoms = [], films = [], galerie = [], evenements = [], agJour = '', evModifie = null;
let db, fs, auth, A, uid, arrets = [], enEdition = null, filtre = '', brouillon = false;
let notes = [], periodes = [], jours = {}, durees = { cycle: 28, regles: 5 };
let humeurs = [], traits = [], trait = null, couleur = '#1f2a37', emoji = '';
const EMOJIS = [['🥰','Amoureux'],['😊','Bien'],['🤩','Super'],['😌','Calme'],['🥺','Tu me manques'],['😴','Fatigue'],['😔','Triste'],['😤','Énervement'],['😰','Stress'],['🤒','Pas en forme']];
const COULEURS = ['#1f2a37','#587ea4','#0047ab','#e0607e','#f2a93b','#3aaa6e','#8b5cf6','gomme'];

// Dates au format AAAA-MM-JJ, calculées en UTC pour éviter les décalages
const iso = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const num = s => Date.parse(s) / 864e5;
const depuis = n => new Date(n * 864e5).toISOString().slice(0,10);
const joli = s => new Date(s + 'T12:00').toLocaleDateString('fr-FR', { day:'numeric', month:'long', year:'numeric' });
const propre = t => String(t ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
let choisi = iso(new Date()), mois = new Date(new Date().getFullYear(), new Date().getMonth(), 1);

const alerte = e => { console.error(e); $('#alerte').textContent = e.code === 'permission-denied'
  ? 'Accès refusé : vérifiez les règles Firestore et les UID.' : 'La synchronisation a échoué. Vérifiez la connexion.'; };
// Pas d'« await » sur les écritures : hors ligne, elles partent au retour du réseau
const ecrire = promesse => promesse.then(() => $('#alerte').textContent = '').catch(alerte);
const ref = (col, id) => fs.doc(db, col, id);

function ecouter() {
  // includeMetadataChanges permet de savoir si les données viennent du serveur
  const suivre = (cible, f) => arrets.push(fs.onSnapshot(cible, { includeMetadataChanges:true }, s => {
    etat(!s.metadata.fromCache); f(s);
  }, e => { etat(false); alerte(e); }));
  const docs = s => s.docs.map(d => ({ id:d.id, ...d.data() }));
  suivre(fs.collection(db,'notes'), s => { notes = docs(s); afficherNotes(); });
  suivre(fs.collection(db,'periodes'), s => { periodes = docs(s).sort((a,b) => a.id.localeCompare(b.id)); afficherCycle(); });
  suivre(fs.collection(db,'jours'), s => { jours = Object.fromEntries(docs(s).map(d => [d.id,d])); afficherCycle(); });
  suivre(fs.collection(db,'humeurs'), s => { humeurs = docs(s); afficherHumeurs(); });
  suivre(fs.collection(db,'dessins'), s => { traits = docs(s).sort((a,b) => a.cree - b.cree); redessiner(); });
  suivre(fs.collection(db,'evenements'), s => { evenements = docs(s); window.agenda = evenements; window.majIcone?.(); afficherAgenda(); if (!s.metadata.fromCache) window.synchroAgenda?.(evenements); });
  // Album : seuls les 50 derniers sont chargés, pour économiser les lectures
  suivre(fs.query(fs.collection(db,'galerie'), fs.orderBy('cree','desc'), fs.limit(50)), s => { galerie = docs(s); afficherGalerie(); });
  arrets.push(fs.onSnapshot(fs.collection(db,'activites'), s => {
    films = docs(s).filter(d => d.type === 'film'); $('#films-etat').textContent = ''; afficherFilms();
    surnoms = docs(s).filter(d => d.type === 'surnom'); $('#surnoms-etat').textContent = ''; afficherSurnoms();
    envies = docs(s).filter(d => d.type === 'envie'); $('#envies-etat').textContent = ''; afficherEnvies();
  }, e => {
    console.error(e); $('#films-liste').innerHTML = ''; $('#surnoms-etat').textContent = 'Impossible de charger les surnoms.';
    $('#envies-etat').textContent = 'Impossible de charger la bucket list.';
    $('#films-etat').textContent = e.code === 'permission-denied'
      ? 'Accès refusé : autorisez la collection « activites » dans les règles Firestore.' : 'Impossible de charger les films.';
  }));
  suivre(ref('reglages','cine'), s => { seance = s.data() ?? null; recaler(); });
  suivre(ref('reglages','cycle'), s => {
    durees = { cycle:28, regles:5, ...s.data() };
    const f = $('#durees');
    if (!f.contains(document.activeElement)) { f.cycle.value = durees.cycle; f.regles.value = durees.regles; }
    afficherCycle();
  });
}
function etat(direct) {
  const ok = direct && navigator.onLine;
  $('#etat').textContent = ok ? 'En direct' : 'Hors ligne';
  $('#etat').classList.toggle('direct', ok);
}
addEventListener('offline', () => etat(false));

/* ---------- Notes ---------- */
let htmlNotes = '';
const dejaVues = new Set();
function afficherNotes() {
  const q = $('#recherche').value.toLowerCase();
  const vues = notes.filter(n => (!filtre || n.auteur === filtre) && `${n.titre} ${n.texte}`.toLowerCase().includes(q))
    .sort((a,b) => (b.epingle - a.epingle) || (b.cree - a.cree));
  const html = vues.map(n => `<article class="note ${n.auteur === 'Matys' ? 'Matys' : n.auteur === 'Nous deux' ? 'deux' : 'Romane'}">
    <small>${n.epingle ? '📌 ' : ''}${propre(n.auteur)}, le ${new Date(n.cree).toLocaleString('fr-FR',{dateStyle:'medium',timeStyle:'short'})}</small>
    ${n.titre ? `<h2>${propre(n.titre)}</h2>` : ''}<p>${propre(n.texte)}</p>
    <div class="reac">${['❤️','😂','🥹','😍','😮','😢'].map(e => `<button type="button" data-reagir="${n.id}" data-emoji="${e}" aria-pressed="${n.reactions?.[$('#prenom').value] === e}">${e}</button>`).join('')}</div>
    ${['Romane','Matys'].filter(qui => n.reactions?.[qui]).map(qui => `<span class="reaction">${propre(n.reactions[qui])} ${qui}</span>`).join('')}
    <button data-modifier="${n.id}">Modifier</button> <button data-supprimer="${n.id}">Supprimer</button></article>`).join('')
    || '<p class="discret">Aucun mot à afficher. Et si vous en écriviez un ?</p>';
  // On ne redessine que si le contenu change, et seules les nouvelles notes s'animent
  const liste = $('#liste');
  if (html === htmlNotes && liste.firstChild) return;
  htmlNotes = html; liste.innerHTML = html;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  liste.querySelectorAll('[data-modifier]').forEach(b => {
    if (dejaVues.has(b.dataset.modifier)) return;
    dejaVues.add(b.dataset.modifier);
    b.closest('article').animate([{ opacity:0, transform:'translateY(18px) scale(.92) rotate(-2deg)' }, { opacity:1, transform:'none' }], { duration:450, easing:'cubic-bezier(.2,1.4,.4,1)' });
  });
}
function editer(n) {
  const f = $('#note-form');
  f.reset(); enEdition = n?.id ?? null;
  f.auteur.value = n?.auteur ?? $('#prenom').value;
  f.titre.value = n?.titre ?? ''; f.texte.value = n?.texte ?? ''; f.epingle.checked = !!n?.epingle;
  $('#editeur').showModal();
}

/* ---------- Humeur : un document par personne et par jour ---------- */
function afficherHumeurs() {
  const auj = iso(new Date()), trouver = (d, qui) => humeurs.find(h => h.id === `${d}_${qui}`);
  $('#humeurs-jour').innerHTML = $('#accueil-humeurs').innerHTML = ['Romane','Matys'].map(qui => {
    const h = trouver(auj, qui);
    return `<article class="bulle ${qui}"><b>${qui}</b><span>${h ? propre(h.emoji) : '…'}</span><small>${h ? propre(h.mot || EMOJIS.find(x => x[0] === h.emoji)?.[1]) : 'Pas encore dit'}</small></article>`;
  }).join('');
  $('#semaine').innerHTML = [...Array(7)].map((_, i) => {
    const d = depuis(num(auj) - i);
    return `<div class="ligne jour"><span>${new Date(d+'T12:00').toLocaleDateString('fr-FR',{weekday:'long',day:'numeric'})}</span>${['Romane','Matys'].map(q => `<span title="${q}">${q[0]} ${propre(trouver(d,q)?.emoji ?? '·')}</span>`).join('')}</div>`;
  }).join('');
  $('#emojis').innerHTML = EMOJIS.map(([e,n]) => `<button type="button" data-emoji="${e}" class="${e===emoji?'actif':''}">${e}<small>${n}</small></button>`).join('');
}

/* ---------- Dessin partagé : un document par trait ---------- */
const toile = $('#toile'), ctx = toile.getContext('2d');
function tracer(t) {
  const p = t.points;
  ctx.globalCompositeOperation = t.couleur === 'gomme' ? 'destination-out' : 'source-over';
  ctx.strokeStyle = t.couleur === 'gomme' ? '#000' : t.couleur;
  ctx.lineWidth = t.taille; ctx.lineCap = ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(p[0], p[1]);
  for (let i = 0; i < p.length; i += 2) ctx.lineTo(p[i], p[i+1]);
  ctx.stroke();
}
function redessiner() {
  ctx.clearRect(0, 0, toile.width, toile.height);
  traits.forEach(tracer);
  if (trait) tracer(trait);
}
const point = e => { const r = toile.getBoundingClientRect(); return [Math.round((e.clientX-r.left) * toile.width / r.width), Math.round((e.clientY-r.top) * toile.height / r.height)]; };
toile.onpointerdown = e => {
  if (!e.isPrimary) return;
  toile.setPointerCapture(e.pointerId);
  trait = { couleur, taille:+$('#taille').value, points:point(e), auteur:uid };
  trait.points.push(...trait.points); redessiner();
};
toile.onpointermove = e => { if (trait && e.isPrimary && trait.points.length < 4000) { trait.points.push(...point(e)); redessiner(); } };
toile.onpointerup = toile.onpointercancel = e => {
  if (!trait || !e.isPrimary) return;
  const fini = { ...trait, cree:Date.now() }; trait = null;
  ecrire(fs.addDoc(fs.collection(db,'dessins'), fini));
  window.signaler?.('dessin', 'dessine sur votre feuille 🎨');
};
$('#couleurs').innerHTML = COULEURS.map(c => `<button data-couleur="${c}" aria-label="${c === 'gomme' ? 'Gomme' : 'Couleur '+c}" style="--p:${c === 'gomme' ? '#fff' : c}" class="${c===couleur?'actif':''}">${c === 'gomme' ? '⌫' : ''}</button>`).join('');
async function toutEffacer() {
  // Firestore limite la taille d'un lot : on supprime par paquets
  for (let i = 0; i < traits.length; i += 400) {
    const lot = fs.writeBatch(db);
    traits.slice(i, i+400).forEach(t => lot.delete(ref('dessins', t.id)));
    ecrire(lot.commit());
  }
}
function garderImage() {
  const c = Object.assign(document.createElement('canvas'), { width:1000, height:1250 }), x = c.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0,0,1000,1250); x.drawImage(toile,0,0);
  Object.assign(document.createElement('a'), { href:c.toDataURL(), download:`dessin-${iso(new Date())}.png` }).click();
}
function afficherGalerie() {
  $('#galerie').innerHTML = galerie.map(g => `<figure><img src="${propre(g.image)}" alt="Dessin de ${propre(g.auteur)}" loading="lazy"><figcaption>${propre(g.auteur)}, le ${new Date(g.cree).toLocaleDateString('fr-FR',{day:'numeric',month:'long'})}<button data-retirer="${g.id}">Supprimer</button></figcaption></figure>`).join('')
    || '<p class="discret">Aucun dessin gardé pour le moment.</p>';
}
// Range le dessin dans l'album (une image légère) puis libère la feuille
function archiver() {
  const c = Object.assign(document.createElement('canvas'), { width:600, height:750 }), x = c.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0,0,600,750); x.drawImage(toile,0,0,600,750);
  const image = c.toDataURL('image/jpeg', .75), aRetirer = [...traits];
  window.signaler?.('galerie', 'a ajouté un dessin à l’album 🖼️');
  let lot = fs.writeBatch(db);
  lot.set(fs.doc(fs.collection(db,'galerie')), { image, auteur:$('#prenom').value, cree:Date.now() });
  aRetirer.forEach((t, i) => {
    lot.delete(ref('dessins', t.id));
    if ((i+1) % 400 === 0) { ecrire(lot.commit()); lot = fs.writeBatch(db); }
  });
  ecrire(lot.commit());
}
// Fenêtre de confirmation intégrée (remplace confirm(), capricieux sur certains téléphones)
function demander(texte) {
  const d = $('#confirmation');
  d.querySelector('p').textContent = texte; d.returnValue = ''; d.showModal();
  return new Promise(ok => d.addEventListener('close', () => ok(d.returnValue === 'oui'), { once:true }));
}

/* ---------- Agenda et accueil ---------- */
const DEBUT = new Date('2026-11-29T19:38:00+01:00'); // instant fixe, affiché à l'heure locale // début de notre relation
let agMois = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
const leJour = (ev, d) => ev.date === d || (ev.annuel && d > ev.date && d.slice(5) === ev.date.slice(5));
function prochaine(ev, auj) {
  if (!ev.annuel || ev.date >= auj) return ev.date;
  const annee = +auj.slice(0,4), d = annee + ev.date.slice(4);
  return d >= auj ? d : (annee+1) + ev.date.slice(4);
}
const carteEv = (ev, info, actions = '') => `<div class="evenement" style="--e:${propre(ev.couleur)}"><span>${propre(ev.emoji)}</span><div><b>${propre(ev.titre)}</b><small>${info}</small>${actions}</div></div>`;
function afficherAgenda() {
  const a = agMois.getFullYear(), m = agMois.getMonth(), auj = iso(new Date());
  agJour ||= auj;
  $('#ag-mois').textContent = agMois.toLocaleDateString('fr-FR',{month:'long',year:'numeric'});
  let cases = ['L','M','M','J','V','S','D'].map(x => `<b>${x}</b>`).join('') + '<span></span>'.repeat((agMois.getDay()+6)%7);
  for (let n = 1; n <= new Date(a,m+1,0).getDate(); n++) {
    const d = iso(new Date(a,m,n)), ev = evenements.find(x => leJour(x,d));
    cases += `<button type="button" data-ag="${d}" class="${d===auj?'auj':''} ${d===agJour?'choisi':''}" ${ev ? `style="background:${propre(ev.couleur)}55"` : ''}>${n}${ev ? `<small>${propre(ev.emoji)}</small>` : ''}</button>`;
  }
  $('#ag-grille').innerHTML = cases;
  $('#ag-liste').innerHTML = `<h2>${joli(agJour)}</h2>` + (evenements.filter(x => leJour(x,agJour)).map(ev => carteEv(ev, propre(ev.heure || 'Toute la journée'), `<button data-ev="${ev.id}">Modifier</button> <button data-ev-suppr="${ev.id}">Supprimer</button>`)).join('') || '<p class="discret">Rien de prévu ce jour-là.</p>');
  // Rappels : les dates dont le délai de rappel est atteint
  $('#rappels').innerHTML = evenements.map(ev => ({ ev, d:prochaine(ev, auj) }))
    .map(x => ({ ...x, reste:num(x.d) - num(auj) }))
    .filter(x => x.ev.rappel >= 0 && x.reste >= 0 && x.reste <= x.ev.rappel)
    .map(x => ({ ...x, cle:`${x.ev.id}:${x.d}:${x.reste === 0}` }))
    .filter(x => !rappelsVus().includes(x.cle))
    .sort((x,y) => x.reste - y.reste)
    .map(x => carteEv(x.ev, `${x.reste === 0 ? 'Aujourd’hui' : x.reste === 1 ? 'Demain' : `Dans ${x.reste} jours`}${x.ev.heure ? ' à ' + propre(x.ev.heure) : ''}`, `<button type="button" data-rappel-vu="${x.cle}">✓ Vu</button>`)).join('') || '<p class="discret">Aucun rappel pour le moment.</p>';
}
function chrono() {
  if ($('#accueil').hidden) return;
  const maintenant = new Date(), plus = n => { const d = new Date(DEBUT); d.setMonth(d.getMonth()+n); return d; };
  let mois = 0; while (plus(mois+1) <= maintenant) mois++;
  let s = Math.floor((maintenant - plus(mois)) / 1000);
  const j = Math.floor(s/86400); s %= 86400;
  const ans = Math.floor(mois/12);
  $('#duree').textContent = [ans && `${ans} an${ans>1?'s':''}`, mois%12 && `${mois%12} mois`, `${j} jour${j>1?'s':''}`].filter(Boolean).join(', ');
  $('#chrono').innerHTML = [[Math.floor(s/3600),'h'],[Math.floor(s/60)%60,'min'],[s%60,'s']].map(([v,u]) => `<span><b>${v}</b>${u}</span>`).join('');
}
setInterval(chrono, 1000); chrono();
function remplir(ev) {
  const f = $('#ev-form'); f.reset(); evModifie = ev?.id ?? null;
  $('#ev-entete').textContent = ev ? 'Modifier la date' : 'Ajouter une date';
  f.date.value = ev?.date ?? agJour;
  if (ev) { ['titre','heure','emoji','couleur','rappel'].forEach(c => f.elements[c].value = ev[c]); f.annuel.checked = ev.annuel; }
}
$('#ev-form').onsubmit = e => {
  e.preventDefault();
  const f = e.target, ev = { titre:f.titre.value.trim(), date:f.date.value, heure:f.heure.value, emoji:f.emoji.value, couleur:f.couleur.value, rappel:+f.rappel.value, annuel:f.annuel.checked };
  if (!ev.titre) return;
  agJour = ev.date; agMois = new Date(+ev.date.slice(0,4), +ev.date.slice(5,7)-1, 1);
  window.signaler?.(`date-${evModifie ?? ev.titre}`, `${evModifie ? 'a modifié' : 'a ajouté'} une date : ${ev.titre}`);
  ecrire(evModifie ? fs.setDoc(ref('evenements', evModifie), ev) : fs.addDoc(fs.collection(db,'evenements'), ev));
  remplir(); afficherAgenda();
};
// Animation d'entrée rejouée à chaque changement d'onglet
function animer(page) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  page.querySelectorAll('.carte, .note, .bulle, .outils, #toile').forEach((el, i) => el.animate(
    [{ opacity:0, transform:'translateY(24px) scale(.96)' }, { opacity:1, transform:'none' }],
    { duration:450, delay:Math.min(i,6)*70, easing:'ease-out', fill:'backwards' }));
}

/* ---------- Ciné : vidéo YouTube synchronisée et compte à rebours ---------- */
let seance = null, lecteur = null, pret = false;
// L'API YouTube n'est chargée que lorsqu'une vidéo est choisie
function chargerYouTube() {
  if (window.YT?.Player) return creerLecteur();
  if ($('#api-yt')) return;
  window.onYouTubeIframeAPIReady = creerLecteur;
  document.head.append(Object.assign(document.createElement('script'), { id:'api-yt', src:'https://www.youtube.com/iframe_api' }));
}
function creerLecteur() {
  if (lecteur || !seance) return;
  lecteur = new YT.Player('lecteur', { videoId:seance.video, playerVars:{ playsinline:1, rel:0 }, events:{ onReady:() => { pret = true; recaler(); } } });
}
// Aligne ce téléphone sur la position partagée
function recaler() {
  if (!seance) return;
  if (!pret) return chargerYouTube();
  if (lecteur.getVideoData().video_id !== seance.video) lecteur.cueVideoById(seance.video);
  const cible = seance.position + (seance.lecture ? (Date.now() - seance.maj) / 1000 : 0);
  if (seance.lecture) { lecteur.seekTo(cible, true); lecteur.playVideo(); }
  else if (lecteur.getCurrentTime() > 0 || cible > 0) { lecteur.seekTo(cible, true); lecteur.pauseVideo(); }
}
$('#video-form').onsubmit = e => {
  e.preventDefault();
  const video = e.target.lien.value.match(/(?:youtu\.be\/|v=|shorts\/|live\/|embed\/)([\w-]{11})/)?.[1];
  if (!video) { $('#alerte').textContent = 'Ce lien YouTube n’est pas reconnu.'; return; }
  ecrire(fs.setDoc(ref('reglages','cine'), { video, lecture:false, position:0, maj:Date.now() }));
  window.signaler?.('video', 'a choisi une vidéo à regarder ensemble ▶️');
  e.target.reset();
};

/* ---------- Films à voir ---------- */
function afficherFilms() {
  const tri = films.slice().sort((x,y) => y.cree - x.cree);
  const ligne = f => `<div class="ligne film"><button type="button" data-film-vu="${f.id}" aria-pressed="${!!f.vu}">${f.vu ? '✅' : '⬜'} ${propre(f.texte)}</button><button type="button" data-film-suppr="${f.id}" aria-label="Retirer">✕</button></div>`;
  const aVoir = tri.filter(f => !f.vu), vus = tri.filter(f => f.vu);
  const ouvert = $('#films-liste details')?.open;
  $('#films-liste').innerHTML = (aVoir.map(ligne).join('') || '<p class="discret">Aucun film en attente. Ajoutez-en un !</p>')
    + (vus.length ? `<details ${ouvert ? 'open' : ''}><summary>Déjà vus (${vus.length})</summary>${vus.map(ligne).join('')}</details>` : '');
  $('#film-hasard').hidden = aVoir.length < 2;
}
$('#film-form').onsubmit = e => {
  e.preventDefault();
  const texte = e.target.titre.value.trim(); if (!texte) return;
  window.signaler?.(`film-${texte}`, `a ajouté un film : ${texte} 🎬`);
  ecrire(fs.addDoc(fs.collection(db,'activites'), { type:'film', texte, vu:false, cree:Date.now() }));
  e.target.reset();
};

/* ---------- Surnoms ---------- */
let pourQui = 'romane', surnomModifie = null;
const classement = () => surnoms.filter(n => n.pour === pourQui).sort((x,y) => (x.rang ?? x.cree) - (y.rang ?? y.cree));
function afficherSurnoms() {
  const liste = classement();
  $('#surnoms-liste').innerHTML = liste.map((n,i) => `<div class="surnom">
    <span class="rang">${['🥇','🥈','🥉'][i] || i+1}</span>
    <div class="texte"><strong>${propre(n.texte)}</strong>${n.description ? `<small>${propre(n.description)}</small>` : ''}</div>
    <div class="actions">
      <button type="button" data-monter="${n.id}" aria-label="Monter"${i ? '' : ' disabled'}>▲</button>
      <button type="button" data-descendre="${n.id}" aria-label="Descendre"${i < liste.length-1 ? '' : ' disabled'}>▼</button>
      <button type="button" data-surnom-edit="${n.id}" aria-label="Modifier">✏️</button>
      <button type="button" data-surnom-suppr="${n.id}" aria-label="Retirer">✕</button>
    </div></div>`).join('') || '<p class="discret">Aucun surnom pour l’instant.</p>';
}
function finirSurnom() {
  surnomModifie = null; $('#surnom-form').reset();
  $('#surnom-ok').textContent = 'Ajouter'; $('#surnom-annuler').hidden = true;
}
function deplacerSurnom(id, sens) {
  const liste = classement(), i = liste.findIndex(n => n.id === id), j = i + sens;
  if (i < 0 || j < 0 || j >= liste.length) return;
  [liste[i], liste[j]] = [liste[j], liste[i]];
  const lot = fs.writeBatch(db);
  liste.forEach((n, rang) => lot.update(ref('activites', n.id), { rang }));
  ecrire(lot.commit());
}
$('#surnom-form').onsubmit = e => {
  e.preventDefault();
  const f = e.target, texte = f.surnom.value.trim(), description = f.description.value.trim();
  if (!texte) return;
  window.signaler?.(`surnom-${texte}`, surnomModifie ? `a modifié un surnom 💕` : `a ajouté un surnom 💕`);
  ecrire(surnomModifie
    ? fs.updateDoc(ref('activites', surnomModifie), { texte, description })
    : fs.addDoc(fs.collection(db,'activites'), { type:'surnom', pour:pourQui, texte, description, cree:Date.now(), rang:Date.now() }));
  finirSurnom();
};
$('#surnom-annuler').onclick = finirSurnom;
$$('#qui button').forEach(b => b.onclick = () => {
  pourQui = b.dataset.pour; finirSurnom();
  $$('#qui button').forEach(x => x.setAttribute('aria-pressed', x === b));
  afficherSurnoms();
});
$$('#vues button').forEach(b => b.onclick = () => {
  $$('#vues button').forEach(x => x.setAttribute('aria-pressed', x === b));
  const vue = b.dataset.vue;
  $('#films').hidden = $('#video-zone').hidden = vue !== 'films';
  $('#surnoms').hidden = vue !== 'surnoms';
  $('#envies').hidden = vue !== 'envies';
});

/* ---------- Bucket list ---------- */
function afficherEnvies() {
  const tri = envies.slice().sort((x,y) => (!!x.fait - !!y.fait) || (y.fait || y.cree) - (x.fait || x.cree));
  const faites = envies.filter(n => n.fait).length;
  $('#envies-bilan').textContent = envies.length ? `${faites} sur ${envies.length} réalisée(s)` : '';
  $('#envies-liste').innerHTML = tri.map(n => `<div class="ligne film"><button type="button" data-envie="${n.id}" aria-pressed="${!!n.fait}">${n.fait ? '✅' : '⬜'} ${propre(n.texte)}${n.fait ? `<small> · fait le ${new Date(n.fait).toLocaleDateString('fr-FR')}</small>` : ''}</button><button type="button" data-envie-edit="${n.id}" aria-label="Modifier">✏️</button><button type="button" data-envie-suppr="${n.id}" aria-label="Retirer">✕</button></div>`).join('')
    || '<p class="discret">Une envie à deux ? Ajoutez-la !</p>';
}
let envieModifiee = null;
function finirEnvie() {
  envieModifiee = null; $('#envie-form').reset();
  $('#envie-ok').textContent = 'Ajouter'; $('#envie-annuler').hidden = true;
}
$('#envie-annuler').onclick = finirEnvie;
$('#envie-form').onsubmit = e => {
  e.preventDefault();
  const texte = e.target.titre.value.trim(); if (!texte) return;
  window.signaler?.(`envie-${envieModifiee ?? texte}`, `${envieModifiee ? 'a modifié dans' : 'a ajouté à'} la bucket list : ${texte} ✨`);
  ecrire(envieModifiee
    ? fs.updateDoc(ref('activites', envieModifiee), { texte })
    : fs.addDoc(fs.collection(db,'activites'), { type:'envie', texte, fait:null, cree:Date.now() }));
  finirEnvie();
};

/* ---------- Cycle ---------- */
// Statut d'une date : règles saisies, prévisions, fenêtre fertile
function statut(date) {
  const d = num(date), P = durees.regles;
  const i = periodes.findLastIndex(p => num(p.id) <= d);
  if (i < 0) return {};
  const debut = num(periodes[i].id), suivant = periodes[i+1];
  const L = suivant ? num(suivant.id) - debut : durees.cycle;
  const ecart = d - debut, j = ecart % L;
  if (ecart < P) return { classe:'regles', phase:'m', j:ecart };
  const classe = !suivant && ecart >= L && j < P ? 'prevues' : j === L-14 ? 'ovulation' : j >= L-19 && j <= L-13 ? 'fertile' : '';
  const phase = j < P ? 'm' : j < L-15 ? 'f' : j <= L-13 ? 'o' : 'l';
  return { classe, phase, j };
}
function afficherCycle() {
  const auj = iso(new Date()), dernier = periodes.filter(p => p.id <= auj).at(-1);
  let html = '<h2>Bienvenue</h2><p>Choisissez dans le calendrier le premier jour des dernières règles, puis indiquez qu’elles ont commencé.</p>', conseil = 'Les conseils apparaîtront après la première saisie.';
  if (dernier) {
    const ecart = num(auj) - num(dernier.id), retard = ecart - durees.cycle;
    if (retard >= 0) {
      html = `<h2>Règles attendues</h2><p>${retard ? `Prévues il y a ${retard} jour(s).` : 'Prévues aujourd’hui.'} Un cycle peut varier ; pensez à noter leur début.</p>`;
      conseil = 'Reste à l’écoute, sans pression ni conclusions hâtives.';
    } else {
      const [nom, info, pourMatys] = PHASES[statut(auj).phase];
      html = `<h2>${nom}</h2><p><b>Jour ${ecart+1}</b> du cycle. ${info}</p><p>Prochaines règles estimées le ${joli(depuis(num(dernier.id)+durees.cycle))}.</p>`;
      conseil = pourMatys;
    }
  }
  $('#phase').innerHTML = html; $('#astuce p').textContent = conseil;

  // Calendrier (semaine commençant le lundi)
  const a = mois.getFullYear(), m = mois.getMonth();
  $('#mois').textContent = mois.toLocaleDateString('fr-FR',{month:'long',year:'numeric'});
  let cases = ['L','M','M','J','V','S','D'].map(x => `<b>${x}</b>`).join('') + '<span></span>'.repeat((mois.getDay()+6)%7);
  for (let n = 1; n <= new Date(a,m+1,0).getDate(); n++) {
    const d = iso(new Date(a,m,n));
    cases += `<button data-jour="${d}" aria-label="${joli(d)} ${statut(d).classe || ''}" class="${statut(d).classe || ''} ${d===auj?'auj':''} ${d===choisi?'choisi':''} ${jours[d]?'note-jour':''}">${n}</button>`;
  }
  $('#calendrier').innerHTML = cases;
  if (!brouillon) afficherJour();

  // Historique et durée moyenne observée (écarts plausibles seulement)
  const longueurs = periodes.slice(1).map((p,i) => num(p.id)-num(periodes[i].id));
  const valides = longueurs.filter(l => l >= 20 && l <= 45);
  const moyenne = valides.length && Math.round(valides.reduce((s,l) => s+l, 0) / valides.length);
  $('#historique').innerHTML = (moyenne ? `<p>Moyenne observée : <b>${moyenne} jours</b></p><button data-moyenne="${moyenne}">Utiliser cette moyenne</button>` : '')
    + periodes.map((p,i) => `<div class="ligne"><p>${joli(p.id)}<br><small>${longueurs[i] ? `${longueurs[i]} jours` : 'Cycle en cours'}</small></p><button data-oublier="${p.id}">Retirer</button></div>`).reverse().join('');
}
function afficherJour() {
  const f = $('#suivi'), j = jours[choisi] ?? {};
  $('#jour-titre').textContent = joli(choisi);
  f.flux.value = j.flux ?? ''; f.note.value = j.note ?? '';
  $('#symptomes').innerHTML = SYMPTOMES.map(s => `<button type="button" aria-pressed="${!!j.symptomes?.includes(s)}" class="${j.symptomes?.includes(s)?'actif':''}">${s}</button>`).join('');
  $('#debut').disabled = choisi > iso(new Date());
}

/* ---------- Événements ---------- */
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const d = b.dataset;
  if (d.onglet) { $$('main').forEach(m => m.hidden = m.id !== d.onglet); $$('nav button').forEach(x => x.classList.toggle('actif', x === b)); }
  if ('filtre' in d) { filtre = d.filtre; $$('#filtres button').forEach(x => x.classList.toggle('actif', x === b)); afficherNotes(); }
  if (d.reagir) {
    const n = notes.find(x => x.id === d.reagir), moi = $('#prenom').value;
    // Retoucher le même emoji retire la réaction
    if (n && n.reactions?.[moi] !== d.emoji) window.signaler?.(`reaction-${n.id}`, `a réagi ${d.emoji} à un mot`);
    if (n) ecrire(fs.updateDoc(ref('notes', n.id), { [`reactions.${moi}`]: n.reactions?.[moi] === d.emoji ? fs.deleteField() : d.emoji }));
  }
  if (b.id === 'nouvelle') editer();
  if (d.modifier) editer(notes.find(n => n.id === d.modifier));
  if (d.supprimer) demander('Supprimer ce mot pour vous deux ?').then(ok => ok && ecrire(fs.deleteDoc(ref('notes', d.supprimer))));
  if (d.emoji) { emoji = d.emoji; afficherHumeurs(); }
  if (d.onglet === 'humeur') afficherHumeurs();
  if (d.onglet) { if (d.onglet === 'accueil' || d.onglet === 'agenda') { afficherAgenda(); chrono(); } animer($('#' + d.onglet)); }
  if (d.ag) { agJour = d.ag; if (!evModifie) $('#ev-form').date.value = agJour; afficherAgenda(); }
  if (d.pas) { agMois = new Date(agMois.getFullYear(), agMois.getMonth() + +d.pas, 1); afficherAgenda(); }
  if (d.ev) { remplir(evenements.find(x => x.id === d.ev)); $('#ev-form').scrollIntoView({ behavior:'smooth' }); }
  if (d.evSuppr) demander('Supprimer cette date pour vous deux ?').then(ok => { if (ok) { ecrire(fs.deleteDoc(ref('evenements', d.evSuppr))); if (evModifie === d.evSuppr) remplir(); } });
  if (b.id === 'ev-annuler') remplir();
  if (d.cine === 'recaler') recaler();
  else if (d.cine && pret) ecrire(fs.setDoc(ref('reglages','cine'), { video:seance.video, lecture:d.cine === 'lecture', position:lecteur.getCurrentTime() || 0, maj:Date.now() }));
  if (d.couleur) { couleur = d.couleur; $$('#couleurs button').forEach(x => x.classList.toggle('actif', x === b)); }
  if (b.id === 'annuler') { const t = traits.findLast(t => t.auteur === uid); if (t) ecrire(fs.deleteDoc(ref('dessins', t.id))); }
  if (b.id === 'effacer') demander('Effacer tout le dessin pour vous deux ?').then(ok => ok && toutEffacer());
  if (b.id === 'image') garderImage();
  if (b.id === 'reponse') {
    if (!traits.length) $('#alerte').textContent = 'La feuille est vide : dessinez d’abord quelque chose.';
    else demander('Ranger ce dessin dans l’album et ouvrir une feuille blanche ?').then(ok => ok && archiver());
  }
  if (d.filmVu) { const f = films.find(x => x.id === d.filmVu); if (f) ecrire(fs.updateDoc(ref('activites', f.id), { vu:!f.vu })); }
  if (d.monter) deplacerSurnom(d.monter, -1);
  if (d.descendre) deplacerSurnom(d.descendre, 1);
  if (d.surnomEdit) {
    const n = surnoms.find(x => x.id === d.surnomEdit), f = $('#surnom-form');
    if (n) { surnomModifie = n.id; f.surnom.value = n.texte; f.description.value = n.description || ''; $('#surnom-ok').textContent = 'Enregistrer'; $('#surnom-annuler').hidden = false; f.surnom.focus(); }
  }
  if (d.surnomSuppr) demander('Retirer ce surnom ?').then(ok => ok && ecrire(fs.deleteDoc(ref('activites', d.surnomSuppr))));
  if (d.envie) { const n = envies.find(x => x.id === d.envie); if (n && !n.fait) window.signaler?.(`fait-${n.id}`, `a coché « ${n.texte} » dans la bucket list ✅`); if (n) ecrire(fs.updateDoc(ref('activites', n.id), { fait: n.fait ? null : Date.now() })); }
  if (d.envieEdit) {
    const n = envies.find(x => x.id === d.envieEdit), f = $('#envie-form');
    if (n) { envieModifiee = n.id; f.titre.value = n.texte; $('#envie-ok').textContent = 'Enregistrer'; $('#envie-annuler').hidden = false; f.titre.focus(); }
  }
  if (d.envieSuppr) demander('Retirer cette envie pour vous deux ?').then(ok => ok && ecrire(fs.deleteDoc(ref('activites', d.envieSuppr))));
  if (d.rappelVu) masquerRappels([d.rappelVu]);
  if (b.id === 'effacer-notifs') {
    masquerRappels($$('[data-rappel-vu]').map(x => x.dataset.rappelVu));
    // Ferme aussi les notifications restées dans le téléphone
    navigator.serviceWorker?.getRegistration().then(r => r?.getNotifications()).then(l => l?.forEach(n => n.close()));
    navigator.clearAppBadge?.();
  }
  if (d.filmSuppr) demander('Retirer ce film pour vous deux ?').then(ok => ok && ecrire(fs.deleteDoc(ref('activites', d.filmSuppr))));
  if (b.id === 'film-hasard') { const l = films.filter(f => !f.vu); if (l.length) $('#film-choisi').textContent = `🍿 Ce soir : ${l[Math.floor(Math.random()*l.length)].texte}`; }
  if (d.retirer) demander('Supprimer ce dessin de l’album pour vous deux ?').then(ok => ok && ecrire(fs.deleteDoc(ref('galerie', d.retirer))));
  if ('fermer' in d) b.closest('dialog').close();
  if (b.id === 'ouvrir-reglages') $('#reglages').showModal();
  if (d.themeChoix) { memoire('couleur', ''); theme(d.themeChoix); }
  if (d.jour) { choisi = d.jour; brouillon = false; afficherCycle(); }
  if (b.closest('#symptomes')) { brouillon = true; b.setAttribute('aria-pressed', b.classList.toggle('actif')); }
  if (b.id === 'prec' || b.id === 'suiv') { mois = new Date(mois.getFullYear(), mois.getMonth() + (b.id === 'suiv' ? 1 : -1), 1); afficherCycle(); }
  if (b.id === 'debut') { const jour = choisi; demander(`Noter un début de règles le ${joli(jour)} ?`).then(ok => ok && ecrire(fs.setDoc(ref('periodes', jour), { cree:Date.now() }))); }
  if (d.oublier) demander('Retirer ce début de cycle ?').then(ok => ok && ecrire(fs.deleteDoc(ref('periodes', d.oublier))));
  if (d.moyenne) ecrire(fs.setDoc(ref('reglages','cycle'), { cycle:+d.moyenne }, { merge:true }));
  if (b.id === 'deconnexion') { $('#reglages').close(); A.signOut(auth).catch(alerte); }
  if (b.id === 'export') exporter();
});
$('#recherche').oninput = afficherNotes;
$('#suivi').oninput = () => brouillon = true;
$('#note-form').onsubmit = e => {
  e.preventDefault();
  const f = e.target;
  const n = { auteur:f.auteur.value, titre:f.titre.value.trim(), texte:f.texte.value.trim(), epingle:f.epingle.checked, modifie:Date.now() };
  if (!n.texte) return;
  ecrire(enEdition ? fs.updateDoc(ref('notes', enEdition), n) : fs.addDoc(fs.collection(db,'notes'), { ...n, cree:Date.now() }));
  window.signaler?.(`note-${enEdition ?? n.modifie}`, enEdition ? 'a modifié un mot 📝' : 'a écrit un nouveau mot 💌');
  $('#editeur').close();
};
$('#suivi').onsubmit = e => {
  e.preventDefault();
  const j = { flux:e.target.flux.value, note:e.target.note.value.trim(), symptomes:$$('#symptomes .actif').map(b => b.textContent) };
  brouillon = false;
  // Une journée vidée est supprimée
  ecrire(j.flux || j.note || j.symptomes.length ? fs.setDoc(ref('jours', choisi), j) : fs.deleteDoc(ref('jours', choisi)));
};
$('#humeur-form').onsubmit = e => {
  e.preventDefault();
  if (!emoji) { $('#alerte').textContent = 'Choisissez d’abord une humeur.'; return; }
  const auteur = $('#prenom').value;
  ecrire(fs.setDoc(ref('humeurs', `${iso(new Date())}_${auteur}`), { auteur, emoji, mot:e.target.mot.value.trim(), maj:Date.now() }));
  window.signaler?.('humeur', `a changé son humeur en « ${EMOJIS.find(x => x[0] === emoji)?.[1]} » ${emoji}`);
  e.target.reset(); emoji = ''; afficherHumeurs();
};
$('#durees').onsubmit = e => {
  e.preventDefault();
  ecrire(fs.setDoc(ref('reglages','cycle'), { cycle:+e.target.cycle.value, regles:+e.target.regles.value }));
  document.activeElement.blur();
};

/* ---------- Couleur libre, propre à chaque appareil ---------- */
let teinte = { h:210, s:.53, v:.64 };
const enHex = ({ h, s, v }) => '#' + [5,3,1].map(n => { const k = (n + h/60) % 6; return Math.round(255 * (v - v*s*Math.max(0, Math.min(k, 4-k, 1)))).toString(16).padStart(2,'0'); }).join('');
function appliquerCouleur() {
  const r = document.documentElement, sombre = r.dataset.sombre === 'oui';
  let libre = null;
  try { libre = JSON.parse(memoire('couleur')); } catch {}
  ['--c','--bouton','--sur'].forEach(p => r.style.removeProperty(p));
  $('#repere').hidden = !libre;
  if (!libre) return;
  teinte = libre;
  const hex = enHex(libre);
  // Luminance : sert à garder un texte lisible sur les couleurs claires
  const [R,G,B] = [1,3,5].map(i => (parseInt(hex.slice(i,i+2),16)/255) ** 2.2);
  const clair = .2126*R + .7152*G + .0722*B > .3;
  r.style.setProperty('--bouton', hex);
  r.style.setProperty('--sur', clair ? '#111' : '#fff');
  r.style.setProperty('--c', sombre ? `color-mix(in srgb, ${hex} 60%, white)` : clair ? `color-mix(in srgb, ${hex} 55%, black)` : hex);
  $('meta[name=theme-color]').content = hex;
  const a = libre.h * Math.PI / 180;
  $('#repere').style.cssText = `left:${50 + Math.sin(a)*libre.s*50}%;top:${50 - Math.cos(a)*libre.s*50}%;background:${hex}`;
  $('#lumiere').value = libre.v * 100;
  $$('[data-theme-choix]').forEach(b => b.classList.remove('actif'));
}
function choisirCouleur(changement) {
  teinte = { ...teinte, ...changement };
  memoire('couleur', JSON.stringify(teinte)); appliquerCouleur();
}
function toucherRoue(e) {
  const r = $('#roue').getBoundingClientRect(), x = e.clientX - r.left - r.width/2, y = e.clientY - r.top - r.height/2;
  choisirCouleur({ h:(Math.atan2(x, -y) * 180/Math.PI + 360) % 360, s:Math.min(1, Math.hypot(x,y) / (r.width/2)) });
}
$('#roue').onpointerdown = e => { e.currentTarget.setPointerCapture(e.pointerId); toucherRoue(e); };
$('#roue').onpointermove = e => { if (e.currentTarget.hasPointerCapture(e.pointerId)) toucherRoue(e); };
$('#lumiere').oninput = e => choisirCouleur({ v:e.target.value / 100 });

/* ---------- Paramètres propres à chaque appareil ---------- */
const rappelsVus = () => { try { return JSON.parse(memoire('rappels-vus')) || []; } catch { return []; } };
function masquerRappels(cles) {
  memoire('rappels-vus', JSON.stringify([...rappelsVus(), ...cles].slice(-200)));
  afficherAgenda();
}
const memoire = (cle, val) => { try { if (val !== undefined) localStorage.setItem(cle, val); return localStorage.getItem(cle); } catch { return null; } };
function theme(nom = document.documentElement.dataset.theme) {
  const r = document.documentElement;
  r.dataset.theme = memoire('theme', nom) ?? nom;
  $('meta[name=theme-color]').content = r.dataset.sombre === 'oui' ? '#131a23' : nom === 'matys' ? '#0047ab' : '#587ea4';
  $$('[data-theme-choix]').forEach(b => b.classList.toggle('actif', b.dataset.themeChoix === nom));
  appliquerCouleur();
}
$('#sombre').checked = memoire('sombre') === 'oui';
$('#sombre').onchange = e => { const v = e.target.checked ? 'oui' : 'non'; memoire('sombre', v); document.documentElement.dataset.sombre = v; theme(); };
$('#prenom').onchange = e => { memoire('prenom-' + uid, e.target.value); afficherNotes(); };
function exporter() {
  const contenu = JSON.stringify({ exporteLe:new Date().toISOString(), notes, periodes, jours, durees, humeurs, dessins:traits, evenements, galerie, films, surnoms, envies }, null, 2);
  const lien = Object.assign(document.createElement('a'), { href:URL.createObjectURL(new Blob([contenu], { type:'application/json' })), download:`romane-matys-${iso(new Date())}.json` });
  lien.click(); setTimeout(() => URL.revokeObjectURL(lien.href), 1000);
}

/* ---------- Démarrage ---------- */
async function demarrer() {
  window.lucide?.createIcons(); theme();
  if (firebaseConfig.apiKey.startsWith('VOTRE')) {
    $('#chargement').textContent = 'Presque prêt : renseignez vos clés dans firebase-config.js (voir le guide).';
    return;
  }
  const base = 'https://www.gstatic.com/firebasejs/10.12.2/';
  const [App, Auth, Store] = await Promise.all(['app','auth','firestore'].map(n => import(`${base}firebase-${n}.js`)));
  A = Auth; fs = Store;
  const app = App.initializeApp(firebaseConfig);
  auth = A.getAuth(app); // la session reste mémorisée sur le téléphone
  db = fs.initializeFirestore(app, { localCache: fs.persistentLocalCache() });
  $('#connexion').onsubmit = async e => {
    e.preventDefault();
    const f = e.target, msg = f.querySelector('.erreur');
    msg.textContent = 'Connexion…';
    try { await A.signInWithEmailAndPassword(auth, f.email.value, f.mdp.value); msg.textContent = ''; f.reset(); }
    catch (err) { msg.textContent = err.code === 'auth/network-request-failed' ? 'Pas de réseau. Réessayez.' : 'Connexion impossible. Vérifiez l’email et le mot de passe.'; }
  };
  A.onAuthStateChanged(auth, user => {
    arrets.forEach(stop => stop()); arrets = [];
    $('#chargement').hidden = true; $('#connexion').hidden = !!user; $('#app').hidden = !user;
    if (!user) { notes = []; periodes = []; jours = {}; humeurs = []; traits = []; evenements = []; galerie = []; films = []; afficherFilms(); surnoms = []; finirSurnom(); afficherSurnoms(); envies = []; finirEnvie(); afficherEnvies(); $('#film-choisi').textContent = ''; afficherGalerie(); redessiner(); afficherAgenda(); $('#liste').innerHTML = ''; return; }
    uid = user.uid;
    $('#prenom').value = memoire('prenom-' + uid) || (user.email.toLowerCase() === 'matys.romane@gmail.com' ? 'Matys' : 'Romane');
    ecouter();
  });
}
demarrer().catch(e => { console.error(e); $('#chargement').hidden = false; $('#chargement').textContent = 'Impossible de démarrer. Vérifiez la connexion et firebase-config.js, puis rechargez la page.'; });
