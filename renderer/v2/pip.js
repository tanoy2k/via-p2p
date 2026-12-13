(() => {
  const root = document.getElementById('v2-pip-root');
  const v = document.getElementById('v2-pip-video');
  const playBtn = document.getElementById('v2-pip-play');
  const muteBtn = document.getElementById('v2-pip-mute');
  const ccBtn = document.getElementById('v2-pip-cc');
  const expandBtn = document.getElementById('v2-pip-expand');
  const closeBtn = document.getElementById('v2-pip-close');
  const scrubber = document.getElementById('v2-pip-scrubber');
  const progEl = document.getElementById('v2-pip-progress');
  const thumbEl = document.getElementById('v2-pip-thumb');
  const timeEl = document.getElementById('v2-pip-time');

  const SVG_PLAY = '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><polygon points="6,4 20,12 6,20"/></svg>';
  const SVG_PAUSE = '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>';
  const SVG_MUTED = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5L6 9H2v6h4l5 4V5z"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>';
  const SVG_SOUND = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5L6 9H2v6h4l5 4V5z"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>';

  const fmt = (s) => {
    const sec = Math.max(0, Math.floor(Number(s) || 0));
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const r = sec % 60;
    return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`;
  };

  let cfg = {};
  try {
    const raw = location.hash ? decodeURIComponent(location.hash.slice(1)) : '';
    cfg = raw ? JSON.parse(raw) : {};
  } catch {}

  if (!cfg.src) return;
  if (cfg.poster) v.poster = cfg.poster;
  v.src = cfg.src;
  v.muted = Boolean(cfg.muted);
  v.volume = Number.isFinite(cfg.volume) ? cfg.volume : 1;
  v.playbackRate = Number.isFinite(cfg.playbackRate) ? cfg.playbackRate : 1;

  const tracks = Array.isArray(cfg.tracks) ? cfg.tracks : [];
  let ccOn = tracks.length > 0 && cfg.ccOn !== false;
  if (tracks.length) {
    ccBtn.hidden = false;
    tracks.forEach((t, idx) => {
      const tr = document.createElement('track');
      tr.kind = t.kind || 'subtitles';
      tr.label = t.label || 'CC';
      tr.srclang = t.srclang || 'es';
      tr.src = t.src;
      if (ccOn && idx === 0) tr.default = true;
      v.append(tr);
    });
  }
  if (cfg.msgId) expandBtn.hidden = false;

  const syncCc = () => {
    [...(v.textTracks || [])].forEach((tr, idx) => { tr.mode = (ccOn && idx === 0) ? 'showing' : 'hidden'; });
    ccBtn.classList.toggle('is-active', ccOn);
    ccBtn.setAttribute('aria-pressed', String(ccOn));
  };
  const syncBtns = () => {
    playBtn.innerHTML = v.paused ? SVG_PLAY : SVG_PAUSE;
    muteBtn.innerHTML = v.muted ? SVG_MUTED : SVG_SOUND;
    root.classList.toggle('is-paused', v.paused);
  };
  const syncProg = () => {
    const dur = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : 0;
    const cur = Number.isFinite(v.currentTime) ? v.currentTime : 0;
    const pct = dur > 0 ? Math.max(0, Math.min(100, (cur / dur) * 100)) : 0;
    progEl.style.width = `${pct.toFixed(2)}%`;
    thumbEl.style.left = `${pct.toFixed(2)}%`;
    timeEl.textContent = dur > 0 ? `${fmt(cur)} / ${fmt(dur)}` : fmt(cur);
  };

  v.addEventListener('loadedmetadata', () => { syncCc(); syncProg(); });
  v.addEventListener('canplay', () => {
    const st = Number(cfg.currentTime || 0);
    if (st > 0.2 && Number.isFinite(v.duration) && st < v.duration - 0.3 && v.currentTime < 0.2) {
      try { v.currentTime = st; } catch {}
    }
  }, { once: true });
  v.addEventListener('play', syncBtns);
  v.addEventListener('pause', syncBtns);
  v.addEventListener('volumechange', syncBtns);
  v.addEventListener('timeupdate', syncProg);

  const returnToMain = (mode = 'return') => {
    window.viaDesktop?.returnFromPip?.({
      msgId: cfg.msgId || '',
      url: cfg.url || '',
      src: cfg.src || '',
      slideIdx: Number(cfg.slideIdx || 0),
      currentTime: Number.isFinite(v.currentTime) ? v.currentTime : 0,
      mode,
    });
  };

  playBtn.addEventListener('click', (e) => { e.stopPropagation(); if (v.paused) void v.play().catch(() => {}); else v.pause(); });
  muteBtn.addEventListener('click', (e) => { e.stopPropagation(); v.muted = !v.muted; syncBtns(); });
  ccBtn.addEventListener('click', (e) => { e.stopPropagation(); ccOn = !ccOn; syncCc(); });
  expandBtn.addEventListener('click', (e) => { e.stopPropagation(); returnToMain('fullscreen'); });
  closeBtn.addEventListener('click', (e) => { e.stopPropagation(); window.viaDesktop?.closePipWindow?.() || window.close(); });
  v.addEventListener('dblclick', () => returnToMain('return'));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.preventDefault(); window.viaDesktop?.closePipWindow?.() || window.close(); }
    else if (e.key === ' ') { e.preventDefault(); if (v.paused) void v.play().catch(() => {}); else v.pause(); }
    else if (e.key === 'm' || e.key === 'M') { e.preventDefault(); v.muted = !v.muted; syncBtns(); }
    else if ((e.key === 'c' || e.key === 'C') && !ccBtn.hidden) { e.preventDefault(); ccOn = !ccOn; syncCc(); }
  });

  let lastSeek = 0;
  let pendingSec = null;
  const scrub = (clientX, commit = false) => {
    if (!Number.isFinite(v.duration) || v.duration <= 0) return;
    const r = scrubber.getBoundingClientRect();
    if (r.width <= 0) return;
    const ratio = Math.max(0, Math.min(1, (clientX - r.left) / r.width));
    const sec = ratio * v.duration;
    pendingSec = sec;
    progEl.style.width = `${(ratio * 100).toFixed(2)}%`;
    thumbEl.style.left = `${(ratio * 100).toFixed(2)}%`;
    timeEl.textContent = `${fmt(sec)} / ${fmt(v.duration)}`;
    const now = performance.now();
    if (commit || now - lastSeek >= 140) {
      lastSeek = now;
      v.currentTime = sec;
    }
  };
  scrubber.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    e.preventDefault();
    root.classList.add('is-scrubbing');
    try { scrubber.setPointerCapture?.(e.pointerId); } catch {}
    scrub(e.clientX, true);
    const onM = (me) => { me.preventDefault(); scrub(me.clientX, false); };
    const onU = () => {
      root.classList.remove('is-scrubbing');
      if (pendingSec !== null && Number.isFinite(v.duration)) { v.currentTime = pendingSec; pendingSec = null; }
      document.removeEventListener('pointermove', onM);
      document.removeEventListener('pointerup', onU);
      document.removeEventListener('pointercancel', onU);
    };
    document.addEventListener('pointermove', onM, { passive: false });
    document.addEventListener('pointerup', onU);
    document.addEventListener('pointercancel', onU);
  });

  // Show the OSD while the pointer moves, then fade it after a short idle period.
  let idleTimer = null;
  const wake = () => {
    root.classList.add('is-active');
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => { if (!root.matches('.is-scrubbing')) root.classList.remove('is-active'); }, 2500);
  };
  document.addEventListener('pointermove', wake, { passive: true });
  document.addEventListener('pointerdown', wake, { passive: true });
  document.addEventListener('mouseleave', () => { clearTimeout(idleTimer); root.classList.remove('is-active'); });
  wake();

  syncBtns();
  syncCc();
  void v.play().catch(() => { v.muted = true; syncBtns(); void v.play().catch(() => {}); });
})();
