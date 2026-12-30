# GoodLift — ripartenza da capo (12 dic 2026)

Manuel (coach di streetlifting/calisthenics, scrive in italiano dal telefono, a voce) ha archiviato la
chat vecchia. Vuole **pulire, semplificare e chiudere presto** GoodLift, con un approccio più
**biomeccanico**: pochi angoli e punti di riferimento per alzata, regole un po' alleggerite, e un
disegno sul video chiaro come nell'esempio qui sotto. Rispondigli in italiano semplice e breve.

## L'idea (video di esempio di Manuel)

`tests/verifica/esempio/` — post Instagram "Claude can now grade every rep" (push press):
- sopra il video: linee su braccia, schiena e gambe, un punto su ogni articolazione con il suo
  **angolo in diretta**, la **traiettoria del bilanciere** tratteggiata; linee **verdi** se la forma è
  giusta, **rosse** se no;
- a lato un **pannello scuro**: nome dell'alzata, un **punteggio per ogni ripetizione** (es. 88 / 86 /
  100), grafico dell'altezza del bilanciere nel tempo, velocità, i numeri della ripetizione (es.
  profondità al ginocchio 128°, tempo di spinta), un consiglio breve in fondo.
Non è da copiare uguale (niente marchi/scritte loro): è il tipo di risultato che vuole.

## Le regole semplificate (Manuel, 12 dic)

Un punto di riferimento principale per alzata, misurato con gli angoli/le posizioni del corpo:
| Alzata | Cosa si guarda |
|---|---|
| Trazioni | **mento sopra la sbarra** (la sbarra è il riferimento), ritorno a braccia tese |
| Muscle up | **sbarra**: si passa sopra e si chiude a braccia tese; mento/spalle come riferimento |
| Dip | **spalla sotto il gomito** in basso, braccia tese in alto |
| Panca | **bilanciere al petto** (fermo), braccia tese in alto |
| Squat | **anca sotto il ginocchio** (femore oltre il parallelo), gambe tese in alto |
| Stacco | **spalla dietro il bilanciere** e **gambe tese** in chiusura |

"Le alleggeriamo un pochino": tolleranze più morbide dove il modello sbaglia di qualche grado; meno
regole accessorie (kip, gambe, piedi, sedere, comandi…): da rivedere con Manuel quali tenere.
Le altre decisioni prese con lui sono in `CLAUDE.md` (sezione GoodLift): leggile, ma molte toppe
lì descritte vanno **tolte** se la versione semplice funziona uguale o meglio.

## Cosa c'è già (riusalo, non rifarlo da zero se non serve)

- Analisi nel browser: MediaPipe Pose (heavy), a tempi fissi 1/12 s (`app.js sampleSeeking`); secondo
  occhio RTMPose + YOLOX (`second.js`) quando il primo non basta; telefono mosso (`motion.js`).
- Atleta tra più persone: `pickPerson` (core.js). Conteggio: `countReps` (core.js), un segnale per alzata.
- Disco/bilanciere nell'immagine: `plates.js` (stacco sul disco, panca dai piedi con la linea del bilanciere).
- Ultima prova completa nel browser (12 dic, prima della ripartenza): numero di ripetizioni giusto 51/55,
  "non riesco" 0, verdetti come Manuel 186/209. Errori noti: squat 8785 (busto dietro il disco), dip n06,
  panca n42 (luce rossa), panca 9282 (polso fuori immagine), profondità squat al limite (±5-10°), n04
  (107 s) troppo lento nella sandbox.

## I video e la verità

- **56 video** nell'artefatto archivio di Manuel: `https://claude.ai/artifact/LPP74C8XYu6gnRqN5aMFKU`
  (strumento Artifact, `read` con `path` = `v/<id>.mp4`; elenco in `list.json`).
- Alzata di ogni video: `tests/verifica/video.txt`. **Verità** (numero di ripetizioni e verdetto di
  Manuel per ognuna, G valida / N no rep / O valida arancione / ? non deciso): `tests/verifica/verita.json`.
