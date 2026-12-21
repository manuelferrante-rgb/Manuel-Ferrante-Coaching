// ¿oodLift — archivio delle alzate sul Google Drive di Manuel (gratis, senza scadenza).
// Cartella "GoodLift archivio" e Foglio "GoodLift alzate" sono già sul Drive di Manuel (creati il 21 dic).
// Come si attiva (una volta sola, ~3 minuti, dal computer):
//  1. Vai su https://script.google.com → "Nuovo progetto", chiamalo "GoodLift archivio".
//  2. Cancella quello che c'è e incolla tutto questo file. Salva.
//  3. "Esegui il deployment" → "Nuovo deployment" → tipo "App web" → Esegui come: Me;
//     Chi ha accesso: Chiunque → Esegui il deployment → autorizza. Copia l'indirizzo che finisce
//     con /exec e mandalo a Claude (va messo in goodlift/archive.js, ARCHIVE_URL).
// Chi conosce l'indirizzo può solo aggiungere alzate: non può leggere né cancellare niente.

const SHEET_ID = '1x5RE3kvcPLMofZ70wBWb5lQymMX4OHXVW20SUtNA7-8';  // Foglio "GoodLift alzate"
const FOLDER_ID = '1P7rKCHl6_9VgyklSRLfyspT0_zE7m74B';               // cartella "GoodLift archivio"

function doPost(e) {
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const d = JSON.parse(e.postData.contents);
    const sheet = SpreadsheetApp.openById(SHEET_ID).getSheets()[0];
    const folder = DriveApp.getFolderById(FOLDER_ID);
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
