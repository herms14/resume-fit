export default defineBackground(() => {
  // Keep the API key and profile out of reach of any script running in a web page.
  void chrome.storage.local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' });

  const openWindow = (tabId?: number) =>
    chrome.windows.create({
      url: chrome.runtime.getURL(`/sidepanel.html${tabId ? `?tabId=${tabId}` : ''}`),
      type: 'popup',
      width: 480,
      height: 860,
    });

  // Clicking the icon also grants activeTab, which allows reading non-LinkedIn pages.
  chrome.action.onClicked.addListener((tab) => {
    if (!chrome.sidePanel?.open) {
      void openWindow(tab.id);
      return;
    }
    // Must be called synchronously to keep the user gesture.
    chrome.sidePanel.open({ windowId: tab.windowId }).catch(() => openWindow(tab.id));
  });
});
