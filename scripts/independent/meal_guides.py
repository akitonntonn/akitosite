GUIDES = {
    "chicken": ("鶏むね肉を3日分まとめ買いするには？人数別の買い足し早見表",
        "鶏むね肉が冷蔵庫に150g。1人分を1食150gとした例で、1人・2人・3人の買い足し量と、パックを選ぶときの端数を計算します。",
        """<p>鶏むね肉が150g残っているとき、2人で3日間、毎日1食ずつ使うなら、買う量の目安は<strong>750g</strong>です。ここでは1食につき1人150g使う献立を例にします。</p>
<h2>家に150gあるときの早見表</h2>
<table><thead><tr><th>人数</th><th>3食の合計</th><th>買い足す量</th></tr></thead><tbody>
<tr><th>1人</th><td>450g</td><td>300g</td></tr><tr><th>2人</th><td>900g</td><td>750g</td></tr><tr><th>3人</th><td>1,350g</td><td>1,200g</td></tr></tbody></table>
<h2>2日目は外食するなら？</h2><p>2人で食べるのは初日と3日目の2回。150g × 2人 × 2回で600gです。手元の150gを引くと買い足すのは450g。500g入りを買った場合は、残り50gをスープの具に回せます。</p>
<h2>実際の献立で試す</h2><p>「家にある食材」に「鶏むね肉150g」と入力し、「作り置き3日分」と人数を選びます。献立によって使う量は異なります。買い物リストには在庫を引いた量が表示されます。</p>
<p><a href="/plans/#stock">1人で450g使う例で残量を変えてみる</a>（保存なし）</p>"""),
    "eggs": ("卵が1個しかないとき、2人分の雑炊にあと何個必要？",
        "卵とほうれん草の雑炊を1人分から2人分に。家にある卵を引く方法と、翌日の分をまとめて買う計算例を紹介します。",
        """<p>卵を1人1個使う雑炊なら、家に1個あるときに買い足すのは<strong>あと1個</strong>。ごはんやほうれん草の分量も一緒に確認しましょう。</p>
<h2>卵とほうれん草の雑炊の材料</h2>
<table><thead><tr><th>材料</th><th>1人分</th><th>2人分</th></tr></thead><tbody>
<tr><th>卵</th><td>1個</td><td>2個</td></tr><tr><th>ごはん</th><td>100g</td><td>200g</td></tr><tr><th>ほうれん草</th><td>2株</td><td>4株</td></tr><tr><th>だし</th><td>250ml</td><td>500ml</td></tr><tr><th>しょうゆ</th><td>小さじ1</td><td>小さじ2</td></tr></tbody></table>
<p><a href="/recipes/">雑炊の作り方と、同じ食材で作れる昼・夜の献立を見る</a></p>
<h2>翌日も卵を使う場合</h2><p>翌日の豆腐の卵とじに2個使うなら、雑炊と合わせて4個。家の1個を引いて3個分買い足します。6個入りを買うと3個残るので、次の献立の材料にできます。</p>
<h2>入力は「卵1個」と数まで</h2><p>「卵」とだけ入力すると、足りているものとして買い物リストから外れます。「卵1個」なら1個だけを差し引きます。パックの個数が分からないときは、冷蔵庫で数を確かめてから入力してください。</p>""")
}

def shopping_article(slug, article):
    heading = {
        "chicken": "鶏むね肉を3日分<br>何g買えばいい？",
        "eggs": "卵が残り1個。<br>2人分の雑炊に<br>あと何個必要？",
    }[slug]
    return """<style>
    .shopping{max-width:680px;margin:auto}
    .shopping h1{color:#123c2a;line-height:1.35;margin:.6em 0}
    .shopping h2{color:#174635}
    .shopping table{border-collapse:separate;border-spacing:0;width:100%;text-align:left;background:white;border:1px solid #d7e5dc;border-radius:16px;overflow:hidden;font-size:clamp(14px,3.5vw,17px);font-variant-numeric:tabular-nums}
    .shopping th,.shopping td{padding:12px clamp(6px,2.4vw,18px);line-height:1.5}
    .shopping thead{background:#123c2a;color:white}
    .shopping tbody tr+tr>*{border-top:1px solid #e4eee8}
    .shopping td:last-child{font-weight:750;color:#13563a;background:#e7f4e9}
    .shopping td,.shopping th{white-space:nowrap}
    .shopping p{line-height:1.9}
    .shopping .button{text-wrap:balance;max-width:100%}
    </style>""" + f'<article class="shopping"><p><a href="/guide/">使い方</a> ／ 買い物前の早見表</p><h1>{heading}</h1>{article}</article>'
