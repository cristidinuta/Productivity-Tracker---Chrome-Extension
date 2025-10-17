// Pomodoro UI state (driven by background)
let uiTickInterval = null;
let timeRemaining = 0; // in seconds
let isRunning = false;
let currentMode = 'work'; // 'work', 'shortBreak', 'longBreak'
let cycleCount = 1;
let totalCycles = 4;

// Configuration (in minutes)
let config = {
  workDuration: 25,
  shortBreak: 5,
  longBreak: 15
};

// Stats
let stats = {
  completedPomodoros: 0,
  totalFocusTime: 0, // in seconds
  loggedTime: 0 // in seconds
};

// Initialize
async function init() {
  // Load saved config and stats
  const result = await chrome.storage.local.get(['pomodoroConfig', 'pomodoroStats', 'pomodoroState']);
  
  if (result.pomodoroConfig) {
    config = result.pomodoroConfig;
    document.getElementById('workDuration').value = config.workDuration;
    document.getElementById('shortBreak').value = config.shortBreak;
    document.getElementById('longBreak').value = config.longBreak;
  }
  
  if (result.pomodoroStats) {
    stats = result.pomodoroStats;
  }
  
  // Load initial state from background
  const stateResp = await sendPomodoroMessage({ type: 'getState' });
  if (stateResp && stateResp.ok) applyState(stateResp.state);
  
  updateStats();
  
  // Add event listeners
  document.getElementById('startBtn').addEventListener('click', startTimer);
  document.getElementById('pauseBtn').addEventListener('click', pauseTimer);
  document.getElementById('resetBtn').addEventListener('click', resetTimer);
  document.getElementById('backBtn').addEventListener('click', goBack);
  document.getElementById('historyBtn').addEventListener('click', showHistory);
  document.getElementById('clearStatsBtn').addEventListener('click', clearStats);
  
  // Save config on change
  document.getElementById('workDuration').addEventListener('change', saveConfig);
  document.getElementById('shortBreak').addEventListener('change', saveConfig);
  document.getElementById('longBreak').addEventListener('change', saveConfig);
}

// Format time as MM:SS
function formatTimer(seconds) {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

// Format time as human readable
function formatTime(seconds) {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  
  if (hours > 0) {
    return `${hours}h ${minutes}m`;
  }
  return `${minutes}m`;
}

// Update display
function updateDisplay() {
  document.getElementById('timerDisplay').textContent = formatTimer(timeRemaining);
  document.getElementById('cycleCounter').textContent = `Cycle ${cycleCount} of ${totalCycles}`;
  
  const modeText = currentMode === 'work' ? 'WORK SESSION' : 
                   currentMode === 'shortBreak' ? 'SHORT BREAK' : 'LONG BREAK';
  document.getElementById('modeIndicator').textContent = modeText;
  
  // Update title
  document.title = `${formatTimer(timeRemaining)} - ${modeText}`;
}

// Update stats display
function updateStats() {
  document.getElementById('completedCount').textContent = stats.completedPomodoros;
  document.getElementById('focusTime').textContent = formatTime(stats.totalFocusTime);
  document.getElementById('loggedTime').textContent = formatTime(stats.loggedTime);
}

// Background messaging helper
function sendPomodoroMessage(payload) {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage({ channel: 'pomodoro', ...payload }, resolve);
  });
}

function applyState(state) {
  if (!state) return;
  isRunning = !!state.isRunning;
  currentMode = state.mode || 'work';
  cycleCount = state.cycle || 1;
  timeRemaining = state.timeRemaining || 0;
  updateDisplay();
  syncControls();
}

function syncControls() {
  document.getElementById('startBtn').style.display = isRunning ? 'none' : 'inline-block';
  document.getElementById('pauseBtn').style.display = isRunning ? 'inline-block' : 'none';
  // Disable config during run
  document.getElementById('workDuration').disabled = isRunning;
  document.getElementById('shortBreak').disabled = isRunning;
  document.getElementById('longBreak').disabled = isRunning;
}

