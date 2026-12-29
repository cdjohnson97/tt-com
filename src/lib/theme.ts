// Dans l'application Android, l'heure et la batterie s'écrivent en clair sur le thème sombre, et l'inverse.
const BARS = `new MutationObserver(b).observe(h,{attributeFilter:['data-theme']});function b(){var c=window.Capacitor;c&&c.nativePromise&&c.nativePromise('SystemBars','setStyle',{style:h.dataset.theme==='dark'?'DARK':'LIGHT'}).catch(function(){})}`;
/** Posé avant le premier affichage : le choix de la personne, sinon le réglage de son appareil. */
export const THEME_START = `(function(){var h=document.documentElement,m=matchMedia('(prefers-color-scheme: dark)'),f=function(){var t;try{t=localStorage.getItem('tt-theme')}catch(e){}h.dataset.theme=t==='dark'||t==='light'?t:m.matches?'dark':'light'};${BARS};f();m.addEventListener('change',f);addEventListener('storage',f)})()`;
