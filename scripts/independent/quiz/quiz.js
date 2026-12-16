const LIMIT=50;
const samples=[
 ['心理学概論','記憶と学習','Brain','purple',[
 ['経験や出来事を時間・場所とともに記憶するのは、何記憶？','エピソード記憶','昨日の夕食をどこで食べたか、といった体験の記憶です。'],
 ['言葉の意味や一般的な知識に関する記憶は？','意味記憶','例えば「日本の首都は東京」という知識です。'],
 ['自転車の乗り方のように、技能や動作の習得に関わる記憶は？','手続き記憶','やり方を言葉にしなくても、体が動きを覚えています。'],
 ['情報を一時的に保ちながら処理する仕組みは？','ワーキングメモリ','暗算で繰り上がりの数字を覚えながら計算するときに働きます。'],
 ['学習する時間を何回かに分け、間隔を空けて練習する方法は？','分散学習','一度にまとめて練習する集中学習と区別します。'],
 ['記憶した情報を取り出すことを何という？','検索','記憶の過程は符号化・保持・検索に分けられます。']]],
 ['ミクロ経済学','需要と供給','ChartNoAxesCombined','blue',[
 ['需要量と供給量が等しくなる価格は？','均衡価格','需要曲線と供給曲線の交点に対応する価格です。'],
 ['ある価格で需要量が供給量を上回る状態は？','超過需要','買いたい量が売りたい量を超えています。'],
 ['ある価格で供給量が需要量を上回る状態は？','超過供給','売りたい量が買いたい量を超えています。'],
 ['消費者が支払ってもよい額と実際に支払った額の差は？','消費者余剰','千円まで出せる品を八百円で買うと、差の二百円です。'],
 ['財をもう一単位生産するために増える費用は？','限界費用','生産量を一単位増やしたときの総費用の増加分です。'],
 ['選択によって諦めたもののうち、最も価値の高い選択肢の価値は？','機会費用','ほかの選択をしていれば得られた価値を考えます。']]],
 ['生物学入門','細胞の構造と働き','Dna','orange',[
 ['植物細胞で光合成を行う細胞小器官は？','葉緑体','内部のチラコイド膜に光合成色素があります。'],
 ['細胞呼吸で酸素を利用し、多くのATPを合成する細胞小器官は？','ミトコンドリア','内膜で酸化的リン酸化が行われます。'],
 ['mRNAの情報をもとにタンパク質を合成する粒子は？','リボソーム','アミノ酸を順番につないでいきます。'],
 ['真核細胞で、遺伝情報の大部分を収める構造は？','核','核膜で細胞質と隔てられています。'],
 ['細胞の内外を隔て、物質の出入りを調節する膜は？','細胞膜','リン脂質二重層を基本とする膜です。'],
 ['小胞体から届くタンパク質を修飾し、仕分けする細胞小器官は？','ゴルジ体','仕分けた物質を小胞で送り出します。']]]
].map(([name,sub,icon,color,qs],i)=>({id:'s'+i,name,sub,icon,color,sample:true,qs:qs.map(([q,a,note])=>({q,a,note}))}));
const normalize=s=>s.normalize('NFKC').trim().toLowerCase().replace(/\s+/g,'');
function shuffle(arr){
 const out=[...arr];
 for(let i=out.length-1;i>0;i--){
  const j=Math.floor(Math.random()*(i+1)); [out[i],out[j]]=[out[j],out[i]];
 }
 return out;
}
function makeQuestions(text){
 const result=[],seen=new Set();
 function add(q,a,note,answerAt){
  a=a.trim();q=q.trim();
  if(!a||q.replaceAll('（　　）','').trim().length<2)return;
  if(q.includes(a)&&a.length>1)q=q.replaceAll(a,'（　　）');
  const key=JSON.stringify([q,a]);
  if(seen.has(key))return;
  seen.add(key);
  const x={q,a,note,autoNote:true};
  if(answerAt>=0)x.noteParts=[note.slice(0,answerAt),note.slice(answerAt+a.length)];
  result.push(x);
 }
 for(let line of text.split(/[\n。]+/)){
  line=line.trim().replace(/^[\s●・◯■◆✓★*#-]+/,'').replace(/^[0-9０-９]+[.．、)）]\s*/,'').trim();
  line=line.replace(/^第[0-9０-９一二三四五六七八九十]+回[ 　]+/,'');
  if(line.length<3||/^[^：:]{0,18}(?:授業|講義)?ノート$/.test(line))continue;
  // Colons on photographed notes are often recognized as a middle dot.
  if(!/[:：]/.test(line))line=line.replace(/^([^・、。]{2,16})・([^・]{5,})$/,'$1：$2');
  let a,q;
  const marks=/【([^】]+)】|\[([^\]]+)\]/g;
  const marked=[...line.matchAll(marks)];
  if(marked.length){
   const terms=marked.map(m=>(m[1]||m[2]).trim());
   const full=line.replace(marks,(_,jp,en)=>(jp||en).trim());
   for(const answer of new Set(terms)){
    const blank=line.replace(marks,(_,jp,en)=>(jp||en).trim()===answer?'（　　）':(jp||en).trim());
    const index=blank.indexOf('（　　）');
    add(blank,answer,full,index===blank.lastIndexOf('（　　）')?index:-1);
   }
   continue;
  }
  const pair=line.match(/^(.{1,60}?)(?:\s*[:：⇒→＝=\t]\s*|\s+[-–—]\s+)(.+)$/);
  const end=line.match(/^(.{5,}?)(?:を|が)([^、。はを]{2,25})と(?:いう|呼ぶ|いいます)$/);
  const joined=line.match(/^([一-龠々ぁ-んァ-ヴ]{1,10}?(?:記憶|学習|効果|理論|現象|原則|原理|法則|作用|細胞|価格|費用))([一-龠々ァ-ヴ].{5,})$/);
  const def=line.match(/^([^、。]{1,24}?)(とは|は|では|には|が)(.{4,})$/);
  if(pair){
    if(/[?？]$/.test(pair[1])){q=pair[1];a=pair[2];}
    else {a=pair[1];q='次の説明に当てはまる用語は？\n'+pair[2];}
  }else if(end){a=end[2];q=end[1]+'を何と呼ぶ？';}
  else if(joined){a=joined[1];q="次の説明に当てはまる用語は？\n"+joined[2];}
  else if(def){a=def[1];q='（　　）'+def[2]+def[3];}
  else{
   const terms=line.match(/「[^」]+」|[ァ-ヴー]{3,}|[一-龠々]{2,}|[A-Za-z]{3,}|[0-9０-９]+年?/g)||[];
   a=terms.sort((x,y)=>y.length-x.length)[0]?.replace(/[「」]/g,'');
   if(!a)continue;
   q=line.replaceAll(a,'（　　）');
  }
  const atEnd=pair?/[?？]$/.test(pair[1]):!!end;
  const at=atEnd?line.lastIndexOf(a.trim()):line.indexOf(a.trim());
  add(q,a,line,at);
 }
 return result;
}
async function readPhoto(photo,status){
 const base=location.origin+"/quiz/ocr/";
 const workerPath=base+"worker.min.js";
 let worker, timer, stopped=false;
 const job=async()=>{
    worker=await Tesseract.createWorker("kor+jpn+eng",1,{workerPath,langPath:base,corePath:base+'tesseract-core-lstm.wasm.js',workerBlobURL:false,cachePath:'akt-ocr-v1',
     errorHandler:()=>{}, logger:m=>{if(m.status==='recognizing text')status('文字を読み取り中… '+Math.round(m.progress*100)+'%');}});

    if(stopped){worker.terminate();return;}
    await worker.setParameters({tessedit_pageseg_mode:'6'});
    let {data:out}=await worker.recognize(photo);
    // Notes generally form a single block. Retry uncertain, more complex layouts
    // with automatic page segmentation, keeping the more confident result.
    const retry=out.confidence<65||!out.text.trim();
    if(retry&&!stopped){
      status('文字を読み取り中… 写真内の文字の位置を再確認しています。');
      await worker.setParameters({tessedit_pageseg_mode:'3'});
      let second=await worker.recognize(photo).catch(()=>null);
      if(!second?.data.text.trim()&&!stopped){
        // Try a smaller overview if page segmentation returned no blocks at all.
        const img=new Image();img.src=photo;await img.decode();
        const scale=1024/Math.max(img.width,img.height);
        if(scale<1&&!stopped){
          const c=document.createElement('canvas');c.width=img.width*scale;c.height=img.height*scale;
          c.getContext('2d').drawImage(img,0,0,c.width,c.height);
          second=await worker.recognize(c).catch(()=>null);
        }
      }
      if(second?.data.text.trim()&&(!out.text.trim()||second.data.confidence>out.confidence))out=second.data;
    }
    const text=out.text.replace(/([^a-zA-Z0-9가-힣\s]) +(?=[^a-zA-Z0-9가-힣\s])/g,'$1')
      .replace(/ *[:：](?: *[:：])+ */g,'：').trim();
    return {text,retry};
 };
 try{return await Promise.race([job(),new Promise((_,reject)=>{timer=setTimeout(reject,60000);})]);}
 finally{stopped=true;clearTimeout(timer);worker?.terminate();}
}
