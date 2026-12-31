// Bilan : calculé à partir de toutes les données Firestore (sans limite), à l'heure locale
const base = 'https://www.gstatic.com/firebasejs/10.12.2/';
const P = await import(base + 'firebase-app.js'), F = await import(base + 'firebase-firestore.js');
const DEBUT = new Date('2026-11-29T19:38:00+01:00');
const h = s => String(s ?? '').replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
const jourDe = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const top = l => { const c = {}; l.forEach(x => x && (c[x] = (c[x] || 0) + 1)); return Object.entries(c).sort((a,b) => b[1]-a[1]); };
const barres = l => { const n = l.reduce((s,x) => s+x[1], 0); return l.map(([k,v]) => `<div class="b-ligne"><span>${h(k)}</span><div class="b-piste"><i style="width:${v*100/n}%"></i></div><small>${Math.round(v*100/n)}%</small></div>`).join('') || '<p class="discret">Rien pour cette période.</p>'; };
const tuile = (icone, chiffre, texte) => `<div class="b-tuile"><span>${icone}</span><strong>${chiffre}</strong><small>${texte}</small></div>`;
const carte = (titre, contenu, classe = '') => `<section class="b-carte ${classe}"><h3>${titre}</h3>${contenu}</section>`;
const s_ = (n, mot) => mot + (n > 1 ? 's' : '');

const bouton = Object.assign(document.createElement('button'), { type:'button', id:'voir-bilan', textContent:'📊' });
bouton.setAttribute('aria-label', 'Bilan');
const fenetre = document.createElement('dialog');
fenetre.id = 'bilan';
fenetre.innerHTML = `<h2>Notre bilan</h2><select aria-label="Période"><option value="mois">Ce mois-ci</option><option value="dernier">Le mois dernier</option><option value="annee">Cette année</option><option value="tout">Depuis le début</option></select><div class="b-corps"></div><button type="button">Fermer</button>`;
document.querySelector('#app header').append(bouton);
document.body.append(fenetre);
const choix = fenetre.querySelector('select'), zone = fenetre.querySelector('.b-corps');
fenetre.querySelector('button').onclick = () => fenetre.close();

function ensemble(maintenant) {
  const plus = n => { const d = new Date(DEBUT); d.setDate(1); d.setMonth(d.getMonth()+n); d.setDate(Math.min(DEBUT.getDate(), new Date(d.getFullYear(), d.getMonth()+1, 0).getDate())); return d; };
  let mois = (maintenant.getFullYear()-DEBUT.getFullYear())*12 + maintenant.getMonth()-DEBUT.getMonth();
  if (plus(mois) > maintenant) mois--;
  const jours = Math.floor((maintenant - DEBUT) / 864e5);
  const auj = new Date(maintenant.getFullYear(), maintenant.getMonth(), maintenant.getDate());
  const dans = cible => Math.round((cible - auj) / 864e5);
  let m29 = new Date(auj.getFullYear(), auj.getMonth(), Math.min(29, new Date(auj.getFullYear(), auj.getMonth()+1, 0).getDate()));
  if (m29 < auj) m29 = new Date(auj.getFullYear(), auj.getMonth()+1, Math.min(29, new Date(auj.getFullYear(), auj.getMonth()+2, 0).getDate()));
  let an = new Date(auj.getFullYear(), 10, 29);
  if (an < auj || an.getFullYear() === 2026) an = new Date(Math.max(auj.getFullYear()+1, 2027), 10, 29);
  return `<section class="b-hero"><strong>${jours}</strong><span>${s_(jours,'jour')} ensemble</span><small>${Math.max(mois,0)} mois · ${Math.floor(jours/7)} ${s_(Math.floor(jours/7),'semaine')}</small></section>
    <div class="b-grille">${tuile('💗', 'J-' + dans(m29), 'prochain 29')}${tuile('💞', 'J-' + dans(an), 'notre anniversaire')}</div>`;
}

// Prochaines dates : agenda (annuel compris) et fêtes fixes
function prochains(evenements, auj) {
  const annee = +auj.slice(0,4);
  const suite = (mj) => `${annee}-${mj}` >= auj ? `${annee}-${mj}` : `${annee+1}-${mj}`;
  const fixes = [['01-01','Nouvel An 🥳'],['01-14','Anniversaire de Matys 🎂'],['02-14','Saint-Valentin 💘'],['10-13','Anniversaire de Romane 🎂'],['12-25','Noël 🎄']]
    .map(([mj,titre]) => ({ date:suite(mj), titre }));
  const agenda = evenements.map(e => ({ titre:`${e.emoji || '📅'} ${e.titre}`, date:e.annuel && e.date < auj ? suite(e.date.slice(5)) : e.date }));
  return [...agenda, ...fixes.filter(f => !agenda.some(e => e.date === f.date && /anniv|no[eë]l|valentin|nouvel/i.test(e.titre)))].filter(e => e.date >= auj).sort((a,b) => a.date.localeCompare(b.date)).slice(0,3);
}

async function calculer() {
  zone.textContent = 'Chargement…';
  try {
    const db = F.getFirestore(P.getApps()[0]);
    const [notes, humeurs, activites, galerie, evenements] = await Promise.all(['notes','humeurs','activites','galerie','evenements']
      .map(async n => (await F.getDocs(F.collection(db, n))).docs.map(d => ({ id:d.id, ...d.data() }))));
    const now = new Date(), a = now.getFullYear(), m = now.getMonth();
    const [de, fin] = { mois:[new Date(a,m,1), new Date(a,m+1,1)], dernier:[new Date(a,m-1,1), new Date(a,m,1)], annee:[new Date(a,0,1), new Date(a+1,0,1)], tout:[new Date(0), new Date(9999,0,1)] }[choix.value];
    const dans = t => typeof t === 'number' && t >= +de && t < +fin;
    const jourDans = j => j >= jourDe(de) && (choix.value === 'tout' || j < jourDe(fin));

    const mots = notes.filter(n => dans(n.cree));
    const hum = humeurs.filter(x => jourDans(x.id.slice(0,10)));
    const parQui = qui => {
      const l = hum.filter(x => x.auteur === qui).sort((x,y) => x.id.localeCompare(y.id));
      const e = top(l.map(x => x.emoji));
      return carte(qui, `${e.length ? `<div class="b-gros">${h(e[0][0])}</div><p class="b-suite">${l.slice(-7).map(x => h(x.emoji)).join(' ')}</p>` : ''}${barres(e.slice(0,4))}`, qui);
    };
    const type = t => activites.filter(x => x.type === t);
    const films = type('film'), envies = type('envie'), surnoms = type('surnom');
    const n1 = qui => surnoms.filter(s => s.pour === qui).sort((x,y) => (x.rang ?? x.cree) - (y.rang ?? y.cree))[0]?.texte ?? '—';
    const dessins = galerie.filter(x => dans(x.cree)).length;
    const temps = [...notes, ...activites, ...galerie].map(x => x.cree).concat(humeurs.map(x => x.maj)).filter(dans).map(t => new Date(t));
    const jour = top(temps.map(d => d.toLocaleDateString('fr-FR', { weekday:'long' })))[0]?.[0];
    const heure = top(temps.map(d => ['la nuit','le matin','l’après-midi','le soir'][Math.floor(d.getHours()/6)]))[0]?.[0];
    const auj = jourDe(now);
    const evs = evenements.map(e => ({ ...e, date:e.annuel && choix.value !== 'tout' && e.date < jourDe(de) ? `${de.getFullYear()}${e.date.slice(4)}` : e.date })).filter(e => jourDans(e.date));
    const emoji = top(evs.map(e => e.emoji))[0]?.[0] ?? '—';
    const reaction = top(mots.flatMap(n => Object.values(n.reactions ?? {})))[0]?.[0] ?? '—';
    const total = mots.length + dessins + hum.length;

    const nf = films.filter(x => dans(x.cree)).length, ne = envies.filter(x => dans(x.fait)).length;
    const pct = envies.length ? Math.round(envies.filter(x => x.fait).length*100/envies.length) : 0;
    zone.innerHTML = `${ensemble(now)}
      <p class="b-phrase">${total > 30 ? 'Quelle période remplie, vous êtes inséparables 💞' : total ? 'De jolis moments partagés, continuez 🌷' : 'Une page blanche à remplir à deux ✨'}</p>
      <h3 class="b-titre">Vos humeurs</h3><div class="b-grille">${parQui('Romane')}${parQui('Matys')}</div>
      <h3 class="b-titre">En chiffres</h3><div class="b-grille">
        ${tuile('💌', mots.length, s_(mots.length,'mot'))}${tuile('🖼️', dessins, s_(dessins,'dessin'))}
        ${tuile('🎬', nf, s_(nf,'film') + ' ' + s_(nf,'ajouté'))}${tuile('✨', ne, s_(ne,'envie') + ' ' + s_(ne,'réalisée'))}</div>
      ${carte('Qui écrit le plus ?', barres(top(mots.map(n => n.auteur))) + `<p>Réaction favorite : ${h(reaction)}</p>`)}
      ${carte('Bucket list', `<div class="b-piste b-large"><i style="width:${pct}%"></i></div><p>${pct}% réalisée · ${envies.length} ${s_(envies.length,'envie')}</p>`)}
      ${carte('Vos surnoms préférés', `<p>Romane : <strong>${h(n1('romane'))}</strong></p><p>Matys : <strong>${h(n1('matys'))}</strong></p>`)}
      ${carte('À venir', prochains(evenements, auj).map(e => `<div class="b-date"><span>${h(e.titre)}</span><small>${new Date(e.date + 'T12:00').toLocaleDateString('fr-FR', { day:'numeric', month:'short' })}</small></div>`).join(''))}
      ${jour ? `<p class="b-phrase">⏰ Vous êtes surtout actifs le ${jour}, ${heure}.</p>` : ''}`;
  } catch (e) { console.error(e); zone.textContent = 'Impossible de charger le bilan.'; }
}
choix.onchange = calculer;
bouton.onclick = () => { fenetre.showModal(); calculer(); };
