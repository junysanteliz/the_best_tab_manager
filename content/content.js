// content/content.js
// This script runs in the context of web pages

// Tab Manager Content Script
class TabManagerContent {
    constructor() {
        this.initialize();
    }

    initialize() {
        console.log('Tab Manager content script loaded');
        
        // Listen for messages from background or popup
        chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
            switch (request.action) {
                case 'GET_PAGE_INFO':
                    sendResponse(this.getPageInfo());
                    break;
                    
                case 'EXTRACT_CONTENT':
                    sendResponse(this.extractContent(request.config));
                    break;
                    
                case 'HIGHLIGHT_ELEMENTS':
                    this.highlightElements(request.selectors);
                    sendResponse({ success: true });
                    break;
                    
                case 'COUNT_ELEMENTS':
                    sendResponse(this.countElements(request.selector));
                    break;
                    
                case 'GET_SCROLL_POSITION':
                    sendResponse(this.getScrollPosition());
                    break;
                    
                case 'SCROLL_TO_POSITION':
                    this.scrollToPosition(request.position);
                    sendResponse({ success: true });
                    break;
                    
                default:
                    sendResponse({ error: 'Unknown action' });
            }
            return true; // Keep message channel open for async response
        });

        // Inject custom styles for highlighting
        this.injectStyles();
    }

    getPageInfo() {
        return {
            url: window.location.href,
            title: document.title,
            domain: window.location.hostname,
            protocol: window.location.protocol,
            path: window.location.pathname,
            query: window.location.search,
            hash: window.location.hash,
            referrer: document.referrer,
            timestamp: Date.now(),
            language: document.documentElement.lang || 'unknown',
            charset: document.characterSet || 'unknown',
            doctype: document.doctype ? document.doctype.name : 'unknown',
            description: this.getMetaDescription(),
            keywords: this.getMetaKeywords(),
            author: this.getMetaAuthor(),
            viewport: this.getMetaViewport(),
            robots: this.getMetaRobots(),
            links: this.countLinks(),
            images: this.countImages(),
            scripts: this.countScripts(),
            stylesheets: this.countStylesheets(),
            forms: this.countForms(),
            wordCount: this.countWords(),
            characterCount: this.countCharacters(),
            readingTime: this.calculateReadingTime()
        };
    }

    extractContent(config = {}) {
        const {
            includeText = true,
            includeLinks = true,
            includeImages = false,
            maxLength = 10000,
            selector = 'body'
        } = config;

        const element = document.querySelector(selector) || document.body;
        const content = {
            text: includeText ? this.extractText(element, maxLength) : '',
            links: includeLinks ? this.extractLinks(element) : [],
            images: includeImages ? this.extractImages(element) : [],
            html: element.innerHTML.substring(0, maxLength * 2)
        };

        return content;
    }

    extractText(element, maxLength) {
        const text = element.textContent || element.innerText || '';
        // Clean up text
        const cleaned = text
            .replace(/\s+/g, ' ')
            .replace(/\n+/g, '\n')
            .trim();
        
        return cleaned.length > maxLength 
            ? cleaned.substring(0, maxLength) + '...' 
            : cleaned;
    }

    extractLinks(element) {
        const links = Array.from(element.getElementsByTagName('a'));
        return links.map(link => ({
            text: link.textContent.trim(),
            href: link.href,
            title: link.title,
            target: link.target
        })).filter(link => link.href && !link.href.startsWith('javascript:'));
    }

    extractImages(element) {
        const images = Array.from(element.getElementsByTagName('img'));
        return images.map(img => ({
            src: img.src,
            alt: img.alt,
            title: img.title,
            width: img.width,
            height: img.height
        })).filter(img => img.src);
    }

    highlightElements(selectors) {
        // Remove any existing highlights
        this.removeHighlights();
        
        // Add highlights
        selectors.forEach(selector => {
            const elements = document.querySelectorAll(selector);
            elements.forEach(element => {
                element.classList.add('tab-manager-highlight');
            });
        });
    }

    removeHighlights() {
        const highlighted = document.querySelectorAll('.tab-manager-highlight');
        highlighted.forEach(element => {
            element.classList.remove('tab-manager-highlight');
        });
    }

    countElements(selector) {
        const elements = document.querySelectorAll(selector || '*');
        return elements.length;
    }

    getScrollPosition() {
        return {
            x: window.scrollX || window.pageXOffset,
            y: window.scrollY || window.pageYOffset,
            maxX: document.documentElement.scrollWidth - window.innerWidth,
            maxY: document.documentElement.scrollHeight - window.innerHeight
        };
    }

    scrollToPosition(position) {
        window.scrollTo(position.x || 0, position.y || 0);
    }

    // Helper methods for page info
    getMetaDescription() {
        const meta = document.querySelector('meta[name="description"]');
        return meta ? meta.getAttribute('content') : '';
    }

    getMetaKeywords() {
        const meta = document.querySelector('meta[name="keywords"]');
        return meta ? meta.getAttribute('content') : '';
    }

    getMetaAuthor() {
        const meta = document.querySelector('meta[name="author"]');
        return meta ? meta.getAttribute('content') : '';
    }

    getMetaViewport() {
        const meta = document.querySelector('meta[name="viewport"]');
        return meta ? meta.getAttribute('content') : '';
    }

    getMetaRobots() {
        const meta = document.querySelector('meta[name="robots"]');
        return meta ? meta.getAttribute('content') : '';
    }

    countLinks() {
        return document.getElementsByTagName('a').length;
    }

    countImages() {
        return document.getElementsByTagName('img').length;
    }

    countScripts() {
        return document.getElementsByTagName('script').length;
    }

    countStylesheets() {
        return document.querySelectorAll('link[rel="stylesheet"]').length;
    }

    countForms() {
        return document.getElementsByTagName('form').length;
    }

    countWords() {
        const text = document.body.textContent || '';
        return text.split(/\s+/).filter(word => word.length > 0).length;
    }

    countCharacters() {
        const text = document.body.textContent || '';
        return text.replace(/\s+/g, '').length;
    }

    calculateReadingTime() {
        const words = this.countWords();
        const wordsPerMinute = 200; // Average reading speed
        return Math.ceil(words / wordsPerMinute);
    }

    injectStyles() {
        const style = document.createElement('style');
        style.textContent = `
            .tab-manager-highlight {
                outline: 2px solid #0078d4 !important;
                outline-offset: 2px !important;
                background-color: rgba(0, 120, 212, 0.1) !important;
                transition: all 0.3s ease !important;
            }
            
            .tab-manager-highlight:hover {
                outline-color: #106ebe !important;
                background-color: rgba(0, 120, 212, 0.2) !important;
            }
            
            .tab-manager-tooltip {
                position: fixed;
                background: #323130;
                color: white;
                padding: 8px 12px;
                border-radius: 4px;
                font-size: 12px;
                font-family: 'Segoe UI', system-ui, sans-serif;
                z-index: 999999;
                pointer-events: none;
                box-shadow: 0 2px 8px rgba(0,0,0,0.3);
                max-width: 300px;
                word-wrap: break-word;
            }
        `;
        document.head.appendChild(style);
    }

    // Utility method to show tooltip
    showTooltip(text, x, y) {
        this.removeTooltip();
        
        const tooltip = document.createElement('div');
        tooltip.className = 'tab-manager-tooltip';
        tooltip.textContent = text;
        tooltip.style.left = x + 'px';
        tooltip.style.top = y + 'px';
        
        document.body.appendChild(tooltip);
        this.currentTooltip = tooltip;
        
        // Remove tooltip after 3 seconds
        setTimeout(() => this.removeTooltip(), 3000);
    }

    removeTooltip() {
        if (this.currentTooltip) {
            this.currentTooltip.remove();
            this.currentTooltip = null;
        }
    }
}

// Initialize when script loads
const tabManagerContent = new TabManagerContent();

// Export for testing
if (typeof module !== 'undefined' && module.exports) {
    module.exports = TabManagerContent;
}