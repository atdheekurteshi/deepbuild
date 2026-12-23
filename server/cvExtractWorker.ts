import {PDFParse} from 'pdf-parse';
import mammoth from 'mammoth';
import {MAX_CV_BYTES,cvText} from '../src/lib/cvIntake';
import {checkDocxExpansion} from './cvDocxBounds';
async function main(){
 const chunks:Buffer[]=[];let size=0;
 for await(const part of process.stdin){size+=part.length;if(size>MAX_CV_BYTES)throw Error();chunks.push(part);}
 const buffer=Buffer.concat(chunks);let text:string;
 if(process.argv[2]==='pdf'){
  if(buffer.subarray(0,5).toString('ascii')!=='%PDF-')throw Error();
  const parser=new PDFParse({data:buffer});try{text=(await parser.getText()).text;}finally{await parser.destroy();}
 }else if(process.argv[2]==='docx'){checkDocxExpansion(buffer);text=(await mammoth.extractRawText({buffer})).value;}
 else throw Error();
 process.stdout.write(JSON.stringify({text:cvText(text)}));
}
main().catch(()=>{process.exitCode=1;});
