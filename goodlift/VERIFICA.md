# Verifica GoodLift su video veri (dicembre 2026) — documento di passaggio

Scritto il 4 dicembre 2026 per ripartire puliti in una chat nuova (richiesta di Manuel: "stiamo un po'
svalvolando, rifacciamo per bene"). Qui c'è tutto quello che serve: dove sono i video, che alzata
sono, cosa ha detto Manuel di ognuno (parole sue) e cosa diceva l'app.

## Dove sono i video
- **Archivio (56 video, 720p, senza audio):** https://claude.ai/artifact/LPP74C8XYu6gnRqN5aMFKU
  Si scaricano con lo strumento Artifact (`action: "read"`, `path: "v/<id>.mp4"`; elenco in `list.json`).
  Per la Chromium della sandbox convertirli in webm VP9 (non legge H.264).
- Tabella 1 (36 video, note in db `note/<id>`): https://claude.ai/artifact/4zPQ6hHbs8WrhiFv1wN7Bg
- Tabella 2 (20 nuovi + 7 non risolti): https://claude.ai/artifact/DaYadaAuXov1SWJYNN3N9w
- I primi 24 (IMG_76xx–90xx, copy_*) sono anche nella cartella Drive "alzate" di Manuel, in qualità piena.

## Cosa chiede Manuel, in generale (dalle note)
- **Geometria e oggettività:** misurare le ossa (femore anca→ginocchio, omero spalla→gomito) e i loro
  angoli rispetto all'orizzontale, anche quando un punto è coperto: "il punto rimane quello, se poi
  viene coperto non fa niente, a livello geometrico lo riusciamo a vedere". Squat valido se il femore
  rompe il parallelo; dip valido se tutta la spalla (deltoide posteriore) va sotto il gomito.
- **Il numero di ripetizioni deve essere giusto** ("non puoi sbagliare sul numero"). È l'errore più
  frequente: in tanti video l'app ne conta meno (trazioni, dip, panca, squat) o una di troppo.
- **Quello che non si vede non si giudica** (sedere in panca vista dai piedi/testa, busto coperto):
  si valuta quello che si vede e si dà valida (eventualmente con nota). Mai "no rep" per una cosa non vista.
- **Arancione = valida ma attenzione:** fermo al petto corto, gomito poco sopra la spalla (omero almeno
  parallelo), muscle up senza stendere le braccia sopra o con un po' di kip/ginocchio piegato.
- Varianti accettate: Larsen press (piede alzato), panca con board, panca paralimpica, trazioni alla fronte.
- Regola nuova trazioni: il mento deve superare la sbarra anche in orizzontale, non solo in verticale.
- Muscle up: "kip" = angolo del ginocchio che si chiude. Arrivato sopra la sbarra = valida (stendere le
  braccia è opzionale in allenamento → arancione). Non arrivato sopra = no rep.
- Massimale fallito (bilanciere che non sale) = no rep "non salita", non per altri motivi.
- Video troppo lunghi (>75 s): analizzare comunque il pezzo che serve e dire se è valida.

## Video per video
Colonne: id · alzata · app · note di Manuel (tabella 1 / tabella 2). Attenzione: per i video
solo della tabella 1 "app" è la prima prova, PRIMA delle correzioni del 4 dic; per i 20 nuovi (n*) e i 7
rifatti (9448, 9398, 7636, 7828, 7644, B17F, 7640) è la prova col codice attuale.

- **IMG_9282** · panca · app: norep — 2 ripetizioni: 1 valida su 2. 2º: Il bilanciere è sceso durante la spinta.
  - Manuel (tab. 1): la seconda era valida, non è sceso
- **IMG_9284** · panca · app: norep — 2 ripetizioni: 0 valide su 2. 1º: Il sedere si è staccato dalla panca.
  - Manuel (tab. 1): sono valide, da questa inquadratura il sedere non si vede quindi non ha senso come giudizio /  / in questo caso si puo dire valida ma incompleta e lo spiega (se complicato non lo facciamo e solo valida, quando manca un pezzo valutiamo quello che c'è)
- **IMG_9286** · dip · app: good — 4 ripetizioni: 4 valide su 4.
  - Manuel (tab. 1): [app giusta] 
- **IMG_9383** · stacco · app: good — 2 ripetizioni: 2 valide su 2.
  - Manuel (tab. 1): solo una non capisco dove è la prima, mentre scende poi lo afferra e tira e chiude, valide
- **IMG_9398** · muscleup · app: good — 2 ripetizioni: 2 valide su 2. Occhio alla tecnica in tutte.
  - Manuel (tab. 1): si no rep per ginocchio che si piega: puo essere caso di arancione. / anca si flette il giusto / sono 3 rep, la terza completamente no rep che non salgo
  - Manuel (tab. 2): arancione per kip di ginocchio scrivi proprio se quello, terza no rep che non vado sopra sbarra proprio (le altre valide perche vado sopra sbarra)
- **IMG_9428** · panca · app: good — 8 ripetizioni: 8 valide su 8. Occhio ai comandi in tutte.
  - Manuel (tab. 1): le prime due pero il fermo è buona
- **IMG_9433** · dip · app: norep — 2 ripetizioni: 1 valida su 2. 2º: Dip alto: la spalla resta sopra il gomito.
  - Manuel (tab. 1): entrambe no rep, TUTTA la spalla deve andare sotto il gomito (deltoide posteriore sotto il gomito)
- **IMG_9448** · squat · app: norep — 5 ripetizioni: 0 valide su 5. 1º: Squat alto: il femore non rompe il parallelo, l'anca non scende sotto il ginocchio.
  - Manuel (tab. 1): ok che viene coperto però il punto rimane quello, prima valida, seconda valida al limite anche terza, quarta valida, quinta anche al limite /  / cioe sembra fatta bene se teniamo il punto se poi viene coperto non fa niente, a livello geometrico lo risuciamo a vedere
  - Manuel (tab. 2): ripeto quello di prima, analizza la geometria del femore (osso) se rompe i 90 gradi (Sotto al parallelo)
- **IMG_9450** · squat · app: norep — 5 ripetizioni: 0 valide su 5. 1º: Squat alto: il femore non rompe il parallelo, l'anca non scende sotto il ginocchio.
  - Manuel (tab. 1): qua non è vero che viene coperto, si vede chiaramente / prima no rep seconda valida terza valida al limite quarta valida quinta valida. ma si vede benissimo /  / dobbiamo capire perche, perche intanto si puo capire lo stesso, ma poi qua si vece benissimo
- **IMG_9501** · muscleup · app: norep — 2 ripetizioni: 0 valide su 2. 1º: Ginocchio piegato di circa 38° durante l'alzata.
  - Manuel (tab. 1): sono tre ripetizioni non due / prima valida ginocchio rimane consentito e anca naturalmente si flette / seconda idem / terza no rep kip ginocchio /  / aumentiamo il grado di ginocchio leggermente di piu affinche queste prime due fossero valide, anca si puo flettere fino a 80 circa gradi quindi va bene
- **IMG_9503** · trazioni · app: good — 5 ripetizioni: 5 valide su 5.
  - Manuel (tab. 1): sono 6, non ha senso 5 , tutte valide
- **6139084700523085352** · stacco · app: norep — 4 ripetizioni: 3 valide su 4. 3º: Il bilanciere è sceso durante la tirata.
  - Manuel (tab. 1): tutte valide / sono 5 rep tutte valide / bilanciere mai sceso /  / a volte risale per posizionarsi ma il bilanciere rimane lì, quando il bilanciere parte non scende mai /  / occhio al numero di ripetizioni non la prima volta in tutti gli esercizi che non le prende in pieno
- **IMG_9045** · dip · app: good — 3 ripetizioni: 3 valide su 3.
  - Manuel (tab. 1): la prima dubbia (deltoide) resto ci sta
- **IMG_8776** · panca · app: good — 5 ripetizioni: 5 valide su 5. Occhio ai comandi in tutte.
  - Manuel (tab. 1): [app giusta] 
- **chat_9629_jasmin_panca** · panca · app: good — Panca: valida, ma occhio ai comandi.
  - Manuel (tab. 1): [app giusta] 
- **chat_8783_squat** · squat · app: good — 5 ripetizioni: 5 valide su 5.
  - Manuel (tab. 1): ottimo, non capisco perche l'altro squat faceva fatica che simile a questo e lo vede bene e sono valide
- **IMG_7636** · muscleup · app: good — Muscle up: alzata valida.
  - Manuel (tab. 1): al limite qua, mi sembra un po' piu kip di quello di prima però ancora puo essere valida, arancione occhio al kip direi /  / cioe non sono 38 gradi saranno 15/20 massimo
  - Manuel (tab. 2): il kip si intende, l'angolo dell'articolazione del ginocchio che si riduce, in questo caso ok / valida ma arancione occhio al kip
- **IMG_7638** · muscleup · app: norep — Non sei arrivato sopra la sbarra a braccia tese.
  - Manuel (tab. 1): simile al 17 /  / forse ho capito il punto, questo mu non è valido da gara perche non stendo braccia sopra dopo aver oltrepassato la sbarra, perche diciamo è la parte piu facile e per abituarmi non lo faccio e non stressare il gomito, diciamo in questo caso è rep valida, arancione per il gomito come detto prima e per braccia tese: ricordati di stenderle in gara
- **IMG_7640** · trazioni · app: norep — 7 ripetizioni: 5 valide su 7. 1º: Il mento non supera la sbarra.
  - Manuel (tab. 1): sono perfettamente valide, non capisco perche tu me le dai alla fronte, l'app le da valide e sono giuste, unica cosa che sono tipo 8 rep, le latre??? ultima no rep per kip di ginocchio e mento non completamente sopra sbarra ( / REMINDER: hanno appena aggiornato le regole, il mento deve andare oltre la sbarra anche orizzontalemente non solo verticalmente) queste erano valide per farti capire apparte forse ultima
  - Manuel (tab. 2): ribadisco quello che ti ho detto
- **IMG_7642** · dip · app: good — 8 ripetizioni: 8 valide su 8.
  - Manuel (tab. 1): 5 6 dubbie 7 8 no rep per deltoide
- **IMG_7644** · panca · app: norep — 6 ripetizioni: 5 valide su 6. 6º: Il sedere si è staccato dalla panca.
  - Manuel (tab. 1): bilanciere mai sceso / fermo corto tutte praticamente
  - Manuel (tab. 2): fermi corti arancione, ultima proprio non sale che ci rimango sotto infatti bilanciere cade sulle safety bar
- **IMG_7646** · squat · app: norep — 6 ripetizioni: 5 valide su 6. 2º: Squat alto: il femore non rompe il parallelo, l'anca non scende sotto il ginocchio.
  - Manuel (tab. 1): [app giusta] 
- **IMG_7648** · squat · app: norep — 6 ripetizioni: 5 valide su 6. 6º: Squat alto: il femore non rompe il parallelo, l'anca non scende sotto il ginocchio.
  - Manuel (tab. 1): forse piu 3 e 4 no rep 5 e 6 mi sembrano buone /  / pero vorrei usare la geometria, cioe fissiamo un punto dove si attacca femore a anca e a ginocchio se rompe il parallelo in buca è valida, fine
- **IMG_7650** · squat · app: good — 5 ripetizioni: 5 valide su 5.
  - Manuel (tab. 1): sono 6 però...... la quinta forse dubbia
- **IMG_7766** · squat · app: norep — 3 ripetizioni: 2 valide su 3. 2º: Squat alto: il femore non rompe il parallelo, l'anca non scende sotto il ginocchio.
  - Manuel (tab. 1): sono 6 la 5 e la 6 dubbie /  / però qua ripeto voglio usare ooggettività e geometria
- **IMG_7828** · muscleup · app: unclear — Non vedo bene braccia e busto. Riprendi tutto il corpo nell'inquadratura.
  - Manuel (tab. 1): valida
  - Manuel (tab. 2): valida come il muscle up di prima, forse perche non stendo braccia, ma valida (sono salito sopra sbarra (stender el braccia opzionale) pero kip leggero valida
- **IMG_7832** · trazioni · app: good — 6 ripetizioni: 6 valide su 6.
  - Manuel (tab. 1): [app giusta] 
- **IMG_7834** · dip · app: good — 6 ripetizioni: 6 valide su 6.
  - Manuel (tab. 1): seconda al limite ma ok  / resto ok
- **IMG_7836** · panca · app: norep — 8 ripetizioni: 5 valide su 8. 4º: Discesa corta: il gomito resta sopra la spalla.
  - Manuel (tab. 1): arancione, tutte valide non per fermo /  / quando succede per il gomito sotto spalla anche puo essere arancione, che anche in gara non hanno capito bene come arbitrare /  / nel nostro caso dai arancione se succede, però deve essere l'omero (spalla gomito) ALMENO parallelo al terreno però in questo caso valide per questo motivo ma arancione per fermo / resto valido
- **IMG_8778** · panca · app: norep — 6 ripetizioni: 4 valide su 6. 2º: Un piede si è alzato da terra.
  - Manuel (tab. 1): piede alzato perche è una larsen press (panca paralimpica variante) / tutte valide, arancione per fermo
- **IMG_8785** · squat · app: good — 4 ripetizioni: 4 valide su 4.
  - Manuel (tab. 1): giusta ma sono 5, non puoi sbagliare sul numero dai....
- **IMG_8885** · trazioni · app: good — 7 ripetizioni: 7 valide su 7.
  - Manuel (tab. 1): ok ma sono alla fronte... non dovrebbe dire valide pero ok
- **IMG_8887** · panca · app: good — 7 ripetizioni: 7 valide su 7. Occhio ai comandi in tutte.
  - Manuel (tab. 1): ok, anche questa variante c'è la board  però ci sta valida sisi arancione
- **IMG_9051** · trazioni · app: good — 8 ripetizioni: 8 valide su 8.
  - Manuel (tab. 1): [app giusta] 
- **copy_25D6** · muscleup · app: norep — Kip di spalla: le spalle scendono e risalgono per prendere slancio.
  - Manuel (tab. 1): kip di spalla deve essere nell'oscillazione / ci potrebbe stare ma non l'ho visto molto
- **copy_B17F** · dip · app: good — 2 ripetizioni: 2 valide su 2.
  - Manuel (tab. 1): due valide
  - Manuel (tab. 2): [app giusta] 
- **n02_721112508431** · trazioni · app: good — 2 ripetizioni: 2 valide su 2.
  - Manuel (tab. 2): [app giusta] 
- **n03_tg_1728** · stacco · app: good — 2 ripetizioni: 2 valide su 2.
  - Manuel (tab. 2): giusta ma sono piu rep 7, 8 e 9 non valide per spalla avanti non oltre il bilanciere
- **n04_IMG_9637** · squat · app: unclear — Ho analizzato solo i primi 75 secondi: per i prossimi video taglia il pezzo con l'alzata.
  - Manuel (tab. 2): fagli analizzare quello che serve, si ok andava tagliato, pero dimmi se le da valide
- **n05_898286669062** · dip · app: norep — 4 ripetizioni: 2 valide su 4. 1º: Dip alto: la spalla resta sopra il gomito.
  - Manuel (tab. 2): sono 3 e tutti ampiamente validi / il deltoide e moooolto sotto il gomito
- **n06_203181262034** · dip · app: norep — 2 ripetizioni: 1 valida su 2. 2º: Dip alto: la spalla resta sopra il gomito.
  - Manuel (tab. 2): sono alte (anche la prima) pero sono di piu non capisco perche non le conta a volte
- **n07_684394286683** · panca · app: norep — 5 ripetizioni: 1 valida su 5. 2º: Il sedere si è staccato dalla panca.
  - Manuel (tab. 2): valida arancione per il fermo, come fa a vedere il sedere? a parte che sembra attaccato ma comunque non ha senso giudicarlo se non lo vede
- **n08_643135128226** · trazioni · app: good — 3 ripetizioni: 3 valide su 3.
  - Manuel (tab. 2): [app giusta] 
- **n10_tg_50e4** · squat · app: good — 3 ripetizioni: 2 valide su 3.
  - Manuel (tab. 2): alcune sono dubbie, lavoriamo geometricamente qua che inquadratura non aiuta /  / sono piu di 3 comunque, non capisco
- **n11_tg_5e01** · trazioni · app: good — 2 ripetizioni: 2 valide su 2.
  - Manuel (tab. 2): valide ok ma sono di piu
- **n12_IMG_0429** · stacco · app: norep — In chiusura la spalla resta davanti al bilanciere.
  - Manuel (tab. 2): non è salita no rep giusta ma non per spalla ma proprio non salita (ci sta anche dire spalla però proprio no nsalita massimale fallito) una sola rep tentata
- **n13_475585777635** · dip · app: norep — 3 ripetizioni: 2 valide su 3. 3º: Dip alto: la spalla resta sopra il gomito.
  - Manuel (tab. 2): sono due rep valide ok, la terza conta secondo me che si riappoggia ma non era una rep
- **n16_862852200543** · panca · app: norep — 8 ripetizioni: 3 valide su 8. 2º: Il sedere si è staccato dalla panca.
  - Manuel (tab. 2): neanche una il sedere si è staccato /  / è la paralimpica, arancione per il fermo ma buone
- **n18_394189556573** · muscleup · app: good — Muscle up: alzata valida.
  - Manuel (tab. 2): [app giusta] 
- **n21_782019476286** · muscleup · app: good — 2 ripetizioni: 2 valide su 2.
  - Manuel (tab. 2): [app giusta] 
- **n24_IMG_0506** · panca · app: good — Panca: valida, ma occhio ai comandi.
  - Manuel (tab. 2): ok ma sono due rep, la seconda forse pero risceso bilanciere, ci puo anche stare giudizio ma erano due
- **n26_tg_dd43** · squat · app: norep — 7 ripetizioni: 0 valide su 7. 1º: Squat alto: il femore non rompe il parallelo, l'anca non scende sotto il ginocchio.
  - Manuel (tab. 2): [app giusta] 
- **n41_tg_8e5d** · panca · app: good — 5 ripetizioni: 5 valide su 5. Occhio ai comandi in 1ª, 5ª.
  - Manuel (tab. 2): [app giusta] 
- **n42_tg_36fd** · panca · app: unclear — Non vedo bene braccia e busto. Riprendi tutto il corpo nell'inquadratura.
  - Manuel (tab. 2): busto non si vede ma panca valida anche con il fermo ti direi forse arancione ma bene forse anche fermo, quindi quando non csi vede bene busto analizza i parametri che si vedono
- **n43_tg_09ae** · trazioni · app: good — 2 ripetizioni: 2 valide su 2.
  - Manuel (tab. 2): giusta ma sono 4 reo tutte valide
- **n44_tg_9991** · dip · app: norep — 4 ripetizioni: 0 valide su 4. 1º: Dip alto: la spalla resta sopra il gomito.
  - Manuel (tab. 2): [app giusta] 

## Cosa è stato provato e com'è andata (codice attuale, commit del 4 dic)
Vedi la sezione "Verifica con la tabella" in CLAUDE.md. In breve: fixKnees (ginocchio nascosto
rimesso sulla linea della tibia) ha sistemato 9450 ma non 9448 (anca sul bordo del disco); riempimento
dei buchi di traccia e allungamento all'indietro hanno recuperato ripetizioni in 7766, 8785, 9503, 6139;
muscle up e panca con arancione. Molte cose sono state aggiunte "a toppe" una per volta: nella nuova
chat conviene ripensarle con calma, in modo semplice e coerente, e rifare tutti i 56 video.

Strumenti di prova usati (non nel repo): Playwright su `python3 -m http.server 8933`,
`?debug&delegate=CPU&lift=<alzata>`, lettura di `window.__goodlift` (verdetto, ripetizioni, tempi);
`state.raw` salvato per rifare pickPerson + analyze in Node in modo deterministico.

