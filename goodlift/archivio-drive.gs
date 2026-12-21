// ¿oodLift — archivio delle alzate sul Google Drive di Manuel (gratis, senza scadenza).
// Come si attiva (una volta sola, ~5 minuti, dal computer):
//  1. Vai su https://script.google.com → "Nuovo progetto", chiamalo "GoodLift archivio".
//  2. Cancella quello che c'è e incolla tutto questo file. Salva.
//  3. "Esegui" la funzione `prepara` (in alto) e dai i permessi: crea il Foglio "GoodLift alzate" e la
//     cartella "GoodLift archivio" sul tuo Drive.
//  4. "Esegui il deployment" → "Nuovo deployment" → tipo "App web" → Esegui come: Me;
//     Chi ha accesso: Chiunque → Esegui il deployment. Copia l'indirizzo che finisce con /exec
//     e mandalo a Claude (va messo in goodlift/archive.js, ARCHIVE_URL).
// Chi conosce l'indirizzo può solo aggiungere alzate: non può leggere né cancellare niente.

const FOGLIO = 'GoodLift alzate', CARTELLA = 'GoodLift archivio';

function prepara() {
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('sheet')) {
    const ss = SpreadsheetApp.create(FOGLIO);
    ss.getSheets()[0].appendRow(['Data', 'Telefono (anonimo)', 'Alzata', 'Verdetto', 'Punteggio', 'Ripetizioni', 'No rep: motivo', 'Secondi', 'Secondo occhio', 'Lingua', 'Telefono/browser', 'Punti', 'Video', 'Id']);
    ss.getSheets()[0].setFrozenRows(1);
    props.setProperty('sheet', ss.getId());
  }
  if (!props.getProperty('folder')) props.setProperty('folder', DriveApp.createFolder(CARTELLA).getId());
}

function doPost(e) {
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const d = JSON.parse(e.postData.contents);
    const props = PropertiesService.getScriptProperties();
    const sheet = SpreadsheetApp.openById(props.getProperty('sheet')).getSheets()[0];
    const folder = DriveApp.getFolderById(props.getProperty('folder'));
    const id = String(d.id || '').replace(/[^a-z0-9-]/gi, '').slice(0, 40);
    if (!id) return ContentService.createTextOutput('no');
    if (d.kind === 'alzata') {
      let pts = '';
      if (d.points && d.points.length < 4e6) pts = folder.createFile(Utilities.newBlob(Utilities.base64Decode(d.points), 'application/gzip', id + '-punti.json.gz')).getUrl();
      sheet.appendRow([new Date(), d.device, d.lift, d.verdict, d.score, d.reps, d.why, d.seconds, d.secondEye, d.lang, d.ua, pts, '', id]);
    } else if (d.kind === 'video' && d.data && d.data.length < 11e6) {
      const ext = d.ext === 'mp4' ? 'mp4' : 'webm';
      const url = folder.createFile(Utilities.newBlob(Utilities.base64Decode(d.data), 'video/' + ext, id + '-video.' + ext)).getUrl();
      const ids = sheet.getRange(1, 14, sheet.getLastRow(), 1).getValues();
      for (let r = ids.length - 1; r >= 0; r--) if (ids[r][0] === id) { sheet.getRange(r + 1, 13).setValue(url); break; }
    }
    return ContentService.createTextOutput('ok');
  } finally { lock.releaseLock(); }
}
