/* Pavizhithazh reader controls for Oomni Mithi Tiny.
 * Runs inference locally in a Web Worker; the literary text is never posted to a speech API.
 */
(function () {
  'use strict';

  var MODEL_BASE = 'https://huggingface.co/Oomni/mithi-tiny/resolve/b56ed156bbcbd059bc70985542c01c16ed1d06ef/';
  var WORKER_URL = '/js/mithi/worker.mjs';
  var activeWorker = null;
  var workerReady = null;
  var workerReadyResolve = null;
  var workerReadyReject = null;
  var audioContext = null;
  var activeSources = new Set();
  var activePanel = null;
  var activeId = 0;
  var nextStartAt = 0;
  var synthesisFinished = false;
  var scheduledChunks = 0;
  var audioStarted = false;
  var wasStopped = false;
  var workerStartupTimer = null;

  function setStatus(panel, message) {
    if (panel && panel.isConnected) {
      var status = panel.querySelector('.pavi-audio-status');
      if (status) status.textContent = message;
    }
  }

  function setControls(panel, state) {
    if (!panel || !panel.isConnected) return;
    var play = panel.querySelector('[data-pavi-action="play"]');
    var pause = panel.querySelector('[data-pavi-action="pause"]');
    var stop = panel.querySelector('[data-pavi-action="stop"]');
    if (play) {
      play.disabled = state === 'busy' || state === 'playing' || state === 'paused';
      play.textContent = state === 'busy' ? '⏳ தயாராகிறது…' : '▶ கேளுங்கள்';
    }
    if (pause) {
      pause.disabled = state !== 'playing' && state !== 'paused';
      pause.textContent = state === 'paused' ? '▶ தொடர்க' : 'Ⅱ இடைநிறுத்து';
    }
    if (stop) stop.disabled = state === 'idle' || state === 'done';
  }

  function getAudioContext() {
    var AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) throw new Error('இந்த உலாவியில் ஒலி இயக்க வசதி கிடைக்கவில்லை.');
    if (!audioContext) audioContext = new AudioContextClass();
    return audioContext;
  }

  function stopSources() {
    activeSources.forEach(function (source) {
      try { source.stop(0); } catch (e) {}
      try { source.disconnect(); } catch (e) {}
    });
    activeSources.clear();
    nextStartAt = audioContext ? audioContext.currentTime : 0;
    audioStarted = false;
  }

  function finishIfReady() {
    if (wasStopped || !synthesisFinished || activeSources.size !== 0) return;
    var panel = activePanel;
    setControls(panel, 'done');
    setStatus(panel, scheduledChunks ? 'இந்தப் படைப்பின் ஒலிவாசிப்பு முடிந்தது.' : 'ஒலி உருவாகவில்லை. மீண்டும் முயற்சிக்கவும்.');
    if (scheduledChunks) setControls(panel, 'done');
  }

  function enqueueAudio(message) {
    if (!audioContext || !message.audio || message.id !== activeId) return;
    var samples = message.audio instanceof Float32Array ? message.audio : new Float32Array(message.audio);
    if (!samples.length) return;
    var buffer = audioContext.createBuffer(1, samples.length, 24000);
    buffer.copyToChannel(samples, 0);
    var source = audioContext.createBufferSource();
    source.buffer = buffer;
    source.connect(audioContext.destination);
    var startAt = Math.max(audioContext.currentTime + 0.04, nextStartAt);
    nextStartAt = startAt + buffer.duration;
    activeSources.add(source);
    scheduledChunks += 1;
    source.onended = function () {
      activeSources.delete(source);
      try { source.disconnect(); } catch (e) {}
      finishIfReady();
    };
    source.start(startAt);
    if (!audioStarted) {
      audioStarted = true;
      setStatus(activePanel, 'ஒலிவாசிப்பு நடைபெறுகிறது…');
      setControls(activePanel, 'playing');
    }
  }

  function failCurrent(message) {
    stopSources();
    wasStopped = true;
    synthesisFinished = true;
    setControls(activePanel, 'idle');
    setStatus(activePanel, message);
  }

  function onWorkerMessage(event) {
    var message = event.data || {};
    if (message.type === 'progress') {
      if (message.stage === 'Starting the text front end') {
        setStatus(activePanel, 'மாடல் கோப்புகள் பதிவிறக்கம் முடிந்தது. தமிழ் உரை இயந்திரம் தயாராகிறது…');
      } else if (message.total > 0) {
        var percent = Math.min(99, Math.round((message.loaded || 0) * 100 / message.total));
        setStatus(activePanel, (message.stage || 'குரல் கோப்புகள் ஏற்றப்படுகின்றன') + ' · ' + percent + '%');
      } else {
        setStatus(activePanel, message.stage || 'தமிழ் குரல் தயாராகிறது…');
      }
      return;
    }
    if (message.type === 'ready') {
      if (workerStartupTimer) { clearTimeout(workerStartupTimer); workerStartupTimer = null; }
      if (workerReadyResolve) {
        workerReadyResolve(activeWorker);
        workerReadyResolve = null;
        workerReadyReject = null;
      }
      setStatus(activePanel, 'தமிழ் AI குரல் தயாராகிவிட்டது. ஒலியை உருவாக்குகிறது…');
      return;
    }
    if (message.type === 'chunk') {
      if (message.id === activeId) enqueueAudio(message);
      return;
    }
    if (message.type === 'done') {
      if (message.id !== activeId) return;
      synthesisFinished = true;
      finishIfReady();
      return;
    }
    if (message.type === 'error') {
      if (workerStartupTimer) { clearTimeout(workerStartupTimer); workerStartupTimer = null; }
      var errorText = 'ஒலிவாசிப்பை உருவாக்க முடியவில்லை: ' + (message.message || 'தெரியாத பிழை');
      if (workerReadyReject) {
        workerReadyReject(new Error(errorText));
        workerReadyResolve = null;
        workerReadyReject = null;
      } else if (message.id === activeId) {
        failCurrent(errorText);
      } else if (!workerReady) {
        if (workerReadyReject) workerReadyReject(new Error(errorText));
      }
    }
  }

  function ensureWorker() {
    if (workerReady) return workerReady;
    workerReady = new Promise(function (resolve, reject) {
      workerReadyResolve = resolve;
      workerReadyReject = reject;
      try {
        activeWorker = new Worker(WORKER_URL, { type: 'module', name: 'pavizhithazh-mithi-tts' });
        activeWorker.onmessage = onWorkerMessage;
        activeWorker.onerror = function (event) {
          var message = event.message || 'குரல் இயக்கக் கோப்பைத் தொடங்க முடியவில்லை.';
          if (workerStartupTimer) { clearTimeout(workerStartupTimer); workerStartupTimer = null; }
          if (workerReadyReject) workerReadyReject(new Error(message));
          else failCurrent('குரல் இயங்கும் போது பிழை ஏற்பட்டது: ' + message);
          workerReadyResolve = null;
          workerReadyReject = null;
          workerReady = null;
          try { activeWorker.terminate(); } catch (e) {}
          activeWorker = null;
        };
        activeWorker.onmessageerror = function () {
          var message = 'குரல் இயக்கத்திலிருந்து பதிலைப் பெற முடியவில்லை.';
          if (workerStartupTimer) { clearTimeout(workerStartupTimer); workerStartupTimer = null; }
          if (workerReadyReject) workerReadyReject(new Error(message));
          else failCurrent(message);
          workerReadyResolve = null;
          workerReadyReject = null;
          workerReady = null;
          try { activeWorker.terminate(); } catch (e) {}
          activeWorker = null;
        };
        workerStartupTimer = setTimeout(function () {
          if (!workerReadyReject) return;
          var rejectStartup = workerReadyReject;
          workerReadyReject = null;
          workerReadyResolve = null;
          workerReady = null;
          var stalledWorker = activeWorker;
          activeWorker = null;
          if (stalledWorker) { try { stalledWorker.terminate(); } catch (e) {} }
          rejectStartup(new Error('தமிழ் AI குரல் 2 நிமிடங்களாகத் தயாராகவில்லை. இணைய இணைப்பைச் சரிபார்த்து மீண்டும் முயற்சிக்கவும்.'));
          workerStartupTimer = null;
        }, 120000);
        activeWorker.postMessage({ type: 'init', base: MODEL_BASE, threads: 2, frontend: true });
      } catch (error) {
        if (workerStartupTimer) { clearTimeout(workerStartupTimer); workerStartupTimer = null; }
        workerReady = null;
        workerReadyResolve = null;
        workerReadyReject = null;
        reject(error);
      }
    });
    return workerReady;
  }

  function getReadingText(sheet) {
    var title = sheet.querySelector('h1');
    var author = sheet.querySelector('.reading-byline');
    var body = sheet.querySelector('.reading-body');
    var parts = [];
    if (title) parts.push(title.textContent.trim());
    if (author) parts.push(author.textContent.trim());
    if (body) parts.push((body.innerText || body.textContent || '').trim());
    return parts.join('. ').replace(/\u00a0/g, ' ').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  }

  function getSpeed(category) {
    if (category === 'kavithai') return 0.88;
    if (category === 'kulandhai') return 1.0;
    if (category === 'kathai') return 0.94;
    return 0.96;
  }

  async function startReading(panel) {
    if (!panel || !panel.isConnected) return;
    if (activePanel === panel && audioContext && audioContext.state === 'suspended' && activeSources.size) {
      await audioContext.resume();
      setControls(panel, 'playing');
      setStatus(panel, 'ஒலிவாசிப்பு தொடர்கிறது…');
      return;
    }
    if (activePanel === panel && activeId && !synthesisFinished) {
      setStatus(panel, 'ஏற்கெனவே இந்தப் படைப்பின் ஒலி உருவாக்கப்படுகிறது…');
      return;
    }

    stopCurrent(false);
    activePanel = panel;
    synthesisFinished = false;
    wasStopped = false;
    scheduledChunks = 0;
    audioStarted = false;
    activeId += 1;
    var requestId = activeId;
    setControls(panel, 'busy');
    setStatus(panel, 'முதல் பயன்பாட்டில் மாடல் கோப்புகள் பதிவிறங்கலாம். அதன் பிறகு உலாவியில் சேமித்த கோப்புகள் மீண்டும் பயன்படுத்தப்படும்…');

    var sheet = panel.closest('.reading-sheet');
    var text = sheet ? getReadingText(sheet) : '';
    if (!text) {
      setControls(panel, 'idle');
      setStatus(panel, 'இந்தப் படைப்பில் வாசிக்கக்கூடிய உரை இல்லை.');
      return;
    }

    try {
      var context = getAudioContext();
      await context.resume();
      if (requestId !== activeId) return;
      nextStartAt = context.currentTime;
      var voiceSelect = panel.querySelector('[data-pavi-voice]');
      var voice = voiceSelect ? voiceSelect.value : 'charvi';
      var category = (sheet.querySelector('.reading-body') || {}).dataset
        ? sheet.querySelector('.reading-body').dataset.postCategory || ''
        : document.body.getAttribute('data-category') || '';
      await ensureWorker();
      if (requestId !== activeId) return;
      setStatus(panel, 'தமிழ் குரல் மூலம் படைப்பு ஒலியாக்கப்படுகிறது…');
      activeWorker.postMessage({
        type: 'synth',
        id: requestId,
        text: text,
        lang: 'ta',
        voice: voice,
        opts: { speed: getSpeed(category) },
        pieces: null
      });
    } catch (error) {
      if (requestId !== activeId) return;
      failCurrent('ஒலிவாசிப்பு தொடங்கவில்லை. இணைய இணைப்பைச் சரிபார்த்து மீண்டும் முயற்சிக்கவும். (' + (error.message || error) + ')');
      if (activeWorker) {
        try { activeWorker.terminate(); } catch (e) {}
        activeWorker = null;
      }
      workerReady = null;
    }
  }

  function pauseReading(panel) {
    if (!audioContext || !activeSources.size) return;
    if (audioContext.state === 'running') {
      audioContext.suspend().then(function () {
        setControls(panel, 'paused');
        setStatus(panel, 'ஒலிவாசிப்பு இடைநிறுத்தப்பட்டுள்ளது. தொடர்க பொத்தானை அழுத்தலாம்.');
      }).catch(function () {
        setStatus(panel, 'இடைநிறுத்த முடியவில்லை. மீண்டும் முயற்சிக்கவும்.');
      });
    } else if (audioContext.state === 'suspended') {
      audioContext.resume().then(function () {
        setControls(panel, 'playing');
        setStatus(panel, 'ஒலிவாசிப்பு தொடர்கிறது…');
      });
    }
  }

  function stopCurrent(updateStatus) {
    activeId += 1;
    wasStopped = true;
    if (activeWorker) {
      try { activeWorker.postMessage({ type: 'stop' }); } catch (e) {}
    }
    stopSources();
    synthesisFinished = true;
    if (updateStatus !== false && activePanel) {
      setControls(activePanel, 'idle');
      setStatus(activePanel, 'ஒலிவாசிப்பு நிறுத்தப்பட்டது.');
    }
  }

  function mountPanel(sheet) {
    if (!sheet || sheet.querySelector('.pavi-audio-reader')) return;
    var byline = sheet.querySelector('.reading-byline');
    var body = sheet.querySelector('.reading-body');
    if (!byline || !body) return;

    var style = document.getElementById('pavi-audio-reader-style');
    if (!style) {
      style = document.createElement('style');
      style.id = 'pavi-audio-reader-style';
      style.textContent = [
        '.pavi-audio-reader{margin:1.1rem 0 1.25rem;padding:1rem;border:1px solid rgba(107,16,24,.22);border-radius:14px;background:rgba(107,16,24,.045);}',
        '.pavi-audio-title{font-weight:800;margin:0 0 .65rem;color:var(--text-color,#5c1018);}',
        '.pavi-audio-options{display:flex;align-items:center;gap:.55rem;flex-wrap:wrap;margin:0 0 .75rem;}',
        '.pavi-audio-options label{font-size:.9rem;font-weight:600;}',
        '.pavi-audio-options select{font:inherit;padding:.4rem .65rem;border:1px solid #b98b8b;border-radius:8px;background:var(--card-bg,#fff);color:inherit;}',
        '.pavi-audio-controls{display:flex;flex-wrap:wrap;gap:.55rem;}',
        '.pavi-audio-controls button{border:1px solid #6b1018;border-radius:999px;padding:.58rem .95rem;background:#6b1018;color:#fff;font:inherit;cursor:pointer;}',
        '.pavi-audio-controls button:not([data-pavi-action="play"]){background:transparent;color:inherit;}',
        '.pavi-audio-controls button:disabled{opacity:.45;cursor:not-allowed;}',
        '.pavi-audio-status{font-size:.88rem;line-height:1.65;margin:.7rem 0 0;opacity:.86;}',
        '.pavi-audio-credit{font-size:.75rem;line-height:1.5;opacity:.7;margin:.35rem 0 0;}',
        '@media(max-width:520px){.pavi-audio-reader{padding:.8rem}.pavi-audio-controls button{flex:1 1 auto;padding:.55rem .65rem}}'
      ].join('');
      document.head.appendChild(style);
    }

    var panel = document.createElement('section');
    panel.className = 'pavi-audio-reader';
    panel.setAttribute('aria-label', 'படைப்பின் ஒலிவாசிப்பு');
    var voiceId = 'pavi-audio-voice-' + Math.random().toString(36).slice(2, 9);
    panel.innerHTML =
      '<p class="pavi-audio-title">🔊 இந்தப் படைப்பைக் கேளுங்கள்</p>' +
      '<div class="pavi-audio-options"><label for="' + voiceId + '">குரல்:</label>' +
      '<select id="' + voiceId + '" data-pavi-voice aria-label="ஒலிவாசிப்புக் குரலைத் தேர்ந்தெடுக்கவும்">' +
      '<option value="charvi">சார்வி – பெண் குரல்</option><option value="satvik">சாத்விக் – ஆண் குரல்</option></select></div>' +
      '<div class="pavi-audio-controls">' +
      '<button type="button" data-pavi-action="play">▶ கேளுங்கள்</button>' +
      '<button type="button" data-pavi-action="pause" disabled>Ⅱ இடைநிறுத்து</button>' +
      '<button type="button" data-pavi-action="stop" disabled>■ நிறுத்து</button></div>' +
      '<p class="pavi-audio-status" role="status" aria-live="polite">முதல் முறை கேட்கும்போது இணையத்திலிருந்து குரல் கோப்புகள் பதிவிறங்கும். உரை உங்கள் உலாவியிலேயே ஒலியாக்கப்படும்.</p>' +
      '<p class="pavi-audio-credit">Mithi Tiny · ஒலியாக்கம் உங்கள் சாதனத்திலேயே நடைபெறும்; படைப்பின் உரை வெளிச் சேவைக்கு அனுப்பப்படாது.</p>';

    byline.insertAdjacentElement('afterend', panel);
    panel.querySelector('[data-pavi-action="play"]').addEventListener('click', function () {
      startReading(panel);
    });
    panel.querySelector('[data-pavi-action="pause"]').addEventListener('click', function () {
      pauseReading(panel);
    });
    panel.querySelector('[data-pavi-action="stop"]').addEventListener('click', function () {
      if (activePanel === panel) stopCurrent(true);
      else {
        setControls(panel, 'idle');
        setStatus(panel, 'ஒலிவாசிப்பு நிறுத்தப்பட்டது.');
      }
    });
  }

  function scan() {
    var root = document.getElementById('readingContainer') || document;
    var sheets = root.querySelectorAll('.reading-sheet');
    sheets.forEach(mountPanel);
  }

  function boot() {
    scan();
    var root = document.getElementById('readingContainer');
    if (root && window.MutationObserver) {
      var observer = new MutationObserver(function () { scan(); });
      observer.observe(root, { childList: true, subtree: true });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }

  window.addEventListener('pagehide', function () {
    stopCurrent(false);
    if (activeWorker) {
      try { activeWorker.terminate(); } catch (e) {}
      activeWorker = null;
      workerReady = null;
    }
    if (audioContext && audioContext.state !== 'closed') {
      audioContext.close().catch(function () {});
    }
  });
})();