import { createTopicPicker } from "./topics.mjs";

const form = document.getElementById("conversation-tool");
const scene = document.getElementById("topic-scene");
const question = document.getElementById("conversation-topic");
const drawButton = document.getElementById("draw-topic");
const copyButton = document.getElementById("copy-topic");
const copyStatus = document.getElementById("topic-copy-status");
const copyFallback = document.getElementById("topic-copy-fallback");
const shareText = document.getElementById("topic-share-text");
const canonical = document.querySelector('link[rel="canonical"]').href;
const initialMessage = question.textContent;
const pickTopic = createTopicPicker();

function clearCopyState() {
  copyStatus.textContent = "";
  copyFallback.hidden = true;
}

scene.addEventListener("change", () => {
  question.textContent = initialMessage;
  drawButton.textContent = "お題を出す";
  copyButton.disabled = true;
  clearCopyState();
});

form.addEventListener("submit", event => {
  event.preventDefault();
  const topic = pickTopic(scene.value);
  if (!topic) return;

  question.textContent = topic;
  drawButton.textContent = "次のお題";
  copyButton.disabled = false;
  clearCopyState();
  form.dispatchEvent(new CustomEvent("conversation-topic-drawn", { detail: scene.value }));
});

copyButton.addEventListener("click", async () => {
  const currentTopic = question.textContent;
  const text = `${currentTopic}\n${canonical}`;
  try {
    await navigator.clipboard.writeText(text);
    if (question.textContent === currentTopic) copyStatus.textContent = "お題とリンクをコピーしました。";
  } catch {
    if (question.textContent !== currentTopic) return;
    shareText.value = text;
    copyFallback.hidden = false;
    shareText.focus();
    shareText.select();
    copyStatus.textContent = "選択された内容をコピーしてください。";
  }
});

form.hidden = false;
