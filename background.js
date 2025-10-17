// Default categorizations
const DEFAULT_CATEGORIES = {
  productive: [
    'github.com', 'stackoverflow.com', 'docs.google.com',
    'coursera.org', 'udemy.com', 'linkedin.com/learning',
    'medium.com', 'dev.to', 'kaggle.com', 'arxiv.org',
    'forum.minerva.edu'
  ],
  unproductive: [
    'youtube.com', 'facebook.com', 'instagram.com', 'twitter.com',
    'reddit.com', 'tiktok.com', 'netflix.com', 'twitch.tv',
    'pinterest.com', 'snapchat.com'
  ]
};

const TIME_LIMIT_MINUTES = 3; // Alert after 3 minutes on unproductive sites
const CHECK_INTERVAL = 1000; // Check every second

let currentTab = null;
let startTime = Date.now();
let dailyData = {};
let isUserActive = true; // Track if user is actively using the browser

// Initialize extension
chrome.runtime.onInstalled.addListener(() => {
  initializeData();
  chrome.alarms.create('checkTime', { periodInMinutes: 1 }); // Check every minute
});

// Initialize data structure
async function initializeData() {
  const result = await chrome.storage.local.get(['categories', 'dailyData', 'lastReset']);
  
  if (!result.categories) {
    await chrome.storage.local.set({ categories: DEFAULT_CATEGORIES });
  }
  
  const today = new Date().toDateString();
  if (!result.lastReset || result.lastReset !== today) {
    dailyData = {};
    await chrome.storage.local.set({ 
      dailyData: {},
      lastReset: today 
    });
  } else {
    dailyData = result.dailyData || {};
  }
}

// Get domain from URL
function getDomain(url) {
  try {
    const urlObj = new URL(url);
    return urlObj.hostname.replace('www.', '');
  } catch {
    return null;
  }
}

// Categorize a domain
async function categorizeDomain(domain) {
  const result = await chrome.storage.local.get('categories');
  const categories = result.categories || DEFAULT_CATEGORIES;
  
  if (categories.productive.some(d => domain.includes(d))) {
    return 'productive';
  }
  if (categories.unproductive.some(d => domain.includes(d))) {
    return 'unproductive';
  }
  return 'neutral';
}

// Save time spent
async function saveTimeSpent(domain, seconds) {
  if (!domain || !isUserActive) return; // Don't track if user is inactive
  
  const category = await categorizeDomain(domain);
  
  if (!dailyData[domain]) {
    dailyData[domain] = {
      time: 0,
      category: category
    };
  }
  
  dailyData[domain].time += seconds;
  dailyData[domain].category = category;
  
  await chrome.storage.local.set({ dailyData });
  
  // Check if we should notify
  if (category === 'unproductive') {
    const totalMinutes = dailyData[domain].time / 60;
    const previousMinutes = (dailyData[domain].time - seconds) / 60;
    
    // Only notify when crossing the threshold
    if (Math.floor(totalMinutes) >= TIME_LIMIT_MINUTES && Math.floor(previousMinutes) < TIME_LIMIT_MINUTES) {
      showNotification(domain, totalMinutes);
    }
  }
}

// Show notification
function showNotification(domain, minutes) {
  chrome.notifications.create({
    type: 'basic',
    iconUrl: 'icon48.png',
    title: 'Productivity Alert!',
    message: `You've spent ${Math.round(minutes)} minutes on ${domain}. Time to switch to something productive?`,
    priority: 2
  });
}

// Track active tab
chrome.tabs.onActivated.addListener(async (activeInfo) => {
  const previousDomain = currentTab;
  const elapsed = (Date.now() - startTime) / 1000;
  
  if (previousDomain) {
    await saveTimeSpent(previousDomain, elapsed);
  }
  
  const tab = await chrome.tabs.get(activeInfo.tabId);
  currentTab = getDomain(tab.url);
  startTime = Date.now();
});

// Track URL changes in current tab
chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  if (changeInfo.url) {
    const activeTab = await chrome.tabs.query({ active: true, currentWindow: true });
    if (activeTab[0]?.id === tabId) {
      const previousDomain = currentTab;
      const elapsed = (Date.now() - startTime) / 1000;
      
      if (previousDomain) {
        await saveTimeSpent(previousDomain, elapsed);
      }
      
      currentTab = getDomain(changeInfo.url);
      startTime = Date.now();
    }
  }
});

