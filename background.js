// content scripts can't open the options page themselves
chrome.runtime.onMessage.addListener(() => chrome.runtime.openOptionsPage());
chrome.action.onClicked.addListener(() => chrome.runtime.openOptionsPage());