- **Punti già calcolati nel browser** per 55 video (manca n04): `tests/verifica/punti/<id>.raw.json.gz`
  (pose per fotogramma, `shift` del telefono, `vw`/`vh`) e il risultato dell'app `<id>.risultato.json`.
  Con questi si prova in Node in pochi secondi: `pickPerson` + giudizio → confronto con la verità
  (vedi `tests/verifica/rigiudica.mjs`). Per vedere i fotogrammi: ffmpeg sul video scaricato.
- Prove nel browser: `tests/verifica/browser.cjs` (Playwright; Chromium della sandbox non legge H.264:
  convertire in webm VP9). Server: `python3 -m http.server 8933` dalla radice, `?debug&delegate=CPU&lift=…`.

## Piano proposto (da far approvare a Manuel prima di riscrivere)

1. Un solo modulo di giudizio semplice per alzata: punto chiave (angolo/posizione) + chiusura, con
   tolleranza; tutto il resto è nota, non no rep.
2. Ricontrollare in Node sui punti salvati contro `verita.json` (obiettivo: conteggio e verdetti come
   Manuel), poi una prova nel browser.
3. Disegno sul replay come nell'esempio: linee verdi/rosse, angolo in diretta sul punto chiave,
   traiettoria, pannello con le ripetizioni e il loro punteggio.
4. Togliere il codice che non serve più; tenerlo veloce sul telefono.
5. Pubblicare (branch `claude/brief-redesign-sito-jzyaim` e `main`, vedi CLAUDE.md) e aggiornare CLAUDE.md.

## Fatto (12 dic, sera) — piano approvato da Manuel ("0,65 s fermo in panca, resto ok")

- `judge.js` sostituisce `engine.js` + `lifts.js` (tolti). Soglie tutte in cima (`RULES`). Conteggio
  invariato (countReps + i filtri di fine serie provati). Giudizio: punto chiave + chiusura; tutto il
  resto è nota. Arancione solo per fermo corto in panca e muscle up senza braccia tese.
- Soglie dai verdetti di Manuel: squat femore ≥ −2° (dopo la correzione di 8° del punto anca: 35/40
  d'accordo, prima 33/40); dip spalla ≥ 2,5° sotto il gomito (31/32); panca "al petto" = discesa almeno
  il 45% delle altre (il polso trema troppo per misurare il petto: nessuna panca di Manuel era no rep per
  la discesa); fermo 0,65 s.
- Punteggio 0-100: valida 75 + 25 × margine sul punto chiave (−10 se arancione); no rep 10-45.
- Prova sui punti salvati (`node tests/verifica/prova.mjs`): numero giusto 47/55 (come prima), "non
  riesco" 0, verdetti come Manuel 173/186 (il giudice vecchio sugli stessi punti: 171/186).
  Persi per le regole tolte: n12 stacco (no rep per discesa del bilanciere) e 9501 3ª muscle up (no rep
  per ginocchio a 86°): ora valide. 9450 4ª "non riesco" (buca non vista, prima ricostruita): nel browser
  ci pensa il secondo occhio.
- Replay: linee del corpo bianche, verdi appena la posizione è giusta, dopo il punto chiave del colore
  del verdetto (verde/arancione/rosso); angoli in diretta su ginocchio, anca, gomito; etichetta sul punto
  che conta; traiettoria tratteggiata (accesa di default); numero e punteggio in alto a destra.
  Pannello (sotto il video, a destra sopra 900 px): alzata, punteggio medio, pastiglie con il punteggio,
  grafico dell'altezza del bilanciere/spalle/anca con le ripetizioni colorate, numeri (punteggio, punto
  chiave, fermo, tempo di salita), consiglio.

## Controlli del 21 dic (Manuel: "parti dagli errori", "correggi come farebbe un giudice")

