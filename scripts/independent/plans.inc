<style>
main{max-width:1040px;padding-inline:24px;color:#163c2d}
.pitch{display:grid;grid-template-columns:1.1fr 1fr;align-items:center;gap:32px;background:#123c2a;color:#fffdf3;border-radius:28px;padding:clamp(24px,4vw,48px)}
.pitch h1{font-size:clamp(28px,3.3vw,42px);letter-spacing:-.04em;margin:18px 0;line-height:1.35}
.pitch p{color:#e1efe7;font-size:15px}.pitch .brand{color:#ffdc70;font-weight:800;letter-spacing:.04em}
.pitch a,.notify a.button{display:inline-block;background:#ffdc70;color:#123c2a;padding:12px 20px;border-radius:50px;text-decoration:none;font-weight:800;margin-top:12px}
.demo{color:#163c2d;background:#fffef8;border-radius:20px;padding:22px;box-shadow:0 14px 30px #001f1826}
.demo label,.demo small{display:block;font-size:13px}.demo label{font-weight:700;margin-top:14px}
.demo input{width:100%;accent-color:#19734e;margin:8px 0;min-height:32px;cursor:pointer}
.demo strong{font-size:19px}.demo output{font-weight:800;float:right}.demo .result{display:flex;align-items:center;justify-content:space-between;background:#e8f3e6;border-radius:12px;padding:10px 14px;margin:4px 0 10px;font-size:14px}.result output{font-size:25px}
.benefits{display:grid;grid-template-columns:repeat(3,1fr);gap:22px;margin:32px 0}.benefits article{border-top:2px solid #bed3c3;padding:15px 0}.benefits h2{margin:4px 0;font-size:19px}.benefits p{font-size:15px;margin:6px 0}.benefits span{font-weight:800;color:#42745b;font-size:13px}
table{border-collapse:collapse;width:100%;font-size:15px;text-align:left;line-height:1.55}th,td{padding:14px 12px;border-bottom:1px solid #d3e0d9}td:last-child,thead th:last-child{background:#e6f1e7;font-weight:700;width:36%}th:first-child{width:28%}thead th:last-child{background:#164b35;color:white;border-radius:12px 12px 0 0}
.notify{margin:36px 0 24px;text-align:center;padding:24px 18px;background:#e7efe6;border-radius:22px}.notify h2{margin:0}.notify p{font-size:14px}.notify small{display:block;font-size:13px}#compare,#notice{scroll-margin:18px}
@media(max-width:720px){main{padding:16px}.pitch,.benefits{grid-template-columns:1fr;gap:18px}.pitch{padding:22px 18px}.pitch h1{font-size:clamp(23px,6.7vw,32px)}.benefits{gap:4px;margin:24px 4px}.demo{padding:16px}th,td{font-size:13px;padding:12px 6px}.pitch a{font-size:14px}}
</style>
<section class="pitch">
<div><div class="brand">AKT献立 Pro　／　一般公開準備中</div>
<h1>食べた分を記録して、<br>次の食事を決める。</h1>
<p>朝食は予定と違っても大丈夫。食べたものを記録すると、今日の目標まであとどれくらいかが分かります。Macで立てた計画は、外出先のiPhoneからも確認できます。</p>
<a href="#notice">公開のお知らせを希望する ↓</a>
<p>月額480円を予定　·　<a href="#compare" style="background:none;color:inherit;margin:0;padding:0;text-decoration:underline">無料版と比較</a></p></div>
<div class="demo" id="stock">
<small>Proの在庫計算を体験　／　入力は保存されません</small>
<strong>鶏むね肉を何g買う？</strong>
<div>3日分の献立で使う量　450 g</div>
<label for="qty">冷蔵庫にある量 <output id="have" for="qty">150 g</output></label>
<input type="range" min="0" max="600" step="25" value="150" id="qty" aria-describedby="try">
<div class="result">買い足す量 <output for="qty" id="need">300 g</output></div>
<small id="try">スライダーを動かすと、在庫を引いた残りの量が分かります。</small>
</div></section>
<script>
const qty=document.getElementById('qty');
function recalc(){
  document.getElementById('have').value=qty.value+' g';
  document.getElementById('need').value=Math.max(450-Number(qty.value),0)+' g';
  qty.setAttribute('aria-valuetext',qty.value+'グラム');
}
qty.addEventListener('input',recalc);window.addEventListener('pageshow',recalc);recalc();
</script>
<div class="benefits">
<article><span>01　食事</span><h2>外食も一緒に記録</h2><p>間食や外食も含めた摂取カロリーと、たんぱく質・脂質・炭水化物を目標と見比べられます。</p></article>
<article><span>02　体重と運動</span><h2>目標までの期間を逆算</h2><p>今の体重と目標から増量・減量の期間の目安を計算。今日の筋トレとストレッチも確認できます。</p></article>
<article><span>03　買い物</span><h2>スーパーでも在庫を確認</h2><p>家で入力した残量をスマホでチェック。3日分の献立に足りない量だけを買い物リストにまとめます。</p></article>
</div>
<h2 id="compare">無料版とProの違い</h2>
<table aria-labelledby="compare"><thead><tr><th scope="col">機能</th><th scope="col">無料版</th><th scope="col">Pro</th></tr></thead>
<tbody>
<tr><th scope="row">料金</th><td>0円</td><td>月額480円（予定）</td></tr>
<tr><th scope="row">食事</th><td>献立と栄養の目安</td><td>食べた分の記録と目標との差</td></tr>
<tr><th scope="row">買い物</th><td>家にある食材を除外</td><td>在庫の量を引いて不足分を計算</td></tr>
<tr><th scope="row">運動</th><td>なし</td><td>筋トレ・ストレッチ</td></tr>
<tr><th scope="row">保存先</th><td>このブラウザ</td><td>クラウドで端末間同期</td></tr>
<tr><th scope="row">広告</th><td>一部のページで許可した場合のみ</td><td>ログイン中は非表示</td></tr>
</tbody></table>
<section class="notify" id="notice"><h2>Proの一般公開をメールでお知らせ</h2>
<p>現在は運営者限定で試用中です。案内を希望する方は、下のボタンからメールを送ってください。申込みや請求は発生しません。</p>
<a class="button" href="mailto:matudairakinomasa@gmail.com?subject=AKT献立Proの公開案内希望&amp;body=AKT献立Proが一般公開されたら、このアドレスにお知らせください。">案内希望のメールを作成 ↗</a>
<small>メールアプリで送信すると希望が届きます。体重などの個人情報は不要です。</small>
<small>送信先　matudairakinomasa@gmail.com　·　<a href="/privacy/">メールアドレスの取り扱い</a></small></section>
<p style="display:flex;flex-wrap:wrap;gap:14px;justify-content:space-between"><a href="/">← 無料で献立をつくる</a><a href="/pro/">ログインキーをお持ちの方 →</a></p>
