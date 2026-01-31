// popup.js - Complete refactored version with EnhancedPopupManager
class PopupManager {
  constructor() {
    this.currentFilter = 'all';
    this.selectedTabs = new Set();
    this.initialize();
  }

  async initialize() {
    this.bindEvents();
    await this.loadTabs();
    await this.updateStatistics();
  }

  bindEvents() {
    document.getElementById('filterType')?.addEventListener('change', (e) => {
      this.currentFilter = e.target.value;
      this.loadTabs();
    });

    document.getElementById('refreshBtn')?.addEventListener('click', () => {
      this.loadTabs();
    });

    document.getElementById('reloadAll')?.addEventListener('click', () => {
      this.performBulkOperation('reload');
    });

    document.getElementById('muteAll')?.addEventListener('click', () => {
      this.performBulkOperation('mute');
    });

    document.getElementById('exportBtn')?.addEventListener('click', () => {
      this.exportTabsWithOptions();
    });

    document.getElementById('importBtn')?.addEventListener('click', () => {
        this.importTabs();
    });

    document.getElementById('closeDuplicatesBtn')?.addEventListener('click', () => {
      this.closeDuplicateTabs();
    });

    document.getElementById('groupSimilarBtn')?.addEventListener('click', () => {
      this.groupSimilarTabs();
    });
  }

  // Helper method to get tabs directly from Chrome API
  async queryTabs(filterOptions = {}) {
    return new Promise((resolve) => {
      chrome.tabs.query(filterOptions, resolve);
    });
  }

// Replace your current importTabs() method with this:

async importTabs() {
  // Create file input
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.json';
  
  input.onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    
    try {
      const text = await file.text();
      const data = JSON.parse(text);
      
      if (!data.tabGroups) {
        throw new Error('Invalid JSON format - missing tabGroups');
      }
      
      // Extract all tabs from the JSON
      const allTabs = [];
      Object.values(data.tabGroups).forEach(group => {
        group.forEach(tab => {
          if (tab.url && tab.url.startsWith('http')) {
            allTabs.push({
              title: tab.title || 'Untitled',
              url: tab.url,
              pinned: tab.pinned || false,
              favIconUrl: tab.favIconUrl
            });
          }
        });
      });
      
      if (allTabs.length === 0) {
        alert('No valid URLs found in the JSON file.');
        return;
      }
      
      // Show import dialog with options
      const importConfirmed = await this.showImportDialog(allTabs.length);
      if (!importConfirmed) return;
      
      // Determine batch size based on browser capabilities
      const batchSize = 5; // Smaller batches to avoid blocking
      let openedCount = 0;
      
      // Create a progress indicator
      this.showImportProgress(0, allTabs.length);
      
      // Process tabs in smaller batches with delays
      for (let i = 0; i < allTabs.length; i += batchSize) {
        const batch = allTabs.slice(i, Math.min(i + batchSize, allTabs.length));
        
        // Process this batch
        for (const tab of batch) {
          try {
            // Use Chrome API to create tabs instead of window.open()
            await chrome.tabs.create({
              url: tab.url,
              active: false, // Don't bring to front
              pinned: tab.pinned
            });
            
            openedCount++;
            
            // Update progress
            this.showImportProgress(openedCount, allTabs.length);
            
            // Small delay between tabs in the same batch
            await new Promise(resolve => setTimeout(resolve, 100));
            
          } catch (error) {
            console.warn(`Failed to open tab: ${tab.url}`, error);
            // Continue with next tab even if one fails
          }
        }
        
        // Longer delay between batches
        if (i + batchSize < allTabs.length) {
          await new Promise(resolve => setTimeout(resolve, 500));
        }
      }
      
      // Show completion message
      this.showImportComplete(openedCount, allTabs.length);
      
    } catch (error) {
      console.error('Import error:', error);
      alert(`Import failed: ${error.message}`);
    }
  };
  
  input.click();
}

// Add these helper methods to your PopupManager class:

