// Chrome MV3 Service Worker for TabBrief
// Opens the Side Panel directly when the user clicks the extension toolbar icon.

function configureSidePanelBehavior(): void {
  if (chrome?.sidePanel?.setPanelBehavior) {
    chrome.sidePanel
      .setPanelBehavior({ openPanelOnActionClick: true })
      .catch((err) => {
        console.warn('[TabBrief] Failed to set sidePanel behavior:', err);
      });
  }
}

chrome.runtime.onInstalled.addListener(() => {
  configureSidePanelBehavior();
});

chrome.runtime.onStartup.addListener(() => {
  configureSidePanelBehavior();
});

configureSidePanelBehavior();
