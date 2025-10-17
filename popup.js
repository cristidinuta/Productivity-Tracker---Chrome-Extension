// Format time in minutes and seconds
function formatTime(seconds) {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);
  
  if (hours > 0) {
    return `${hours}h ${minutes}m ${secs}s`;
  }
  if (minutes > 0) {
    return `${minutes}m ${secs}s`;
  }
  return `${secs}s`;
}

// Calculate productivity score (0-100)
function calculateScore(productiveTime, unproductiveTime) {
  const totalTime = productiveTime + unproductiveTime;
  if (totalTime === 0) return 0;
  
  const ratio = productiveTime / totalTime;
  return Math.round(ratio * 100);
}

// Get score message
function getScoreMessage(score) {
  if (score >= 80) return "🔥 Crushing it!";
  if (score >= 60) return "💪 Great work!";
  if (score >= 40) return "👍 Keep going!";
  if (score >= 20) return "⚠️ Room for improvement";
  return "🚨 Time to focus!";
}

// Load and display data
async function loadData() {
  const result = await chrome.storage.local.get('dailyData');
  const dailyData = result.dailyData || {};
  
  // Set date
  const today = new Date();
  document.getElementById('date').textContent = today.toLocaleDateString('en-US', { 
    weekday: 'long', 
    month: 'short', 
    day: 'numeric' 
  });
  
  // Calculate totals
  let productiveTime = 0;
  let unproductiveTime = 0;
  let neutralTime = 0;
  
  const sites = Object.entries(dailyData).map(([domain, data]) => {
    if (data.category === 'productive') {
      productiveTime += data.time;
    } else if (data.category === 'unproductive') {
      unproductiveTime += data.time;
    } else {
      neutralTime += data.time;
    }
    
    return {
      domain,
      time: data.time,
      category: data.category
    };
  });
  
  // Sort by time
  sites.sort((a, b) => b.time - a.time);
  
  // Update stats
  document.getElementById('productiveTime').textContent = formatTime(productiveTime);
  document.getElementById('unproductiveTime').textContent = formatTime(unproductiveTime);
  
  // Calculate and display score
  const score = calculateScore(productiveTime, unproductiveTime);
  document.getElementById('score').textContent = score;
  document.getElementById('scoreMessage').textContent = getScoreMessage(score);
  
  // Display sites
  const sitesContainer = document.getElementById('sites');
  
  if (sites.length === 0) {
    sitesContainer.innerHTML = '<div class="empty-state">No activity tracked yet today.<br>Start browsing!</div>';
  } else {
    sitesContainer.innerHTML = sites.map(site => `
      <div class="site-item">
        <span class="site-name">${site.domain}</span>
        <span class="category-badge badge-${site.category}">${site.category}</span>
        <span class="site-time">${formatTime(site.time)}</span>
      </div>
    `).join('');
  }
}

// Reset data
async function resetData() {
  if (confirm('Are you sure you want to reset today\'s data?')) {
    await chrome.storage.local.set({ 
      dailyData: {},
      lastReset: new Date().toDateString()
    });
    loadData();
  }
}

// Open settings
function openSettings() {
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `
    <div class="modal-content">
      <h2 style="margin-bottom: 20px; color: #3b82f6;">⚙️ Settings</h2>
      <p style="margin-bottom: 15px; font-size: 14px;">You can customize site categories by editing the extension's background.js file.</p>
      <p style="margin-bottom: 15px; font-size: 14px;"><strong>Current alert threshold:</strong> 3 minutes on unproductive sites</p>
      <p style="font-size: 12px; color: #666; margin-bottom: 20px;">Future updates will include a UI for managing categories!</p>
      <button class="modal-close-btn" style="width: 100%; padding: 12px; background: #3b82f6; color: white; border: none; border-radius: 8px; cursor: pointer; font-weight: 600;">Close</button>
    </div>
  `;
  
  overlay.querySelector('.modal-close-btn').addEventListener('click', () => {
    overlay.remove();
  });
  
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) {
      overlay.remove();
    }
  });
  
  document.body.appendChild(overlay);
}