Solo regole generali da giudice, niente toppe per un video:
- Muscle up: **kip evidente** = no rep (ginocchio piegato oltre 45° rispetto a quando è appeso, visto bene
  in almeno 2 fotogrammi). 9501 3ª ora no rep come Manuel.
- Stacco: **il bilanciere non deve riscendere durante la tirata** (oltre il 5% del corpo, ~8 cm, per 0,1 s;
  n12 scende del 6-8%, il tremolio del disco seguito arriva al 3%) =
  no rep. n12 ora no rep come Manuel; nel browser 6139 5/5 valide e 9383 valida, invariati.
- Una ripetizione tagliata dalla fine del video non fa più partire il secondo occhio (non aiuta).
- pickPerson: se l'atleta sparisce da 1 a 3 s e riappare nella stessa posa (spalle, anca e mani al loro
  posto), è sempre lui. n03 (stacco con giudici) nel browser oggi vedeva l'atleta nel 43% dei fotogrammi
  → 4 tirate; con questa regola 87%. Effetto collaterale: panca 7644 conta una ripetizione in più a fine
  serie (7 invece di 6) sui punti salvati.
- Provato e scartato: profondità squat "tenuta per 2 fotogrammi" (peggio: 33/43), ripetizioni lunghissime
  scartate (rompeva squat 7648, 8785).
- Prova sui punti salvati: numero giusto 46/55, verdetti 170/180 (prima 47/55, 173/186: il conteggio
  diverso di 7644 cambia anche il totale dei verdetti confrontabili). Nota: MediaPipe nel browser non dà
  sempre gli stessi punti del 12 dic sullo stesso video (n03): la scelta dell'atleta deve reggere.
- Stacco, spalla dietro il bilanciere: si misura nei fotogrammi con il bilanciere in cima (entro il 2% del
  corpo dal punto più alto, nel secondo dopo la chiusura). Prima si guardava dal primo istante "chiuso", con
  il bilanciere seguito sul disco ancora in salita e le spalle in avanti: n03 dava 3 no rep falsi.
- n03 nel browser dopo queste correzioni: 8 tirate su 9 (verità GGGGGGNNN), senza secondo occhio; verdetti
  g g n g n n n g (spalla davanti nella 3ª, bilanciere che riscende in 5ª-7ª). Non verificato se le tre
  "discese" sono i tre no rep di Manuel sfasati di una tirata: da guardare sui fotogrammi.

## 21 dic (pomeriggio) — richieste di Manuel dagli screen sul telefono
- Analisi: appena si torna dalla galleria si vede già "Apro il video…" (iPhone prepara il video per qualche
  secondo); se si annulla si torna indietro. Più veloce senza perdere qualità: da fermo si saltano 4
  fotogrammi (prima 3, con ritorno indietro quando riparte il movimento), chip provvisori ogni 1,6 s.
- WhatsApp "Programma gratis": messaggio da completare (panca, squat, stacco, streetlifting, trazioni, dip,
  muscle up: cancella quello che non ti interessa; da quanto ti alleni; obiettivo).
- Toccando una ripetizione il video va lì, la pagina non si sposta. Grafico: si tiene premuto e si
  trascina per andare avanti e indietro.
- Velocità media di risalita (m/s, dal 10% al 90% della corsa; metri stimati dal corpo: altezza ~1,75 m,
  braccio ~0,58 m) e **RPE stimato** da tabelle generali (Zourdos 2016, Helms 2017, Jukić 2020,
  Sánchez-Moreno 2017). Non per muscle up né panca ripresa dai piedi/testa.
- Gradi dello squat: il disegno mostrava l'anca del modello (più alta dell'articolazione) mentre il numero
  ha la correzione di 8°: ora l'anca si disegna già corretta, linea e numero coincidono.
- Punteggio: valida = 75 + 25 × margine sul punto chiave (squat: pieno a 15° oltre la soglia), −10 se
  arancione; no rep 10-45 (più vicino alla soglia = più alto).
