chrome.action.onClicked.addListener((tab) => {
  if (!tab.id) {
    return;
  }

  chrome.tabs.sendMessage(tab.id, { type: "IG_AUDIT_TOGGLE_PANEL" }, () => {
    if (!chrome.runtime.lastError) {
      return;
    }

    chrome.tabs.create({ url: "https://www.instagram.com/" });
  });
});
