const host = process.env.FIRESTORE_EMULATOR_HOST;
if (!host || !/^(localhost|127\.0\.0\.1|\[?::1\]?):\d+$/i.test(host)) {
  throw new Error(`Refusing to run: cleanup-test requires FIRESTORE_EMULATOR_HOST set to a local loopback address (localhost, 127.0.0.1, or ::1 with a port), got: ${host}`);
}
process.env.GOOGLE_CLOUD_PROJECT='demo-digiletters-retention';
const assert = require('assert');
const { Firestore, Timestamp } = require('@google-cloud/firestore');
const { cleanup, DAYS_MS } = require('./cleanup.cjs');
const db = new Firestore({ projectId: 'demo-digiletters-retention' });
const now=Date.now(), id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
async function seed(n,ageDays,media=2,nested=false,withCreated=true){
 const ref=db.collection('letters').doc(id(n));
 await ref.set({v:2,text:'x',...(withCreated?{createdAt:Timestamp.fromMillis(now-ageDays*86400000)}:{})});
 for(let i=0;i<media;i++){const m=ref.collection('media').doc(String(i));await m.set({data:Buffer.from([1,2,3])});if(nested&&i===0)await m.collection('legacy').doc('child').set({n:1});}
}
const count=async p=>(await db.collection(p).get()).size;
(async()=>{
 await seed(1,31,3,true);await seed(2,29,2);await seed(3,30.1,0);await seed(4,5,1);await seed(5,40,1,false,false);
 const logs=[];const log=o=>logs.push(o);
 let r=await cleanup(db,{dryRun:true,now,log});
 assert.equal(await count('letters'),5);assert.equal(await count(`letters/${id(1)}/media`),3);assert.equal(r.wouldDelete,6);assert.equal(r.deletedLetters,0);
 // failure injection: first media delete of letter 1 fails permanently; parent must remain
 const origDelete=db.constructor.prototype; const docRef=db.collection('letters').doc(id(1)).collection('media').doc('0');
 const DR=Object.getPrototypeOf(docRef);const real=DR.delete;
 DR.delete=function(...a){if(this.path.includes(id(1))&&this.path.endsWith('/media/0')){const e=new Error('simulated');e.code='unavailable';throw e;}return real.apply(this,a);};
 r=await cleanup(db,{dryRun:false,now,log});DR.delete=real;
 assert.equal(r.failedLetters,1,'failure visible');
 assert.ok((await db.collection('letters').doc(id(1)).get()).exists,'parent kept after descendant failure');
 const remaining=(await db.collection('letters').get()).docs.map(d=>d.id).sort();
 assert.deepEqual(remaining,[id(1),id(2),id(4),id(5)].sort(),'letter 3 removed; failed, fresh and untimestamped letters retained');
 r=await cleanup(db,{dryRun:false,now,log});
 assert.equal(r.failedLetters,0);
 assert.equal((await db.collection('letters').doc(id(1)).get()).exists,false);
 assert.equal(await count(`letters/${id(1)}/media`),0);
 assert.equal((await db.doc(`letters/${id(1)}/media/0/legacy/child`).get()).exists,false,'nested descendant removed');
 const rem=(await db.collection('letters').get()).docs.map(d=>d.id).sort();
 assert.deepEqual(rem,[id(2),id(4),id(5)].sort(),'29-day, 5-day and untimestamped letters retained');
 assert.equal(await count(`letters/${id(2)}/media`),2);assert.equal(await count(`letters/${id(4)}/media`),1);assert.equal(await count(`letters/${id(5)}/media`),1);
 r=await cleanup(db,{dryRun:false,now,log});assert.equal(r.deletedLetters,0,'second clean run is idempotent');
 assert.ok(!JSON.stringify(logs).includes(id(1)),'logs contain no letter IDs');
 await seed(6,50,3);r=await cleanup(db,{dryRun:false,now,maxDeletes:2,log});assert.equal(r.budgetReached,true);assert.ok((await db.collection('letters').doc(id(6)).get()).exists,'parent not deleted before all media');
 r=await cleanup(db,{dryRun:false,now,maxDeletes:20,log});assert.equal((await db.collection('letters').doc(id(6)).get()).exists,false);
 // regression test: missing intermediate document with deeper descendant
 const letter7Ref=db.collection('letters').doc(id(7));
 await letter7Ref.set({v:2,text:'phantom-test',createdAt:Timestamp.fromMillis(now-35*86400000)});
 const deepRef=db.doc(`letters/${id(7)}/media/phantom/chunks/deep`);
 await deepRef.set({payload:'nested-under-missing'});
 assert.ok((await letter7Ref.get()).exists);
 assert.equal((await db.doc(`letters/${id(7)}/media/phantom`).get()).exists,false,'intermediate doc is missing');
 assert.ok((await deepRef.get()).exists);
 r=await cleanup(db,{dryRun:true,now,log});
 assert.equal(r.wouldDelete,3,'dry run accounts for deep descendant, missing intermediate, and parent');
 assert.ok((await deepRef.get()).exists);
 r=await cleanup(db,{dryRun:false,now,log});
 assert.equal(r.failedLetters,0);
 assert.equal(r.deletedLetters,1);
 assert.equal(r.deletedMedia,2);
 assert.equal((await deepRef.get()).exists,false,'deeper descendant under missing intermediate removed');
 assert.equal((await letter7Ref.get()).exists,false,'parent letter 7 removed');
 assert.equal((await db.doc(`letters/${id(7)}/media/phantom`).get()).exists,false);
 const remFinal=(await db.collection('letters').get()).docs.map(d=>d.id).sort();
 assert.deepEqual(remFinal,[id(2),id(4),id(5)].sort(),'retained letters unaffected');
 console.log('cleanup tests passed');
})().catch(e=>{console.error(e);process.exit(1);});