- Manuel NON vuole il tasto "Il verdetto è sbagliato". Vuole invece (da fare, dopo conferma su dove salvare
  e consenso): archivio delle alzate inviate, riga "i tuoi video servono a migliorare l'app", feedback a
  stelline privato. Leva del prodotto: traiettoria, RPE dalla velocità, validità (misure oggettive).

## 21 dic (sera)
- Punteggio: valida 90-100 (arancione −5), no rep 20-60. Titolo "Punteggio su validità" accanto al numero.
- Pannello: solo due riquadri (punto chiave sì/no; velocità m/s con sotto la RPE stimata). "· scorri il
  cursore" sotto il grafico. Nessuna pausa automatica sul punto chiave: solo con il bottone.
- RPE: tabelle abbassate (Helms 2017, velocità al massimale: squat 0,23, panca 0,10, stacco 0,14 m/s;
  +0,08 m/s circa per punto di RPE in meno). Prima erano più alte → RPE troppo alte.
- Gradi: solo lo squat ha la correzione di 8° (anca del modello alta); dip e le altre misurano il disegno
  così com'è. Etichette con "~" (errore del modello ±5°). Etichetta dip "SPALLA AL GOMITO" tra 0 e 2,5°.
- Archivio alzate su Google Drive di Manuel (gratis, senza scadenza): `archive.js` + `archivio-drive.gs`
  (script Google da pubblicare come app web; Foglio "GoodLift alzate" + cartella "GoodLift archivio").
  Acceso il 21 dic (Manuel ha pubblicato lo script, ARCHIVE_URL in archive.js); era spento finché vuoto; acceso, compare sotto ai bottoni "Il tuo video sarà usato solo per
  migliorare l'app.". Video copia 240 px ~150 kbit/s registrata durante il primo replay; punti gzip.

## 21 dic (registrazione dal telefono di Manuel)
- Il "~" davanti ai gradi sul telefono sembrava un meno ("-3° SOTTO"): tolto ovunque.
- La scritta sul punto chiave compare solo durante la ripetizione (in piedi diceva "76° SOPRA").
- Anca corretta nel disegno solo in proporzione a quanto il femore è orizzontale (in piedi la rotazione
  piegava il disegno di lato).
- Secondo occhio solo se il primo giro non riesce a giudicare per niente (Manuel: il tempo massimo è quello
  del primo giro). Tolti i controlli in più (atleta perso a tratti, femore in buca, persona capovolta).
- Pannello: un solo riquadro (velocità + RPE); "X valide su Y" a capo; niente frase sotto.
- Secondo occhio più veloce: 8 fotogrammi/s e salti da fermo (4 alla volta, con ritorno indietro quando
  riparte il movimento). Panca 8776 nella sandbox: da 75 a 50 s, stesso risultato (5 arancioni, come Manuel).
- Riquadro "Velocità · RPE stimato" su una riga (riquadro a tutta larghezza quando è da solo).
- Manuel (21 dic): "prima correttezza ed efficacia, poi velocità". Secondo occhio rimesso come prima (non riesco,
  capovolto, atleta perso a tratti <75% o ripetizione persa, squat profondità incerta), con 8 fotogrammi/s e
  salti da fermo. Provato e scartato: solo primo giro a 10 fotogrammi/s (7648 5/6, 9051 4/8, 8776 non riesco).
- `?secondo` nell'indirizzo: prova con SOLO il secondo occhio (niente MediaPipe), per confrontare tempi e
  precisione. Le soglie sono tarate su MediaPipe: con il secondo occhio da verificare sui 55 video.

## 21 dic (sera) — ripetizione per ripetizione
- Provato SOLO il secondo occhio su 55 video (?secondo): numero giusto 38/55 (sistema attuale 51/55), verdetti
  84%; ritarando le soglie sui suoi punti: dip 23/29 (attuale 31/32), squat 31/37 (35/40). Punti più tremolanti:
  scartato come sistema principale (Manuel: prima la correttezza). Resta per prove con ?secondo.