async showImportDialog(tabCount) {
  return new Promise((resolve) => {
    const dialog = document.createElement('div');
    dialog.style.cssText = `
      position: fixed;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      background: rgba(0,0,0,0.7);
      z-index: 10000;
      display: flex;
      align-items: center;
      justify-content: center;
    `;
    
    dialog.innerHTML = `
      <div style="
        background: white;
        padding: 25px;
        border-radius: 10px;
        width: 350px;
        max-width: 90vw;
        box-shadow: 0 5px 20px rgba(0,0,0,0.2);
      ">
        <h3 style="margin: 0 0 15px 0; color: #0078d4;">Import ${tabCount} Tabs</h3>
        <p style="margin: 0 0 20px 0; color: #323130;">
          This will open ${tabCount} tabs in your browser.
          <br><br>
          <strong>Note:</strong> Tabs will open in batches to avoid browser restrictions.
        </p>
        <div style="display: flex; justify-content: flex-end; gap: 10px; margin-top: 20px;">
          <button id="importCancelBtn" style="
            padding: 10px 20px;
            background: #f3f2f1;
            border: none;
            border-radius: 5px;
            cursor: pointer;
            font-weight: 500;
          ">Cancel</button>
          <button id="importConfirmBtn" style="
            padding: 10px 20px;
            background: #0078d4;
            color: white;
            border: none;
            border-radius: 5px;
            cursor: pointer;
            font-weight: 500;
          ">Start Import</button>
        </div>
      </div>
    `;
    
    document.body.appendChild(dialog);
    
    // Handle cancel
    dialog.querySelector('#importCancelBtn').addEventListener('click', () => {
      dialog.remove();
      resolve(false);
    });
    
    // Handle confirm
    dialog.querySelector('#importConfirmBtn').addEventListener('click', () => {
      dialog.remove();
      resolve(true);
    });
    
    // Close on overlay click
    dialog.addEventListener('click', (e) => {
      if (e.target === dialog) {
        dialog.remove();
        resolve(false);
      }
    });
  });
}

showImportProgress(current, total) {
  // Remove existing progress if any
  const existingProgress = document.getElementById('importProgress');
  if (existingProgress) existingProgress.remove();
  
  const progress = document.createElement('div');
  progress.id = 'importProgress';
  progress.style.cssText = `
    position: fixed;
    top: 10px;
    right: 10px;
    background: white;
    padding: 15px;
    border-radius: 8px;
    box-shadow: 0 3px 10px rgba(0,0,0,0.2);
    z-index: 10000;
    border-left: 4px solid #0078d4;
    min-width: 200px;
  `;
  
  const percent = Math.round((current / total) * 100);
  progress.innerHTML = `
    <div style="font-weight: 600; margin-bottom: 5px; color: #323130;">
      Importing tabs...
    </div>
    <div style="display: flex; align-items: center; margin-bottom: 5px;">
      <div style="flex: 1; height: 8px; background: #f3f2f1; border-radius: 4px; overflow: hidden;">
        <div style="width: ${percent}%; height: 100%; background: #0078d4; transition: width 0.3s;"></div>
      </div>
      <div style="margin-left: 10px; font-size: 12px; color: #605e5c;">${percent}%</div>
    </div>
    <div style="font-size: 12px; color: #605e5c;">
      ${current} of ${total} tabs opened
    </div>
  `;
  
  document.body.appendChild(progress);
}