// Save config
async function saveConfig() {
  config.workDuration = parseInt(document.getElementById('workDuration').value) || 25;
  config.shortBreak = parseInt(document.getElementById('shortBreak').value) || 5;
  config.longBreak = parseInt(document.getElementById('longBreak').value) || 15;
  
  await sendPomodoroMessage({ type: 'saveConfig', config, channel: 'pomodoro' });
  const stateResp = await sendPomodoroMessage({ type: 'getState' });
  if (stateResp && stateResp.ok) applyState(stateResp.state);
}

// Save stats
async function saveStats() {
  await chrome.storage.local.set({ pomodoroStats: stats });
  updateStats();
}

// Start timer (background-managed)
async function startTimer() {
  const resp = await sendPomodoroMessage({ type: 'start' });
  if (resp && resp.ok) applyState(resp.state);
  startUiTicker();
}

// Pause timer
async function pauseTimer() {
  const resp = await sendPomodoroMessage({ type: 'pause' });
  if (resp && resp.ok) applyState(resp.state);
  stopUiTicker();
}

// Reset timer
async function resetTimer() {
  const resp = await sendPomodoroMessage({ type: 'reset' });
  if (resp && resp.ok) applyState(resp.state);
  stopUiTicker();
}

// Session completion is handled in background; UI polls remaining time

// Stats are managed in background upon completion

// Go back to main popup
function goBack() {
  window.location.href = 'popup.html';
}

// Show history
function showHistory() {
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.style.cssText = 'position: fixed; top: 0; left: 0; right: 0; bottom: 0; background: rgba(0,0,0,0.7); display: flex; align-items: center; justify-content: center; z-index: 1000; padding: 20px;';
  
  overlay.innerHTML = `
    <div style="background: white; color: #333; padding: 30px; border-radius: 15px; max-width: 400px; width: 100%;">
      <h2 style="color: #3b82f6; margin-bottom: 20px;">📜 Pomodoro History</h2>
      <div style="margin-bottom: 20px;">
        <div style="background: #f0f9ff; padding: 15px; border-radius: 10px; margin-bottom: 10px;">
          <div style="font-size: 13px; color: #0369a1; margin-bottom: 5px;">Today's Achievements</div>
          <div style="font-size: 24px; font-weight: bold; color: #3b82f6;">${stats.completedPomodoros} Pomodoros</div>
          <div style="font-size: 13px; color: #0369a1; margin-top: 5px;">${formatTime(stats.totalFocusTime)} of focused work</div>
        </div>
        <p style="font-size: 13px; color: #666; margin-top: 15px;">
          Your completed Pomodoro sessions are automatically logged as productive time in the main tracker under "pomodoro.timer".
        </p>
      </div>
      <button class="close-modal" style="width: 100%; padding: 12px; background: #3b82f6; color: white; border: none; border-radius: 8px; cursor: pointer; font-weight: 600;">Close</button>
    </div>
  `;
  
  overlay.querySelector('.close-modal').addEventListener('click', () => overlay.remove());
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) overlay.remove();
  });
  
  document.body.appendChild(overlay);
}

// Clear stats
async function clearStats() {
  if (confirm('Are you sure you want to clear all Pomodoro statistics?')) {
    stats = {
      completedPomodoros: 0,
      totalFocusTime: 0,
      loggedTime: 0
    };
    await saveStats();
  }
}

// Initialize on load
init();

// UI ticking based on background endTime to show live countdown without owning logic
function startUiTicker() {
  stopUiTicker();
  uiTickInterval = setInterval(async () => {
    const resp = await sendPomodoroMessage({ type: 'getState' });
    if (resp && resp.ok) {
      applyState(resp.state);
      if (!resp.state.isRunning) stopUiTicker();
    }
  }, 1000);
}

function stopUiTicker() {
  if (uiTickInterval) {
    clearInterval(uiTickInterval);
    uiTickInterval = null;
  }
}