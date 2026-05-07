// Skool Video Downloader - Content Script
// Runs on skool.com pages to detect video streams via multiple methods

(function() {
  'use strict';
  
  const DETECTED_URLS = new Set();
  
  // ═══════════════════════════════════════════
  // METHOD 1: PerformanceObserver
  // Watches for network resource loads matching m3u8
  // ═══════════════════════════════════════════
  try {
    const observer = new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        if (entry.name && entry.name.includes('.m3u8')) {
          reportStream(entry.name);
        }
      }
    });
    observer.observe({ entryTypes: ['resource'] });
  } catch (e) {
    console.log('[Skool DL] PerformanceObserver not available');
  }
  
  // ═══════════════════════════════════════════
  // METHOD 2: XMLHttpRequest Interception
  // Monkey-patches XHR to catch m3u8 fetches
  // ═══════════════════════════════════════════
  const originalXHROpen = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function(method, url, ...args) {
    if (url && typeof url === 'string' && url.includes('.m3u8')) {
      reportStream(url);
    }
    return originalXHROpen.call(this, method, url, ...args);
  };
  
  // ═══════════════════════════════════════════
  // METHOD 3: Fetch Interception
  // Monkey-patches fetch to catch m3u8 requests
  // ═══════════════════════════════════════════
  const originalFetch = window.fetch;
  window.fetch = function(input, init) {
    const url = typeof input === 'string' ? input : input?.url;
    if (url && url.includes('.m3u8')) {
      reportStream(url);
    }
    return originalFetch.call(this, input, init);
  };
  
  // ═══════════════════════════════════════════
  // METHOD 4: DOM Observer for Video Elements
  // Watches for video/source elements being added
  // ═══════════════════════════════════════════
  const domObserver = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      for (const node of mutation.addedNodes) {
        if (node.nodeType !== 1) continue;
        
        // Check video elements
        if (node.tagName === 'VIDEO') {
          checkVideoElement(node);
        }
        
        // Check source elements
        if (node.tagName === 'SOURCE') {
          const src = node.getAttribute('src');
          if (src && src.includes('.m3u8')) {
            reportStream(src);
          }
        }
        
        // Check child video elements
        const videos = node.querySelectorAll?.('video');
        if (videos) {
          videos.forEach(checkVideoElement);
        }
      }
    }
  });
  
  // Start observing once DOM is ready
  if (document.body) {
    domObserver.observe(document.body, { childList: true, subtree: true });
  } else {
    document.addEventListener('DOMContentLoaded', () => {
      domObserver.observe(document.body, { childList: true, subtree: true });
    });
  }
  
  function checkVideoElement(video) {
    if (video.src && video.src.includes('.m3u8')) {
      reportStream(video.src);
    }
    const sources = video.querySelectorAll('source');
    sources.forEach(source => {
      const src = source.getAttribute('src');
      if (src && src.includes('.m3u8')) {
        reportStream(src);
      }
    });
  }
  
  // ═══════════════════════════════════════════
  // Stream Reporting
  // ═══════════════════════════════════════════
  function reportStream(url) {
    const baseUrl = url.split('?')[0];
    if (DETECTED_URLS.has(baseUrl)) return;
    DETECTED_URLS.add(baseUrl);
    
    // Get page title for context
    const title = document.title || '';
    
    // Send to background service worker
    chrome.runtime.sendMessage({
      action: 'streamFromContent',
      url: url,
      title: title
    }).catch(() => {});
    
    // Show overlay notification
    showDetectionOverlay(url);
    
    console.log(`[Skool DL] Stream detected: ${baseUrl}`);
  }
  
  // ═══════════════════════════════════════════
  // UI: Detection Overlay
  // ═══════════════════════════════════════════
  let overlayTimeout = null;
  
  function showDetectionOverlay(url) {
    // Remove existing overlay
    const existing = document.getElementById('skool-dl-overlay');
    if (existing) existing.remove();
    if (overlayTimeout) clearTimeout(overlayTimeout);
    
    const overlay = document.createElement('div');
    overlay.id = 'skool-dl-overlay';
    overlay.innerHTML = `
      <div class="skool-dl-toast">
        <div class="skool-dl-toast-icon">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
            <polyline points="7 10 12 15 17 10"/>
            <line x1="12" y1="15" x2="12" y2="3"/>
          </svg>
        </div>
        <div class="skool-dl-toast-text">
          <strong>Video Stream Detected</strong>
          <span>Click the extension icon to download</span>
        </div>
        <button class="skool-dl-toast-close" id="skool-dl-close">&times;</button>
      </div>
    `;
    
    document.body.appendChild(overlay);
    
    // Auto-hide after 5 seconds
    overlayTimeout = setTimeout(() => {
      overlay.style.opacity = '0';
      setTimeout(() => overlay.remove(), 300);
    }, 5000);
    
    document.getElementById('skool-dl-close')?.addEventListener('click', () => {
      overlay.remove();
    });
  }
  
  // Listen for messages from background
  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'streamDetected') {
      // Background detected a stream for this tab
      showDetectionOverlay(request.stream.url);
    }
    sendResponse({ received: true });
  });
  
  // ═══════════════════════════════════════════
  // Initial Scan: Check existing video elements
  // ═══════════════════════════════════════════
  document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('video').forEach(checkVideoElement);
  });
  
})();
