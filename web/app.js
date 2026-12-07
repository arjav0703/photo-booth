const video = document.getElementById('video');
const canvas = document.getElementById('canvas');
const preview = document.getElementById('preview');
const previewPlaceholder = document.getElementById('previewPlaceholder');
const countdownEl = document.getElementById('countdown');
const flashEl = document.getElementById('flash');
const videoWrap = document.querySelector('.video-wrap');
const previewWrap = document.querySelector('.preview-wrap');

const startCameraBtn = document.getElementById('startCameraBtn');
const ratioBtn = document.getElementById('ratioBtn');
const timerBtn = document.getElementById('timerBtn');
const snapBtn = document.getElementById('snapBtn');
const printBtn = document.getElementById('printBtn');
const retakeBtn = document.getElementById('retakeBtn');

const ditherEl = document.getElementById('dither');
const intensityEl = document.getElementById('intensity');
const deviceEl = document.getElementById('device');
const topFirstEl = document.getElementById('topFirst');
const stripCountEl = document.getElementById('stripCount');
const stripBtn = document.getElementById('stripBtn');
const stripPreview = document.getElementById('stripPreview');

const statusDot = document.getElementById('statusDot');
const statusText = document.getElementById('statusText');

let stream = null;
let capturedDataUrl = null;
let capturedImages = []; // strip mode: array of data URLs
let timerRunning = false;
let stripRunning = false;
let captureRatio = 'portrait'; // 'portrait' | 'landscape'

function setStatus(message, state = 'idle') {
  statusText.textContent = message;
  statusDot.className = `dot ${state}`;
}

function setCaptureEnabled(enabled) {
  const busy = timerRunning || stripRunning;
  timerBtn.disabled = !enabled || busy;
  snapBtn.disabled = !enabled || busy;
  stripBtn.disabled = !enabled || busy;
  stripCountEl.disabled = busy;
}

function applyRatio() {
  const portrait = captureRatio === 'portrait';
  videoWrap.classList.toggle('landscape', !portrait);
  previewWrap.classList.toggle('landscape', !portrait);
  stripPreview.classList.toggle('landscape', !portrait);
  ratioBtn.textContent = portrait ? 'Ratio: Portrait' : 'Ratio: Landscape';
}

function renderStripPreview() {
  stripPreview.innerHTML = '';
  if (!capturedImages.length) {
    stripPreview.classList.add('hidden');
    return;
  }
  const total = parseInt(stripCountEl.value, 10) || capturedImages.length;
  for (let i = 0; i < total; i++) {
    if (capturedImages[i]) {
      const img = document.createElement('img');
      img.src = capturedImages[i];
      img.alt = `Strip photo ${i + 1}`;
      stripPreview.appendChild(img);
    } else {
      const slot = document.createElement('div');
      slot.className = 'slot';
      slot.textContent = String(i + 1);
      stripPreview.appendChild(slot);
    }
  }
  stripPreview.classList.remove('hidden');
}

function toggleRatio() {
  captureRatio = captureRatio === 'portrait' ? 'landscape' : 'portrait';
  applyRatio();
  if (capturedDataUrl || capturedImages.length) {
    setStatus(`Ratio switched to ${captureRatio}. Retake/clear to apply it to new photos.`, 'ok');
  } else {
    setStatus(`Ratio set to ${captureRatio}.`, 'ok');
  }
}

async function startCamera() {
  try {
    if (stream) {
      stream.getTracks().forEach(t => t.stop());
      stream = null;
    }
    setStatus('Requesting camera access...', 'busy');
    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user', width: { ideal: 1440 }, height: { ideal: 1920 } },
      audio: false
    });
    video.srcObject = stream;
    await video.play();
    startCameraBtn.textContent = 'Restart camera';
    setCaptureEnabled(true);
    setStatus('Camera ready. Use "Start 3s timer" or "Snap now".', 'ok');
  } catch (err) {
    console.error(err);
    setCaptureEnabled(false);
    setStatus(`Camera error: ${err.message || err}`, 'error');
  }
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function runCountdownAndCapture() {
  if (!stream || timerRunning || stripRunning) return;
  timerRunning = true;
  setCaptureEnabled(false);
  printBtn.disabled = true;
  retakeBtn.disabled = true;

  for (let n = 3; n >= 1; n--) {
    countdownEl.textContent = String(n);
    countdownEl.classList.remove('hidden');
    setStatus(`Taking photo in ${n}...`, 'busy');
    await sleep(1000);
  }
  countdownEl.classList.add('hidden');
  capturePhoto({ mode: 'single' });
  timerRunning = false;
  setCaptureEnabled(true);
}

