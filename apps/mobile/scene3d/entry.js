import { createBoard3D } from './board3d.js';
function post(o) { try { window.ReactNativeWebView.postMessage(JSON.stringify(o)); } catch (e) { /* preview */ } }
window.onerror = function (m) { post({ t: 'error', msg: String(m) }); };
try {
  const cv = document.getElementById('cv');
  const probe = document.createElement('canvas');
  if (!(probe.getContext('webgl2') || probe.getContext('webgl'))) throw new Error('webgl unavailable');
  const api = createBoard3D(cv, function (m) { post({ t: 'swipe', m: m }); });
  window.__bp = { board: api.board, frame: api.frame };
  post({ t: 'ready' });
} catch (e) { post({ t: 'error', msg: 'webgl: ' + String(e && e.message || e) }); }
