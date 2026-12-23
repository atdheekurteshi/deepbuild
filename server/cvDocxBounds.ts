import {inflateRawSync} from 'node:zlib';
// Bounded, non-ZIP64 DOCX preflight before mammoth. Not a malware/sandbox check.
export function checkDocxExpansion(data:Buffer){
 const bad=()=>{throw Error('Unsupported DOCX archive.');};let eocd=-1;
 for(let i=data.length-22;i>=Math.max(0,data.length-65557);i--)if(data.readUInt32LE(i)===0x06054b50&&i+22+data.readUInt16LE(i+20)===data.length){eocd=i;break;}
 if(eocd<0)return bad();
 const boundedExtra=(start:number,length:number)=>{const end=start+length;for(let p=start;p<end;){if(p+4>end||data.readUInt16LE(p)===1)return bad();const size=data.readUInt16LE(p+2);p+=4+size;if(p>end)return bad();}};
 const entries=data.readUInt16LE(eocd+10),size=data.readUInt32LE(eocd+12),offset=data.readUInt32LE(eocd+16);
 if(data.readUInt16LE(eocd+4)||data.readUInt16LE(eocd+6)||data.readUInt16LE(eocd+8)!==entries||!entries||entries>256||offset+size!==eocd)return bad();
 let pos=offset,total=0;const names=new Set<string>(),ranges:[number,number][]=[];
 for(let n=0;n<entries;n++){
  if(pos+46>eocd||data.readUInt32LE(pos)!==0x02014b50)return bad();
  const flags=data.readUInt16LE(pos+8),method=data.readUInt16LE(pos+10),compressed=data.readUInt32LE(pos+20),expanded=data.readUInt32LE(pos+24),nl=data.readUInt16LE(pos+28),extra=data.readUInt16LE(pos+30),comment=data.readUInt16LE(pos+32),local=data.readUInt32LE(pos+42);
  if(flags&1||data.readUInt16LE(pos+34)||![0,8].includes(method)||!nl||nl>512||pos+46+nl+extra+comment>eocd||expanded>8*1024*1024||total+expanded>16*1024*1024||local+30>offset)return bad();
  boundedExtra(pos+46+nl,extra);
  const name=data.subarray(pos+46,pos+46+nl).toString('utf8');if(names.has(name)||name.startsWith('/')||name.includes('\\')||name.includes('\ufffd')||name.split('/').includes('..')||name.includes('\0'))return bad();names.add(name);
  if(data.readUInt32LE(local)!==0x04034b50||data.readUInt16LE(local+6)!==flags||data.readUInt16LE(local+8)!==method)return bad();
  const localName=data.readUInt16LE(local+26),start=local+30+localName+data.readUInt16LE(local+28),end=start+compressed;
  if(localName!==nl||start>offset||end>offset||!data.subarray(local+30,local+30+nl).equals(data.subarray(pos+46,pos+46+nl))||ranges.some(([a,b])=>local<b&&end>a))return bad();ranges.push([local,end]);
  boundedExtra(local+30+localName,data.readUInt16LE(local+28));
  const body=data.subarray(start,end),out=method===0?body:inflateRawSync(body,{maxOutputLength:8*1024*1024});if(out.length!==expanded)return bad();total+=out.length;
  pos+=46+nl+extra+comment;
 }
 if(pos!==eocd||!names.has('word/document.xml')||!names.has('[Content_Types].xml'))return bad();
}
