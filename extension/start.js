// Crimson: make sure FX's offline cache can't serve the old files instead of Crimson's
if ("serviceWorker" in navigator) navigator.serviceWorker.getRegistrations().then(rs => {
  if (!rs.length) return;
  Promise.all(rs.map(r => r.unregister()))
    .then(() => self.caches ? caches.keys().then(ks => Promise.all(ks.map(k => caches.delete(k)))) : 0)
    .then(() => { if (!sessionStorage.getItem("pc-sw-cleared")) { sessionStorage.setItem("pc-sw-cleared", "1"); location.reload(); } });
});
document.title = "Crimson Client";
