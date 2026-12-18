(() => {
  const language = document.currentScript.dataset.language || 'ko';
  const english = language === 'en';
  const languageName = english ? '英語' : '韓国語';
  const dialog = document.querySelector('#phraseBook');
  const find = selector => dialog.querySelector(selector);
  const normalize = text => text.normalize('NFKC').toLowerCase().replace(/[’‘]/g, "'").replace(/[\s。、,.!?]/g, '').replaceAll('わかりません','分かりません');
  const travel = (english ? [
    ['道が分かりません', "I don't know the way."],
    ['駅にはどう行けばいいですか？', 'How do I get to the station?'],
    ['ここから遠いですか？', 'Is it far from here?'],
    ['歩いて行けますか？', 'Can I walk there?']
  ] : [
    ['道が分かりません', '길을 모르겠어요.'],
    ['道に迷いました', '길을 잃었어요.'],
    ['駅にはどう行けばいいですか？', '역에 어떻게 가면 돼요?'],
    ['ここから遠いですか？', '여기서 멀어요?'],
    ['歩いて行けますか？', '걸어서 갈 수 있어요?']
  ]).map(([ja, phrase], i) => ({ja, [language]:phrase, theme:english ? '道案内と交通' : '道案内', id:'route'+i}));
  const saved = () => S.phrases || [];
  const progress = card => S.phraseReviews?.[card.id];
  const due = card => progress(card)?.due <= TODAY();
  const button = (label, action, style='btn alt') => {
    const element = document.createElement('button');
    element.type = 'button';
    element.className = style;
    element.textContent = label;
    element.onclick = action;
    return element;
  };
  function page(title, content) {
    dialog.innerHTML = '<header><h2>'+esc(title)+'</h2></header>'+content;
    find('header').append(button('閉じる', () => dialog.close(), 'plain'));
    dialog.scrollTop = 0;
  }
  function home() {
    const premium = !english && isPremium();
    const bank = travel.concat(english ? BANK : allItems().filter(item => premium || !item.pro));
    const pair = card => JSON.stringify([normalize(card.ja), normalize(card[language])]);
    const personal = new Set(saved().map(pair));
    const cards = saved().concat(bank.filter(card => !personal.has(pair(card))));
    const themes = [...new Set(cards.map(item => item.theme))].filter(Boolean);
    const options = themes.map(theme => '<option>'+esc(theme)+'</option>').join('');
    page('マイフレーズ', `
      <input type="search" aria-label="日本語・${languageName}で検索" placeholder="道が分かりません / ${english ? "I don't know the way." : "길을 모르겠어요"}">
      <div id="matches"></div>
      <small>候補を選んで訳とテーマを確認できます。保存先はこのブラウザです。</small>
      <hr>
      <form>
        <label>優先するテーマ<select><option value="">保存した言葉すべて</option>${options}</select></label>
        <small id="counts"></small>
        <section id="practice"></section>
        <small>優先テーマから最大8枚、ほかのテーマの復習から最大2枚。覚えたら1・3・7・14・30日後に復習します。</small>
      </form>
      <h2>保存した言葉（${saved().length}）</h2><div id="mine"></div>`);
    const select = find('select');
    select.value = themes.includes(S.phraseTheme) ? S.phraseTheme : '';
    const label = card => card.ja+' ／ '+card[language]+' · '+card.theme;
    function showMatches() {
      const query = find('input').value.trim();
      const key = normalize(query);
      const results = find('#matches');
      results.replaceChildren();
      if (key) {
        const matches = cards.filter(card => [card.ja,card[language]].some(text => normalize(text).includes(key)));
        matches.sort((a,b) => Number(exact(b))-Number(exact(a)));
        function exact(card) { return [card.ja,card[language]].some(text => normalize(text) === key); }
        if (!matches.length) results.textContent = '単語帳に一致する候補がありません。';
        for (const card of matches.slice(0,5)) {
          results.append(button(label(card), () => edit(card, themes), 'line'));
        }
      }
      const foreign = english
        ? /[a-z]/i.test(key) && !/[ぁ-んァ-ヶ一-龠]/.test(key)
        : /[가-힣]/.test(query);
      const draft = {ja:foreign?'':query, [language]:foreign?query:'', theme:select.value || '日常会話'};
      results.append(button('Translator' in window ? '＋ 自分で登録・翻訳' : '＋ 自分で登録', () => edit(draft, themes), 'plain'));
    }
    find('input').oninput = showMatches;
    showMatches();
    function refresh() {
      const focus = select.value ? cards.filter(c => c.theme === select.value) : saved();
      const reviews = cards.filter(due).sort((a,b) => progress(a).due-progress(b).due);
      const priority = focus.filter(due).sort((a,b) => progress(a).due-progress(b).due);
      const fresh = focus.filter(c => !progress(c));
      const familiar = focus.filter(c => progress(c) && !due(c)).sort((a,b) => progress(a).due-progress(b).due);
      const queue = priority.concat(fresh,familiar).slice(0,8);
      if (queue.length) queue.push(...reviews.filter(c => !focus.includes(c)).slice(0,2));
      find('#counts').textContent = focus.length ? '対象 '+focus.length+'枚 · テーマ内の復習待ち '+priority.length+'枚' : 'テーマを選ぶと、保存前でも練習できます。';
      const start = button('練習する（'+queue.length+'）', () => practice(queue), 'btn');
      const review = button('全テーマ復習（'+reviews.length+'）', () => practice(reviews.slice(0,10)));
      start.disabled = !queue.length;
      review.disabled = !reviews.length;
      find('#practice').replaceChildren(start, review);
      find('#mine').replaceChildren(...saved().map(card => button(label(card), () => edit(card,themes), 'line')));
    }
    select.onchange = () => { S.phraseTheme = select.value; persist(); refresh(); };
    refresh();
  }
  function edit(card, themes) {
    const existing = saved().includes(card);
    page(existing?'フレーズを編集':'フレーズを登録', `
      <form>
        <label>日本語<input name="ja" required maxlength="160" value="${esc(card.ja)}"></label>
        <label>${languageName}<input name="${language}" required maxlength="160" value="${esc(card[language])}"></label>
        <div id="translate"></div><small role="status"></small>
        <label>テーマ（新しく作成もできます）<input name="theme" list="topics" required maxlength="40" value="${esc(card.theme)}"></label>
        <datalist id="topics">${themes.map(theme=>'<option>'+esc(theme)+'</option>').join('')}</datalist>
        <button class="btn">保存する</button>
      </form><section></section>`);
    const form = find('form');
    const {ja, [language]:phrase, theme} = form.elements;
    const status = find('[role=status]');
    if ('Translator' in window) {
      const translate = button('空欄に訳を入れる', async () => {
        if (!!ja.value.trim() === !!phrase.value.trim()) {
          status.textContent = '片方だけ入力してください。';
          return;
        }
        const [src,dest] = ja.value.trim() ? [ja,phrase] : [phrase,ja];
        const text = src.value;
        translate.disabled = true;
        status.textContent = '端末で翻訳中… 初回は言語データを取得します。';
        let translator;
        try {
          translator = await Translator.create({sourceLanguage:src.name,targetLanguage:dest.name});
          const result = await translator.translate(text);
          if (!dest.value && src.value === text) dest.value = result;
          status.textContent = '訳を確認してから保存してください。';
        } catch {
          status.textContent = '端末で翻訳できません。訳を入力してください。';
        } finally {
          translator?.destroy();
          translate.disabled = false;
        }
      });
      find('#translate').append(translate);
    } else status.textContent = 'このブラウザでは単語帳の候補を使うか、訳を入力してください。';
    find('section').append(button('戻る', home));
    if (existing) find('section').append(button('削除', () => {
      if (!confirm('このフレーズと復習記録を削除しますか？')) return;
      S.phrases = saved().filter(item => item !== card);
      if (S.phraseReviews) delete S.phraseReviews[card.id];
      persist();
      home();
    }, 'plain'));
    form.onsubmit = event => {
      event.preventDefault();
      const entry = {ja:ja.value.trim(), [language]:phrase.value.trim(), theme:theme.value.trim()};
      if (!normalize(entry.ja) || !normalize(entry[language]) || !entry.theme) {
        status.textContent = '日本語・'+languageName+'・テーマを入力してください。';
        return;
      }
      if (saved().some(c => c !== card && normalize(c.ja) === normalize(entry.ja) && normalize(c[language]) === normalize(entry[language]))) {
        status.textContent = '登録済みです。保存した言葉から編集できます。';
        return;
      }
      if (existing) {
        if ((card.ja !== entry.ja || card[language] !== entry[language]) && S.phraseReviews) delete S.phraseReviews[card.id];
        Object.assign(card,entry);
      } else {
        S.phrases = [{...entry,id:crypto.randomUUID()}, ...saved()];
      }
      S.phraseTheme = entry.theme;
      persist();
      home();
    };
  }
  function practice(queue) {
    let index = 0;
    function next() {
      const card = queue[index];
      if (!card) {
        page('練習完了','<p>'+index+'枚を練習しました。覚えたい言葉は「全テーマ復習」からもう一度試せます。</p>');
        dialog.append(button('一覧に戻る', home));
        return;
      }
      const level = progress(card)?.level || 0;
      const reverse = level % 2 === 1;
      page(card.theme+' · '+(index+1)+' / '+queue.length, '<small>'+(reverse?'日本語で言うと？':languageName+'で言うと？')+'</small><article>'+esc(reverse?card[language]:card.ja)+'</article><section></section>');
      const actions = find('section');
      actions.append(button('答えを見る', () => {
        find('article').append(document.createElement('hr'),reverse?card.ja:card[language]);
        if (audioOK()) find('article').append(button('発音を聞く', () => say(card[language]), 'plain'));
        const days = [1,3,7,14,30][Math.min(level,4)];
        function grade(known) {
          S.phraseReviews ||= {};
          S.phraseReviews[card.id] = {level:known?level+1:0,due:TODAY()+(known?days:0)};
          persist();
          index++;
          next();
        }
        actions.replaceChildren(button('もう一度', () => grade(false)),button('覚えた · '+days+'日後', () => grade(true),'btn'));
      }, 'btn'));
      dialog.append(button('一覧に戻る',home,'plain'));
    }
    next();
  }
  document.addEventListener('click', event => {
    if (!event.target.closest('#myPhrases')) return;
    home();
    dialog.showModal();
  });
  document.addEventListener('korean-bank-ready', () => {
    const search = find('input[type=search]');
    if (!dialog.open || !search) return;
    const focused = document.activeElement === search;
    home();
    find('input').value = search.value;
    find('input').oninput();
    if (focused) find('input').focus();
  });
  dialog.onclose = () => english ? render() : safeRender();
})();
