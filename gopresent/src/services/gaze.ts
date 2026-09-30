import type { GazeSample } from '../engine/types';

const WASM = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.0.1/wasm';
const MODEL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
export const GAZE_CONE_DEG = 10;

type Landmarker = {
  detectForVideo(video: HTMLVideoElement, ts: number): { facialTransformationMatrixes?: { data: number[] }[] };
  close(): void;
};

/**
 * Head-pose based attention tracking. It estimates where the face points, not
 * where the pupils look, so it is reported as "facing the camera", a proxy for
 * eye contact. Frames are processed in memory and never stored or uploaded.
 */
export class GazeTracker {
  private landmarker: Landmarker | null = null;
  private timer: number | null = null;
  private lastTs = 0;
  private fps: number;

  constructor(private video: HTMLVideoElement, fps = 12) {
    this.fps = fps;
  }

  async init(): Promise<void> {
    const vision = await import('@mediapipe/tasks-vision');
    const files = await vision.FilesetResolver.forVisionTasks(WASM);
    this.landmarker = (await vision.FaceLandmarker.createFromOptions(files, {
      baseOptions: { modelAssetPath: MODEL, delegate: 'GPU' },
      runningMode: 'VIDEO',
      numFaces: 1,
      outputFacialTransformationMatrixes: true,
    })) as unknown as Landmarker;
  }

  /** Samples at a capped frame rate; drops to 5 FPS when the tab is struggling. */
  start(onSample: (s: Omit<GazeSample, 'tMs'> | null) => void) {
    const tick = () => {
      const t0 = performance.now();
      if (this.landmarker && this.video.readyState >= 2) {
        const ts = Math.max(this.lastTs + 1, t0);
        this.lastTs = ts;
        const res = this.landmarker.detectForVideo(this.video, ts);
        const m = res.facialTransformationMatrixes?.[0]?.data;
        if (m) {
          // Column-major 4x4 rotation: derive yaw (left/right) and pitch (up/down) in degrees.
          const yaw = (Math.atan2(m[8], m[10]) * 180) / Math.PI;
          const pitch = (Math.asin(Math.max(-1, Math.min(1, -m[9]))) * 180) / Math.PI;
          onSample({ yaw, pitch, aligned: Math.abs(yaw) <= GAZE_CONE_DEG && Math.abs(pitch) <= GAZE_CONE_DEG + 5 });
        } else onSample(null);
      }
      const cost = performance.now() - t0;
      if (cost > 50 && this.fps > 5) this.fps = 5;
      this.timer = window.setTimeout(tick, Math.max(0, 1000 / this.fps - cost));
    };
    tick();
  }

  stop() {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
    this.landmarker?.close();
    this.landmarker = null;
  }
}
