chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (msg.type !== "linklens-offscreen-copy") return;
  const box = document.createElement("textarea");
  box.value = msg.text;
  document.body.append(box);
  box.select();
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } finally {
    box.remove();
    reply({ ok });
  }
});
