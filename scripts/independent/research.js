(() => {
  const panel=document.querySelector('.research .trial');
  const cue=panel.querySelector('#cue'), action=panel.querySelector('#action');
  panel.addEventListener('input',()=>{
    panel.querySelector('output').textContent=cue.value.trim() && action.value.trim()
      ? cue.value.trim()+'、'+action.value.trim()+'。' : '両方の欄を入力してください。';
  });
})();
