// Generate the opaque, square installation assets with Playwright Chromium.
const fs=require("node:fs"),path=require("node:path");
(async()=>{
const b=await require('playwright').chromium.launch();
try{
 const p=await b.newPage();
 const colors={home:['#11ac97','#00554e'],english:['#4386fb','#193394'],korean:['#fc7390','#b01c4b'],quiz:['#986bee','#4c2193'],meicho:['#fe964a','#af300e'],mix:['#04b8de','#164584']};
 for(const [id,palette] of Object.entries(colors)){
  const folder=path.join(__dirname,id);fs.mkdirSync(folder,{recursive:true});
  for(const n of [180,192,512]){
   const png=await p.evaluate(({id,n,palette})=>{
    const canvas=document.createElement('canvas');canvas.width=canvas.height=n;
    const c=canvas.getContext('2d');c.scale(n/512,n/512);
    const grad=c.createLinearGradient(80,0,380,512);
    grad.addColorStop(0,palette[0]);grad.addColorStop(1,palette[1]);c.fillStyle=grad;c.fillRect(0,0,512,512);
    function shape(d,fill){c.fillStyle=fill;c.fill(new Path2D(d))}
    function line(d,w,stroke){c.strokeStyle=stroke;c.lineWidth=w;c.lineJoin=c.lineCap="round";c.stroke(new Path2D(d))}
    const white='#fffef7',gold='#ffcf55';
    c.shadowColor='#10233638';c.shadowBlur=12*n/512;c.shadowOffsetY=9*n/512;
    if(id==='meicho'){
      shape('M83 153 Q163 120 245 167 L245 383 Q156 339 83 366 Z M267 167 Q346 120 429 153 L429 366 Q348 339 267 383Z',white);
      c.shadowColor='transparent';shape('M329 145L379 142V273L354 248L329 273Z',gold);
      line('M122 207Q166 201 205 220 M122 258Q166 252 205 271',18,palette[0]);
    }else{
      shape('M172 114 H340 Q435 114 435 209 V272 Q435 365 340 365 H246 L164 421 Q153 426 156 407 L165 365 Q77 358 77 272 V209 Q77 114 172 114Z',white);
      c.shadowColor='transparent';
      if(id==='mix'){
        line('M146 183 C255 183 242 298 342 298 L313 270 M342 298L313 326',29,palette[0]);
        line('M146 298C230 298 255 183 342 183L313 155 M342 183L313 211',50,white);
        line('M146 298C230 298 255 183 342 183L313 155 M342 183L313 211',29,palette[1]);
      }else{
        const [label,size]=({home:['AKT',127],korean:['한',186],english:['Aa',163],quiz:['?',218]})[id];
        c.font='900 '+size+'px "Arial Black", "Hiragino Sans",sans-serif';
        const m=c.measureText(label);c.fillStyle=palette[1];c.fillText(label,256-m.width/2,241+(m.actualBoundingBoxAscent-m.actualBoundingBoxDescent)/2);
      }
    }
    shape('M395 54 Q402 110 458 117 Q402 125 395 180 Q386 125 332 117 Q386 108 395 54',gold);
    return canvas.toDataURL().split(',')[1];
   },{id,n,palette});
   fs.writeFileSync(path.join(folder,n+'.png'),Buffer.from(png,'base64'));
  }
 }
}finally{await b.close()}
})();
