/* Pre-generate and store MP3 audio for Pavizhithazh works.
 * This file is loaded only on the password-protected Admin page.
 * Text is processed locally by the Mithi Tiny worker; no TTS API receives it.
 */
(function () {
  'use strict';

  var MODEL_BASE = 'https://huggingface.co/Oomni/mithi-tiny/resolve/b56ed156bbcbd059bc70985542c01c16ed1d06ef/';
  var WORKER_URL = '/js/mithi/worker.mjs?v=20261230-pwa-fix-1';
  var BUCKET = 'work-audio';
  var VOICE = 'charvi';
  var BITRATE = 48;
  var SAMPLE_RATE = 24000;
  var BLOCK_SIZE = 1152;

  var worker = null;
  var workerReady = null;
  var workerResolve = null;
  var workerReject = null;
  var activeProgress = null;
  var workerStartupTimer = null;
  var activeJob = null;
  var nextJobId = 0;
  var stopAfterCurrent = false;

  function notify(message) {
    if (typeof activeProgress === 'function') activeProgress(String(message || ''));
  }

  function categorySpeed(category) {
    if (category === 'kavithai') return 0.88;
    if (category === 'kathai') return 0.94;
    if (category === 'kulandhai') return 1.0;
    return 0.96;
  }

  function releaseWorker() {
    if (worker) {
      try { worker.terminate(); } catch (e) {}
    }
    worker = null;
    workerReady = null;
    workerResolve = null;
    workerReject = null;
  }

  function onWorkerMessage(event) {
    var message = event.data || {};

    if (message.type === 'progress') {
      var percent = '';
      if (message.total > 0) {
        percent = ' · ' + Math.min(100, Math.round((message.loaded || 0) * 100 / message.total)) + '%';
      }
      notify((message.stage || 'தமிழ் AI குரல் தயாராகிறது') + percent);
      return;
    }

    if (message.type === 'ready') {
      if (workerStartupTimer) { clearTimeout(workerStartupTimer); workerStartupTimer = null; }
      if (workerResolve) {
        var resolve = workerResolve;
        workerResolve = null;
        workerReject = null;
        resolve(worker);
      }
      notify('தமிழ் AI குரல் தயாராகிவிட்டது. இப்போது MP3 உருவாக்கலாம்.');
      return;
    }

    if (message.type === 'chunk') {
      if (activeJob && message.id === activeJob.id && message.audio) {
        try {
          encodeAudioChunk(activeJob, message.audio);
          activeJob.chunkCount += 1;
          if (activeJob.chunkCount % 4 === 0) {
            notify('ஒலிக்கோப்பு உருவாக்கப்படுகிறது… (' + activeJob.chunkCount + ' பகுதிகள்)');
          }
        } catch (error) {
          failActiveJob(error);
        }
      }
      return;
    }

    if (message.type === 'done') {
      if (!activeJob || message.id !== activeJob.id) return;
      try {
        finishEncoding(activeJob);
        var completed = activeJob;
        activeJob = null;
        if (completed.timer) clearTimeout(completed.timer);
        completed.resolve(completed.blob);
      } catch (error) {
        failActiveJob(error);
      }
      return;
    }

    if (message.type === 'error') {
      if (workerStartupTimer) { clearTimeout(workerStartupTimer); workerStartupTimer = null; }
      var reason = new Error(message.message || 'Mithi Tiny ஒலி உருவாக்கத்தில் பிழை ஏற்பட்டது.');
      if (workerReject) {
        var reject = workerReject;
        workerResolve = null;
        workerReject = null;
        workerReady = null;
        var failedWorker = worker;
        worker = null;
        if (failedWorker) { try { failedWorker.terminate(); } catch (e) {} }
        reject(reason);
      } else if (activeJob && (!message.id || message.id === activeJob.id)) {
        failActiveJob(reason);
      }
    }
  }

  function failActiveJob(error) {
    if (!activeJob) return;
    var failed = activeJob;
    activeJob = null;
    if (failed.timer) clearTimeout(failed.timer);
    failed.reject(error instanceof Error ? error : new Error(String(error)));
  }

  function ensureWorker(onProgress) {
    if (typeof window.lamejs === 'undefined' || !window.lamejs.Mp3Encoder) {
      return Promise.reject(new Error('MP3 Encoder ஏற்றப்படவில்லை. பக்கத்தைப் புதுப்பித்து மீண்டும் முயற்சிக்கவும்.'));
    }

    activeProgress = onProgress || activeProgress;
    if (workerReady) return workerReady;

    workerReady = new Promise(function (resolve, reject) {
      workerResolve = resolve;
      workerReject = reject;

      try {
        worker = new Worker(WORKER_URL, { type: 'module', name: 'pavizhithazh-mithi-mp3-generator' });
        worker.onmessage = onWorkerMessage;
        worker.onerror = function (event) {
          if (workerStartupTimer) { clearTimeout(workerStartupTimer); workerStartupTimer = null; }
          var error = new Error(event.message || 'தமிழ் AI குரல் இயந்திரத்தைத் தொடங்க முடியவில்லை.');
          if (workerReject) {
            var rejectStartup = workerReject;
            workerResolve = null;
            workerReject = null;
            workerReady = null;
            try { worker.terminate(); } catch (e) {}
            worker = null;
            rejectStartup(error);
          } else {
            failActiveJob(error);
            releaseWorker();
          }
        };
        worker.onmessageerror = function () {
          if (workerStartupTimer) { clearTimeout(workerStartupTimer); workerStartupTimer = null; }
          var error = new Error('குரல் இயந்திரத்திலிருந்து பதிலைப் பெற முடியவில்லை.');
          if (workerReject) {
            var rejectStartup = workerReject;
            workerResolve = null;
            workerReject = null;
            workerReady = null;
            try { worker.terminate(); } catch (e) {}
            worker = null;
            rejectStartup(error);
          } else {
            failActiveJob(error);
            releaseWorker();
          }
        };
        notify('முதல் முறையில் Mithi Tiny குரல் மாதிரி பதிவிறங்குகிறது. இது நிர்வாகப் பக்கத்தில் மட்டும் நடைபெறும்…');
        workerStartupTimer = setTimeout(function () {
          if (!workerReject) return;
          var rejectStartup = workerReject;
          workerResolve = null;
          workerReject = null;
          workerReady = null;
          var failedWorker = worker;
          worker = null;
          if (failedWorker) { try { failedWorker.terminate(); } catch (e) {} }
          rejectStartup(new Error('Mithi Tiny குரல் இயந்திரம் 15 நிமிடங்களுக்குள் தொடங்கவில்லை. இணைய இணைப்பைச் சரிபார்த்து மீண்டும் முயற்சிக்கவும்.'));
          workerStartupTimer = null;
        }, 15 * 60 * 1000);
        worker.postMessage({ type: 'init', base: MODEL_BASE, threads: 2, frontend: true });
      } catch (error) {
        if (workerStartupTimer) { clearTimeout(workerStartupTimer); workerStartupTimer = null; }
        workerReady = null;
        workerResolve = null;
        workerReject = null;
        reject(error);
      }
    });

    // Do not let a failed worker keep a stale rejected promise forever.
    workerReady.catch(function () {
      if (workerReady) {
        workerReady = null;
        workerResolve = null;
        workerReject = null;
      }
    });
    return workerReady;
  }

  function encodeAudioChunk(job, rawAudio) {
    var samples = rawAudio instanceof Float32Array ? rawAudio : new Float32Array(rawAudio);
    if (!samples.length) return;

    var joined = new Int16Array(job.tail.length + samples.length);
    joined.set(job.tail, 0);
    for (var i = 0; i < samples.length; i++) {
      var value = Math.max(-1, Math.min(1, samples[i]));
      joined[job.tail.length + i] = value < 0 ? Math.round(value * 32768) : Math.round(value * 32767);
    }

    var alignedLength = joined.length - (joined.length % BLOCK_SIZE);
    for (var offset = 0; offset < alignedLength; offset += BLOCK_SIZE) {
      var block = joined.subarray(offset, offset + BLOCK_SIZE);
      var encoded = job.encoder.encodeBuffer(block);
      if (encoded && encoded.length) job.mp3Parts.push(encoded);
    }
    job.tail = joined.slice(alignedLength);
  }

  function finishEncoding(job) {
    if (job.tail.length) {
      var finalBlock = job.encoder.encodeBuffer(job.tail);
      if (finalBlock && finalBlock.length) job.mp3Parts.push(finalBlock);
      job.tail = new Int16Array(0);
    }
    var last = job.encoder.flush();
    if (last && last.length) job.mp3Parts.push(last);
    job.blob = new Blob(job.mp3Parts, { type: 'audio/mpeg' });
    if (job.blob.size < 512) throw new Error('MP3 கோப்பில் ஒலி தரவு இல்லை. மீண்டும் முயற்சிக்கவும்.');
  }

  function buildSpeechText(post) {
    var title = String(post.title || '').trim();
    var author = String(post.author || '').trim();
    var content = String(post.content || '').trim();
    if (!content) throw new Error('இந்தப் படைப்பில் ஒலியாக்க உரை இல்லை.');
    return [title, author, content].filter(Boolean).join('. ').replace(/\u00a0/g, ' ');
  }

  async function makeFilePath(post, text) {
    var seed = [post.id, post.category || '', VOICE, String(categorySpeed(post.category)), text].join('|');
    var bytes = new TextEncoder().encode(seed);
    var digest;
    if (window.crypto && window.crypto.subtle) {
      digest = await window.crypto.subtle.digest('SHA-256', bytes);
    } else {
      throw new Error('பாதுகாப்பான கோப்பு அடையாளத்தை உருவாக்க முடியவில்லை. HTTPS இணைப்பைச் சரிபார்க்கவும்.');
    }
    var hash = Array.from(new Uint8Array(digest)).map(function (v) {
      return v.toString(16).padStart(2, '0');
    }).join('');
    var safeId = String(post.id || 'work').replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 80);
    return 'works/' + safeId + '-' + hash.slice(0, 20) + '-' + VOICE + '.mp3';
  }

  async function synthesize(post, onProgress) {
    var speechText = buildSpeechText(post);
    await ensureWorker(onProgress);

    return new Promise(function (resolve, reject) {
      if (activeJob) {
        reject(new Error('மற்றொரு படைப்பின் ஒலிக்கோப்பு ஏற்கெனவே உருவாக்கப்படுகிறது.'));
        return;
      }
      var id = ++nextJobId;
      var job = {
        id: id,
        encoder: new window.lamejs.Mp3Encoder(1, SAMPLE_RATE, BITRATE),
        mp3Parts: [],
        tail: new Int16Array(0),
        chunkCount: 0,
        blob: null,
        resolve: resolve,
        reject: reject
      };
      activeJob = job;
      job.timer = setTimeout(function () {
        if (activeJob !== job) return;
        activeJob = null;
        if (worker) { try { worker.postMessage({ type: 'stop' }); } catch (e) {} }
        reject(new Error('இந்தப் படைப்பின் MP3 உருவாக்கம் 15 நிமிடங்களில் முடிவடையவில்லை. மீண்டும் முயற்சிக்கவும்.'));
      }, 15 * 60 * 1000);
      notify('“' + (post.title || 'படைப்பு') + '” படைப்பின் ஒலி உருவாக்கப்படுகிறது…');

      try {
        worker.postMessage({
          type: 'synth',
          id: id,
          text: speechText,
          lang: 'ta',
          voice: VOICE,
          opts: { speed: categorySpeed(post.category) },
          pieces: null
        });
      } catch (error) {
        if (job.timer) clearTimeout(job.timer);
        activeJob = null;
        reject(error);
      }
    });
  }

  async function uploadMp3(post, blob, onProgress) {
    var db = window.pavizhidhalSupabase;
    if (!db) throw new Error('Supabase இணைப்பு கிடைக்கவில்லை. நிர்வாகப் பக்கத்தைப் புதுப்பிக்கவும்.');

    var text = buildSpeechText(post);
    var path = await makeFilePath(post, text);
    notify('உருவாக்கப்பட்ட MP3 கோப்பு Supabase-ல் சேமிக்கப்படுகிறது…');
    var result = await db.storage.from(BUCKET).upload(path, blob, {
      upsert: true,
      contentType: 'audio/mpeg',
      cacheControl: '31536000'
    });
    if (result.error) throw result.error;

    var publicUrl = db.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
    if (!publicUrl) throw new Error('சேமிக்கப்பட்ட MP3-க்கான பொது இணைப்பைப் பெற முடியவில்லை.');
    return publicUrl;
  }

  async function generateAndUpload(post, onProgress) {
    var blob = await synthesize(post, onProgress);
    return uploadMp3(post, blob, onProgress);
  }

  async function getMissingPublishedWorks() {
    var db = window.pavizhidhalSupabase;
    if (!db) throw new Error('Supabase இணைப்பு கிடைக்கவில்லை.');
    var result = await db.from('posts')
      .select('id,title,author,category,content,audio_url,published')
      .eq('published', true)
      .order('created_at', { ascending: true });
    if (result.error) throw result.error;
    return (result.data || []).filter(function (post) { return !post.audio_url; });
  }

  async function saveAudioUrl(postId, audioUrl) {
    var db = window.pavizhidhalSupabase;
    var result = await db.from('posts')
      .update({ audio_url: audioUrl })
      .eq('id', String(postId))
      .eq('published', true)
      .select('id,audio_url')
      .single();
    if (result.error) throw result.error;
    if (!result.data || String(result.data.id) !== String(postId) || result.data.audio_url !== audioUrl) {
      throw new Error('படைப்பின் ஒலிக்கோப்பு இணைப்பைத் தரவுத்தளத்தில் உறுதிப்படுத்த முடியவில்லை.');
    }
    try {
      var cached = JSON.parse(localStorage.getItem('pavizhidhal_posts') || '[]');
      if (Array.isArray(cached)) {
        cached = cached.map(function (post) {
          return String(post.id) === String(postId) ? Object.assign({}, post, { audioUrl: audioUrl }) : post;
        });
        localStorage.setItem('pavizhidhal_posts', JSON.stringify(cached));
      }
    } catch (cacheError) {
      console.warn('ஒலிக்கோப்பு இணைப்பை உள்ளக நிர்வாகப் பட்டியலில் புதுப்பிக்க முடியவில்லை:', cacheError);
    }
  }

  async function backfill(onProgress) {
    stopAfterCurrent = false;
    var works = await getMissingPublishedWorks();
    var total = works.length;
    if (!total) {
      if (onProgress) onProgress({ done: 0, total: 0, title: '', status: 'எல்லா வெளியான படைப்புகளுக்கும் ஒலிக்கோப்புகள் ஏற்கெனவே உள்ளன.' });
      return { done: 0, total: 0 };
    }

    var done = 0;
    for (var i = 0; i < works.length; i++) {
      var post = works[i];
      if (onProgress) onProgress({
        done: done, total: total, title: post.title,
        status: 'ஒலி உருவாக்கம்: ' + (i + 1) + ' / ' + total + ' — ' + post.title
      });

      var audioUrl = await generateAndUpload(post, function (message) {
        if (onProgress) onProgress({
          done: done, total: total, title: post.title, status: message
        });
      });
      await saveAudioUrl(post.id, audioUrl);
      done += 1;

      if (onProgress) onProgress({
        done: done, total: total, title: post.title,
        status: 'சேமிக்கப்பட்டது ✓ ' + done + ' / ' + total
      });

      if (stopAfterCurrent) break;
    }

    return { done: done, total: total, stopped: stopAfterCurrent };
  }

  function requestStopAfterCurrent() {
    stopAfterCurrent = true;
  }

  function bindBackfillPanel() {
    var panel = document.getElementById('audioBackfillPanel');
    if (!panel) return;

    var startButton = document.getElementById('audioBackfillStart');
    var stopButton = document.getElementById('audioBackfillStop');
    var status = document.getElementById('audioBackfillStatus');
    var progress = document.getElementById('audioBackfillProgress');
    var count = document.getElementById('audioBackfillCount');
    var current = document.getElementById('audioBackfillCurrent');

    function update(state) {
      if (status) status.textContent = state.status || '';
      if (progress) {
        progress.max = Math.max(1, state.total || 1);
        progress.value = state.done || 0;
      }
      if (count) count.textContent = (state.done || 0) + ' / ' + (state.total || 0);
      if (current) current.textContent = state.title ? 'தற்போதைய படைப்பு: ' + state.title : '';
    }

    async function refreshCount() {
      try {
        var missing = await getMissingPublishedWorks();
        update({
          done: 0,
          total: missing.length,
          status: missing.length
            ? missing.length + ' படைப்புகளுக்கு இன்னும் MP3 உருவாக்கப்படவில்லை.'
            : 'எல்லா வெளியான படைப்புகளுக்கும் ஒலிக்கோப்புகள் தயாராக உள்ளன.'
        });
      } catch (error) {
        update({ done: 0, total: 0, status: 'பட்டியலைப் பெற முடியவில்லை: ' + (error.message || error) });
      }
    }

    if (startButton) startButton.addEventListener('click', async function () {
      startButton.disabled = true;
      if (stopButton) stopButton.disabled = false;
      try {
        update({ done: 0, total: 0, status: 'ஒலிக்கோப்புகள் உள்ளனவா என்று சரிபார்க்கிறது…' });
        var result = await backfill(update);
        if (result.total === 0) {
          update({ done: 0, total: 0, status: 'எல்லா வெளியான படைப்புகளுக்கும் MP3 ஏற்கெனவே உள்ளது ✓' });
        } else if (result.stopped) {
          update({
            done: result.done, total: result.total,
            status: result.done + ' படைப்புகளின் ஒலி சேமிக்கப்பட்டது. மீதமுள்ளவை அடுத்த முறை தொடரலாம்.'
          });
        } else {
          update({
            done: result.done, total: result.total,
            status: 'முடிந்தது ✓ ' + result.done + ' படைப்புகளின் MP3 கோப்புகள் சேமிக்கப்பட்டன.'
          });
        }
      } catch (error) {
        update({
          done: Number(progress && progress.value) || 0,
          total: Number(progress && progress.max) || 0,
          status: 'இங்கே நிறுத்தப்பட்டது: ' + (error.message || error) + '. மீண்டும் தொடங்கும்போது ஏற்கெனவே சேமித்த படைப்புகள் தவிர்க்கப்படும்.'
        });
      } finally {
        startButton.disabled = false;
        if (stopButton) stopButton.disabled = true;
      }
    });

    if (stopButton) stopButton.addEventListener('click', function () {
      requestStopAfterCurrent();
      stopButton.disabled = true;
      update({ done: Number(progress && progress.value) || 0, total: Number(progress && progress.max) || 0, status: 'தற்போதைய படைப்பு முடிந்ததும் நிறுத்தப்படும்…' });
    });

    refreshCount();
  }

  function revealAdminPanelAfterLogin() {
    var panel = document.getElementById('audioBackfillPanel');
    if (!panel) return;

    async function verifyAndReveal() {
      try {
        var db = window.pavizhidhalSupabase;
        var sessionResult = await db.auth.getSession();
        if (!sessionResult.data || !sessionResult.data.session) return;
        var adminResult = await db.rpc('pavizhidhal_is_admin');
        if (adminResult.error || adminResult.data !== true) return;
        panel.hidden = false;
        bindBackfillPanel();
      } catch (error) {
        console.warn('Audio tools are unavailable until Admin login completes:', error);
      }
    }

    var hadOverlay = !!document.getElementById('adminAuthOverlay');
    if (!hadOverlay) {
      verifyAndReveal();
      return;
    }
    var observer = new MutationObserver(function () {
      var overlay = document.getElementById('adminAuthOverlay');
      if (overlay) {
        hadOverlay = true;
      } else if (hadOverlay) {
        observer.disconnect();
        verifyAndReveal();
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });
  }

  window.PaviAudio = {
    generateAndUpload: generateAndUpload,
    backfill: backfill,
    requestStopAfterCurrent: requestStopAfterCurrent
  };

  function boot() {
    revealAdminPanelAfterLogin();
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
})();