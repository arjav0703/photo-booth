const video = document.getElementById('video');
const canvas = document.getElementById('canvas');
const preview = document.getElementById('preview');
const previewPlaceholder = document.getElementById('previewPlaceholder');
const countdownEl = document.getElementById('countdown');
const flashEl = document.getElementById('flash');

const startCameraBtn = document.getElementById('startCameraBtn');
const timerBtn = document.getElementById('timerBtn');
const snapBtn = document.getElementById('snapBtn');
const printBtn = document.getElementById('printBtn');
const retakeBtn = document.getElementById('retakeBtn');

const ditherEl = document.getElementById('dither');
const intensityEl = document.getElementById('intensity');
const deviceEl = document.getElementById('device');
const topFirstEl = document.getElementById('topFirst');

const statusDot = document.getElementById('statusDot');
const statusText = document.getElementById('statusText');

let stream = null;
let capturedDataUrl = null;
let timerRunning = false;

function setStatus(message, state = 'idle') {
  statusText.textContent = message;
  statusDot.className = `dot ${state}`;
}

function setCaptureEnabled(enabled) {
  timerBtn.disabled = !enabled || timerRunning;
  snapBtn.disabled = !enabled || timerRunning;
}

async function startCamera() {
  try {
    if (stream) {
      stream.getTracks().forEach(t => t.stop());
      stream = null;
    }
    setStatus('Requesting camera access...', 'busy');
    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 960 } },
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
  if (!stream || timerRunning) return;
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
  capturePhoto();
  timerRunning = false;
  setCaptureEnabled(true);
}

function capturePhoto() {
  if (!stream) {
    setStatus('Start the camera first.', 'error');
    return;
  }
  const w = video.videoWidth || 1280;
  const h = video.videoHeight || 960;
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // Mirror the capture to match the selfie preview feel.
  ctx.save();
  ctx.translate(w, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(video, 0, 0, w, h);
  ctx.restore();

  // Slight contrast boost for thermal output
  // (actual dithering is done server-side by catprinter.img)
  capturedDataUrl = canvas.toDataURL('image/png');
  preview.src = capturedDataUrl;
  preview.classList.remove('hidden');
  previewPlaceholder.classList.add('hidden');
  printBtn.disabled = false;
  retakeBtn.disabled = false;

  // flash effect
  flashEl.classList.remove('fire');
  // force reflow to restart animation
  void flashEl.offsetWidth;
  flashEl.classList.add('fire');

  setStatus('Photo captured. Preview ready - hit "Print photo" when ready.', 'ok');
}

function retake() {
  capturedDataUrl = null;
  preview.removeAttribute('src');
  preview.classList.add('hidden');
  previewPlaceholder.classList.remove('hidden');
  printBtn.disabled = true;
  retakeBtn.disabled = true;
  setStatus('Ready for another shot.', 'ok');
}

async function printPhoto() {
  if (!capturedDataUrl) {
    setStatus('No photo to print. Capture one first.', 'error');
    return;
  }
  printBtn.disabled = true;
  timerBtn.disabled = true;
  snapBtn.disabled = true;
  retakeBtn.disabled = true;
  setStatus('Sending to printer... make sure it is on and nearby.', 'busy');

  const payload = {
    image: capturedDataUrl,
    dither: ditherEl.value,
    intensity: parseInt(intensityEl.value || '93', 10),
    device: deviceEl.value.trim(),
    top_first: topFirstEl.checked
  };

  try {
    const res = await fetch('/api/print', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      throw new Error(data.error || `Print failed (HTTP ${res.status})`);
    }
    setStatus('Print job sent successfully.', 'ok');
  } catch (err) {
    console.error(err);
    setStatus(`Print failed: ${err.message || err}`, 'error');
  } finally {
    const hasPhoto = !!capturedDataUrl;
    printBtn.disabled = !hasPhoto;
    retakeBtn.disabled = !hasPhoto;
    setCaptureEnabled(!!stream);
  }
}

startCameraBtn.addEventListener('click', startCamera);
timerBtn.addEventListener('click', runCountdownAndCapture);
snapBtn.addEventListener('click', capturePhoto);
printBtn.addEventListener('click', printPhoto);
retakeBtn.addEventListener('click', retake);

// Auto-start camera on load (will prompt for permission).
startCamera();
