async function updateAction(tabId, options) {
  try {
    if (options.badgeText !== undefined) {
      await chrome.action.setBadgeText({
        tabId,
        text: options.badgeText
      });
    }
    if (options.badgeColor !== undefined) {
      await chrome.action.setBadgeBackgroundColor({
        tabId,
        color: options.badgeColor
      });
    }
    if (options.title !== undefined) {
      await chrome.action.setTitle({
        tabId,
        title: options.title
      });
    }
  } catch {
    // The tab may have been closed or replaced while an async update was in
    // flight. There is nothing left to update in that case.
  }
}

chrome.runtime.onMessage.addListener((message, sender) => {
  if (message.type !== "IMAGE_REPLACER_MODE_CHANGED" || !sender.tab?.id) {
    return;
  }

  void updateAction(sender.tab.id, {
    badgeText: message.active ? "ON" : "",
    badgeColor: message.active ? "#2563eb" : undefined
  });
});

async function ensureContentScript(tabId) {
  await chrome.scripting.executeScript({
    target: { tabId, allFrames: true },
    files: ["content.js"]
  });
  await chrome.scripting.insertCSS({
    target: { tabId, allFrames: true },
    files: ["content.css"]
  });

  return chrome.tabs.sendMessage(tabId, {
    type: "IMAGE_REPLACER_GET_STATUS"
  });
}

chrome.action.onClicked.addListener(async (tab) => {
  if (!tab.id) return;

  try {
    const status = await ensureContentScript(tab.id);
    await chrome.tabs.sendMessage(tab.id, {
      type: "IMAGE_REPLACER_SET_ACTIVE",
      active: !status?.active
    });
  } catch {
    await updateAction(tab.id, {
      badgeText: "",
      title: "Local Image Replacer is unavailable on this page"
    });
  }
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (changeInfo.status === "loading") {
    void updateAction(tabId, {
      badgeText: "",
      title: "Local Image Replacer"
    });
  }
});
