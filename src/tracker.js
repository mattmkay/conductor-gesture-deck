import { FilesetResolver, GestureRecognizer } from '@mediapipe/tasks-vision';
import { CONFIG } from './config.js';

// Webcam + MediaPipe gesture recogniser. detect() returns, per hand, the 21
// landmarks (normalised to the unmirrored video frame), the same landmarks in
// 3D (metres, hand-centred) and the recognised gesture, once per camera frame.
export class Tracker {
  constructor(video) {
    this.video = video;
    this.recognizer = null;
    this.fileset = null;
    this.delegate = null;
    this.cameraOn = false;
    this.fresh = false; // a new camera frame is waiting
    this.frameEvents = false;
    this.lastVideoTime = -1;
    this.lastStamp = 0;
    this.inferMs = 0;
    this.inferPeak = 0; // slowest detection since it was last read
    this.hz = 0;
    this.lastDetectAt = 0;
  }

  get ready() {
    return !!this.recognizer && this.cameraOn;
  }

  options(delegate, runningMode = 'VIDEO') {
    return {
      baseOptions: { modelAssetPath: CONFIG.modelUrl, delegate },
      runningMode,
      numHands: 2,
      // Keep detection low: on the GPU delegate the palm detector scores a second
      // hand well under 0.5, and at 0.5+ it is silently dropped (measured on
      // MediaPipe's own two-hand test photos; 0.3 finds both, no false hands).
      minHandDetectionConfidence: CONFIG.detectConfidence,
      minHandPresenceConfidence: CONFIG.presenceConfidence,
      minTrackingConfidence: CONFIG.trackingConfidence,
    };
  }

  async loadModel() {
    this.fileset = await FilesetResolver.forVisionTasks(CONFIG.wasmPath);
    try {
      this.recognizer = await GestureRecognizer.createFromOptions(this.fileset, this.options('GPU'));
      this.delegate = 'GPU';
    } catch (err) {
      console.warn('GPU delegate unavailable, using CPU', err);
      this.recognizer = await GestureRecognizer.createFromOptions(this.fileset, this.options('CPU'));
      this.delegate = 'CPU';
    }
    // The first inference compiles shaders and can take a few hundred ms; do it now.
    const blank = document.createElement('canvas');
    blank.width = blank.height = 96;
    blank.getContext('2d').fillRect(0, 0, 96, 96);
    for (let i = 0; i < 2; i++) this.recognizer.recognizeForVideo(blank, (this.lastStamp = performance.now() + i));
  }

  // A second recogniser for still images, with the same settings. Used to check
  // the pose rules against photos of real hands (see README, "Testing").
  async imageRecognizer() {
    return GestureRecognizer.createFromOptions(this.fileset, this.options(this.delegate, 'IMAGE'));
  }

  async startCamera({ fake = false } = {}) {
    const stream = fake
      ? fakeStream()
      : await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: 'user',
            width: { ideal: 1280 },
            height: { ideal: 720 },
            frameRate: { ideal: 60 },
          },
        });
    this.video.srcObject = stream;
    await this.video.play();
    this.cameraOn = true;

    // Run the model once per camera frame, not once per screen frame: the screen
    // refreshes two or three times for every picture the camera delivers.
    if ('requestVideoFrameCallback' in this.video) {
      this.frameEvents = true;
      const onFrame = () => {
        this.fresh = true;
        this.video.requestVideoFrameCallback(onFrame);
      };
      this.video.requestVideoFrameCallback(onFrame);
    }
  }

  // How long the graphics card takes to answer one trivial question, in ms.
  // Normally under 2. Tens of ms means something else is keeping it busy, and
  // hand tracking, which asks it several things per frame, slows down with it.
  gpuPing() {
    try {
      if (!this.pingGl) {
        const cv = document.createElement('canvas');
        cv.width = cv.height = 4;
        this.pingGl = cv.getContext('webgl2') || cv.getContext('webgl');
        this.pingPx = new Uint8Array(4);
      }
      const gl = this.pingGl;
      if (!gl || gl.isContextLost()) return -1;
      const t0 = performance.now();
      gl.clearColor(Math.random(), 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, this.pingPx);
      return performance.now() - t0;
    } catch {
      return -1;
    }
  }

  // Which graphics card the browser is drawing with.
  gpuName() {
    try {
      this.gpuPing();
      const ext = this.pingGl?.getExtension('WEBGL_debug_renderer_info');
      return ext ? String(this.pingGl.getParameter(ext.UNMASKED_RENDERER_WEBGL)).slice(0, 120) : '';
    } catch {
      return '';
    }
  }

  detect(now) {
    const v = this.video;
    if (!this.ready || v.readyState < 2 || !v.videoWidth) return null;
    if (this.frameEvents) {
      if (!this.fresh) return null;
      this.fresh = false;
    } else {
      if (v.currentTime === this.lastVideoTime) return null;
      this.lastVideoTime = v.currentTime;
    }

    const stamp = Math.max(now, this.lastStamp + 1); // must strictly increase
    this.lastStamp = stamp;
    const t0 = performance.now();
    let result;
    try {
      result = this.recognizer.recognizeForVideo(v, stamp);
    } catch (err) {
      console.error('hand detection failed', err);
      return null;
    }
    const t1 = performance.now();
    this.inferMs += (t1 - t0 - this.inferMs) * 0.1;
    this.inferPeak = Math.max(this.inferPeak, t1 - t0);
    if (this.lastDetectAt) {
      const hz = 1000 / Math.max(t1 - this.lastDetectAt, 1);
      this.hz += (hz - this.hz) * 0.1;
    }
    this.lastDetectAt = t1;
    return unpack(result);
  }
}

export function unpack(result) {
  return (result.landmarks || []).map((landmarks, i) => {
    const side = (result.handedness || result.handednesses)?.[i]?.[0];
    const g = result.gestures?.[i]?.[0];
    return {
      landmarks,
      world: result.worldLandmarks?.[i] || null,
      label: side?.categoryName ?? '',
      score: side?.score ?? 0,
      gesture: { name: g?.categoryName || 'None', score: g?.score ?? 0 },
    };
  });
}

// A synthetic camera (no hands in it) so the pipeline can run without a webcam: ?fakecam
function fakeStream() {
  const c = document.createElement('canvas');
  c.width = 640;
  c.height = 360;
  const ctx = c.getContext('2d');
  const paint = () => {
    const t = performance.now() / 1000;
    const g = ctx.createLinearGradient(0, 0, c.width, c.height);
    g.addColorStop(0, `hsl(${205 + Math.sin(t) * 12} 35% 22%)`);
    g.addColorStop(1, 'hsl(215 40% 8%)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.fillStyle = 'rgba(255,255,255,.08)';
    ctx.fillRect(((t * 60) % (c.width + 80)) - 80, 0, 80, c.height);
  };
  paint();
  setInterval(paint, 33);
  return c.captureStream(30);
}
