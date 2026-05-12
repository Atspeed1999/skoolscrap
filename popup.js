// Skool Video Downloader v1.1.0 - Popup Script
// Handles stream display, cookie export, browser download, and command generation

document.addEventListener('DOMContentLoaded', async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const isSkool = tab?.url?.includes('skool.com');
  
  const notSkoolEl = document.getElementById('not-skool');
  const noStreamsEl = document.getElementById('no-streams');
  const streamsContainer = document.getElementById('streams-container');
  const streamsList = document.getElementById('streams-list');
  const streamCount = document.getElementById('stream-count');
  const clearAllBtn = document.getElementById('clear-all');
  const progressBar = document.getElementById('download-progress');
  const progressText = document.getElementById('progress-text');
  
  if (!isSkool) {
    notSkoolEl.style.display = 'flex';
    return;
  }
  
  // Listen for download progress messages
  chrome.runtime.onMessage.addListener((request) => {
    if (request.action === 'downloadProgress' && request.tabId === tab.id) {
      showProgress(request.message);
    }
  });
  
  function showProgress(msg) {
    progressBar.style.display = 'block';
    progressText.textContent = msg;
  }
  
  function hideProgress() {
    progressBar.style.display = 'none';
  }
  
  function detectStreamType(url) {
    if (url.includes('stream.mux.com')) return 'MUX';
    if (url.includes('luna.loom.com') || url.includes('loom.com')) return 'LOOM';
    if (url.includes('vimeocdn.com') || url.includes('vimeo.com')) return 'VIMEO';
    if (url.includes('cloudfront.net')) return 'CDN';
    if (url.includes('youtube.com') || url.includes('googlevideo.com')) return 'YT';
    return 'HLS';
  }
  
  function getTypeColor(type) {
    switch(type) {
      case 'LOOM': return '#625df5';
      case 'MUX': return '#fb3640';
      case 'VIMEO': return '#1ab7ea';
      case 'YT': return '#ff0000';
      default: return '#0047FF';
    }
  }
  
  // Filter to only show the best stream per type (master playlist preferred)
  function filterBestStreams(streams) {
    // Prefer master playlists (playlist.m3u8) over sub-playlists (video-bitrate, audio)
    const masterStreams = streams.filter(s => {
      const filename = s.url.split('/').pop().split('?')[0];
      return filename === 'playlist.m3u8' || filename === 'master.m3u8' || !filename.includes('bitrate') && !filename.includes('audio');
    });
    
    return masterStreams.length > 0 ? masterStreams : streams;
  }
  
  function renderStreams() {
    chrome.runtime.sendMessage(
      { action: 'getStreams', tabId: tab.id },
      (response) => {
        if (chrome.runtime.lastError) return;
        
        const allStreams = response?.streams || [];
        
        if (allStreams.length === 0) {
          noStreamsEl.style.display = 'flex';
          streamsContainer.style.display = 'none';
          return;
        }
        
        noStreamsEl.style.display = 'none';
        streamsContainer.style.display = 'block';
        
        // Show all streams but highlight master playlists
        const streams = allStreams;
        streamCount.textContent = `${streams.length} STREAM${streams.length > 1 ? 'S' : ''}`;
        
        streamsList.innerHTML = streams.map((stream, index) => {
          const urlParts = stream.url.split('/');
          const filename = urlParts[urlParts.length - 1]?.split('?')[0] || 'stream.m3u8';
          const time = new Date(stream.timestamp).toLocaleTimeString();
          const type = detectStreamType(stream.url);
          const typeColor = getTypeColor(type);
          const isMaster = filename === 'playlist.m3u8' || filename === 'master.m3u8';
          
          return `
            <div class="stream-item ${isMaster ? 'stream-master' : ''}" data-index="${index}">
              <div class="stream-url" title="${stream.url}">${filename}${isMaster ? ' (master)' : ''}</div>
              <div class="stream-meta">
                <span class="stream-badge" style="background:${typeColor}">${type}</span>
                <span class="stream-time">${time}</span>
              </div>
              <div class="stream-actions">
                <button class="action-btn primary" data-action="download-browser" data-url="${encodeURIComponent(stream.url)}" title="Download directly in browser (recommended)">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
                    <polyline points="7 10 12 15 17 10"/>
                    <line x1="12" y1="15" x2="12" y2="3"/>
                  </svg>
                  DOWNLOAD
                </button>
              </div>
              <div class="stream-actions-secondary">
                <button class="action-btn-sm" data-action="copy-ytdlp-cookies" data-url="${encodeURIComponent(stream.url)}" title="Export cookies + yt-dlp command">
                  YT-DLP + COOKIES
                </button>
                <button class="action-btn-sm" data-action="copy-ffmpeg" data-url="${encodeURIComponent(stream.url)}" title="Copy ffmpeg command">
                  FFMPEG
                </button>
                <button class="action-btn-sm" data-action="copy-url" data-url="${encodeURIComponent(stream.url)}" title="Copy raw URL">
                  URL
                </button>
              </div>
            </div>
          `;
        }).join('');
        
        // Bind buttons
        streamsList.querySelectorAll('[data-action]').forEach(btn => {
          btn.addEventListener('click', handleAction);
        });
      }
    );
  }
  
  async function handleAction(e) {
    const btn = e.currentTarget;
    const action = btn.dataset.action;
    const url = decodeURIComponent(btn.dataset.url);
    
    switch (action) {
      case 'download-browser': {
        // Download directly in browser using background fetch
        btn.disabled = true;
        btn.innerHTML = 'STARTING...';
        showProgress('Initiating download...');
        
        chrome.runtime.sendMessage(
          { action: 'downloadStream', url: url, tabId: tab.id },
          (result) => {
            btn.disabled = false;
            if (result?.success) {
              btn.classList.add('copied');
              btn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg> DONE`;
              showProgress(result.message);
              setTimeout(() => { hideProgress(); resetButton(btn, 'DOWNLOAD'); }, 5000);
            } else {
              btn.innerHTML = 'FAILED';
              showProgress(`Error: ${result?.error || 'Unknown error'}. Try YT-DLP + COOKIES instead.`);
              setTimeout(() => { resetButton(btn, 'DOWNLOAD'); }, 3000);
            }
          }
        );
        break;
      }
      
      case 'copy-ytdlp-cookies': {
        // Export cookies then generate yt-dlp command with cookie file
        btn.textContent = 'EXPORTING...';
        
        chrome.runtime.sendMessage(
          { action: 'exportCookies', url: url },
          async (result) => {
            if (result?.success) {
              // Create the cookie file content and yt-dlp command
              const cookieContent = result.content;
              const ua = navigator.userAgent;
              
              // Create a downloadable cookie file
              const blob = new Blob([cookieContent], { type: 'text/plain' });
              const cookieUrl = URL.createObjectURL(blob);
              
              chrome.downloads.download({
                url: cookieUrl,
                filename: 'skool_cookies.txt',
                saveAs: false
              });
              
              // Generate the yt-dlp command pointing to the cookie file
              const cmd = `yt-dlp "${url}" --cookies ~/Downloads/skool_cookies.txt --referer "https://www.skool.com/" --user-agent "${ua}" -o "%(title)s.%(ext)s"`;
              
              try {
                await navigator.clipboard.writeText(cmd);
                flashButton(btn, 'COPIED! CHECK DOWNLOADS');
              } catch (err) {
                flashButton(btn, `${result.cookieCount} COOKIES SAVED`);
              }
            } else {
              flashButton(btn, 'COOKIE EXPORT FAILED');
            }
          }
        );
        break;
      }
      
      case 'copy-ffmpeg': {
        const cmd = `ffmpeg -headers "Referer: https://www.skool.com/\\r\\n" -i "${url}" -c copy -bsf:a aac_adtstoasc output.mp4`;
        await copyToClipboard(btn, cmd, 'FFMPEG');
        break;
      }
      
      case 'copy-url': {
        await copyToClipboard(btn, url, 'URL');
        break;
      }
    }
  }
  
  async function copyToClipboard(btn, text, label) {
    try {
      await navigator.clipboard.writeText(text);
      flashButton(btn, 'COPIED!');
    } catch (err) {
      console.error('Copy failed:', err);
      flashButton(btn, 'FAILED');
    }
  }
  
  function flashButton(btn, msg) {
    const original = btn.textContent;
    btn.classList.add('copied');
    btn.textContent = msg;
    setTimeout(() => {
      btn.classList.remove('copied');
      btn.textContent = original;
    }, 2000);
  }
  
  function resetButton(btn, label) {
    btn.classList.remove('copied');
    btn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
      <polyline points="7 10 12 15 17 10"/>
      <line x1="12" y1="15" x2="12" y2="3"/>
    </svg> ${label}`;
  }
  
  // Clear all
  clearAllBtn.addEventListener('click', () => {
    chrome.runtime.sendMessage(
      { action: 'clearStreams', tabId: tab.id },
      () => { hideProgress(); renderStreams(); }
    );
  });
  
  renderStreams();
  setInterval(renderStreams, 2000);
});
