/* Private photo helper. No public URL or signed URL is generated. */
'use strict';
const BEPhoto=(()=>{
 const BUCKET='beta-epsilon-profile-photos';
 const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
 const path=id=>{if(!UUID.test(id||''))throw new Error('Invalid account ID.');return id+'/avatar.jpg';};
 const check=res=>{if(res.error)throw res.error;return res.data;};
 async function down(db,id){
   const bucket=db.storage.from(BUCKET);
   // Query only the exact account folder. Listing is protected by the same RLS.
   const files=check(await bucket.list(id,{limit:2,search:'avatar.jpg'}));
   if(!files.some(f=>f.name==='avatar.jpg'))return null;
   return check(await bucket.download(path(id)));
 }
 async function encode(file){
   if(!file||!['image/jpeg','image/png','image/webp'].includes(file.type))throw new Error('Choose a JPEG, PNG or WebP image.');
   if(file.size>10*1024*1024)throw new Error('Choose an image smaller than 10 MB.');
   const url=URL.createObjectURL(file);
   try{
     const image=new Image();
     await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=()=>reject(new Error('This image could not be opened.'));image.src=url;});
     if(!image.naturalWidth||!image.naturalHeight||image.naturalWidth*image.naturalHeight>45e6)throw new Error('Use a smaller image (under 45 megapixels).');
     const side=Math.min(image.naturalWidth,image.naturalHeight);
     const canvas=document.createElement('canvas');canvas.width=512;canvas.height=512;
     const ctx=canvas.getContext('2d');if(!ctx)throw new Error('Image processing is unavailable.');
     ctx.fillStyle='#fff';ctx.fillRect(0,0,512,512);
     ctx.drawImage(image,(image.naturalWidth-side)/2,(image.naturalHeight-side)/2,side,side,0,0,512,512);
     // Re-encode pixels to a small square JPEG; do not forward original file metadata.
     const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.84));
     if(!blob||blob.type!=='image/jpeg'||blob.size>524288)throw new Error('Could not prepare the photo. Try another picture.');
     return blob;
   }finally{URL.revokeObjectURL(url);}
 }
 async function upload(db,id,blob){check(await db.storage.from(BUCKET).upload(path(id),blob,{upsert:true,contentType:'image/jpeg',cacheControl:'0'}));}
 async function remove(db,id){check(await db.storage.from(BUCKET).remove([path(id)]));}
 return Object.freeze({down,encode,upload,remove});
})();
