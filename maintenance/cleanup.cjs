/* Physical cleanup: descendants first, parent LAST. Admin SDK bypasses rules.
   No media/data contents or public links are logged. Dry run is the default.
   Only timestamped expired letters are selected; missing timestamps are not guessed. */
const { initializeApp, cert, applicationDefault, getApps } = require('firebase-admin/app');
const { getFirestore, Timestamp } = require('firebase-admin/firestore');
const DAYS_MS = 30 * 86400000;
const PROJECT = 'digiletters-ed886';
function credentials() {
  const projectId = process.env.GOOGLE_CLOUD_PROJECT || PROJECT;
  if (process.env.FIRESTORE_EMULATOR_HOST) {
    if (!projectId.startsWith('demo-')) throw new Error('Emulator tests must use a demo- project ID.');
    return { projectId };
  }
  if (projectId !== PROJECT) throw new Error('Refusing to target an unrelated project.');
  if (process.env.FIREBASE_SA_KEY) {
    const key = JSON.parse(process.env.FIREBASE_SA_KEY);
    if (key.project_id !== PROJECT) throw new Error('The credential is for the wrong Firebase project.');
    return { projectId, credential: cert(key) };
  }
  return { projectId, credential: applicationDefault() };
}
async function retry(fn, label, log) {
  for (let attempt=1;attempt<=3;attempt++) {
    try { return await fn(); }
    catch(e) {
      if(attempt===3)throw e;
      log({event:'retry',operation:label,attempt,code:e.code||'unknown'});
      await new Promise(r=>setTimeout(r,attempt*1000));
    }
  }
}
async function cleanup(db, options={}) {
  const now = options.now || Date.now();
  const cutoff = Timestamp.fromMillis(now-DAYS_MS);
  const dryRun = options.dryRun !== false;
  const maxDeletes = Math.max(1,Math.min(18000,Number(options.maxDeletes)||18000));
  const log = options.log || (o=>console.log(JSON.stringify(o)));
  const summary={dryRun,expiredLetters:0,deletedLetters:0,deletedMedia:0,wouldDelete:0,failedLetters:0,budgetReached:false};
  let used=0, cursor;
  async function removeTree(ref,isParent=false) {
    // listCollections also finds descendant data beneath a missing document.
    const collections=await retry(()=>ref.listCollections(),'list-descendants',log);
    for(const collection of collections) {
      let after;
      while(true) {
        let q=collection.orderBy('__name__').limit(100);if(after)q=q.startAfter(after);
        const children=await retry(()=>q.get(),'read-descendants',log);
        if(children.empty)break;
        for(const child of children.docs) {
          if(!await removeTree(child.ref))return false;
          after=child;
        }
        if(children.size<100)break;
      }
    }
    if(used>=maxDeletes){summary.budgetReached=true;return false;}
    if(dryRun) {summary.wouldDelete++;used++;}
    else {
      await retry(()=>ref.delete(),'delete-document',log);used++;
      if(isParent)summary.deletedLetters++;else summary.deletedMedia++;
    }
    return true;
  }
  log({event:'cleanup-start',dryRun,cutoff:cutoff.toDate().toISOString(),maxDeletes});
  while(!summary.budgetReached) {
    let q=db.collection('letters').where('createdAt','<=',cutoff).orderBy('createdAt').orderBy('__name__').limit(50);
    if(cursor)q=q.startAfter(cursor);
    const page=await retry(()=>q.get(),'find-expired',log);
    if(page.empty)break;
    for(const letter of page.docs) {
      summary.expiredLetters++;
      // Guard against malformed data even if a legacy/admin write bypassed rules.
      const created=letter.data().createdAt;
      if(!created || typeof created.toMillis!=='function' || created.toMillis()>now-DAYS_MS){summary.failedLetters++;continue;}
      try {if(!await removeTree(letter.ref,true))break;}
      catch(e) {summary.failedLetters++;log({event:'letter-failed',code:e.code||'unknown'});}
      cursor=letter;
    }
    if(page.size<50)break;
  }
  log({event:'cleanup-summary',...summary});
  return summary;
}
async function main() {
  if(!getApps().length)initializeApp(credentials());
  const db=getFirestore();
  const result=await cleanup(db,{dryRun:process.env.CLEANUP_EXECUTE!=='true',maxDeletes:process.env.CLEANUP_MAX_DELETES});
  if(result.failedLetters || result.budgetReached) process.exitCode=1; // visible failure, resume on next run
}
if(require.main===module) main().catch(e=>{console.error(JSON.stringify({event:'cleanup-failed',code:e.code||'unknown',message:e.message}));process.exitCode=1;});
module.exports={cleanup,DAYS_MS};