showImportComplete(opened, total) {
  // Remove progress indicator
  const progress = document.getElementById('importProgress');
  if (progress) progress.remove();
  
  const complete = document.createElement('div');
  complete.style.cssText = `
    position: fixed;
    top: 10px;
    right: 10px;
    background: #dff6dd;
    color: #107c10;
    padding: 15px;
    border-radius: 8px;
    box-shadow: 0 3px 10px rgba(0,0,0,0.2);
    z-index: 10000;
    border-left: 4px solid #107c10;
    min-width: 200px;
  `;
  
  complete.innerHTML = `
    <div style="font-weight: 600; margin-bottom: 5px;">
      ✅ Import Complete
    </div>
    <div style="font-size: 14px;">
      Successfully opened ${opened} of ${total} tabs
    </div>
  `;
  
  document.body.appendChild(complete);
  
  // Auto-remove after 5 seconds
  setTimeout(() => {
    if (complete.parentNode) {
      complete.remove();
    }
  }, 5000);
}

  // Helper method to perform bulk operations
  async performTabOperation(tabIds, operation) {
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

  async loadTabs() {
    const tabsList = document.getElementById('tabsList');
    if (!tabsList) return;
    
    tabsList.innerHTML = '<div class="loading">Loading tabs...</div>';

    try {
      // Get tabs based on current filter
      const filterOptions = this.getFilterOptions();
      const tabs = await this.queryTabs(filterOptions);

      if (tabs.length === 0) {
        tabsList.innerHTML = '<div class="empty">No tabs found</div>';
        return;
      }

      // Render tabs
      tabsList.innerHTML = '';
      tabs.forEach(tab => {
        const tabElement = this.createTabElement(tab);
        tabsList.appendChild(tabElement);
      });

    } catch (error) {
      tabsList.innerHTML = `<div class="error">Error loading tabs: ${error.message}</div>`;
    }
  }

  getFilterOptions() {
    const filterMap = {
      'all': {},
      'current': { currentWindow: true },
      'pinned': { pinned: true },
      'audible': { audible: true },
      'muted': { muted: true }
    };
    return filterMap[this.currentFilter] || {};
  }

  createTabElement(tab) {
    const div = document.createElement('div');
    div.className = 'tab-item';
    div.dataset.tabId = tab.id;

    const domain = this.extractDomain(tab.url);
    const favicon = tab.favIconUrl || `https://www.google.com/s2/favicons?domain=${domain}`;

    div.innerHTML = `
      <div class="tab-select">
        <input type="checkbox" id="tab-${tab.id}" class="tab-checkbox">
      </div>
      <div class="tab-favicon">
        <img src="${favicon}" alt="" onerror="this.src='data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMTYiIGhlaWdodD0iMTYiIHZpZXdCb3g9IjAgMCAxNiAxNiIgZmlsbD0ibm9uZSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48cmVjdCB3aWR0aD0iMTYiIGhlaWdodD0iMTYiIGZpbGw9IiMzMzMiLz48L3N2Zz4='">
      </div>
      <div class="tab-content">
        <div class="tab-title" title="${tab.title || 'No title'}">
          ${tab.pinned ? '📌 ' : ''}${this.escapeHtml(tab.title || 'Untitled')}
        </div>
        <div class="tab-url" title="${tab.url}">
          ${this.escapeHtml(domain)}
        </div>
      </div>
      <div class="tab-actions">
        ${tab.audible ? '<span class="audio-indicator" title="Audible">🔊</span>' : ''}
        ${tab.mutedInfo?.muted ? '<span class="muted-indicator" title="Muted">🔇</span>' : ''}
        <button class="tab-action-btn" data-action="focus" title="Switch to tab">👁️</button>
        <button class="tab-action-btn" data-action="close" title="Close tab">×</button>
      </div>
    `;

    // Add event listeners
    const checkbox = div.querySelector('.tab-checkbox');
    checkbox?.addEventListener('change', (e) => {
      this.handleTabSelection(tab.id, e.target.checked);
    });

    const focusBtn = div.querySelector('[data-action="focus"]');
    focusBtn?.addEventListener('click', () => {
      this.focusTab(tab.id);
    });

    const closeBtn = div.querySelector('[data-action="close"]');
    closeBtn?.addEventListener('click', () => {
      this.closeTab(tab.id);
    });

    // Double click to focus tab
    div.addEventListener('dblclick', () => {
      this.focusTab(tab.id);
    });

    return div;
  }

  extractDomain(url) {
    try {
      const urlObj = new URL(url);
      return urlObj.hostname.replace('www.', '');
    } catch {
      return url || 'Unknown';
    }
  }

  escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  handleTabSelection(tabId, isSelected) {
    if (isSelected) {
      this.selectedTabs.add(tabId);
    } else {
      this.selectedTabs.delete(tabId);
    }
  }

  async focusTab(tabId) {
    try {
      await chrome.tabs.update(tabId, { active: true });
      // Bring window to front
      const tab = await chrome.tabs.get(tabId);
      await chrome.windows.update(tab.windowId, { focused: true });
      window.close(); // Close popup after switching
    } catch (error) {
      console.error('Error focusing tab:', error);
    }
  }

  async closeTab(tabId) {
    if (confirm('Close this tab?')) {
      try {
        await chrome.tabs.remove(tabId);
        await this.loadTabs();
        await this.updateStatistics();
      } catch (error) {
        console.error('Error closing tab:', error);
      }
    }
  }

  async performBulkOperation(operation) {
    let tabIds;
    if (this.selectedTabs.size > 0) {
      tabIds = Array.from(this.selectedTabs);
    } else {
      // Get all tabs based on current filter
      const filterOptions = this.getFilterOptions();
      const tabs = await this.queryTabs(filterOptions);
      tabIds = tabs.map(tab => tab.id);
    }

    if (tabIds.length === 0) {
      alert('No tabs to perform operation on');
      return;
    }

    try {
      const results = await this.performTabOperation(tabIds, operation);
      const successCount = results.filter(r => r.success).length;
      
      alert(`Operation completed: ${successCount}/${tabIds.length} tabs successful`);
      
      // Refresh display
      await this.loadTabs();
      await this.updateStatistics();
      this.selectedTabs.clear();
      
    } catch (error) {
      alert(`Error performing operation: ${error.message}`);
    }
  }

  async updateStatistics() {
    try {
      const tabs = await this.queryTabs({});
      const statsElement = document.getElementById('stats');
      
      if (!statsElement) return;
      
      // Calculate statistics
      const uniqueDomains = new Set();
      tabs.forEach(tab => {
        try {
          const url = new URL(tab.url);
          uniqueDomains.add(url.hostname);
        } catch {
          // Ignore invalid URLs
        }
      });
      
      const pinnedTabs = tabs.filter(tab => tab.pinned).length;
      
      statsElement.innerHTML = `
        <span>📊 ${tabs.length} tabs</span>
        <span>🏠 ${uniqueDomains.size} domains</span>
        <span>📌 ${pinnedTabs} pinned</span>
      `;
    } catch (error) {
      console.error('Error updating statistics:', error);
    }
  }

  async exportTabList() {
    try {
      const tabs = await this.queryTabs({});
      const exportData = tabs.map(tab => ({
        title: tab.title,
        url: tab.url,
        windowId: tab.windowId,
        pinned: tab.pinned,
        lastAccessed: new Date().toISOString()
      }));

      const blob = new Blob([JSON.stringify(exportData, null, 2)], { 
        type: 'application/json' 
      });
      
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `edge-tabs-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      
      alert(`Exported ${tabs.length} tabs`);
      
    } catch (error) {
      alert(`Error exporting tabs: ${error.message}`);
    }
  }

  async closeDuplicateTabs() {
    try {
      const tabs = await this.queryTabs({});
      const urlMap = new Map();
      const duplicates = [];

      // Find duplicate URLs
      tabs.forEach(tab => {
        if (urlMap.has(tab.url)) {
          duplicates.push(tab.id);
        } else {
          urlMap.set(tab.url, tab.id);
        }
      });

      if (duplicates.length === 0) {
        alert('No duplicate tabs found');
        return;
      }

      if (confirm(`Close ${duplicates.length} duplicate tab(s)?`)) {
        const results = await this.performTabOperation(duplicates, 'close');
        const closedCount = results.filter(r => r.success).length;
        
        alert(`Closed ${closedCount} duplicate tab(s)`);
        await this.loadTabs();
        await this.updateStatistics();
      }
      
    } catch (error) {
      alert(`Error closing duplicates: ${error.message}`);
    }
  }

  async groupSimilarTabs() {
    try {
      const tabs = await this.queryTabs({ currentWindow: true });
      const domainGroups = new Map();

      // Group tabs by domain
      tabs.forEach(tab => {
        const domain = this.extractDomain(tab.url);
        if (!domainGroups.has(domain)) {
          domainGroups.set(domain, []);
        }
        domainGroups.get(domain).push(tab.id);
      });

      // Create groups for domains with multiple tabs
      let groupsCreated = 0;
      for (const [domain, tabIds] of domainGroups) {
        if (tabIds.length > 1) {
          try {
            const groupId = await chrome.tabs.group({ tabIds });
            await chrome.tabGroups.update(groupId, { 
              title: domain, 
              color: 'blue' 
            });
            groupsCreated++;
          } catch (error) {
            console.error(`Error grouping tabs for ${domain}:`, error);
          }
        }
      }

      if (groupsCreated > 0) {
        alert(`Created ${groupsCreated} tab group(s)`);
        await this.loadTabs();
      } else {
        alert('No tab groups created (need multiple tabs from same domain)');
      }
      
    } catch (error) {
      alert(`Error grouping tabs: ${error.message}`);
    }
  }

  // Enhanced export methods - moved from EnhancedPopupManager
  async exportTabsWithOptions() {
    // Create export options dialog
    const options = await this.showExportDialog();
    if (!options) return;
    
    await this.performExport(options);
  }
  
  async showExportDialog() {
  return new Promise((resolve) => {
    // Create a more compact, popup-friendly dialog
    const dialog = document.createElement('div');
    dialog.className = 'export-dialog';
    dialog.innerHTML = `
      <div class="dialog-overlay"></div>
      <div class="dialog-container">
        <div class="dialog-header">
          <h3>Export Options</h3>
          <button class="close-btn" id="exportCancel">×</button>
        </div>
        
        <div class="dialog-body">
          <!-- Compact format selection -->
          <div class="dialog-section">
            <label class="section-label">Format:</label>
            <div class="format-grid">
              <label class="format-option">
                <input type="checkbox" id="exportFormatJson" checked>
                <span>JSON</span>
              </label>
              <label class="format-option">
                <input type="checkbox" id="exportFormatTxt">
                <span>TXT</span>
              </label>
              <label class="format-option">
                <input type="checkbox" id="exportFormatHtml">
                <span>HTML</span>
              </label>
              <label class="format-option">
                <input type="checkbox" id="exportFormatMarkdown">
                <span>MD</span>
              </label>
            </div>
          </div>
          
          <!-- Options in a compact grid -->
          <div class="dialog-section">
            <label class="section-label">Options:</label>
            <div class="options-grid">
              <label class="option-checkbox">
                <input type="checkbox" id="includeMetadata" checked>
                <span>Metadata</span>
              </label>
              <label class="option-checkbox">
                <input type="checkbox" id="includeFavicons">
                <span>Favicons</span>
              </label>
              <label class="option-checkbox">
                <input type="checkbox" id="groupByWindow" checked>
                <span>Group by Window</span>
              </label>
              <label class="option-checkbox">
                <input type="checkbox" id="includePinned" checked>
                <span>Include Pinned</span>
              </label>
            </div>
          </div>
          
          <!-- Filename input -->
          <div class="dialog-section">
            <label class="section-label" for="exportFileName">Filename:</label>
            <input type="text" id="exportFileName" value="edge-tabs-${new Date().toISOString().slice(0, 10)}">
          </div>
        </div>
        
        <div class="dialog-footer">
          <button id="dialogExportCancel" class="btn-secondary">Cancel</button>
          <button id="dialogExportConfirm" class="btn-primary">Export Now</button>
        </div>
      </div>
    `;
    
    // Add optimized styles for popup
    const style = document.createElement('style');
    style.textContent = `
      .export-dialog {
        position: fixed;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        z-index: 10000;
        display: flex;
        align-items: center;
        justify-content: center;
      }
      
      .dialog-overlay {
        position: absolute;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        background: rgba(0, 0, 0, 0.5);
      }
      
      .dialog-container {
        position: relative;
        background: white;
        border-radius: 8px;
        box-shadow: 0 4px 20px rgba(0, 0, 0, 0.15);
        width: 90%;
        max-width: 400px;
        max-height: 80vh;
        display: flex;
        flex-direction: column;
        overflow: hidden;
      }
      
      .dialog-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 16px 20px;
        background: #0078d4;
        color: white;
      }
      
      .dialog-header h3 {
        margin: 0;
        font-size: 16px;
        font-weight: 600;
      }
      
      .close-btn {
        background: none;
        border: none;
        color: white;
        font-size: 24px;
        cursor: pointer;
        padding: 0;
        width: 24px;
        height: 24px;
        line-height: 1;
      }
      
      .dialog-body {
        padding: 20px;
        overflow-y: auto;
        flex: 1;
      }
      
      .dialog-section {
        margin-bottom: 20px;
      }
      
      .section-label {
        display: block;
        margin-bottom: 8px;
        font-weight: 600;
        color: #323130;
        font-size: 14px;
      }
      
      .format-grid {
        display: grid;
        grid-template-columns: repeat(2, 1fr);
        gap: 8px;
        margin-bottom: 12px;
      }
      
      .format-option {
        display: flex;
        align-items: center;
        padding: 8px 12px;
        background: #f3f2f1;
        border-radius: 4px;
        cursor: pointer;
        font-size: 13px;
      }
      
      .format-option:hover {
        background: #edebe9;
      }
      
      .format-option input {
        margin-right: 8px;
      }
      
      .options-grid {
        display: grid;
        grid-template-columns: repeat(2, 1fr);
        gap: 8px;
      }
      
      .option-checkbox {
        display: flex;
        align-items: center;
        font-size: 13px;
        cursor: pointer;
      }
      
      .option-checkbox input {
        margin-right: 6px;
      }
      
      #exportFileName {
        width: 100%;
        padding: 8px 12px;
        border: 1px solid #8a8886;
        border-radius: 4px;
        font-size: 14px;
        box-sizing: border-box;
      }
      
      .dialog-footer {
        display: flex;
        justify-content: flex-end;
        gap: 12px;
        padding: 16px 20px;
        background: #faf9f8;
        border-top: 1px solid #edebe9;
      }
      
      .dialog-footer button {
        padding: 8px 16px;
        font-size: 14px;
        min-width: 80px;
      }
      
      /* Ensure the dialog stays within popup bounds */
      @media (max-height: 500px) {
        .dialog-container {
          max-height: 90vh;
        }
        
        .dialog-body {
          padding: 16px;
        }
        
        .dialog-section {
          margin-bottom: 16px;
        }
        
        .format-grid,
        .options-grid {
          grid-template-columns: 1fr;
        }
      }
    `;
    
    document.body.appendChild(style);
    document.body.appendChild(dialog);
    
    // Handle cancel events (both close button and cancel button)
    const cancelHandler = () => {
      dialog.remove();
      style.remove();
      resolve(null);
    };
    
    dialog.querySelector('#exportCancel').addEventListener('click', cancelHandler);
    dialog.querySelector('#dialogExportCancel').addEventListener('click', cancelHandler);
    
    // Handle export confirmation
    dialog.querySelector('#dialogExportConfirm').addEventListener('click', () => {
      const options = {
        formats: {
          json: dialog.querySelector('#exportFormatJson').checked,
          txt: dialog.querySelector('#exportFormatTxt').checked,
          html: dialog.querySelector('#exportFormatHtml').checked,
          markdown: dialog.querySelector('#exportFormatMarkdown').checked
        },
        includeMetadata: dialog.querySelector('#includeMetadata').checked,
        includeFavicons: dialog.querySelector('#includeFavicons').checked,
        groupByWindow: dialog.querySelector('#groupByWindow').checked,
        includePinned: dialog.querySelector('#includePinned').checked,
        fileName: dialog.querySelector('#exportFileName').value
      };
      
      dialog.remove();
      style.remove();
      resolve(options);
    });
    
    // Close on overlay click
    dialog.querySelector('.dialog-overlay').addEventListener('click', cancelHandler);
    
    // Prevent clicks in dialog from closing
    dialog.querySelector('.dialog-container').addEventListener('click', (e) => {
      e.stopPropagation();
    });
  });
}
  
  async performExport(options) {
    try {
      // Get all tabs using our helper method
      const tabs = await this.queryTabs({});
      
      // Filter out pinned tabs if needed
      const filteredTabs = options.includePinned 
        ? tabs 
        : tabs.filter(tab => !tab.pinned);
      
      // Group by window if needed
      const groupedTabs = options.groupByWindow 
        ? this.groupTabsByWindow(filteredTabs)
        : { 'All Windows': filteredTabs };
      
      // Export in each selected format
      const exports = [];
      
      if (options.formats.json) {
        exports.push(this.exportAsJSON(groupedTabs, options));
      }
      
      if (options.formats.txt) {
        exports.push(this.exportAsText(groupedTabs, options));
      }
      
      if (options.formats.html) {
        exports.push(this.exportAsHTML(groupedTabs, options));
      }
      
      if (options.formats.markdown) {
        exports.push(this.exportAsMarkdown(groupedTabs, options));
      }
      
      // Show completion message
      this.showExportCompleteMessage(exports.length);
      
    } catch (error) {
      console.error('Export error:', error);
      alert(`Export failed: ${error.message}`);
    }
  }
  
  groupTabsByWindow(tabs) {
    const groups = {};
    tabs.forEach(tab => {
      const windowId = tab.windowId || 'unknown';
      if (!groups[windowId]) {
        groups[windowId] = [];
      }
      groups[windowId].push(tab);
    });
    return groups;
  }
  
  exportAsJSON(tabGroups, options) {
    const exportData = {
      metadata: options.includeMetadata ? {
        exportDate: new Date().toISOString(),
        totalTabs: Object.values(tabGroups).flat().length,
        totalWindows: Object.keys(tabGroups).length,
        extensionVersion: '1.0.0'
      } : null,
      tabGroups: {}
    };
    
    Object.entries(tabGroups).forEach(([windowId, tabs]) => {
      exportData.tabGroups[windowId] = tabs.map(tab => ({
        title: tab.title,
        url: tab.url,
        ...(options.includeFavicons && { favIconUrl: tab.favIconUrl }),
        ...(options.includeMetadata && {
          id: tab.id,
          pinned: tab.pinned,
          active: tab.active,
          audible: tab.audible,
          muted: tab.mutedInfo?.muted
        })
      }));
    });
    
    this.downloadFile(
      `${options.fileName}.json`,
      JSON.stringify(exportData, null, 2),
      'application/json'
    );
  }
  
  exportAsText(tabGroups, options) {
    let text = '';
    
    if (options.includeMetadata) {
      text += `Edge Tab Export\n`;
      text += `Exported: ${new Date().toLocaleString()}\n`;
      text += `Total tabs: ${Object.values(tabGroups).flat().length}\n`;
      text += `Total windows: ${Object.keys(tabGroups).length}\n`;
      text += '='.repeat(50) + '\n\n';
    }
    
    Object.entries(tabGroups).forEach(([windowId, tabs], index) => {
      text += `Window ${index + 1} (${tabs.length} tabs):\n`;
      text += '-'.repeat(40) + '\n';
      
      tabs.forEach((tab, tabIndex) => {
        text += `${tabIndex + 1}. ${tab.title}\n`;
        text += `   ${tab.url}\n`;
        if (options.includeFavicons && tab.favIconUrl) {
          text += `   Favicon: ${tab.favIconUrl}\n`;
        }
        if (options.includeMetadata) {
          const flags = [];
          if (tab.pinned) flags.push('📌');
          if (tab.active) flags.push('⭐');
          if (tab.audible) flags.push('🔊');
          if (flags.length > 0) {
            text += `   ${flags.join(' ')}\n`;
          }
        }
        text += '\n';
      });
      text += '\n';
    });
    
    this.downloadFile(
      `${options.fileName}.txt`,
      text,
      'text/plain'
    );
  }
  
  exportAsHTML(tabGroups, options) {
    let html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>Edge Tabs Export</title>
  <style>
    body { font-family: 'Segoe UI', system-ui, sans-serif; margin: 40px; }
    .header { background: #0078d4; color: white; padding: 20px; border-radius: 8px; }
    .window { margin: 30px 0; border: 1px solid #ddd; border-radius: 6px; padding: 20px; }
    .window-title { color: #0078d4; border-bottom: 2px solid #0078d4; padding-bottom: 10px; }
    .tab { margin: 15px 0; padding: 15px; background: #f8f9fa; border-radius: 4px; }
    .tab-title { font-weight: bold; font-size: 16px; }
    .tab-url { color: #605e5c; font-size: 14px; margin: 5px 0; }
    .tab-meta { font-size: 12px; color: #8a8886; margin-top: 5px; }
    .favicon { width: 16px; height: 16px; vertical-align: middle; margin-right: 8px; }
    .badge { display: inline-block; padding: 2px 8px; background: #e1e1e1; border-radius: 12px; font-size: 12px; margin-right: 5px; }
    .badge-pinned { background: #ffb900; color: black; }
    .badge-active { background: #107c10; color: white; }
    .badge-audible { background: #0078d4; color: white; }
  </style>
</head>
<body>
  <div class="header">
    <h1>📑 Edge Browser Tabs Export</h1>`;
    
    if (options.includeMetadata) {
      html += `
    <p>Exported: ${new Date().toLocaleString()}</p>
    <p>Total tabs: ${Object.values(tabGroups).flat().length} | Total windows: ${Object.keys(tabGroups).length}</p>`;
    }
    
    html += `
  </div>`;
    
    Object.entries(tabGroups).forEach(([windowId, tabs], index) => {
      html += `
  <div class="window">
    <h2 class="window-title">🌐 Window ${index + 1} (${tabs.length} tabs)</h2>`;
      
      tabs.forEach(tab => {
        html += `
    <div class="tab">
      <div class="tab-title">`;
        
        if (options.includeFavicons && tab.favIconUrl) {
          html += `<img src="${tab.favIconUrl}" class="favicon" onerror="this.style.display='none'">`;
        }
        
        html += `${tab.title}</div>
      <div class="tab-url"><a href="${tab.url}" target="_blank">${tab.url}</a></div>`;
        
        if (options.includeMetadata) {
          html += `<div class="tab-meta">`;
          if (tab.pinned) html += `<span class="badge badge-pinned">📌 Pinned</span>`;
          if (tab.active) html += `<span class="badge badge-active">⭐ Active</span>`;
          if (tab.audible) html += `<span class="badge badge-audible">🔊 Audible</span>`;
          html += `</div>`;
        }
        
        html += `
    </div>`;
      });
      
      html += `
  </div>`;
    });
    
    html += `
</body>
</html>`;
    
    this.downloadFile(
      `${options.fileName}.html`,
      html,
      'text/html'
    );
  }
  
  exportAsMarkdown(tabGroups, options) {
    let markdown = '';
    
    if (options.includeMetadata) {
      markdown += `# Edge Browser Tabs Export\n\n`;
      markdown += `**Exported:** ${new Date().toLocaleString()}\n`;
      markdown += `**Total tabs:** ${Object.values(tabGroups).flat().length}\n`;
      markdown += `**Total windows:** ${Object.keys(tabGroups).length}\n\n`;
      markdown += '---\n\n';
    }
    
    Object.entries(tabGroups).forEach(([windowId, tabs], index) => {
      markdown += `## Window ${index + 1} (${tabs.length} tabs)\n\n`;
      
      tabs.forEach((tab, tabIndex) => {
        const prefix = tab.pinned ? '📌 ' : '';
        markdown += `${tabIndex + 1}. **${prefix}${tab.title}**\n`;
        markdown += `   [${tab.url}](${tab.url})\n`;
        
        if (options.includeMetadata) {
          const meta = [];
          if (tab.active) meta.push('⭐ Active');
          if (tab.audible) meta.push('🔊 Audible');
          if (meta.length > 0) {
            markdown += `   *${meta.join(' | ')}*\n`;
          }
        }
        markdown += '\n';
      });
      
      markdown += '\n';
    });
    
    this.downloadFile(
      `${options.fileName}.md`,
      markdown,
      'text/markdown'
    );
  }
  
  downloadFile(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }
  
  showExportCompleteMessage(count) {
    const message = document.createElement('div');
    message.className = 'export-complete-message';
    message.innerHTML = `
      <div style="
        position: fixed;
        top: 20px;
        right: 20px;
        background: #107c10;
        color: white;
        padding: 12px 20px;
        border-radius: 6px;
        box-shadow: 0 4px 12px rgba(0,0,0,0.2);
        z-index: 10000;
      ">
        ✅ Exported ${count} file${count > 1 ? 's' : ''} successfully!
      </div>
    `;
    
    document.body.appendChild(message);
    
    setTimeout(() => {
      message.remove();
    }, 3000);
  }
}

// Initialize popup when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
  new PopupManager();
});