- Risultati ripetizione per ripetizione (sistema attuale): appena una ripetizione è finita (0,8 s dopo la
  chiusura) compare la pagina del risultato con il suo giudizio; le altre si aggiungono sulla stessa pagina
  ("Sto guardando le altre ripetizioni… x%"). Le ripetizioni mostrate restano; se alla fine serve il secondo
  occhio le pastiglie lampeggiano ("Controllo più preciso…") e il suo risultato le sostituisce, sempre sulla
  stessa pagina (Manuel ha accettato che in quel caso possano cambiare). Stacco: si mostra alla fine (tirate
  contate sul disco). Prove nella sandbox: 7648 1ª dopo 48 s (fine 171 s), 9051 1ª dopo 15 s, fine 113 s
  con 8/8 valide. L'analisi continua anche con la pagina del risultato aperta (si ferma solo tornando indietro).

## 22 dic — controllo completo nel browser (55 video, app pubblicata)
- Primo controllo: numero giusto 45/55, verdetti 154/174. Errore grave trovato: il "ripetizione per
  ripetizione" congelava a metà video movimenti che, vista la serie intera, non sono ripetizioni (panca 7644:
  12 invece di 6). Corretto: alla fine conta il giudizio sulla serie intera (le ripetizioni mostrate che lo
  confermano restano identiche, le altre spariscono); a metà video si mostra solo una ripetizione chiaramente
  vera (finita da 0,8 s, ampia almeno il 75% delle altre). Da fermo di nuovo 3 fotogrammi saltati (4 era
  stato messo per velocità, non provato). Squat e dip con i punti del secondo occhio: correzione propria
  (anca +16°, spalla +6°), tarata sui 55 video; la profondità dello squat col secondo occhio resta poco
  affidabile (soglia migliore: 50/65).
