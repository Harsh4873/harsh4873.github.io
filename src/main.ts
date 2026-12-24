// The page works without this script. It only shows the Home Screen tip to people
// who can use it: iPhone and iPad, in the browser rather than the installed app.
const agent = navigator.userAgent;
const isAppleTouch = /iPhone|iPad|iPod/.test(agent) || (/Macintosh/.test(agent) && navigator.maxTouchPoints > 1);
const isInstalled = (navigator as Navigator & { standalone?: boolean }).standalone === true
  || matchMedia('(display-mode: standalone)').matches;

const tip = document.querySelector<HTMLElement>('#ios-tip');
if (tip && isAppleTouch && !isInstalled) tip.hidden = false;
