// One reconnecting socket to the room. hello() is sent on every (re)connect.
export function connect(code, hello, on) {
  let ws, tries = 0, dead = false, beat, timer;
  const open = () => {
    if (dead) return; clearTimeout(timer);
    ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws/${code}`);
    ws.onopen = () => { tries = 0; ws.send(JSON.stringify(hello())); clearInterval(beat); beat = setInterval(() => ws.readyState === 1 && ws.send('ping'), 25000); on({ t: 'up' }); };
    ws.onmessage = e => { if (e.data === 'pong') return; const m = JSON.parse(e.data); if (m.t === 'gone' || m.t === 'kicked') { dead = true; clearInterval(beat); ws.close(); } on(m); };
    ws.onclose = () => { clearInterval(beat); if (dead) return; on({ t: 'down' }); timer = setTimeout(open, Math.min(8000, 600 * 1.7 ** tries++)); };
  };
  open();
  const wake = () => { if (!document.hidden && !dead && ws.readyState > 1) { tries = 0; open(); } };
  document.addEventListener('visibilitychange', wake);
  return { send: m => { if (ws.readyState === 1) { ws.send(JSON.stringify(m)); return true; } return false; }, close() { dead = true; clearInterval(beat); clearTimeout(timer); document.removeEventListener('visibilitychange', wake); ws.close(); } };
}
export const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } } };
