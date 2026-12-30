# Manuel Ferrante Coaching — note per Claude

Manuel è un coach di streetlifting/calisthenics. Scrive in italiano, spesso dal telefono e a voce:
rispondi in italiano semplice, breve, senza gergo tecnico. Vuole cose veloci, curate e oneste
(se qualcosa non funziona o non è verificato, dillo).

## Repository e pubblicazione

- Si lavora sul branch `claude/brief-redesign-sito-jzyaim` e, con il suo consenso già dato, si
  pubblica anche su `main` (`git push origin claude/brief-redesign-sito-jzyaim:main`).
- `main` è servito da GitHub Pages: **https://manuelferrante-rgb.github.io/Manuel-Ferrante-Coaching/**
  (sito di prova). GoodLift di prova: **…/Manuel-Ferrante-Coaching/goodlift/**.
- **29 dic 2026: il sito è su GitHub Pages con il dominio vero** https://manuelferrante.it (file `CNAME`,
  creato da Settings → Pages: non toglierlo). DNS su Squarespace fatti, HTTPS attivo (Let's Encrypt), www → senza www.
  Modulo provato (arriva con UTM). **30 dic: Netlify chiuso da Manuel.** Pagine nuove: `strumenti/` (massimale e
  tabella carichi con le formule del suo foglio "Top Set Calculator", quiz programma), `regole/` (schede valida/no rep),
  stile comune `pagine.css`, `sitemap.xml`, `robots.txt`, README e moduli segnalazione in `.github/`. Modulo: campo
  anti-spam `_gotcha`, dopo l'invio resta sul video di conferma. Le modifiche si provano prima (anteprima) e si
  pubblicano solo col suo ok: sito e GoodLift devono funzionare sempre. manuelferrante.com (Squarespace, scade set 2027, senza
  rinnovo automatico): aveva 4 A verso GitHub Pages non reclamati → sito di casinò; ora inoltro 301 @ e www → .it.
- **Da ricordare a Manuel (21 dic):** tutto (sito + GoodLift + archivio) va spostato su manuelferrante.it.
  Decisione aperta: lasciare Netlify o passare a GitHub Pages. Consiglio dato: GitHub Pages (gratis, si
  aggiorna da solo a ogni modifica, HTTPS col dominio, niente caricamenti a mano; non servono funzioni
  server: modulo su Formspree, archivio GoodLift su Google Drive). Dopo lo spostamento l'archivio
  continua a funzionare senza cambiare niente.
- **23 dic: passaggio al dominio avviato.** Repo pubblico (Pages gratis). Sul sito: link GoodLift nel menu, nel
  drawer, nel footer e sezione "Giudica la tua alzata" prima delle FAQ. 29 dic: video 07 e 08 presi dal sito Netlify e messi nel repo;
  confronto col sito online fatto (stessa pagina + aggiunte GoodLift/UTM; Netlify non ha altre pagine, robots,
  sitemap o favicon a parte; foto e video identici). Indirizzi canonical/og senza www. Manuel non ha email sul dominio (niente MX da tenere).
  Il dominio si imposta da Settings → Pages (crea il CNAME); DNS Squarespace: 4 A @ → 185.199.108-111.153, CNAME www →
  manuelferrante-rgb.github.io.
- Commit in italiano, con le righe di attribuzione richieste dalla sessione. Mai nomi di modelli.

## Sito (`index.html`)

Pagina unica in italiano, tema scuro con oro `#c9a35a`, font Bebas Neue / DM Sans / DM Mono.
Modulo candidature su Formspree con UTM (`utm_source`/`utm_medium`, testato: funziona).
Foto e video del sito stanno nella cartella locale di Manuel "ManuelPT" (non tutte nel repo):
ricordargli di caricare le immagini quando l'index è definitivo. Manuel vuole poi modificare il
sito in base a un'analisi del suo profilo da coach (te lo dirà lui).

## GoodLift (`goodlift/`) — il giudice delle alzate

**12 dic 2026: ripartenza fatta (piano approvato da Manuel). Leggi prima `goodlift/RIPARTENZA.md`.**
Il giudice è un file solo, `judge.js` (al posto di `engine.js` e `lifts.js`, tolti): un punto chiave
per alzata + la chiusura, tutto il resto è nota. Squat anca sotto il ginocchio (tolleranza 2°), panca
bilanciere al petto + fermo **0,65 s** (corto = valida arancione), stacco spalla dietro il bilanciere +
gambe tese, trazioni mento sopra la sbarra (o spalle alle mani se il mento non si misura) + ritorno a
braccia tese, dip spalla sotto il gomito (2,5°), muscle up sopra la sbarra + braccia tese (se no
arancione). Tolti: kip, gambe, ginocchio nel muscle up, sedere/piedi e gomito in panca, discese del
bilanciere, comando «giù», riconoscimento automatico dell'alzata, buca ricostruita. Punteggio 0-100
per ripetizione. Replay: linee verdi/rosse, angoli in diretta, traiettoria tratteggiata, pannello con
punteggi e grafico. Prova: `node goodlift/tests/verifica/prova.mjs` (punti salvati vs `verita.json`).
Le note sotto sono la storia (molte regole lì descritte non ci sono più).

App web open source (AGPL-3.0), logo "¿OODLIFT" (il ¿ fa da G). Si registra dall'app (fotocamera
posteriore o frontale) o si carica un video; analisi nel browser con
MediaPipe Pose (modello `heavy` per l'analisi, `lite` per la diretta); verdetto GOOD LIFT / NO REP,
spiegazione, replay con linee e traiettoria. Deve essere semplicissima ("anche mia nonna") e veloce.

File: `index.html` (UI), `app.js` (fotocamera, analisi, replay, pannello), `second.js` (secondo occhio:
YOLOX-nano + RTMPose-s con onnxruntime-web), `core.js` (serie di punti, scelta dell'atleta, conteggio),
`judge.js` (le sei alzate, verdetto e punteggio), `plates.js` (trova e segue il disco nell'immagine),
`motion.js` (telefono mosso), `tests/`.

Regole decise con Manuel (non cambiarle senza chiedere):
- Niente comandi vocali (tolti a novembre 2026: troppo confusionari) e niente giudizio su start,
  rack e giù: nessun fermo iniziale o finale richiesto. Restano tutti gli altri criteri.
- Squat severo e oggettivo: il femore deve rompere il parallelo (anca sotto il ginocchio).
  Niente linea tratteggiata nel replay: linea del femore + angolo ("FEMORE 3° SOTTO IL PARALLELO").
- Panca: conta soprattutto il fermo al petto, **0,8 s** (deciso il 14 nov, prima era 1 s); il gomito all'altezza della spalla è regola
  accessoria (no rep solo se chiaramente sopra). Sedere e piedi giù dal fermo a braccia tese in poi
  (l'arco lombare non è "sedere che si alza").
- Stacco: partenza libera, nessuna discesa del bilanciere, chiusura a gambe tese, spalla dietro il
  bilanciere.
- Trazioni: niente kip, gambe fluide senza scatti, mento sopra la sbarra, ritorno a braccia tese. Muscle up: niente kip, anca fluida, ginocchio teso (5° di tolleranza).
  Dip: spalla sotto il gomito.
- Si giudica da qualsiasi lato, anche da davanti (tutte le alzate). Da davanti profondità di squat,
  dip e panca si misurano col dislivello verticale rapportato alla lunghezza del segmento; quello che
  non si vede (es. spalla dietro il bilanciere nello stacco) diventa nota, non "non riesco".
- In palestra ci sono giudici/spotter: l'analisi parte cercando fino a 3 persone per fotogramma
  (modello in modalità IMAGE) e pickPerson sceglie la traccia che fa l'alzata. Se nei primi 6
  fotogrammi c'è una persona sola, passa subito alla modalità veloce (VIDEO, 1 persona): la ricerca
  non deve allungare l'analisi quando non serve.
- Trazioni: se il mento non si vede (ripresa da dietro o di tre quarti da dietro, testa coperta) si
  giudica "a impressione" da quanto le spalle arrivano vicino alle mani: valida con nota.
- Durante l'analisi la schermata mostra già le ripetizioni trovate (chip provvisori).
- Niente intelligenza artificiale online a pagamento per i casi difficili (decisione di Manuel,
  novembre 2026: "per ora no"). Tutto resta nel telefono. Se il modello non trova il segmento che
  conta (es. squat con busto coperto dai dischi: sbaglia l'anca), si spiega il perché.
- Video che finisce prima della chiusura (davvero: controllo "Il video finisce prima…") → quella
  ripetizione non si giudica, messaggio "Il video finisce prima della fine dell'alzata: riprendi
  tutta l'alzata, fino a …" (tutte le alzate; deciso con Manuel). Errori veri già visti restano no rep.
  Eccezione trazioni: se manca solo il ritorno a braccia tese (mento sopra già visto) → GOOD LIFT
  con nota "Il video finisce prima del ritorno a braccia tese: non l'ho potuto controllare"
  (Manuel: Elisabetta è valida).
  Muscle up: valida dopo la chiusura sopra a braccia tese; se il video finisce prima che torni giù →
  nota. Stacco: chiusura a gambe tese fondamentale; se finisce prima di riportare il bilanciere a
  terra → valida con nota. Dip, panca (braccia tese) e squat (gambe tese): chiusura fondamentale.
- Riconoscere l'atleta tra più persone (gare: giudici, spotter) vale per tutte le alzate e va fatto
  "dal contesto" (Manuel). pickPerson (core.js): le tracce si collegano anche con la posizione
  delle mani (uno spotter dietro l'atleta ha il busto nello stesso punto ma le mani altrove); i
  pezzi di traccia spezzati da movimenti veloci si riattaccano (fine e inizio vicini, entro 0,5 s);
  a trazioni/muscle up conta chi ha le mani all'altezza della sbarra (stimata dalle mani di chi è
  appeso), anche sopra la sbarra. Muscle up di Nicolò (`videos/nicolo-muscleup-2875kg.mp4`):
  su 4 prove salvate da 1 valida a 3 valide (la 4ª: no rep per ginocchio, transizione confusa).
- Telefono in mano che si muove (tutte le alzate, `motion.js`): non deve cambiare il verdetto.
  Si misura lo spostamento dello sfondo rispetto al primo fotogramma (sulle copie in grigio,
  persone escluse) e lo si toglie dai punti prima di pickPerson/analyze; il replay lo rimette
  (`result.replay.shift`) per disegnare sopra il video vero. Solo se serve: controllo veloce su 4
  fotogrammi, se il telefono è fermo non si fa nulla (~50–150 ms nella sandbox). Manuel: tutto
  standard, semplice e veloce; correzioni in più solo quando servono. Giacomo trazioni ora valida.
- Prova senza browser: salvare `state.raw` (poses per fotogramma) da `?debug&nosecond` e
  rifare pickPerson + analyze in Node: stesso input, confronto vecchio/nuovo deterministico.
- Fine serie (Manuel l'ha chiesto più volte, per tutte le alzate): quello che succede dopo l'ultima
  ripetizione NON è una ripetizione. Dip e trazioni: nelle ripetizioni vere i polsi restano fermi in
  presa (spostamento ~0,01 del braccio); se si spostano più di 0,15 del braccio tra partenza e punto
  chiave non è una ripetizione (video di Manuel: piedi a terra, lascia le parallele, si piega a
  sganciare il disco → prima contava una 4ª no rep). Squat, panca, dip: l'ultima "ripetizione" che
  scende e non prova più a risalire (meno del 30%) mentre il video continua almeno 1 s non conta.
  Provate e scartate (sbagliavano su video veri): anca/caviglie che devono seguire le spalle.
- **4 dic: l'alzata si sceglie di nuovo (Manuel):** prima schermata con griglia 2 colonne × 3
  (Squat/Trazioni, Panca/Dip, Stacco/Muscle up), quella scelta evidenziata in oro, ricordata
  (localStorage). Niente menu a discesa né caricamenti. Senza scelta: "Prima tocca l'alzata qui
  sopra". Con l'alzata scelta il riconoscimento automatico non si usa (resta nel codice, `?lift=`
  per le prove); la pillola nel risultato cambia alzata e la ricorda. Niente più domande ("È uno…?").
- **Comandi in arancione (4 dic):** fermo al petto corto in panca (comando «press») e chiusura
  riabbassata subito nello stacco (< 0,4 s, comando «giù») → VALIDA con badge arancione "Valida ·
  occhio ai comandi", chip arancione, riquadro "Occhio ai comandi". Stato del controllo: `cmd`.
- Secondo occhio: solo se serve (meno lo si chiama più è veloce). Parte anche se il primo modello
  vede la persona capovolta (spalle sotto l'anca in ≥30% dei fotogrammi, non in panca: trazioni
  zavorrate IMG_9503).
- Dip: valida se la spalla (deltoide posteriore) scende sotto il gomito. Se non si vede: Manuel non
  vuole verdetti "a caso".
- (storico) **L'alzata non si sceglie più (14 nov, richiesta di Manuel):** GoodLift la riconosce dal video
  (`detectLift` in core.js, `recognize` in engine.js). Per ogni alzata si sceglie la persona con
  pickPerson e si guarda la postura: appeso (mani sopra le spalle) → trazioni, o muscle up se poi
  le spalle passano sopra le mani a braccia tese; sdraiato (o "seduto" per tutto il video, panca
  vista dai piedi) → panca; poi squat (mani alle spalle, ginocchia piegate), stacco (mani vicino
  alle ginocchia a braccia tese), dip (gomiti piegati, mani all'anca). Se il giudice dell'alzata
  scelta dice "non riesco" si provano le altre plausibili. Dopo il secondo occhio si riconosce di
  nuovo con i suoi punti. Nel risultato: pillola "TRAZIONI ▾" (tocca → elenco → rigiudica subito,
  senza rianalizzare) e una riga sotto il verdetto solo quando serve: "Era un muscle up?" (spalle
  oltre le mani di più di 0,25 braccia ma senza chiusura), "È uno squat? Se no, tocca l'alzata
  giusta" (prove deboli), "Che alzata è?" (non riesco a giudicare: elenco già aperto).
  `?lift=squat` nell'indirizzo impone l'alzata (prove). Prove sui 18 video: 17/18 e 16/18 giusti;
  gli errori solo su video "non riesco" (dip di Nicolò con 10 fotogrammi nella sandbox, panca
  intera di Jasmin vista dai piedi), sempre con la domanda "Che alzata è?".
- Spotter e panca (video di Manuel, IMG_8776, 14 nov): da quell'angolazione MediaPipe NON vede chi è
  sdraiato, solo lo spotter in piedi (1 persona in tutti i fotogrammi) → prima giudicava lo spotter
  come muscle up. Ora: (1) in detectLift l'atleta deve fare il movimento dell'alzata (spostamento
  verticale minimo del punto che si muove: anca nello squat, polsi in panca, spalle a trazioni/
  muscle up/dip); uno spotter fermo non è nessuna alzata → "non riesco" → secondo occhio, che trova
  tutte le persone (anche sdraiate). (2) Se il primo giudizio è "non riesco", il secondo occhio
  guarda tutto il video (non il pezzo stimato dai punti di MediaPipe), a 8 fotogrammi/s se il pezzo
  è lungo più di 10 s. (3) Pillola: se con l'alzata scelta non c'è niente da giudicare si riprova
  con i punti del secondo occhio, o lo si fa partire ("Riguardo il video con più attenzione…").
  Risultato su IMG_8776: panca, 5 ripetizioni, tutte no rep per fermo al petto ~0,4-0,5 s
  (verificato a parte seguendo il disco: fermo vero ~0,4-0,6 s).
- Squat di Manuel con disco grande davanti e poster di un bodybuilder sulla parete (IMG_8783, 14 nov):
  il poster veniva preso per una persona e la traccia saltava tra lui e Manuel (dip, muscle up…).
  Ora: (1) pickPerson scarta le "persone" identiche al pixel in gran parte del video quando, nei
  fotogrammi in cui mancano, al loro posto non c'è nessuno (poster; un atleta fermo tra le
  ripetizioni invece lì c'è, accosciato); (2) secondo occhio: soglia del detector 0,15 e chi c'era
  un attimo prima e il detector non trova (in buca, coperto) si continua a cercarlo nello stesso
  punto; (3) il secondo occhio parte anche se il primo modello perde l'atleta in più del 25% dei
  fotogrammi o una ripetizione è "non riesco"; (4) nel controllo "mani sotto l'anca = riposo" e nel
  collegare le tracce i polsi contano solo se visti bene (coperti, il modello li inventa).
  Idea di Manuel: "beccarlo all'inizio e seguirlo mentre va su e giù" — è questo; non aggiungere altro.
  Risultato: squat, 4-5 ripetizioni trovate su 5, valide (femore 2-8° sotto); la 1ª a volte "no rep
  per poco" (0,6°) perché il secondo occhio a 8 fotogrammi/s può perdere il punto più basso
  (a mano: ~4° sotto). Analisi lunga: ~3 min nella sandbox.
- Dettaglio non visibile → GOOD LIFT con nota. "Non riesco a giudicare" deve essere rarissimo.
- Valida ma al limite → riquadro giallo "Da migliorare". No rep di poco → "No rep per poco" +
  "Come sistemarla". Mai i due insieme.
- Più ripetizioni: si giudicano tutte (chip "1º 2º 3º", colore = verdetto). Conta solo una
  ripetizione vera (persona presente, movimento completo, mani in presa nel punto chiave: se scende
  dalla sbarra/parallele o lascia il bilanciere e si riposa mentre il video continua, non conta).
- Replay a velocità normale, pulsanti Rallenty e Traiettoria (bilanciere per squat/panca/stacco;
  per trazioni/dip/muscle up un solo pulsante "Traiettoria dischi": segue il disco se lo trova
  nell'immagine, altrimenti i piedi), una ripetizione alla volta, linea sottile da penna.
- Etichette in analisi coerenti con l'alzata (KNEE/HIP, ELBOW, CHIN, SHOULDER), stesso formato.

## Prove

- `node goodlift/tests/squat.test.mjs` e `node goodlift/tests/fine-serie.test.mjs` (devono passare
  tutti). Il secondo contiene anche lo scheletro del dip vero di Manuel (`tests/fixtures/`).
- Server locale: `python3 -m http.server 8933` dalla radice; `?debug&delegate=CPU` nell'indirizzo
  (il modello heavy su GPU va in timeout nella sandbox). Chromium della sandbox non legge H.264:
  convertire i video in webm VP9 con ffmpeg. I video in `videos/` sono clip montate del sito,
  spesso non di lato: non vanno bene per tarare le soglie (servono video veri di Manuel, di lato,
  validi e no rep).

## Prova sui video di Manuel (16 nov 2026, cartella Drive "alzate")

24 video (IMG_76xx–90xx, copy_*) + 2 della chat. Verità a occhio: squat 7646 7648 7650 7766 8785;
panca 7644 7836 8776 8778(spotter) 8887; trazioni 7640 7832 8885 9051; dip 7642 7834 9045 B17F;
muscle up 7636 7638 7828 25D6; A5B5 = montaggio di 3 persone; 8890 = curl coi manubri (non è un'alzata).
Correzioni fatte dopo la prova:
- Squat: il femore si misura sulla gamba vista meglio (lunghezza della coscia vicina alla sua
  massima), non la media delle due (la gamba lontana, coperta, sbagliava di 20-30°).
- Squat: "mani giù = riposo" solo in coda alla serie (prima scartava ripetizioni vere); lo stacco
  dal rack (discesa piccola rispetto alle altre) non è una ripetizione.
- Trazioni: sbarra in diagonale (ripresa di tre quarti) stimata dalle due mani.
- Muscle up riconosciuto solo se le spalle passano sopra le mani **all'altezza della sbarra**.
- Muscle up col kip (7636, 7638, 25D6): riconosciuti anche se sopra la sbarra le braccia restano
  piegate (spalle 0,3 braccia sopra le mani alla sbarra, appeso ≥25%, poco squat); no rep per kip.
- Prove deboli (nessuno fa davvero un'alzata, punteggio < 0,5: es. panca 8778 con solo lo spotter
  visto dal primo modello) → secondo occhio su tutto il video; se resta debole (8890, curl) →
  "Non vedo nessuno fare squat, panca…" e elenco alzate.
- pickPerson: se la traccia scelta finisce ma un'altra, nata prima con spalle e anca nello stesso
  punto (doppione del modello), continua → si prosegue con quella (7646: da 3 a 6 ripetizioni).
- Video fino a 75 s (prima 45).
- Trazioni con la sbarra davanti alla faccia (naso alla sbarra, mento sotto): resta no rep ma "per
  poco", con nota sul telefono troppo in basso (9051). 7832: mento chiaramente sotto, no rep.
- Panca 7644 e 7836 verificate seguendo il disco: fermo 0,2-0,5 s → no rep giusto.
- Trazioni di Manuel (7832 dal basso, 9051 sbarra davanti alla faccia): **nettamente valide** (Manuel).
  Con la testa all'indietro MediaPipe (e anche RTMPose) mette naso/bocca sulla sbarra: se la faccia
  arriva alla sbarra (naso entro 0,12 braccia), mento stimato entro 0,25 sotto e spalle entro 0,4
  braccia dalle mani → valida "a impressione" con nota. Effetto collaterale accettato: le trazioni
  alla fronte (7640, variante, non da gara) possono uscire valide. Ripresa da dietro: soglia -0,12.
- Panca: mentre si analizza un video caricato l'alzata non si sa: la velocità si regola su anca,
  mani e spalle (prima solo anca → in panca andava a 4× e saltava il fermo al petto, 7644 dava una
  valida falsa). Se le mani si vedono male (≥15% o al petto) si segue il bilanciere nell'immagine
  (plates.js trackPatch, correlazione, regge il disco visto di sbieco) partendo dal polso visto meglio
  a braccia tese; tenuto se non trova meno ripetizioni (7836: 7 su 7 + a volte il ritorno sui ganci).
  Ripetizioni ≥3: quelle con discesa < metà della mediana (ganci) non contano.
- Muscle up: il ginocchio non si deve flettere per niente, l'anca un po' sì (Manuel, 16 nov).
Limiti noti: il campionamento in tempo reale cambia un po' da una prova all'altra (panca 7644: 4–6
ripetizioni trovate su 6, verdetti sempre no rep).

## Lavoro in corso (novembre 2026): squat con busto coperto dai dischi

Manuel vuole che alzate come lo squat di Jasmin (`videos/jasmin-squat-200kg.mp4`: busto e testa
coperti dai dischi, femore ben visibile, chiaramente sotto il parallelo) siano giudicabili.
"Non puoi non giudicare per una cosa che non influenza il giudizio": vale per tutte le alzate.
- Problema verificato: MediaPipe (BlazePose) trova la persona partendo da faccia e busto. Coperti
  quelli, sbaglia anca e ginocchio a caso (provato con 5 varianti per fotogramma: femore da -89° a
  +59° sullo stesso fotogramma). Non è un problema di soglie.
- Piano: provare un modello che trova le articolazioni una per una e regge le parti coperte
  (RTMPose / RTMO di OpenMMLab in ONNX, con onnxruntime-web nel browser; detector di persona tipo
  YOLOX-nano o RTMDet-nano). Prima verificare in Python (onnxruntime) sui fotogrammi di Jasmin che
  anca e ginocchio siano giusti; solo dopo integrarlo in GoodLift come "secondo occhio" quando
  MediaPipe non trova anca/ginocchio affidabili (o al posto suo, se è migliore e veloce).
  Idea di Manuel: partire da caviglia e ginocchio (visibili) per arrivare all'anca.
- Per scaricare i modelli serve l'ambiente cloud "manuel-ferrante-coaching" (creato apposta, con
  download.openmmlab.com e huggingface.co aperti). La sessione vecchia non poteva spostarsi lì.
- Niente servizi online a pagamento (decisione di Manuel): tutto deve girare nel telefono.

### Risultato delle prove (13 novembre 2026)
- Provati in Python (onnxruntime) RTMO-s (40 MB, un solo modello) e RTMPose t/s/m (13/22/54 MB) +
  detector YOLOX nano/tiny, anche la versione con i piedi (Halpe26). Tutti d'accordo e sicuri
  (fiducia 0.9+), stabili da un fotogramma all'altro: su Jasmin anca e ginocchio sono **giusti**
  (Jasmin guarda a sinistra: ginocchio = ginocchiera nera a sinistra, anca nel gluteo a destra).
  Attenzione: a prima vista sembra il contrario, ma punta delle scarpe e ginocchiera lo confermano.
- Però in buca (~2.0 s) il femore *in foto* è circa **18° sopra il parallelo** (anca ~30 px più
  alta del ginocchio). Ripresa di tre quarti dall'alto: il ginocchio è più vicino alla camera e
  sembra più basso; la correzione di prospettiva non è affidabile. Quindi il nuovo modello, così
  com'è, darebbe NO REP a Jasmin.
- **Decisione di Manuel (14 nov):** lo squat di Jasmin è no rep di poco ("può essere anche
  l'angolazione, ma accetto che sia no rep"). Quindi il nuovo modello è giusto ed è **integrato**.
- Come funziona (`second.js` + `app.js`): MediaPipe fa il primo giro. Il secondo occhio rifà
  l'analisi (a salti, solo nel pezzo con l'alzata) se (a) il risultato è "non riesco a giudicare"
  (tutte le alzate) o (b) nello squat, nel punto più basso di ogni ripetizione, il femore di
  MediaPipe e quello del secondo occhio differiscono di più di 10° (controllo su 1 fotogramma per
  ripetizione, saltato da davanti). Si usa il nuovo risultato se non è "non riesco". Il detector
  gira ogni 3 fotogrammi, negli altri il riquadro viene dai punti del fotogramma prima.
  Si scarica **solo se serve, per tutte le alzate** (richiesta di Manuel): nello squat il controllo
  in buca parte solo se MediaPipe è incerto (anca/ginocchio con visibilità < 0.8, femore che salta
  di oltre 12° rispetto ai fotogrammi vicini, buca ricostruita). Prima volta ~37 MB, poi in cache.
  Non parte se il "non riesco" è perché il video finisce prima della chiusura.
  `?nosecond` nell'indirizzo lo spegne (per confronti). Risultati: Jasmin NO REP (femore ~17°
  sopra), Arianna squat da "non riesco" a no rep per poco (femore ~parallelo, anca dietro i
  dischi); trazioni, dip, muscle up, stacco invariati.
- Velocità (CPU desktop, 1 thread): RTMPose-s 10 ms + YOLOX-nano 12 ms; RTMO-s 160 ms (troppo lento).
  Se si integra: RTMPose-s + YOLOX-nano (~26 MB) con onnxruntime-web.
- Trazioni di Elisabetta e muscle up frontale di Lorenzo: scheletro buono, non peggio di MediaPipe.
- Modelli: download.openmmlab.com/mmpose/v1/projects/rtmposev1/onnx_sdk/ (zip con end2end.onnx;
  ingresso 256x192, normalizzazione mean 123.675/116.28/103.53, std 58.395/57.12/57.375, RGB, box
  allargato 1.25; uscite simcc_x/simcc_y, argmax/2). YOLOX: 416x416, pad 114, BGR senza normalizzare.

## Verifica con la tabella (4 dic 2026, artefatto "Verifica GoodLift", note di Manuel nel db `note/<video>`)
Correzioni fatte dalle note di Manuel:
- Squat: ginocchio nascosto (rack/dischi) → il modello lo mette sullo stinco; di lato la tibia non si
  accorcia: il ginocchio si rimette sulla linea caviglia→ginocchio a una tibia di distanza (`fixKnees`
  in engine.js, solo di lato). 9450 ora come Manuel (1ª no rep, poi valide). 9448 ancora no rep: il
  disco copre la parte alta del gluteo e il modello mette l'anca sul bordo del disco (~25 px alta).
- Dip: tutta la spalla (deltoide posteriore) sotto il gomito → servono 4° oltre l'orizzontale.
- pickPerson: buchi brevi (≥2 fotogrammi, ≤0,5 s) riempiti con chi sta dove era l'atleta (spalle e anca
  separate); traccia allungata anche all'indietro se un'altra finisce proprio dove comincia (7766,
  8785, 9503, 6139: ripetizioni non più perse).
- Trazioni/dip: ripetizione vera anche senza gomito visto piegato, se le spalle salgono di mezzo braccio (7640).
- Muscle up: "sopra la sbarra" anche con spalle ben sopra le mani (gomito misurato male in cima); sopra
  la sbarra senza braccia distese = VALIDA ARANCIONE ("in gara stendile", 7638); ginocchio: solo
  fotogrammi visti bene e almeno 2 piegati; ≤ ~24° valida, fino a ~44° arancione, oltre no rep.
  Limite: la 3ª del 9398 (ricade senza spingere) esce arancione, non no rep.
- Panca: punti fuori dall'immagine non contano (buildSeries); altezza bilanciere dall'altro polso se
  quello scelto è fuori/coperto (9282); discesa minima anche 1,2% dell'immagine (ripresa da lontano);
  sedere non giudicato se le gambe non si vedono (ripresa dalla testa, 9284); gomito un po' sopra la
  spalla (fino a -30°) = arancione (Manuel: regola arbitrata male anche in gara).
- Arancione: badge "occhio ai comandi" (fermo panca, giù stacco) o "occhio alla tecnica" (il resto).
- Stacco: se il disco non si trova come cerchio si segue a stampo (trackPatch) per scartare le finte ripetizioni.
- Regola nuova trazioni (Manuel): il mento deve superare la sbarra anche in orizzontale (non ancora fatto).
- Varianti (Larsen press col piede alzato, panca con board, trazioni alla fronte): ok valide/arancioni.

## Ripartenza pulita (10 dic 2026) — atleta e conteggio
Rifatti tutti i 56 video di VERIFICA.md (verità in `goodlift/tests/verifica/verita.json`: note di Manuel +
conteggi fatti a mano dai fotogrammi per 7638 7828 25D6 n04 n06 n07 n10 n11 n42).
Strumenti: `tests/verifica/browser.cjs` (Playwright, salva risultato e punti), `tests/verifica/rigiudica.mjs`
(rifà pickPerson + analyze dai punti salvati in pochi secondi, confronta con la verità).
- Errore trovato: la visibilità dei punti (buildSeries) si calcolava su tutto il video contando 0 dove l'atleta
  non c'è → "Non vedo bene braccia e busto" nei video lunghi. Ora solo dove c'è l'atleta.
- pickPerson: le tre regole di unione (pezzi spezzati, avanti, indietro) sostituite da una sola: l'atleta è la
  catena di pezzi di traccia che si passano il testimone (uno comincia entro 1 s dove l'altro finisce, o si
  sovrappongono stando nello stesso punto); si sceglie la catena che fa di più l'alzata.
- Conteggio nuovo, uguale per tutte (tranne stacco, invariato): `countReps` (core.js) su un solo segnale in
  lunghezze del corpo (squat: anca−caviglia in femori; panca: bilanciere in braccia; dip/trazioni/MU: spalle
  rispetto alle mani). Ripetizione = andata e ritorno ≥ minAmp, ritorno ≥70% (un ritorno a metà resta nella
  stessa); tolte le ripetizioni < 45% della mediana; ultima non chiusa conta solo se ampia come le altre e
  l'atleta resta; ultima molto più lenta (2,5×) non conta. Gamba/braccio teso non serve più per contare
  (resta un criterio di giudizio). Tolti: "mani ferme" (scartava trazioni vere, n43), "mani sopra le spalle"
  in panca, bentArms. Fine serie dip/trazioni: solo l'ultima, se i polsi si spostano > 0,4 braccia.
- Video fino a 120 s (prima 75).
- Risultato nel browser: numero giusto 38/56 (prima 30/56), "non riesco" 0 (prima 12).
- Da fare: panca con solo lo spotter visto (8776, 8778): l'atleta deve essere sdraiato, se no secondo occhio;
  n24 (mani che si sistemano prima di staccare: seguire il disco); stacco (6139, n03); muscle up (n21).
  Poi punto 3 del piano: geometria oggettiva (femore/omero, punti coperti). Test squat "si riposa piegato"
  fallisce: la regola dei polsi sotto l'anca sbagliava su 7648/7650 (polsi messi male dal modello) ed è tolta.
- 11 dic: panca valida solo con chi è sdraiato (busto orizzontale ≥0,4 o spalle/busto ≥0,9 visto da
  piedi/testa), se no "non riesco" → secondo occhio (8776, 8778 giusti). Ultima ripetizione >1,6× le
  altre = mani che lasciano il bilanciere, non conta. Trazioni: "appeso alla partenza" sul punto visto
  più vicino (9051), mani che lasciano la sbarra controllate solo fino al ritorno giù (n11).
- Browser 11 dic: 35/56 (10 dic 38/56). **Il risultato cambia da una prova all'altra** (campionamento
  in tempo reale, 8-10 fotogrammi/s): 9501 da 3 a 1, 8885 da 7 a 5. Prima di tarare altro serve
  campionare a tempi fissi (stesso video = stesso risultato). Nei punti salvati (Node) 38/56.
- Disco (plates.js): il punteggio del cerchio non funzionava (un cerchio disegnato perfetto: 0,11 <
  soglia 0,33 → disco mai trovato). Provato a contare il punteggio come frazione di circonferenza vista:
  trova il disco, ma seguirlo salta su altri cerchi (6139) o si aggancia a un disco fermo (n03): tolto,
  da rifare bene. Provato anche a seguire sempre il bilanciere in panca con trackPatch e lo stacco con i
  polsi + countReps: peggio, tolti.
- 11 dic (sera): **analisi a salti** (app.js `sampleSeeking`): fotogrammi sempre agli stessi istanti
  (1/12 s), da fermo 3 alla volta con ritorno indietro quando riparte il movimento; MediaPipe in modalità
  veloce col tempo del video. Due prove = punti identici. `?play` = vecchia analisi mentre il video scorre.
  Più lenta nella sandbox (~0,45 s/fotogramma col modello heavy su CPU; n04 da 107 s non finisce in 40 min):
  da verificare sul telefono. Dopo un salto non si aspetta più requestVideoFrameCallback (a video fermo
  non arriva: 0,4 s persi a fotogramma).
- Muscle up: sopra la sbarra = spalle sopra le mani E anca entro 1,2 braccia dalla sbarra (veri −0,1…0,3;
  in piedi con le mani lungo i fianchi 2-4): niente più ripetizioni in più a fine serie (n21, 7828, n18).
  Tolto il limite "ultima ripetizione > 1,6× le altre": i polsi messi male dal modello a fine video
  facevano sembrare enormi ripetizioni vere (7836, n07).
- Con la nuova analisi (punti salvati in out5): 43/55. Restano: stacco (9383, 6139, n03), panca (jasmin,
  8778, 8887, n07, n24, n42: polsi visti male → servirebbe seguire il bilanciere), dip (n05 la salita sulle
  parallele sembra un dip; n06 si sistema/cammina in piedi: le caviglie di MediaPipe non sono affidabili
  per dire "piedi a terra"), squat 8785 (anca e caviglia sbagliate dietro il disco).
- 12 dic: **stacco contato sul disco** (plates.js). `findCircle`: punteggio = frazione di circonferenza
  vista (64 punti, bordo nella direzione del raggio; prima un cerchio perfetto prendeva 0,11), rifinito
  con ovali verticali (disco visto di sbieco). `trackBar`: sceglie il disco tra i cerchi vicino alle mani
  raggruppandoli per posizione orizzontale e grandezza, vince il gruppo che si muove su e giù; poi raggio
  fisso, stessa verticale, all'altezza delle mani, non inventa se non lo trova. `barFromPlate`: altezza
  bilanciere = disco (+ scarto medio dal polso). Nello stacco (`frames.barTracked`) tirate = countReps sul
  disco (≥10% del corpo, salita vista senza buchi > 1 s, almeno 2 fotogrammi a metà salita: un salto da
  un cerchio a un altro non è una tirata), partenza = ultimo istante a terra. Risultato nel browser:
  6139 5/5 valide, n03 9, 9383 1, n12 1 (prima 1, 3-8, 2, 1). Sulla panca il disco NON funziona (coperto
  dai montanti: 9428 1 invece di 8): non usato. Prova senza browser: tools in scratchpad (grigi da ffmpeg).
- 12 dic: **geometria**. Squat: il punto anca del modello sta più in alto dell'articolazione (~14% del
  femore) → femore misurato ~8° più alto del vero: correzione fissa `SQUAT.hipOffsetDeg = 8` (su 41
  ripetizioni con verdetto di Manuel: 21/41 d'accordo senza, 34/41 con). I test sintetici usano
  D0 = depthMinDeg − hipOffsetDeg (le pose finte sono "punti del modello"). Restano errori entro ±4°
  (rumore del modello). Dip: con la soglia attuale (4°) 28/29 d'accordo, non toccato. Trazioni: il mento si
  confronta con il centro del bilanciere (metà tra le mani: la testa sta lì), non con il punto della sbarra
  sopra il mento nell'immagine (ripresa di tre quarti, sbarra in diagonale: 7832 ora tutte valide).
  7640 resta no rep: telefono molto più in basso della sbarra → il mento, dietro la sbarra, sembra più
  basso (prospettiva); da stimare l'altezza del telefono, non fatto. Panca vista dai piedi/testa: linea del
  bilanciere tra le mani (`trackBarLine`/`barFromLine`, solo mani separate ≥90% e linea ≥80%): 8887 giusto.
  Verdetti d'accordo con Manuel (punti out5): 137/169 (prima 124).
- 11-12 dic (notte), "Fai TUTTO" di Manuel. Prove sui punti salvati (out5): conteggio 48/55 (prima 43), verdetti
  179/194 (prima 149/169). Cambiato:
  - countReps: un picco proprio alla fine del video (≤0,5 s, il modello sbaglia mentre si rimette il bilanciere)
    non è il punto più lontano (8778: 6ª ritrovata); riferimento dell'ultima aperta = mediana vera (9501).
  - Squat: ultimo piegamento con i polsi alle ginocchia (≥5 fotogrammi sicuri, ≥80%) = riposo, non conta
    (test "si riposa piegato" ora passa; 7648 non toccato).
  - Panca: atleta perso ≤1,6 s al petto ma presente prima e dopo = ripetizione (n07); prima ripetizione appena
    sdraiato (entrato da <2 s, la dopo >8 s più tardi) = mani che vanno al bilanciere, non conta (n24);
    ultima mentre si tira su (busto dritto prima e dopo) non conta (n24); gomito "sopra la spalla" con discesa
    del bilanciere come le altre (≥0,85 mediana, ≥3 rip.) = arancione, non no rep (7836).
  - Dip: polsi che si muovono più delle spalle (>0,25 braccia e >1,2× spalle) = non è un dip (n05 salita, n06
    cintura); chiusura col gomito ben teso (≥ soglia+10°) anche a 0,2 braccia dalla cima (n05).
  - Trazioni: telefono basso (7640, 9503): valida a impressione se naso entro 0,35 braccia dalla sbarra, mento
    stimato entro 0,4 e spalle entro 0,42 braccia dalle mani. 7640 #8 (no rep per Manuel) ora esce valida:
    con questi punti non si distingue dalle altre.
  - Restano (limiti del modello): profondità squat entro ±5-10° (7646, 9448, 9450, n26: stesso valore, verdetti
    opposti), panca n42 (luce rossa, ripresa dalla testa: polsi rumorosi), Jasmin panca (2 invece di 1),
    8785 (anca dietro il disco), n06 (7 invece di 6).
  - Prova completa nel browser (out7, codice del 12 dic): conteggio 51/55, "non riesco" 0, verdetti 186/209.
    Sbagliati: Jasmin panca (2ª tagliata dal video: "il video finisce prima", voluto), 8785, n06, n42; n04
    (107 s) non finisce in 15 min nella sandbox (lentezza da verificare sul telefono). Dopo la prova: in panca
    "bilanciere sceso durante la spinta" si cerca solo fino alla chiusura (prima prendeva la discesa della
    ripetizione dopo: 9428 tre no rep falsi). 9282 resta NN (polso fuori dall'immagine).
