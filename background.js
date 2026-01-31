// Tab manager core functionality
class TabManager {
  constructor() {
    this.tabs = new Map();
    this.initializeListeners();
    this.loadTabs();
  }

  // Initialize all tab event listeners
  initializeListeners() {
    // Listen for new tabs
    chrome.tabs.onCreated.addListener((tab) => {
      this.addTab(tab);
      this.logTabAction('created', tab);
    });

    // Listen for tab updates (URL changes, title changes)
    chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
      if (changeInfo.status === 'complete' || changeInfo.url || changeInfo.title) {
        this.updateTab(tabId, tab);
        this.logTabAction('updated', tab);
      }
    });

    // Listen for tab removal
    chrome.tabs.onRemoved.addListener((tabId, removeInfo) => {
      this.removeTab(tabId);
      this.logTabAction('removed', { id: tabId });
    });

    // Listen for tab activation
    chrome.tabs.onActivated.addListener((activeInfo) => {
      this.setActiveTab(activeInfo.tabId);
    });

    // Listen for window focus changes
    chrome.windows.onFocusChanged.addListener((windowId) => {
      this.handleWindowFocusChange(windowId);
    });
  }

  // Load all existing tabs
  async loadTabs() {
    try {
      const tabs = await chrome.tabs.query({});
      tabs.forEach(tab => this.addTab(tab));
      console.log(`Loaded ${tabs.length} tabs`);
    } catch (error) {
      console.error('Error loading tabs:', error);
    }
  }

  // Add tab to internal store
  addTab(tab) {
    this.tabs.set(tab.id, {
      id: tab.id,
      title: tab.title,
      url: tab.url,
      favIconUrl: tab.favIconUrl,
      windowId: tab.windowId,
      groupId: tab.groupId,
      active: tab.active,
      pinned: tab.pinned,
      audible: tab.audible,
      muted: tab.mutedInfo?.muted || false,
      lastAccessed: Date.now()
    });
  }

  // Update tab information
  updateTab(tabId, tabData) {
    const existingTab = this.tabs.get(tabId);
    if (existingTab) {
      this.tabs.set(tabId, {
        ...existingTab,
        title: tabData.title || existingTab.title,
        url: tabData.url || existingTab.url,
        favIconUrl: tabData.favIconUrl || existingTab.favIconUrl,
        audible: tabData.audible,
        muted: tabData.mutedInfo?.muted || existingTab.muted,
        lastAccessed: Date.now()
      });
    }
  }

  // Remove tab from store
  removeTab(tabId) {
    this.tabs.delete(tabId);
  }

  // Set active tab
  setActiveTab(tabId) {
    // Reset all tabs' active status
    for (const [id, tab] of this.tabs) {
      if (id === tabId) {
        this.tabs.set(id, { ...tab, active: true });
      } else if (tab.active) {
        this.tabs.set(id, { ...tab, active: false });
      }
    }
  }

  // Handle window focus changes
  handleWindowFocusChange(windowId) {
    if (windowId === chrome.windows.WINDOW_ID_NONE) {
      // No window focused
      return;
    }
    // Update active tab for focused window
    chrome.tabs.query({ active: true, windowId }, (tabs) => {
      if (tabs[0]) {
        this.setActiveTab(tabs[0].id);
      }
    });
  }

  // Log tab actions for debugging
  logTabAction(action, tab) {
    console.log(`Tab ${action}:`, {
      id: tab.id,
      title: tab.title?.substring(0, 50),
      url: tab.url?.substring(0, 100)
    });
  }

  // Get all tabs with filtering options
  async getAllTabs(filterOptions = {}) {
    const queryOptions = {
      currentWindow: filterOptions.currentWindow || false,
      pinned: filterOptions.pinned,
      audible: filterOptions.audible,
      muted: filterOptions.muted,
      url: filterOptions.urlPatterns
    };

    // Remove undefined options
    Object.keys(queryOptions).forEach(key => 
      queryOptions[key] === undefined && delete queryOptions[key]
    );

    return await chrome.tabs.query(queryOptions);
  }

  // Iterate through tabs with a callback function
  async iterateTabs(callback, filterOptions = {}) {
    const tabs = await this.getAllTabs(filterOptions);
    
    for (const tab of tabs) {
      try {
        const result = await callback(tab);
        // Return early if callback returns false
        if (result === false) break;
      } catch (error) {
        console.error(`Error processing tab ${tab.id}:`, error);
      }
    }
    
    return tabs.length;
  }

  // Perform bulk operations on tabs
  async performBulkOperation(tabIds, operation) {
    const results = [];
    
    for (const tabId of tabIds) {
      try {
        let result;
        switch (operation) {
          case 'reload':
            result = await chrome.tabs.reload(tabId);
            break;
          case 'close':
            result = await chrome.tabs.remove(tabId);
            break;
          case 'mute':
            result = await chrome.tabs.update(tabId, { muted: true });
            break;
          case 'unmute':
            result = await chrome.tabs.update(tabId, { muted: false });
            break;
          case 'pin':
            result = await chrome.tabs.update(tabId, { pinned: true });
            break;
          case 'unpin':
            result = await chrome.tabs.update(tabId, { pinned: false });
            break;
          default:
            throw new Error(`Unknown operation: ${operation}`);
        }
        results.push({ tabId, success: true, result });
      } catch (error) {
        results.push({ tabId, success: false, error: error.message });
      }
    }
    
    return results;
  }

  // Get tab statistics
  getStatistics() {
    const tabsArray = Array.from(this.tabs.values());
    return {
      totalTabs: tabsArray.length,
      totalWindows: new Set(tabsArray.map(t => t.windowId)).size,
      pinnedTabs: tabsArray.filter(t => t.pinned).length,
      audibleTabs: tabsArray.filter(t => t.audible).length,
      mutedTabs: tabsArray.filter(t => t.muted).length,
      uniqueDomains: new Set(tabsArray.map(t => this.extractDomain(t.url))).size
    };
  }

  // Extract domain from URL
  extractDomain(url) {
    try {
      return new URL(url).hostname;
    } catch {
      return url;
    }
  }
}

