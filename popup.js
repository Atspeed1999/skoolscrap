// Skool Video Downloader - Popup Script

document.addEventListener('DOMContentLoaded', async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const isSkool = tab?.url?.includes('skool.com');
  
  const notSkoolEl = document.getElementById('not-skool');
  const noStreamsEl = document.getElementById('no-streams');
  const streamsContainer = document.getElementById('streams-container');
  const streamsList = document.getElementById('streams-list');
  const streamCount = document.getElementById('stream-count');
  const clearAllBtn = document.getElementById('clear-all');
  
  if (!isSkool) {
    notSkoolEl.style.display = 'flex';
    return;
  }
  
  function renderStreams() {
    chrome.runtime.sendMessage(
      { action: 'getStreams', tabId: tab.id },
      (response) => {
        if (chrome.runtime.lastError) return;
        
        const streams = response?.streams || [];
        
        if (streams.length === 0) {
          noStreamsEl.style.display = 'flex';
          streamsContainer.style.display = 'none';
          return;
        }
        
        noStreamsEl.style.display = 'none';
        streamsContainer.style.display = 'block';
        streamCount.textContent = `${streams.length} STREAM${streams.length > 1 ? 'S' : ''}`;
        
        streamsList.innerHTML = streams.map((stream, index) => {
          const urlParts = stream.url.split('/');
          const filename = urlParts[urlParts.length - 1]?.split('?')[0] || 'stream.m3u8';
          const time = new Date(stream.timestamp).toLocaleTimeString();
          const type = stream.type === 'mux' ? 'MUX' : 'HLS';
          
          return `
            <div class="stream-item" data-index="${index}">
              <div class="stream-url" title="${stream.url}">${filename}</div>
              <div class="stream-meta">
                <span class="stream-badge">${type}</span>
                <span class="stream-time">${time}</span>
              </div>
              <div class="stream-actions">
                <button class="action-btn primary" data-action="copy-ytdlp" data-url="${encodeURIComponent(stream.url)}">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
                    <polyline points="7 10 12 15 17 10"/>
                    <line x1="12" y1="15" x2="12" y2="3"/>
                  </svg>
                  YT-DLP CMD
                </button>
                <button class="action-btn" data-action="copy-url" data-url="${encodeURIComponent(stream.url)}">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
                    <rect x="9" y="9" width="13" height="13" rx="2" ry="2"/>
                    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>
                  </svg>
                  URL
                </button>
              </div>
            </div>
          `;
        }).join('');
        
        // Bind action buttons
        streamsList.querySelectorAll('.action-btn').forEach(btn => {
          btn.addEventListener('click', handleAction);
        });
      }
    );
  }
  
  async function handleAction(e) {
    const btn = e.currentTarget;
    const action = btn.dataset.action;
    const url = decodeURIComponent(btn.dataset.url);
    
    let textToCopy = '';
    
    switch (action) {
      case 'copy-url':
        textToCopy = url;
        break;
        
      case 'copy-ytdlp':
        const ua = navigator.userAgent;
        textToCopy = `yt-dlp "${url}" --cookies-from-browser chrome --referer "https://www.skool.com/" --user-agent "${ua}" -o "%(title)s.%(ext)s"`;
        break;
    }
    
    if (textToCopy) {
      try {
        await navigator.clipboard.writeText(textToCopy);
        btn.classList.add('copied');
        const originalHTML = btn.innerHTML;
        btn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg> COPIED`;
        setTimeout(() => {
          btn.classList.remove('copied');
          btn.innerHTML = originalHTML;
        }, 1500);
      } catch (err) {
        console.error('Failed to copy:', err);
      }
    }
  }
  
  // Clear all streams
  clearAllBtn.addEventListener('click', () => {
    chrome.runtime.sendMessage(
      { action: 'clearStreams', tabId: tab.id },
      () => renderStreams()
    );
  });
  
  // Initial render
  renderStreams();
  
  // Refresh every 2 seconds
  setInterval(renderStreams, 2000);
});
