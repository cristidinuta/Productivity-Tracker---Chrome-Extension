// Track user activity (clicks, mouse movement, keyboard)
let lastActivity = Date.now();
let isActive = true;
const INACTIVITY_THRESHOLD = 30000; // 30 seconds of no activity = inactive

// Activity detection
function handleActivity() {
  lastActivity = Date.now();
  if (!isActive) {
    isActive = true;
    chrome.runtime.sendMessage({ type: 'userActive' });
  }
}

// Listen for user interactions
document.addEventListener('click', handleActivity, true);
document.addEventListener('mousemove', handleActivity, true);
document.addEventListener('keydown', handleActivity, true);
document.addEventListener('scroll', handleActivity, true);

// Check for inactivity every second
setInterval(() => {
  const timeSinceActivity = Date.now() - lastActivity;
  
  if (timeSinceActivity > INACTIVITY_THRESHOLD && isActive) {
    isActive = false;
    chrome.runtime.sendMessage({ type: 'userInactive' });
  }
}, 1000);

// Notify background script when content script loads
chrome.runtime.sendMessage({ type: 'contentScriptLoaded' });