// Initialize tab manager when service worker starts
const tabManager = new TabManager();

// Export functions for other extension components
export { tabManager };

// Message listener for communication with popup/options pages
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  switch (request.action) {
    case 'GET_ALL_TABS':
      tabManager.getAllTabs(request.filter).then(sendResponse);
      return true; // Required for async sendResponse
      
    case 'ITERATE_TABS':
      tabManager.iterateTabs(request.callback, request.filter).then(sendResponse);
      return true;
      
    case 'GET_STATISTICS':
      sendResponse(tabManager.getStatistics());
      break;
      
    case 'BULK_OPERATION':
      tabManager.performBulkOperation(request.tabIds, request.operation)
        .then(sendResponse);
      return true;
      
    case 'CREATE_TAB_GROUP':
      chrome.tabs.group({
        tabIds: request.tabIds,
        createProperties: { windowId: request.windowId }
      }).then(groupId => {
        chrome.tabGroups.update(groupId, { title: request.title, color: request.color });
        sendResponse({ groupId });
      });
      return true;
  }
});

// Add to background.js initialization
chrome.runtime.onInstalled.addListener(() => {
    // Create context menu items
    chrome.contextMenus.create({
        id: 'saveAllTabs',
        title: 'Save All Tabs',
        contexts: ['action']
    });
    
    chrome.contextMenus.create({
        id: 'saveWindowTabs',
        title: 'Save This Window\'s Tabs',
        contexts: ['action']
    });
    
    chrome.contextMenus.create({
        id: 'bookmarkAllTabs',
        title: 'Bookmark All Tabs',
        contexts: ['action']
    });
    
    chrome.contextMenus.create({
        id: 'exportTabs',
        title: 'Export Tabs...',
        contexts: ['action']
    });
});

// Handle context menu clicks
chrome.contextMenus.onClicked.addListener(async (info, tab) => {
    switch (info.menuItemId) {
        case 'saveAllTabs':
            await saveAllTabs();
            break;
        case 'saveWindowTabs':
            await saveWindowTabs(tab.windowId);
            break;
        case 'bookmarkAllTabs':
            await bookmarkAllTabs();
            break;
        case 'exportTabs':
            // Open popup or trigger export
            break;
    }
});

async function saveAllTabs() {
    const tabs = await chrome.tabs.query({});
    const data = tabs.map(t => ({ title: t.title, url: t.url }));
    
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    
    chrome.downloads.download({
        url: url,
        filename: `all-tabs-${new Date().toISOString().slice(0, 10)}.json`
    });
}

async function saveWindowTabs(windowId) {
    const tabs = await chrome.tabs.query({ windowId });
    const data = tabs.map(t => ({ title: t.title, url: t.url }));
    
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    
    chrome.downloads.download({
        url: url,
        filename: `window-tabs-${new Date().toISOString().slice(0, 10)}.json`
    });
}

async function bookmarkAllTabs() {
    const tabs = await chrome.tabs.query({ currentWindow: true });
    const folder = await chrome.bookmarks.create({
        title: `Saved Tabs ${new Date().toLocaleDateString()}`
    });
    
    for (const tab of tabs) {
        await chrome.bookmarks.create({
            parentId: folder.id,
            title: tab.title,
            url: tab.url
        });
    }
}