function capturePhoto({ mode = 'single' } = {}) {
  if (!stream) {
    setStatus('Start the camera first.', 'error');
    return;
  }
  const vw = video.videoWidth || 1080;
  const vh = video.videoHeight || 1440;
  const targetRatio = captureRatio === 'portrait' ? (3 / 4) : (4 / 3);
  let sw = vw;
  let sh = Math.round(vw / targetRatio);
  if (sh > vh) {
    sh = vh;
    sw = Math.round(vh * targetRatio);
  }
  const sx = Math.floor((vw - sw) / 2);
  const sy = Math.floor((vh - sh) / 2);

  canvas.width = sw;
  canvas.height = sh;
  const ctx = canvas.getContext('2d');

  // Mirror the capture to match the selfie preview feel.
  ctx.save();
  ctx.translate(sw, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(video, sx, sy, sw, sh, 0, 0, sw, sh);
  ctx.restore();

  // Slight contrast boost for thermal output
  // (actual dithering is done server-side by catprinter.img)
  const dataUrl = canvas.toDataURL('image/png');

  if (mode === 'strip') {
    capturedImages.push(dataUrl);
    capturedDataUrl = null;
    preview.removeAttribute('src');
    preview.classList.add('hidden');
    previewPlaceholder.classList.add('hidden');
    renderStripPreview();
  } else {
    capturedImages = [];
    stripPreview.innerHTML = '';
    stripPreview.classList.add('hidden');
    capturedDataUrl = dataUrl;
    preview.src = capturedDataUrl;
    preview.classList.remove('hidden');
    previewPlaceholder.classList.add('hidden');
  }

  printBtn.disabled = !(capturedDataUrl || capturedImages.length);
  retakeBtn.disabled = !(capturedDataUrl || capturedImages.length);

  // flash effect
  flashEl.classList.remove('fire');
  // force reflow to restart animation
  void flashEl.offsetWidth;
  flashEl.classList.add('fire');

  if (mode !== 'strip') {
    setStatus(`Photo captured (${captureRatio}). Preview ready - hit "Print photo" when ready.`, 'ok');
  }
  return dataUrl;
}

function retake() {
  capturedDataUrl = null;
  capturedImages = [];
  preview.removeAttribute('src');
  preview.classList.add('hidden');
  previewPlaceholder.classList.remove('hidden');
  stripPreview.innerHTML = '';
  stripPreview.classList.add('hidden');
  printBtn.disabled = true;
  retakeBtn.disabled = true;
  setStatus('Cleared. Ready for another shot.', 'ok');
}

async function sendToPrinter(imageDataUrl) {
  const payload = {
    image: imageDataUrl,
    dither: ditherEl.value,
    intensity: parseInt(intensityEl.value || '93', 10),
    device: deviceEl.value.trim(),
    top_first: topFirstEl.checked
  };
  const res = await fetch('/api/print', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) {
    throw new Error(data.error || `Print failed (HTTP ${res.status})`);
  }
}

async function printPhoto() {
  const images = capturedImages.length ? capturedImages : (capturedDataUrl ? [capturedDataUrl] : []);
  if (!images.length) {
    setStatus('No photo to print. Capture one first.', 'error');
    return;
  }
  printBtn.disabled = true;
  timerBtn.disabled = true;
  snapBtn.disabled = true;
  stripBtn.disabled = true;
  retakeBtn.disabled = true;
  setStatus(images.length > 1 ? `Sending 1/${images.length} to printer...` : 'Sending to printer... make sure it is on and nearby.', 'busy');

  try {
    for (let i = 0; i < images.length; i++) {
      if (images.length > 1) setStatus(`Printing ${i + 1}/${images.length}...`, 'busy');
      await sendToPrinter(images[i]);
      if (i < images.length - 1) await sleep(1200); // small pause between strip prints
    }
    setStatus(images.length > 1 ? `Strip printed (${images.length} photos).` : 'Print job sent successfully.', 'ok');
  } catch (err) {
    console.error(err);
    setStatus(`Print failed: ${err.message || err}`, 'error');
  } finally {
    const hasPhoto = !!(capturedDataUrl || capturedImages.length);
    printBtn.disabled = !hasPhoto;
    retakeBtn.disabled = !hasPhoto;
    setCaptureEnabled(!!stream);
  }
}

async function startStrip() {
  if (!stream || timerRunning || stripRunning) return;
  const count = Math.max(1, Math.min(6, parseInt(stripCountEl.value, 10) || 3));
  stripRunning = true;
  capturedImages = [];
  capturedDataUrl = null;
  preview.removeAttribute('src');
  preview.classList.add('hidden');
  previewPlaceholder.classList.add('hidden');
  printBtn.disabled = true;
  retakeBtn.disabled = true;
  setCaptureEnabled(false);
  renderStripPreview();

  try {
    for (let i = 0; i < count; i++) {
      for (let n = 3; n >= 1; n--) {
        countdownEl.textContent = String(n);
        countdownEl.classList.remove('hidden');
        setStatus(`Strip ${i + 1}/${count}: taking photo in ${n}...`, 'busy');
        await sleep(1000);
      }
      countdownEl.classList.add('hidden');
      capturePhoto({ mode: 'strip' });
      setStatus(`Captured ${i + 1}/${count}.`, 'ok');
      if (i < count - 1) await sleep(900); // pause between shots
    }
    setStatus(`Strip ready (${count} photos). Hit "Print photo" to print one by one.`, 'ok');
    printBtn.disabled = false;
    retakeBtn.disabled = false;
  } catch (err) {
    console.error(err);
    setStatus(`Strip capture failed: ${err.message || err}`, 'error');
  } finally {
    countdownEl.classList.add('hidden');
    stripRunning = false;
    setCaptureEnabled(!!stream);
    const hasPhoto = !!(capturedDataUrl || capturedImages.length);
    printBtn.disabled = !hasPhoto;
    retakeBtn.disabled = !hasPhoto;
  }
}

startCameraBtn.addEventListener('click', startCamera);
ratioBtn.addEventListener('click', toggleRatio);
timerBtn.addEventListener('click', runCountdownAndCapture);
snapBtn.addEventListener('click', () => capturePhoto({ mode: 'single' }));
stripBtn.addEventListener('click', startStrip);
printBtn.addEventListener('click', printPhoto);
retakeBtn.addEventListener('click', retake);

applyRatio();
// Auto-start camera on load (will prompt for permission).
startCamera();
