// Render the site's original HTML share layouts. Run with Playwright on macOS.
const { chromium } = require("playwright");
const path = require("node:path");
const fs = require("node:fs");
const layouts = [
  ["languages", "AKT語学", "ことばも、知識も。", "韓国語・英語・名著・自作クイズ", "#00786a", "#d7f7eb", "owl"],
  ["quiz", "AKTクイズ", "ノートの写真から", "自分だけの問題集を作ろう", "#006d66", "#ddf4ef", "owl"],
  ["meicho", "名著クイズ", "1,000冊の要点を", "4択で学ぶ。累計50問まで無料", "#934b1b", "#fff0ce", "books"],
  ["mix", "ミックス復習", "4分野から選んで", "ひとつのクイズで分散学習", "#4d44a2", "#ebe7ff", "books"],
  ["premium", "プレミアム", "選べる料金プラン", "個別プランと、4分野をまとめたMAX", "#164f88", "#def0ff", "owl"],
];
(async()=>{
 const browser=await chromium.launch();
 try{
  const p=await browser.newPage({viewport:{width:1200,height:630}});
  for(const [slug,title,lead,description,ink,paper,image] of layouts){
   const svg=fs.readFileSync(path.join(__dirname,"../quiz/"+image+".svg"),"utf8");
   await p.setContent(`<!doctype html><html lang="ja"><meta charset="utf-8"><style>
   body{margin:0;font-family:"Hiragino Sans",sans-serif;font-weight:700;color:#112d39;background:${paper};overflow:hidden}
   main{padding:58px 0 0 76px;position:relative}
   header,footer{display:flex;align-items:center;gap:18px;font-size:31px}
   header b{font-size:30px;display:grid;place-items:center;background:#112d39;color:white;border-radius:15px;width:57px;height:57px}
   section{margin-top:72px;font-size:43px;color:${ink};letter-spacing:1px}
   h1{font-size:97px;margin:12px 0 18px;line-height:1.28;letter-spacing:-2px}
   p{margin:0;font-size:32px}footer{color:${ink};margin-top:88px;font:700 27px Arial;letter-spacing:1px}
   footer:before{content:"";display:block;height:4px;width:58px;background:currentColor}
   aside{position:absolute;top:90px;right:49px;width:444px;height:444px;border-radius:50%;display:grid;place-items:center;background:#ffffffda}
   svg{width:${image==="owl"?485:380}px;position:absolute}
   </style><aside>${svg}</aside><main><header><b>語</b>AKT語学</header><section>${lead}</section><h1>${title}</h1><p>${description}</p><footer>aktlanguages.com</footer></main></html>`);
   await p.evaluate(()=>document.fonts.ready);
   await p.screenshot({path:path.join(__dirname,slug+".png")});
  }
 }finally{await browser.close()}
})();
