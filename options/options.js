// options/options.js
class OptionsManager {
    constructor() {
        this.defaultSettings = this.getDefaultSettings();
        this.initialize();
    }

    getDefaultSettings() {
        return {
            // General
            defaultView: 'all',
            refreshInterval: 5,
            autoRefresh: true,
            showFavicons: true,
            
            // Display
            itemsPerPage: 20,
            compactMode: false,
            showUrl: true,
            highlightColor: '#0078d4',
            
            // Bulk Operations
            confirmBeforeClose: true,
            closeProtected: true,
            reloadAllConfirmation: true,
            
            // Keyboard
            enableKeyboardNav: true,
            
            // Data Management
            saveSessionHistory: false,
            historyRetention: 30,
            exportWithTimestamp: true
        };
    }

    async initialize() {
        this.bindEvents();
        await this.loadSettings();
        this.updateColorPreview();
    }

    bindEvents() {
        // Save button
        document.getElementById('saveBtn').addEventListener('click', () => {
            this.saveSettings();
        });

        // Reset button
        document.getElementById('resetBtn').addEventListener('click', () => {
            if (confirm('Reset all settings to defaults?')) {
                this.resetSettings();
            }
        });

        // Export settings button
        document.getElementById('exportSettingsBtn').addEventListener('click', () => {
            this.exportSettings();
        });

        // Import settings button
        document.getElementById('importSettingsBtn').addEventListener('click', () => {
            this.importSettings();
        });

        // Clear data button
        document.getElementById('clearDataBtn').addEventListener('click', () => {
            this.clearData();
        });

        // Color picker
        document.getElementById('highlightColor').addEventListener('input', (e) => {
            this.updateColorPreview(e.target.value);
        });

        // Color preview click
        document.getElementById('colorPreview').addEventListener('click', () => {
            document.getElementById('highlightColor').click();
        });
    }

    async loadSettings() {
        try {
            const result = await chrome.storage.sync.get('settings');
            const settings = result.settings || {};
            
            // Merge with defaults
            const mergedSettings = { ...this.defaultSettings, ...settings };
            
            // Populate form fields
            this.populateForm(mergedSettings);
            
            console.log('Settings loaded:', mergedSettings);
        } catch (error) {
            console.error('Error loading settings:', error);
            this.showMessage('Error loading settings', 'error');
            this.populateForm(this.defaultSettings);
        }
    }

    populateForm(settings) {
        // General settings
        document.getElementById('defaultView').value = settings.defaultView;
        document.getElementById('refreshInterval').value = settings.refreshInterval;
        document.getElementById('autoRefresh').checked = settings.autoRefresh;
        document.getElementById('showFavicons').checked = settings.showFavicons;
        
        // Display settings
        document.getElementById('itemsPerPage').value = settings.itemsPerPage;
        document.getElementById('compactMode').checked = settings.compactMode;
        document.getElementById('showUrl').checked = settings.showUrl;
        document.getElementById('highlightColor').value = settings.highlightColor;
        
        // Bulk operations
        document.getElementById('confirmBeforeClose').checked = settings.confirmBeforeClose;
        document.getElementById('closeProtected').checked = settings.closeProtected;
        document.getElementById('reloadAllConfirmation').checked = settings.reloadAllConfirmation;
        
        // Keyboard settings
        document.getElementById('enableKeyboardNav').checked = settings.enableKeyboardNav;
        
        // Data management
        document.getElementById('saveSessionHistory').checked = settings.saveSessionHistory;
        document.getElementById('historyRetention').value = settings.historyRetention;
        document.getElementById('exportWithTimestamp').checked = settings.exportWithTimestamp;
    }

    updateColorPreview(color = null) {
        const preview = document.getElementById('colorPreview');
        const colorInput = document.getElementById('highlightColor');
        const currentColor = color || colorInput.value;
        
        preview.style.backgroundColor = currentColor;
    }

    collectFormData() {
        return {
            // General
            defaultView: document.getElementById('defaultView').value,
            refreshInterval: parseInt(document.getElementById('refreshInterval').value) || 5,
            autoRefresh: document.getElementById('autoRefresh').checked,
            showFavicons: document.getElementById('showFavicons').checked,
            
            // Display
            itemsPerPage: parseInt(document.getElementById('itemsPerPage').value) || 20,
            compactMode: document.getElementById('compactMode').checked,
            showUrl: document.getElementById('showUrl').checked,
            highlightColor: document.getElementById('highlightColor').value,
            
            // Bulk Operations
            confirmBeforeClose: document.getElementById('confirmBeforeClose').checked,
            closeProtected: document.getElementById('closeProtected').checked,
            reloadAllConfirmation: document.getElementById('reloadAllConfirmation').checked,
            
            // Keyboard
            enableKeyboardNav: document.getElementById('enableKeyboardNav').checked,
            
            // Data Management
            saveSessionHistory: document.getElementById('saveSessionHistory').checked,
            historyRetention: parseInt(document.getElementById('historyRetention').value) || 30,
            exportWithTimestamp: document.getElementById('exportWithTimestamp').checked
        };
    }

