// Each line is one recipe. Quantities cover the main ingredients for one person.
// Seasonings are listed in the preparation note, not deducted from inventory.
const KaradaRotation = (() => {
  const groups = {
    breakfast:`
納豆ねぎ卵焼き定食|納豆 卵 長ねぎ ごはん|刻んだねぎと納豆を卵に混ぜ、両面を焼く。
トマトと卵の雑炊|トマト 卵 ごはん|刻んだトマトとごはんを水で煮て卵でとじる。
バナナオートミール|バナナ オートミール 豆乳|豆乳でオーツを煮て輪切りのバナナをのせる。
きのこのチーズトースト|きのこ チーズ 食パン|炒めたきのことチーズをパンにのせて焼く。
豆腐とわかめの味噌汁定食|木綿豆腐 わかめ ごはん|豆腐と戻したわかめを煮て味噌を溶く。
小松菜と卵の炒飯|小松菜 卵 ごはん|刻んだ小松菜と卵を炒め、ごはんを加えて醤油で調える。
枝豆の焼きおにぎり|枝豆 ごはん 焼きのり|ゆでたむき枝豆を混ぜて握り、醤油を塗って焼いてのりを巻く。
りんごとくるみのヨーグルトボウル|りんご 無塩ナッツ ヨーグルト オートミール|ヨーグルトでオーツをふやかし、刻んだりんごとナッツをのせる。
ほうれん草のオムレツサンド|ほうれん草 卵 食パン|ゆでたほうれん草を卵に混ぜ、中まで焼いてパンに挟む。
かぼちゃと豆乳のポタージュ|かぼちゃ 豆乳 食パン|蒸したかぼちゃをつぶして豆乳でのばし、パンを添える。
焼きのりと豆腐そぼろの丼|木綿豆腐 ごはん 焼きのり|水切りした豆腐を崩して塩炒めし、ごはんとのりにのせる。
きな粉バナナトースト|きな粉 バナナ 食パン|つぶしたバナナにきな粉を混ぜ、パンに塗って焼く。
キャベツの卵お好み焼き|キャベツ 卵 小麦粉|千切りキャベツを卵、小麦粉、水でまとめ中まで焼く。
きのこと納豆の温うどん|きのこ 納豆 うどん|きのこと麺を醤油味の昆布だしで煮て納豆を添える。
じゃがいものチーズガレット|じゃがいも チーズ|細切りのじゃがいもとチーズを重ねて両面を焼く。
オクラ納豆ののり巻き|オクラ 納豆 焼きのり ごはん|ゆでたオクラを刻み、納豆と一緒にのりとごはんで巻く。
にんじんと卵のしりしり丼|にんじん 卵 ごはん|細切りのにんじんを炒め、卵を絡めて火を通す。
豆乳フレンチトースト|豆乳 卵 食パン|卵と豆乳を混ぜてパンを浸し、両面を中まで焼く。
ブロッコリーのミルクリゾット|ブロッコリー 牛乳 ごはん|細かく切ったブロッコリーをゆで、牛乳とごはんで煮る。
さつまいもの混ぜごはんとゆで卵|さつまいも ごはん 卵|蒸した角切りの芋を混ぜ、ゆで卵を添える。`,
    chicken:`
鶏むね肉のねぎ塩焼き|長ねぎ|そぎ切りにして塩で焼き、刻みねぎを絡める。
鶏ときのこの炊き込み風ごはん|きのこ|細切れにしてきのこと甘辛く煮て、ごはんに混ぜる。
鶏むね肉のトマト煮|トマト 玉ねぎ|肉に焼き色をつけ、刻んだトマトと玉ねぎを加えて煮込む。
鶏とブロッコリーの味噌炒め|ブロッコリー|ゆでたブロッコリーと炒め、味噌とみりんで調える。
鶏むね肉の親子丼|卵 玉ねぎ|玉ねぎと肉をだしで煮て、中まで火を通してから卵でとじる。
蒸し鶏のきゅうりごまだれ|きゅうり|蒸した肉をほぐし、細切りきゅうりとごまだれで和える。
鶏とキャベツの重ね蒸し|キャベツ|薄切りの肉とキャベツを交互に重ね、酒を加えて蒸す。
鶏とピーマンの細切り炒め|ピーマン|肉とピーマンを細切りにして炒め、醤油で仕上げる。
鶏むね肉のチーズ焼き|チーズ トマト|焼いた鶏にトマトとチーズをのせ、ふたをして蒸し焼きにする。
鶏と大根の生姜煮|大根|薄切りの大根と肉を生姜醤油でやわらかく煮る。
鶏と小松菜の卵炒め|小松菜 卵|鶏を焼き、小松菜と溶き卵を加えて炒める。
鶏むね肉のカレーソテー|玉ねぎ|カレー粉をまぶした鶏を玉ねぎと焼く。
鶏とにんじんの甘酢あん|にんじん|鶏とにんじんを炒め、甘酢と水溶き片栗粉でまとめる。
鶏とじゃがいもの照り煮|じゃがいも|角切りの芋と鶏を醤油とみりんで煮詰める。
鶏むね肉のヨーグルト焼き|ヨーグルト|塩とヨーグルトをもみ込み、焦げないように蒸し焼きにする。
鶏となすの生姜炒め|なす|一口大の鶏となすを炒め、生姜と醤油を絡める。
鶏とオクラの梅和え|オクラ|蒸した鶏とゆでたオクラを梅ペーストで和える。
かぼちゃと鶏の豆乳シチュー|かぼちゃ 豆乳|鶏とかぼちゃを水で煮て、豆乳を加え弱火で温める。
鶏と白菜の塩雑炊|白菜|細かく切った鶏と白菜を煮て、ごはんを入れて塩で調える。
鶏むね肉の枝豆つくね|枝豆 卵|刻んだ鶏とむき枝豆を卵でまとめ、平たくして両面を焼く。`,
    fish:`
鮭ときのこの包み焼き|鮭 きのこ|ホイルで包み、酒を振って蒸し焼きにする。
鮭の味噌バター焼き|鮭 キャベツ|キャベツに鮭をのせ、味噌とバターを加えて蒸す。
鮭とほうれん草のクリーム煮|鮭 ほうれん草 牛乳|鮭を焼き、ゆでたほうれん草と牛乳で煮る。
鮭と枝豆の混ぜごはん|鮭 枝豆|焼いた鮭をほぐし、ゆでたむき枝豆とごはんに混ぜる。
鮭の南蛮漬け|鮭 玉ねぎ にんじん|焼いた鮭と薄切り野菜を甘酢に浸す。
さばの生姜味噌煮|さば 長ねぎ|生姜、味噌、酒でねぎとさばを煮る。
さばとトマトのカレー煮|さば トマト|さばを焼き、刻んだトマトとカレー粉で煮る。
さばと大根の照り煮|さば 大根|下ゆでした大根とさばを醤油とみりんで煮る。
焼きさばの海苔茶漬け|さば 焼きのり|焼きさばをほぐしてごはんにのせ、熱いお茶とのりを加える。
たらの野菜あんかけ|たら 白菜 にんじん|蒸したたらに野菜を煮てとろみをつけたあんをかける。
たらのみぞれ煮|たら 大根|たらを醤油だしで煮て、大根おろしを加える。
たらと豆腐の小鍋|たら 木綿豆腐 白菜|昆布だしで具材を煮てポン酢を添える。
たらのチーズ焼き|たら チーズ ブロッコリー|たらとゆでたブロッコリーにチーズをのせて焼く。
ツナと小松菜の炒飯|ツナ缶 小松菜 卵|小松菜とツナを炒め、ごはんと卵を加えて火を通す。
ツナとにんじんの炊き込み風丼|ツナ缶 にんじん|細切りにんじんとツナを甘辛く煮てごはんにのせる。
ツナとオクラの納豆丼|ツナ缶 オクラ 納豆|ゆでたオクラ、ツナ、納豆を混ぜごはんにのせる。
えびとブロッコリーの塩炒め|むきえび ブロッコリー|えびを炒め、ゆでたブロッコリーと塩で仕上げる。
えびと卵のトマト炒め|むきえび 卵 トマト|えびとトマトを炒め、卵を加えて火を通す。
ぶりのねぎ照り焼き|ぶり 長ねぎ|ぶりとねぎを焼いて醤油とみりんを煮絡める。
ぶり大根|ぶり 大根|湯通ししたぶりと下ゆでした大根を生姜醤油で煮る。`,
    plant:`
豆腐ステーキのきのこあん|木綿豆腐 きのこ|水切りして焼いた豆腐にきのこの醤油あんをかける。
豆腐とトマトの卵とじ|木綿豆腐 トマト 卵|角切りの豆腐とトマトを煮て卵でとじる。
豆腐と小松菜のごま炒め|木綿豆腐 小松菜|崩した豆腐と小松菜を炒め、すりごまと醤油を絡める。
豆腐と白菜の豆乳鍋|木綿豆腐 白菜 豆乳|白菜と豆腐を昆布だしで煮て豆乳を加える。
枝豆入り豆腐ハンバーグ|木綿豆腐 枝豆 卵|水切りした豆腐とむき枝豆を卵でまとめて両面を焼く。
なすと豆腐の味噌田楽|木綿豆腐 なす|水切りした豆腐となすを焼き、甘味噌を塗る。
ピーマンの豆腐詰め|木綿豆腐 ピーマン チーズ|崩した豆腐をピーマンに詰め、チーズをのせて焼く。
オクラと豆腐の冷やし丼|木綿豆腐 オクラ 焼きのり|ゆでたオクラと豆腐をごはんにのせ、のりを散らす。
豆腐とわかめの中華風スープ|木綿豆腐 わかめ 卵|昆布だしで豆腐とわかめを煮て卵を流し、ごま油で仕上げる。
厚揚げと大根の煮物|厚揚げ 大根|大根と油抜きした厚揚げを昆布だしと醤油で煮る。
厚揚げとキャベツの甘味噌炒め|厚揚げ キャベツ|薄切りの厚揚げとキャベツを炒め、甘味噌を絡める。
厚揚げのねぎ塩焼き|厚揚げ 長ねぎ|厚揚げをこんがり焼き、刻んだねぎと塩だれをかける。
厚揚げとブロッコリーのカレー炒め|厚揚げ ブロッコリー|ゆでたブロッコリーと厚揚げをカレー粉で炒める。
大豆のキーマカレー|蒸し大豆 トマト 玉ねぎ|大豆と野菜を刻み、カレー粉と一緒に煮詰める。
かぼちゃと大豆の甘辛煮|蒸し大豆 かぼちゃ|食べやすく切ったかぼちゃと大豆をみりんと醤油で煮る。
大豆とじゃがいものチーズ焼き|蒸し大豆 じゃがいも チーズ|蒸してつぶした芋と大豆にチーズをのせて焼く。
きのこと納豆の和風炒飯|納豆 きのこ 卵|きのこを炒め、ごはん、納豆、卵を加えて火を通す。
なすの納豆味噌炒め|納豆 なす 長ねぎ|なすとねぎを炒め、納豆と味噌を加える。
枝豆と卵のあんかけ丼|枝豆 卵 玉ねぎ|むき枝豆と玉ねぎを昆布だしで煮て卵を加え、とろみをつける。
ほうれん草と厚揚げの卵とじ|ほうれん草 厚揚げ 卵|ゆでたほうれん草と厚揚げを醤油で煮て卵でとじる。`,
    snack:`
焼きバナナ|バナナ|縦半分に切り、弱火で両面を焼く。
きな粉ヨーグルト|きな粉 ヨーグルト|食べる直前にきな粉を混ぜる。
豆乳バナナシェイク|豆乳 バナナ|冷やした豆乳とバナナをミキサーにかける。
りんごのコンポート|りんご|薄く切り、少量の水でやわらかく煮る。
塩ゆで枝豆|枝豆|むき枝豆をゆで、少量の塩を振る。
ナッツ入り焼き芋|さつまいも 無塩ナッツ|焼いた芋を割って刻んだナッツを散らす。
かぼちゃ茶巾|かぼちゃ|蒸したかぼちゃをつぶし、ラップで丸める。
豆腐のきな粉がけ|木綿豆腐 きな粉|水を切ってひと口大に切り、きな粉を振る。
卵とブロッコリーのカップサラダ|卵 ブロッコリー|ゆで卵とゆでたブロッコリーを刻み、塩で調える。
りんごのヨーグルト和え|りんご ヨーグルト|角切りのりんごとヨーグルトを和える。
牛乳オートミール粥|牛乳 オートミール|オーツを牛乳でやわらかく煮る。
バナナのオーツクッキー|バナナ オートミール|つぶしたバナナと混ぜ、薄く広げてオーブンで焼く。
チーズのり巻き|チーズ 焼きのり|チーズをのりで巻き、食べやすく切る。
大豆のカリカリ炒り|蒸し大豆|水気を拭き、フライパンで香ばしく乾煎りする。
きゅうりのヨーグルトディップ|きゅうり ヨーグルト|塩で調えた水切りヨーグルトにきゅうりをつける。
枝豆の豆乳ポタージュ|枝豆 豆乳|ゆでたむき枝豆と豆乳をミキサーにかけて温める。
ナッツのヨーグルトバーク|無塩ナッツ ヨーグルト|薄く広げたヨーグルトに砕いたナッツを散らして冷凍する。
さつまいものミルク煮|さつまいも 牛乳|角切りの芋を牛乳でやわらかく煮る。
にんじんのチーズせんべい|にんじん チーズ|細切りのにんじんとチーズを薄く広げて両面を焼く。
きな粉のホット豆乳|豆乳 きな粉|きな粉を少量の豆乳で溶いてから残りを加えて温める。`
  };
  const foods={};
  for(const spec of `卵1個 長ねぎ30g ごはん150g トマト1個 バナナ1本 オートミール30g 豆乳150ml きのこ50g チーズ20g 食パン1枚
    木綿豆腐1パック わかめ5g 小松菜60g 枝豆50g 焼きのり1枚 りんご0.5個 無塩ナッツ15g ヨーグルト100g ほうれん草60g
    かぼちゃ100g きな粉10g キャベツ100g 小麦粉50g 納豆1パック うどん1パック じゃがいも1個 オクラ3本 にんじん0.5本
    ブロッコリー100g 牛乳150ml さつまいも100g 鶏むね肉200g 玉ねぎ0.5個 きゅうり1本 ピーマン2個 大根100g なす1本 白菜100g
    鮭1切れ さば1切れ たら1切れ ツナ缶1個 むきえび100g ぶり1切れ 厚揚げ1パック 蒸し大豆80g`.split(/\s+/)){
    const [,name,qty,unit]=spec.match(/^([^0-9]+)([0-9.]+)(.+)$/);
    const id=({卵:'egg',ごはん:'rice',鶏むね肉:'chicken',木綿豆腐:'tofu',納豆:'natto',ブロッコリー:'broccoli',バナナ:'banana',ヨーグルト:'yogurt',鮭:'salmon',ほうれん草:'spinach',トマト:'tomato',きのこ:'mushroom',無塩ナッツ:'nuts',わかめ:'seaweed'})[name] || name;
    foods[name]={id,name,qty:Number(qty),unit};
  }
  // Japanese food composition table codes. For piece/pack units we use approximate edible grams.
  const portions={
    卵:['12004',50],長ねぎ:['06226'],ごはん:['01088'],トマト:['06182',150],バナナ:['07107',100],
    オートミール:['01004'],豆乳:['04052'],きのこ:['08016'],チーズ:['13040'],食パン:['01026',60],
    木綿豆腐:['04032',150],わかめ:['09040'],小松菜:['06086'],枝豆:['06016'],焼きのり:['09004',3],
    りんご:['07148',250],無塩ナッツ:['05001'],ヨーグルト:['13025'],ほうれん草:['06267'],かぼちゃ:['06049'],
    きな粉:['04029'],キャベツ:['06061'],小麦粉:['01016'],納豆:['04046',45],うどん:['01039',200],
    じゃがいも:['02017',120],オクラ:['06032',10],にんじん:['06214',150],ブロッコリー:['06264'],牛乳:['13003'],
    さつまいも:['02006'],鶏むね肉:['11220'],玉ねぎ:['06153',180],きゅうり:['06065',100],ピーマン:['06245',30],
    大根:['06134'],なす:['06191',80],白菜:['06233'],鮭:['10134',80],さば:['10154',80],たら:['10205',80],
    ツナ缶:['10260',70],むきえび:['10415'],ぶり:['10241',80],厚揚げ:['04039',150],蒸し大豆:['04081']
  };
  for(const r of Object.values(foods)){
    const [code,grams=1]=portions[r.name];
    r.grams=r.qty*grams;
    const [kcal,protein]=window.KondateComposition[code][1];
    r.kcal=kcal*r.grams/100;
    r.protein=protein*r.grams/100;
  }
  const catalog=Object.entries(groups).flatMap(([group,rows])=>rows.trim().split('\n').map(row=>{
    const [dish,items,method]=row.split('|');
    const names=items.split(' ');
    if(group==='chicken')names.unshift('鶏むね肉');
    if(['chicken','plant','fish'].includes(group))names.push('ごはん');
    const ingredients=names.map(n=>foods[n]);
    const total=key=>ingredients.reduce((sum,r)=>sum+r[key],0);
    return {group,dish,method,ingredients,kcal:Math.round(total('kcal')),protein:Math.round(total('protein')*10)/10};
  }));
  const slots=[['breakfast','☀','朝食',26],['lunch','昼','昼食',34],['dinner','夜','夕食',31],['snack','＋','間食',9]];
  const day=date=>Math.floor(Date.parse(date)/86400000);
  function meals(date,diet,alternative=0,stock=()=>0,offset=0,target={},logged=[]){
    const remaining=key=>target[key]==null||logged.some(m=>m[key]==null)?null:
      Math.max(0,target[key]-logged.reduce((sum,m)=>sum+m[key],0));
    const weight=slots.reduce((sum,[id,,,share])=>sum+(logged.some(m=>m.slot===id)?0:share),0)||100;
    const kcal=remaining('kcal'),protein=remaining('protein');
    const n=day(date)+offset;
    const stocked=names=>names.some(name=>stock(foods[name])>=foods[name].qty);
    const lunch=diet==='vegetarian'?'plant':diet==='fish'?'fish':stocked(['鶏むね肉'])?'chicken':
      stocked(['鮭','さば','たら','ツナ缶','むきえび','ぶり'])?'fish':stocked(['木綿豆腐','蒸し大豆','厚揚げ'])?'plant':'chicken';
    const dinner=diet==='vegetarian'||n%3===2?'plant':'fish';
    return ['breakfast',lunch,dinner,'snack'].map((group,index)=>{
      const [id,icon,name,share]=slots[index];
      const pool=catalog.filter(d=>d.group===group);
      // Different days use disjoint sets of four, even with identical stock.
      const start=n+(index===2?2:0);
      const candidates=[0,1,2,3].map(i=>pool[(start+i*5)%pool.length]);
      // Cap each ingredient at one serving so excess stock cannot dominate.
      const score=d=>{
        const onHand=d.ingredients.reduce((s,r)=>s+Math.min(1,stock(r)/r.qty),0);
        const distance=kcal===null?0:Math.abs(d.kcal-kcal*share/weight)/150;
        const deficit=protein===null?0:Math.max(0,protein*share/weight-d.protein)/20;
        return onHand-distance-deficit;
      };
      candidates.sort((a,b)=>score(b)-score(a));
      return {id,icon,name,share,...candidates[alternative%4]};
    });
  }
  function shopping(days){
    const totals=new Map();
    for(const r of days.flat().flatMap(m=>m.ingredients)){
      const prev=totals.get(r.id);
      if(prev)prev.qty+=r.qty;
      else totals.set(r.id,{...r});
    }
    return [...totals.values()];
  }

  // Each movement family has four bodyweight, three dumbbell and three machine/cable exercises.
  // A trailing s means seconds and L indicates each side.
  const families={
    squat:['脚・もも前','椅子スクワット 自重スクワット ワイドスクワット リバースランジ:L6','ゴブレットスクワット ダンベルスプリットスクワット:L6 ダンベルサイドランジ:L6','レッグプレス ハックスクワット スミスマシンスクワット'],
    hinge:['もも裏・お尻','ヒップヒンジ ヒップリフト かかと押しブリッジ 片脚ヒップリフト:L6','ダンベルデッドリフト ダンベルルーマニアンデッドリフト 片脚ダンベルデッドリフト:L6','シーテッドレッグカール ライイングレッグカール ケーブルプルスルー'],
    hip:['お尻・股関節','クラムシェル:L8 横向き脚上げ:L8 四つ這いキックバック:L8 ファイヤーハイドラント:L8','ダンベルヒップリフト ダンベルワイドスクワット ダンベルリバースランジ:L6','ヒップアブダクション ヒップスラストマシン ケーブルキックバック:L8'],
    calf:['下腿・足首','カーフレイズ つま先上げ 座位カーフレイズ 片脚カーフレイズ:L8','ダンベルカーフレイズ ダンベル座位カーフレイズ ダンベル片脚カーフレイズ:L8','カーフプレス シーテッドカーフマシン スタンディングカーフマシン'],
    push:['胸・腕','壁腕立て伏せ 膝つき腕立て伏せ:6 合掌プレス:15s 腕立て伏せ:6','ダンベルフロアプレス ダンベルスクイーズプレス 片腕フロアプレス:L6','チェストプレス ペックフライ ケーブルクロスオーバー'],
    pull:['背中','うつ伏せのWレイズ うつ伏せのTレイズ リバーススノーエンジェル うつ伏せラットプル','ワンハンドロー:L8 ダンベルベントオーバーロー ダンベルプルオーバー','シーテッドロー ラットプルダウン アシスト懸垂:6'],
    shoulder:['肩・肩甲骨','壁スライド うつ伏せのYレイズ 肩甲骨プッシュアップ パイクプッシュアップ:6','ダンベルサイドレイズ ダンベルショルダープレス ダンベルリアレイズ','マシンショルダープレス リバースペックデック ケーブルフェイスプル'],
    arms:['腕','壁トライセプスプレス:6 自己抵抗カール:L8 壁ナロープッシュアップ 膝つきナロープッシュアップ:6','ダンベルカール ハンマーカール ダンベルキックバック:L8','アームカールマシン ケーブルプレスダウン ケーブルオーバーヘッドエクステンション'],
    core:['体幹','デッドバグ:L6 膝つきプランク:15s バードドッグ:L6 プランク:20s','ダンベルホールドデッドバグ:L6 ダンベルクランチ ダンベルプルスループランク:L5','アブドミナルクランチ ケーブルクランチ キャプテンズチェア膝上げ:6'],
    side:['体幹・脇腹','膝つきサイドプランク:L12s 四つ這い肩タッチ:L6 仰向けヒールタッチ:L8 サイドプランク:L15s','スーツケースホールド:L15s スーツケースマーチ:L8 ダンベルサイドベント:L8','ケーブルパロフプレス:L8 ロータリートルソー:L8 ケーブルウッドチョップ:L6']
  };
  const exercises=Object.entries(families).flatMap(([family,[target,...sets]])=>
    sets.flatMap((set,i)=>set.split(' ').map((item,j)=>{
      const [name,dose='8']=item.split(':');
      const count=(dose.startsWith('L')?'左右':'')+dose.replace('L','').replace('s','秒')+(dose.endsWith('s')?'':'回');
      return {family,name,count,target,equipment:['body','dumbbell','gym'][i],level:i===0?Number(j===3):j};
    })));
  function available(profile){
    const level={beginner:0,intermediate:1,advanced:2}[profile.experience]??0;
    return exercises.filter(e=>e.level<=level && (e.equipment==='body'||e.equipment===profile.equipment));
  }
  function workout(date,profile,offset=0,alternative=0){
    const n=day(date)+offset;
    const weekday=(n+3)%7; // Monday = 0
    const sessions=Number(profile.sessions);
    const split=sessions===2 ? {1:'full',4:'full'} :
      sessions===4 ? {0:'upper',1:'lower',3:'upper',4:'lower'} : {0:'full',2:'upper',4:'lower'};
    const type=offset===0 && profile.fatigue>=3 ? null : split[weekday];
    if(!type)return {type:'recovery',exercises:[],label:''};
    const dates=Object.keys(split).map(Number).filter(d=>split[d]===type);
    const visit=Math.floor((n+3)/7)*dates.length+dates.indexOf(weekday);
    const index=visit+alternative%3;
    const core=index%2?'side':'core';
    const pattern={full:['squat','push','hinge','pull',core],upper:['push','pull','shoulder','arms',core],lower:['squat','hinge','hip','calf',core]}[type];
    const pool=available(profile);
    const list=pattern.map((family,i)=>{
      const options=pool.filter(e=>e.family===family);
      const tools=options.filter(e=>e.equipment!=='body');
      const body=options.filter(e=>e.equipment==='body');
      const cycle=i===4?Math.floor(index/2):index;
      const useTool=tools.length && (cycle+i)%3!==0;
      const choices=useTool?tools:body;
      const round=tools.length ? Math.floor((cycle+i)/3)+(useTool?(cycle+i)%3-1:0) : cycle+i;
      const e=choices[round%choices.length];
      const sets=profile.experience==='advanced' && i<3?3:2;
      return [e.name,e.count+' × '+sets,e.target];
    });
    return {type,exercises:list,label:'ABC'[index%3]};
  }
  return {meals,shopping,workout,catalog,exercises,available};
})();