// Generate and show detailed report
async function showReport() {
  const result = await chrome.storage.local.get('dailyData');
  const dailyData = result.dailyData || {};
  
  // Calculate all metrics
  let productiveTime = 0;
  let unproductiveTime = 0;
  let neutralTime = 0;
  let totalSites = 0;
  
  const productiveSites = [];
  const unproductiveSites = [];
  const neutralSites = [];
  
  Object.entries(dailyData).forEach(([domain, data]) => {
    totalSites++;
    if (data.category === 'productive') {
      productiveTime += data.time;
      productiveSites.push({ domain, time: data.time });
    } else if (data.category === 'unproductive') {
      unproductiveTime += data.time;
      unproductiveSites.push({ domain, time: data.time });
    } else {
      neutralTime += data.time;
      neutralSites.push({ domain, time: data.time });
    }
  });
  
  // Sort sites by time
  productiveSites.sort((a, b) => b.time - a.time);
  unproductiveSites.sort((a, b) => b.time - a.time);
  neutralSites.sort((a, b) => b.time - a.time);
  
  const totalTime = productiveTime + unproductiveTime + neutralTime;
  const score = calculateScore(productiveTime, unproductiveTime);
  
  // Calculate percentages
  const productivePercent = totalTime > 0 ? Math.round((productiveTime / totalTime) * 100) : 0;
  const unproductivePercent = totalTime > 0 ? Math.round((unproductiveTime / totalTime) * 100) : 0;
  const neutralPercent = totalTime > 0 ? Math.round((neutralTime / totalTime) * 100) : 0;
  
  // Get current time
  const now = new Date();
  const timeString = now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
  
  // Build top sites lists
  const buildSitesList = (sites, category, color) => {
    if (sites.length === 0) return '<p style="color: #999; font-style: italic; margin: 10px 0;">No sites yet</p>';
    return sites.slice(0, 5).map((site, index) => `
      <div style="display: flex; justify-content: space-between; align-items: center; padding: 8px; background: #f8f9fa; border-radius: 6px; margin-bottom: 6px;">
        <span style="font-size: 13px;"><strong>${index + 1}.</strong> ${site.domain}</span>
        <span style="font-size: 13px; color: ${color}; font-weight: 600;">${formatTime(site.time)}</span>
      </div>
    `).join('');
  };
  
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `
    <div class="modal-content" style="max-height: 90vh; overflow-y: auto;">
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px;">
        <h2 style="color: #3b82f6; margin: 0;">📊 Productivity Report</h2>
        <button class="modal-close-btn" style="background: none; border: none; font-size: 24px; cursor: pointer; color: #999; padding: 0; width: 30px; height: 30px;">×</button>
      </div>
      
      <p style="font-size: 13px; color: #666; margin-bottom: 20px;">Generated at ${timeString} • ${new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })}</p>
      
      <div style="background: linear-gradient(135deg, #3b82f6 0%, #06b6d4 100%); color: white; padding: 20px; border-radius: 12px; margin-bottom: 20px; text-align: center;">
        <div style="font-size: 48px; font-weight: bold; margin-bottom: 5px;">${score}</div>
        <div style="font-size: 14px; opacity: 0.9;">${getScoreMessage(score)}</div>
      </div>
      
      <div style="margin-bottom: 25px;">
        <h3 style="font-size: 16px; color: #333; margin-bottom: 15px;">⏱️ Time Breakdown</h3>
        <div style="display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 10px;">
          <div style="background: #ecfdf5; padding: 15px; border-radius: 10px; text-align: center; border: 2px solid #10b981;">
            <div style="font-size: 20px; font-weight: bold; color: #10b981; margin-bottom: 5px;">${formatTime(productiveTime)}</div>
            <div style="font-size: 11px; color: #059669; font-weight: 600;">PRODUCTIVE</div>
            <div style="font-size: 11px; color: #059669; margin-top: 3px;">${productivePercent}%</div>
          </div>
          <div style="background: #fef2f2; padding: 15px; border-radius: 10px; text-align: center; border: 2px solid #ef4444;">
            <div style="font-size: 20px; font-weight: bold; color: #ef4444; margin-bottom: 5px;">${formatTime(unproductiveTime)}</div>
            <div style="font-size: 11px; color: #dc2626; font-weight: 600;">UNPRODUCTIVE</div>
            <div style="font-size: 11px; color: #dc2626; margin-top: 3px;">${unproductivePercent}%</div>
          </div>
          <div style="background: #f1f5f9; padding: 15px; border-radius: 10px; text-align: center; border: 2px solid #94a3b8;">
            <div style="font-size: 20px; font-weight: bold; color: #64748b; margin-bottom: 5px;">${formatTime(neutralTime)}</div>
            <div style="font-size: 11px; color: #475569; font-weight: 600;">NEUTRAL</div>
            <div style="font-size: 11px; color: #475569; margin-top: 3px;">${neutralPercent}%</div>
          </div>
        </div>
        <div style="background: #f8f9fa; padding: 12px; border-radius: 8px; margin-top: 10px; text-align: center;">
          <span style="font-size: 13px; color: #666;">Total Active Time: </span>
          <span style="font-size: 13px; font-weight: bold; color: #333;">${formatTime(totalTime)}</span>
          <span style="font-size: 13px; color: #666;"> • ${totalSites} sites visited</span>
        </div>
      </div>
      
      <div style="margin-bottom: 20px;">
        <h3 style="font-size: 16px; color: #10b981; margin-bottom: 10px;">✅ Top Productive Sites</h3>
        ${buildSitesList(productiveSites, 'productive', '#10b981')}
      </div>
      
      <div style="margin-bottom: 20px;">
        <h3 style="font-size: 16px; color: #ef4444; margin-bottom: 10px;">⚠️ Top Unproductive Sites</h3>
        ${buildSitesList(unproductiveSites, 'unproductive', '#ef4444')}
      </div>
      
      ${neutralSites.length > 0 ? `
        <div style="margin-bottom: 20px;">
          <h3 style="font-size: 16px; color: #64748b; margin-bottom: 10px;">📋 Top Neutral Sites</h3>
          ${buildSitesList(neutralSites, 'neutral', '#64748b')}
        </div>
      ` : ''}
      
      <div style="background: #f0f9ff; padding: 15px; border-radius: 10px; border-left: 4px solid #0ea5e9; margin-bottom: 20px;">
        <div style="font-size: 13px; font-weight: 600; color: #0369a1; margin-bottom: 8px;">💡 Insights</div>
        ${score >= 70 
          ? '<p style="font-size: 13px; color: #0c4a6e; margin: 0;">You\'re having a highly productive session! Keep up the excellent focus.</p>'
          : score >= 50
          ? '<p style="font-size: 13px; color: #0c4a6e; margin: 0;">You\'re maintaining good productivity. Try to limit time on unproductive sites to boost your score.</p>'
          : '<p style="font-size: 13px; color: #0c4a6e; margin: 0;">Consider focusing more on productive tasks. Small improvements in focus can make a big difference!</p>'
        }
      </div>
      
      <button class="modal-close-bottom" style="width: 100%; padding: 12px; background: #3b82f6; color: white; border: none; border-radius: 8px; cursor: pointer; font-weight: 600; font-size: 14px;">Close Report</button>
    </div>
  `;
  
  const closeButtons = overlay.querySelectorAll('.modal-close-btn, .modal-close-bottom');
  closeButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      overlay.remove();
    });
  });
  
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) {
      overlay.remove();
    }
  });
  
  document.body.appendChild(overlay);
}

// Event listeners
document.getElementById('pomodoroBtn').addEventListener('click', () => {
  window.location.href = 'pomodoro.html';
});
document.getElementById('reportBtn').addEventListener('click', showReport);
document.getElementById('resetBtn').addEventListener('click', resetData);
document.getElementById('settingsBtn').addEventListener('click', openSettings);

// Load data on popup open
loadData();

// Refresh every second while popup is open for real-time updates
setInterval(loadData, 1000);