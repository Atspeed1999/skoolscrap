// Skool Video Downloader - Background Service Worker
// Intercepts m3u8 HLS stream requests from Mux on Skool pages

const detectedStreams = new Map(); // tabId -> [{url, timestamp, title}]

// Listen for m3u8 requests on Skool/Mux domains
chrome.webRequest.onBeforeRequest.addListener(
  (details) => {
    const url = details.url;
    
    // Filter for m3u8 master playlists (not segment playlists)
    if (url.includes('.m3u8') && !url.includes('/segment')) {
      const tabId = details.tabId;
      if (tabId < 0) return;
      
      if (!detectedStreams.has(tabId)) {
        detectedStreams.set(tabId, []);
      }
      
      const streams = detectedStreams.get(tabId);
      
      // Avoid duplicates (same base URL without query params)
      const baseUrl = url.split('?')[0];
      const isDuplicate = streams.some(s => s.url.split('?')[0] === baseUrl);
      
      if (!isDuplicate) {
        const streamInfo = {
          url: url,
          timestamp: Date.now(),
          type: url.includes('stream.mux.com') ? 'mux' : 'hls',
          quality: 'auto'
        };
        
        streams.push(streamInfo);
        detectedStreams.set(tabId, streams);
        
        // Update badge
        updateBadge(tabId, streams.length);
        
        // Notify content script
        chrome.tabs.sendMessage(tabId, {
          action: 'streamDetected',
          stream: streamInfo,
          totalCount: streams.length
        }).catch(() => {}); // Ignore if content script not ready
        
        console.log(`[Skool DL] Detected stream: ${baseUrl}`);
      }
    }
  },
  {
    urls: [
      "<all_urls>"
    ]
  }
);

function updateBadge(tabId, count) {
  const text = count > 0 ? String(count) : '';
  chrome.action.setBadgeText({ tabId, text });
  chrome.action.setBadgeBackgroundColor({ tabId, color: '#0047FF' });
}

// Handle messages from popup and content scripts
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  switch (request.action) {
    case 'getStreams': {
      const tabId = request.tabId;
      const streams = detectedStreams.get(tabId) || [];
      sendResponse({ streams });
      break;
    }
    
    case 'clearStreams': {
      const tabId = request.tabId;
      detectedStreams.delete(tabId);
      updateBadge(tabId, 0);
      sendResponse({ success: true });
      break;
    }
    
    case 'streamFromContent': {
      // Stream detected by content script (fallback method)
      const tabId = sender.tab?.id;
      if (!tabId) break;
      
      if (!detectedStreams.has(tabId)) {
        detectedStreams.set(tabId, []);
      }
      
      const streams = detectedStreams.get(tabId);
      const baseUrl = request.url.split('?')[0];
      const isDuplicate = streams.some(s => s.url.split('?')[0] === baseUrl);
      
      if (!isDuplicate) {
        streams.push({
          url: request.url,
          timestamp: Date.now(),
          type: 'content-detected',
          quality: 'auto',
          title: request.title || ''
        });
        detectedStreams.set(tabId, streams);
        updateBadge(tabId, streams.length);
      }
      
      sendResponse({ success: true });
      break;
    }
    
    default:
      sendResponse({ error: 'Unknown action' });
  }
  
  return true; // Keep message channel open for async
});

// Clean up when tab is closed
chrome.tabs.onRemoved.addListener((tabId) => {
  detectedStreams.delete(tabId);
});

// Reset when tab navigates to a new page
chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (changeInfo.status === 'loading') {
    detectedStreams.delete(tabId);
    updateBadge(tabId, 0);
  }
});