// Periodic save - every minute
chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === 'checkTime' && currentTab && isUserActive) {
    const elapsed = (Date.now() - startTime) / 1000;
    await saveTimeSpent(currentTab, elapsed);
    startTime = Date.now();
  }
});

// Save every second using setInterval for real-time tracking
setInterval(async () => {
  if (currentTab && isUserActive) {
    const elapsed = (Date.now() - startTime) / 1000;
    if (elapsed >= 1) { // Only save if at least 1 second has passed
      await saveTimeSpent(currentTab, elapsed);
      startTime = Date.now();
    }
  }
}, 1000);

// Listen for messages from content script
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'userActive') {
    isUserActive = true;
    startTime = Date.now(); // Reset timer when user becomes active
  } else if (message.type === 'userInactive') {
    // Save time up to now before marking inactive
    if (currentTab && isUserActive) {
      const elapsed = (Date.now() - startTime) / 1000;
      saveTimeSpent(currentTab, elapsed);
    }
    isUserActive = false;
  }
});

// =====================
// Pomodoro (background)
// =====================

// In-storage schema: pomodoroState: { isRunning, mode, cycle, timeRemaining, endTime }
//                    pomodoroConfig: { workDuration, shortBreak, longBreak }
//                    pomodoroStats: { completedPomodoros, totalFocusTime, loggedTime }

async function getPomodoroConfig() {
  const { pomodoroConfig } = await chrome.storage.local.get('pomodoroConfig');
  return pomodoroConfig || { workDuration: 25, shortBreak: 5, longBreak: 15 };
}

function getModeDurationSeconds(mode, config) {
  if (mode === 'work') return (config.workDuration || 25) * 60;
  if (mode === 'shortBreak') return (config.shortBreak || 5) * 60;
  return (config.longBreak || 15) * 60; // longBreak
}

async function getPomodoroState() {
  const { pomodoroState } = await chrome.storage.local.get('pomodoroState');
  const state = pomodoroState || { isRunning: false, mode: 'work', cycle: 1, timeRemaining: 0, endTime: null };
  if (state.isRunning && state.endTime) {
    const remaining = Math.max(0, Math.ceil((state.endTime - Date.now()) / 1000));
    state.timeRemaining = remaining;
    if (remaining === 0) {
      // Safety: if we missed the alarm, complete the session now
      await completePomodoroSession();
      return getPomodoroState();
    }
  }
  return state;
}

async function setPomodoroState(nextState) {
  await chrome.storage.local.set({ pomodoroState: nextState });
}

async function clearPomodoroAlarm() {
  await chrome.alarms.clear('pomodoroEnd');
}

async function schedulePomodoroEndAlarm(endTime) {
  await chrome.alarms.create('pomodoroEnd', { when: endTime });
}

async function startPomodoro() {
  const config = await getPomodoroConfig();
  const state = await getPomodoroState();
  if (state.isRunning) return state;

  const now = Date.now();
  const remaining = state.timeRemaining && state.timeRemaining > 0
    ? state.timeRemaining
    : getModeDurationSeconds(state.mode || 'work', config);
  const endTime = now + remaining * 1000;

  const next = { ...state, isRunning: true, endTime, timeRemaining: remaining };
  await setPomodoroState(next);
  await clearPomodoroAlarm();
  await schedulePomodoroEndAlarm(endTime);
  return next;
}

async function pausePomodoro() {
  const state = await getPomodoroState();
  if (!state.isRunning) return state;
  const remaining = Math.max(0, Math.ceil((state.endTime - Date.now()) / 1000));
  const next = { ...state, isRunning: false, endTime: null, timeRemaining: remaining };
  await clearPomodoroAlarm();
  await setPomodoroState(next);
  return next;
}

async function resetPomodoro() {
  const config = await getPomodoroConfig();
  await clearPomodoroAlarm();
  const next = {
    isRunning: false,
    mode: 'work',
    cycle: 1,
    timeRemaining: getModeDurationSeconds('work', config),
    endTime: null
  };
  await setPomodoroState(next);
  return next;
}

async function getPomodoroStats() {
  const { pomodoroStats } = await chrome.storage.local.get('pomodoroStats');
  return pomodoroStats || { completedPomodoros: 0, totalFocusTime: 0, loggedTime: 0 };
}

