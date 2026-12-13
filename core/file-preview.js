import fs from 'node:fs';
import path from 'node:path';
import { token } from './identity.js';

const types={'.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.gif':'image/gif','.webp':'image/webp','.avif':'image/avif','.bmp':'image/bmp','.mp4':'video/mp4','.m4v':'video/mp4','.webm':'video/webm','.mov':'video/quicktime','.ogg':'video/ogg','.ogv':'video/ogg','.pdf':'application/pdf'};
const textTypes=new Set(['.txt','.md','.markdown','.log','.json','.csv','.yaml','.yml']);
const fail=(message,status=400)=>{throw Object.assign(Error(message),{status});};
export class FilePreviews {
  constructor(core){this.core=core;this.grants=new Map();}
  close(key){const grant=this.grants.get(key);if(grant)for(const stream of grant.streams)stream.destroy();this.grants.delete(key);return {};}
  revoke(fileId){for(const [key,x]of this.grants)if(x.fileId===fileId)this.close(key);}
  async open(fileId){
    const file=this.core.resource(fileId),ext=path.extname(file.name).toLowerCase();
    const info={id:file.id,name:file.name,size:file.size};
    if(textTypes.has(ext)){
      const handle=await fs.promises.open(this.core.storedPath(file),'r');let bytes;
      try{const buffer=Buffer.alloc(Math.min(file.size,512*1024));const r=await handle.read(buffer,0,buffer.length,0);bytes=buffer.subarray(0,r.bytesRead);}finally{await handle.close();}
      let text=bytes.toString('utf8');if(bytes[0]===255&&bytes[1]===254)text=bytes.subarray(2).toString('utf16le');
      return {...info,kind:ext==='.md'||ext==='.markdown'?'markdown':'text',text:text.replace(/^\uFEFF/,''),truncated:file.size>bytes.length};
    }
    const mime=types[ext];if(!mime)return {...info,kind:'unsupported'};
    if(mime.startsWith('image/')&&file.size>25*1024*1024)return {...info,kind:'unsupported',reason:'La imagen es demasiado grande para la vista rápida.'};
    for(const [key,x]of this.grants)if(x.expiresAt<Date.now())this.close(key);
    while(this.grants.size>=8)this.close(this.grants.keys().next().value);
    const key=token();this.grants.set(key,{fileId,mime,expiresAt:Date.now()+30*60000,streams:new Set()});
    return {...info,kind:mime==='application/pdf'?'pdf':mime.startsWith('video/')?'video':'image',mime,key,url:`/api/preview/${key}`};
  }
  serve(req,res,key){
    if(!['GET','HEAD'].includes(req.method))fail('Método no permitido.',405);
    if(req.headers['sec-fetch-site']&&!['same-origin','none'].includes(req.headers['sec-fetch-site']))fail('Origen no autorizado.',403);
    const grant=this.grants.get(key);if(!grant||grant.expiresAt<Date.now()){this.close(key);fail('La vista rápida venció. Volvé a abrir el archivo.',410);}
    const file=this.core.resource(grant.fileId);let start=0,end=file.size-1,status=200;
    if(req.headers.range){const m=/^bytes=(\d*)-(\d*)$/.exec(req.headers.range);if(!m||(!m[1]&&!m[2]))fail('Rango no admitido.',416);if(!m[1])start=Math.max(0,file.size-Number(m[2]));else start=Number(m[1]);if(m[1]&&m[2])end=Math.min(Number(m[2]),end);if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start>end||start>=file.size){res.setHeader('content-range',`bytes */${file.size}`);fail('Rango inválido.',416);}status=206;}
    const headers={'content-type':grant.mime,'content-length':Math.max(0,end-start+1),'content-disposition':'inline','cache-control':'no-store','referrer-policy':'no-referrer','x-content-type-options':'nosniff','accept-ranges':'bytes','content-security-policy':"default-src 'self'; object-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; frame-ancestors 'self'"};
    if(status===206)headers['content-range']=`bytes ${start}-${end}/${file.size}`;
    res.writeHead(status,headers);if(req.method==='HEAD'||!file.size){res.end();return;}
    const stream=fs.createReadStream(this.core.storedPath(file),{start,end});grant.streams.add(stream);res.on('close',()=>{stream.destroy();grant.streams.delete(stream);});stream.on('error',()=>res.destroy());stream.pipe(res);
  }
}