- Ripresi 10 video: 7644 6/6, 9282 2/2, 9051 8/8, 8776 5/5 giusti. Restano: trazioni n11 (2/3) e 7640 (7/8:
  oggi MediaPipe perde l'atleta in cima, il 12 dic no), panca n16 7/8, n24 3/2, Jasmin 2/1, n42 7/5 (luce rossa).

## 22 dic — video nuovi di Manuel dal telefono (punti presi dall'archivio su Drive)
- Archivio funziona: Foglio "GoodLift alzate" + punti gzip su Drive; i punti si scaricano col connettore Drive
  (arrivano come file, non in chat) e si rigiudicano in Node (`scratchpad/tel.mjs`-tipo: raw {t,p:[[x,y,v]]}).
- Muscle up IMG_0119: il telefono vedeva i polsi male all'inizio → nel giudizio finale la 1ª spariva. Ora una
  ripetizione già mostrata e ampia (≥75% delle altre) resta anche se il giudizio finale non la ritrova.
- Muscle up: tolto del tutto il controllo "braccia tese sopra la sbarra" (Manuel: muscle up da allenamento);
  resta solo "sopra la sbarra".
- Dip IMG_0135: con il braccio molto piegato il modello trascina il gomito in basso con la spalla (gomito a
  6 cm dal polso, avambraccio 13 cm). Ora il gomito non può stare più in basso del polso meno 0,92 avambraccio:
  il dip passa da no rep a valido; sui 32 dip di prova nessun cambiamento (31/32).
- Ripetizioni una alla volta anche col secondo occhio (8776: prima ripetizione dal secondo occhio, 5/5).
- Da fare: stacco IMG_6526 (2ª "tirata" = rialzarsi col bilanciere a terra): il telefono conta sul disco, qui
  ricostruendo le immagini il disco si segue diversamente: non riprodotto. Panca 0028 (rack finale contato
  valido): punti da 108 KB non ancora scaricati. Panca 0024: rack come 5ª "video finisce prima", Manuel ok.

## 22 dic — traiettoria del disco
- Trazioni/dip/muscle up zavorrati (IMG_9999): il disco appeso alla cintura si cerca vicino alle ginocchia
  ma mai sulla coscia (il bordo dei pantaloncini chiari è un cerchio perfetto e la linea seguiva la coscia).
  `trackBelt` (plates.js): cerchio in ogni fotogramma, scartati quelli sulla linea anca→ginocchio o che
  contengono anca/metà coscia, tenuti solo i centri a distanza coerente dal ginocchio.
- Squat/panca: il cerchio trovato si usa solo se sta all'altezza di spalle (squat) o mani (panca), entro
  0,12 del corpo; se no resta la stima dal corpo (7648: veniva presa la testa / un tubo, linea in aria).
- Stacco: invariato (segue già il centro del disco, 6139).
- Panca: l'ultima ripetizione che "chiude" quando l'atleta è già seduto (busto quasi verticale, <20% del
  solito) non conta, se la serie ha almeno 3 ripetizioni: è il rack + mani che risalgono mentre ci si alza
  (IMG_0028: da 7 a 6; anche 7644 ora 6). Prova sui punti salvati: 47/55, verdetti 175/186.
- Stacco IMG_6526 (atleta lontano dietro al giudice, telefono mosso): sul telefono 2 ripetizioni o "non
  riesco", nella sandbox "non riesco". Non riprodotto: non toccato.
- Stacco, prova fallita (gara, 180 kg non staccato; l'atleta si rialza senza bilanciere): il corpo sembra
  una tirata. Se il disco seguito resta fermo a terra in quel momento (ricercato nello stesso punto anche
  dove l'inseguimento lo perde, `plateStayed`), quella tirata si toglie → "Non ho visto uno stacco".
  Gli altri due stacchi della gara restano validi; 6139 5/5 invariato.
- 23 dic, panca: "braccia tese" anche se il bilanciere torna all'altezza da cui era partita la ripetizione
  (prima solo rispetto al punto più alto di tutto il video: mani dello spotter o di chi si alza più in alto
  → IMG_0028 nel browser 4 no rep falsi; ora 5 valide su 6 nel browser, 6/6 con i punti del telefono).
- Prova dei 10 video di Manuel nel browser (23 dic): giusti 9999 (5 trazioni, contate a mano), 0135, 0119,
  9849, 0024, i 3 stacchi della gara; 0028 5 su 6 valide; IMG_6526 "non riesco" (atleta lontano e coperto).
- 29 dic, stacco di lato con le mani coperte dal disco in partenza (5 tirate valide; prima 2-3, con no rep
  falsi): a terra anche quando le mani non si vedono ma l'anca è chiusa (<100°); atleta "visto" con spalle,
  anca e ginocchio (senza mani); chiusura con il bilanciere entro l'8% del corpo dal punto più alto (era 5%);
  "riscende durante la tirata" solo sui fotogrammi con le mani viste bene. Etichetta SPALLA DAVANTI/DIETRO nel
  replay solo con il bilanciere in alto (la spalla conta solo in chiusura, Manuel). Ora 5/5 valide sia con i
  punti del telefono sia nel browser; IMG_6526 coi punti del telefono 1 valida; gara 1-3 invariati; 47/55.
- 29 dic (sera), stacco col disco (app.js `deadliftWithPlate`): non più "tutto disco o tutto corpo" ma tirata per
  tirata. Restano le tirate del corpo, tranne quelle col disco visto fermo a terra (`plateStayed`: cercato anche
  dove appoggia, telefono mosso tolto, salita misurata dall'inizio, <8% del corpo, e solo se sta proprio a terra);
  si aggiungono le tirate che solo il disco ha visto; dove il disco si vede bene si usa la sua ripetizione
  (chiusura e bilanciere che riscende più precisi), tranne se è lui a non trovare la chiusura che il corpo vede.
  A terra senza mani visibili solo se l'ultima volta erano già giù (9383). Browser: stacco di Manuel 5/5 valide
  (sul telefono era 3 con 2 "chiusure incomplete"), 9383 1, 6139 5/5, gara 1-2 valide e 3 "non ho visto",
  n03 9 (6 valide), n12 e IMG_6526 "non ho visto uno stacco".
- 29 dic, pronta per la campagna Instagram: anteprima del link (og:image 1200x630 `assets/og-image.jpg`, og:url,
  og:type, twitter summary_large_image, canonical https://manuelferrante.it/goodlift/). Browser interno di app
  (Instagram, Facebook, TikTok…: riconosciuto dallo user agent) → riquadro "aprilo in Safari/Chrome" in home (su
  Android anche bottone "Apri in Chrome" con intent) e lo stesso consiglio se fotocamera o video non partono.
  Provenienza (utm_source/utm_medium) ricordata sul telefono e mandata all'archivio nella colonna Lingua
  ("it-IT · instagram/bio"), senza cambiare lo script di Google. Nessun indirizzo vecchio in goodlift/.
  Non provato sul vero browser di Instagram (solo simulato nella sandbox).
- 30 dic, archivio: la copia leggera del video si registra da sola in sottofondo subito dopo il verdetto (video
  nascosto che riproduce il pezzo dell'alzata, `videoCopy`), non più solo mentre la persona guarda il replay fino in
  fondo (chi chiudeva prima non mandava il video: alzata dal gruppo Telegram senza copia). Se la pagina si chiude o
  si cambia app prima della fine si manda il pezzo registrato. Provata anche la copia insieme all'analisi (richiesta di
  Manuel): il verdetto arrivava ~5 s dopo (61-64 → 67-69 s nella sandbox) → tolta, Manuel non vuole nemmeno un secondo
  in più. A/B sulla stessa macchina con e senza archivio: 93/80 s contro 100/89 s (nessun rallentamento).
- 30 dic (sera): su iPhone la copia col video nascosto non partiva mai (nessun video nemmeno per chi restava
  sulla pagina: Safari ferma i video muti che non si vedono). Ora la copia si prende dal replay visibile
  (`videoCopy().draw(video)` nel ciclo del replay), da quando compare il risultato (anche la prima ripetizione,
  mentre l'app fa il controllo); si chiude alla fine del primo giro col verdetto finale o se la pagina si chiude /
  si cambia app (si manda il pezzo registrato). Sandbox: dip e trazioni mandano alzata + video, anche chiudendo
  2 s dopo il verdetto. Da verificare su iPhone.
- 30 dic, passaggio dal risultato provvisorio al finale: gli ultimi calcoli (disco, traiettoria, controllo finale)
  bloccano la pagina per qualche secondo (~5 s nella sandbox); il video andava avanti con le linee ferme che poi
  saltavano. Ora `holdReplay` mette in pausa il replay prima di quei calcoli ("Ultimo controllo…") e `resumeReplay`
  lo fa ripartire dallo stesso punto col risultato finale (sandbox: 9,8 s → 10,0 s, prima saltava di 8 s).
- 30 dic (notte), da pubblicare col via di Manuel: panca, polso che salta per 1-3 fotogrammi e torna dov'era
  corretto prima di contare (IMG_0290: la sistemazione del bilanciere contava come 1ª); ultima "ripetizione" con le
  mani più giù di tutte le altre (≥3 rip., +0,12 braccia) = mani che hanno lasciato il bilanciere sui ganci, non
  conta. IMG_0290: 3 su 3 (sul telefono 7). Prova sui punti salvati invariata (47/55). Replay: fotogramma del video
  al posto del riquadro nero mentre si carica; durante l'ultimo controllo il video continua e si tolgono solo le
  linee (niente pausa né salti). Pannello: "5 REP" / "5/5 VALIDE"; sotto il grafico solo "scorri il cursore".