async function setPomodoroStats(stats) {
  await chrome.storage.local.set({ pomodoroStats: stats });
}

async function logPomodoroToDaily(seconds) {
  const result = await chrome.storage.local.get('dailyData');
  const dd = result.dailyData || {};
  const key = 'pomodoro.timer';
  if (!dd[key]) dd[key] = { time: 0, category: 'productive' };
  dd[key].time += seconds;
  dd[key].category = 'productive';
  await chrome.storage.local.set({ dailyData: dd });
}

async function completePomodoroSession() {
  // Load current state/config
  const state = await getPomodoroState();
  const config = await getPomodoroConfig();

  // Ensure timer stopped
  await clearPomodoroAlarm();

  // Notify user
  chrome.notifications.create({
    type: 'basic',
    iconUrl: 'icon48.svg',
    title: 'Pomodoro Complete!',
    message: state.mode === 'work' ? 'Work session complete! Time for a break.' : 'Break complete! Ready for work?',
    priority: 2
  });

  // Update stats if work session completed
  if (state.mode === 'work') {
    const workSeconds = (config.workDuration || 25) * 60;
    const stats = await getPomodoroStats();
    stats.completedPomodoros += 1;
    stats.totalFocusTime += workSeconds;
    stats.loggedTime += workSeconds;
    await setPomodoroStats(stats);
    await logPomodoroToDaily(workSeconds);
  }

  // Transition mode and prepare next session (not auto-starting)
  let nextMode = 'work';
  let nextCycle = state.cycle;
  if (state.mode === 'work') {
    if (state.cycle >= 4) {
      nextMode = 'longBreak';
      nextCycle = 1;
    } else {
      nextMode = 'shortBreak';
      nextCycle = state.cycle + 1;
    }
  } else {
    nextMode = 'work';
    // keep cycle as is
  }

  const nextRemaining = getModeDurationSeconds(nextMode, config);
  const nextState = {
    isRunning: false,
    mode: nextMode,
    cycle: nextCycle,
    timeRemaining: nextRemaining,
    endTime: null
  };
  await setPomodoroState(nextState);
  return nextState;
}

// Handle messages from UI (pomodoro page)
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || !message.channel || message.channel !== 'pomodoro') return;
  (async () => {
    try {
      if (message.type === 'getState') {
        const state = await getPomodoroState();
        sendResponse({ ok: true, state });
      } else if (message.type === 'start') {
        const state = await startPomodoro();
        sendResponse({ ok: true, state });
      } else if (message.type === 'pause') {
        const state = await pausePomodoro();
        sendResponse({ ok: true, state });
      } else if (message.type === 'reset') {
        const state = await resetPomodoro();
        sendResponse({ ok: true, state });
      } else if (message.type === 'saveConfig') {
        // Save config forwarded from UI
        const cfg = message.config;
        await chrome.storage.local.set({ pomodoroConfig: cfg });
        // If not running and mode is work, update default remaining
        const state = await getPomodoroState();
        if (!state.isRunning && state.mode === 'work') {
          state.timeRemaining = getModeDurationSeconds('work', cfg);
          await setPomodoroState(state);
        }
        sendResponse({ ok: true });
      } else if (message.type === 'getStats') {
        const stats = await getPomodoroStats();
        sendResponse({ ok: true, stats });
      } else {
        sendResponse({ ok: false, error: 'unknown_type' });
      }
    } catch (e) {
      sendResponse({ ok: false, error: String(e) });
    }
  })();
  return true; // keep port open for async response
});

// Handle window focus changes
chrome.windows.onFocusChanged.addListener(async (windowId) => {
  if (windowId === chrome.windows.WINDOW_ID_NONE) {
    // Browser lost focus
    const elapsed = (Date.now() - startTime) / 1000;
    if (currentTab) {
      await saveTimeSpent(currentTab, elapsed);
    }
    currentTab = null;
  } else {
    // Browser gained focus
    const tabs = await chrome.tabs.query({ active: true, windowId: windowId });
    if (tabs[0]) {
      currentTab = getDomain(tabs[0].url);
      startTime = Date.now();
    }
  }
});

// Alarm handler for pomodoro end
chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === 'pomodoroEnd') {
    await completePomodoroSession();
  }
});