    validateSettings(settings) {
        const errors = [];
        
        if (settings.refreshInterval < 1 || settings.refreshInterval > 60) {
            errors.push('Refresh interval must be between 1 and 60 seconds');
        }
        
        if (settings.itemsPerPage < 5 || settings.itemsPerPage > 50) {
            errors.push('Items per page must be between 5 and 50');
        }
        
        if (settings.historyRetention < 1 || settings.historyRetention > 365) {
            errors.push('History retention must be between 1 and 365 days');
        }
        
        // Validate color
        const colorRegex = /^#([0-9A-F]{3}){1,2}$/i;
        if (!colorRegex.test(settings.highlightColor)) {
            errors.push('Invalid color format');
        }
        
        return errors;
    }

    async saveSettings() {
        try {
            const settings = this.collectFormData();
            const errors = this.validateSettings(settings);
            
            if (errors.length > 0) {
                this.showMessage(errors.join('<br>'), 'error');
                return;
            }
            
            // Save to storage
            await chrome.storage.sync.set({ settings });
            
            // Notify background script about settings change
            chrome.runtime.sendMessage({
                action: 'SETTINGS_UPDATED',
                settings: settings
            });
            
            this.showMessage('Settings saved successfully!', 'success');
            console.log('Settings saved:', settings);
            
        } catch (error) {
            console.error('Error saving settings:', error);
            this.showMessage('Error saving settings: ' + error.message, 'error');
        }
    }

    async resetSettings() {
        try {
            // Clear settings from storage
            await chrome.storage.sync.remove('settings');
            
            // Reset form to defaults
            this.populateForm(this.defaultSettings);
            this.updateColorPreview();
            
            // Notify background script
            chrome.runtime.sendMessage({
                action: 'SETTINGS_UPDATED',
                settings: this.defaultSettings
            });
            
            this.showMessage('Settings reset to defaults', 'success');
            console.log('Settings reset to defaults');
            
        } catch (error) {
            console.error('Error resetting settings:', error);
            this.showMessage('Error resetting settings', 'error');
        }
    }

    async exportSettings() {
        try {
            const result = await chrome.storage.sync.get('settings');
            const settings = result.settings || this.defaultSettings;
            
            const exportData = {
                version: '1.0',
                exportDate: new Date().toISOString(),
                extension: 'Edge Tab Manager',
                settings: settings
            };
            
            const blob = new Blob([JSON.stringify(exportData, null, 2)], {
                type: 'application/json'
            });
            
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `tab-manager-settings-${new Date().toISOString().slice(0, 10)}.json`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
            
            this.showMessage('Settings exported successfully', 'success');
            
        } catch (error) {
            console.error('Error exporting settings:', error);
            this.showMessage('Error exporting settings', 'error');
        }
    }

    importSettings() {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = '.json';
        
        input.onchange = async (e) => {
            const file = e.target.files[0];
            if (!file) return;
            
            try {
                const text = await file.text();
                const importData = JSON.parse(text);
                
                // Validate import data
                if (!importData.settings || importData.extension !== 'Edge Tab Manager') {
                    throw new Error('Invalid settings file');
                }
                
                // Validate imported settings
                const errors = this.validateSettings(importData.settings);
                if (errors.length > 0) {
                    this.showMessage('Invalid settings: ' + errors.join(', '), 'error');
                    return;
                }
                
                // Save imported settings
                await chrome.storage.sync.set({ settings: importData.settings });
                
                // Update form
                this.populateForm(importData.settings);
                this.updateColorPreview();
                
                // Notify background script
                chrome.runtime.sendMessage({
                    action: 'SETTINGS_UPDATED',
                    settings: importData.settings
                });
                
                this.showMessage('Settings imported successfully', 'success');
                console.log('Settings imported:', importData.settings);
                
            } catch (error) {
                console.error('Error importing settings:', error);
                this.showMessage('Error importing settings: ' + error.message, 'error');
            }
        };
        
        input.click();
    }

    async clearData() {
        if (!confirm('Are you sure you want to clear all extension data? This cannot be undone.')) {
            return;
        }
        
        if (!confirm('This will delete all settings, session history, and other data. Are you absolutely sure?')) {
            return;
        }
        
        try {
            // Clear all storage
            await chrome.storage.sync.clear();
            await chrome.storage.local.clear();
            
            // Reset to defaults
            this.populateForm(this.defaultSettings);
            this.updateColorPreview();
            
            this.showMessage('All data cleared successfully', 'success');
            console.log('All extension data cleared');
            
        } catch (error) {
            console.error('Error clearing data:', error);
            this.showMessage('Error clearing data', 'error');
        }
    }

    showMessage(text, type = 'info') {
        const messageDiv = document.getElementById('statusMessage');
        messageDiv.innerHTML = text;
        messageDiv.className = `status-message status-${type}`;
        messageDiv.style.display = 'block';
        
        // Auto-hide after 5 seconds
        setTimeout(() => {
            messageDiv.style.display = 'none';
        }, 5000);
    }
}

// Initialize options page
document.addEventListener('DOMContentLoaded', () => {
    new OptionsManager();
});