const midi = note => 440 * 2 ** ((note - 69) / 12);
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const cc = (root, ...notes) => [root, notes];
const volume = (value, current) => Number.isFinite(value) ? clamp(value, 0, 1) : current;

// These are the visible 0–10 Options values, not Web Audio gain units.
// A stored zero is a choice, not a missing setting.
export function soundPreferences(saved = {}) {
  const level = (v, fallback) => Number.isInteger(v) && v >= 0 && v <= 10 ? v : fallback;
  return { music: level(saved.music, 5), effects: level(saved.effects, 8), muted: saved.muted === true };
}

// MintoDog, CC0. Each MP3 has 100 ms of wrapped audio at both ends so
// decoder padding stays outside the loop. Periods are original PCM frames.
const FIGHT_MUSIC = {
  arena0: { file: "hard-battle-2", frames: 3931200 },
  arena1: { file: "heavy-battle-2", frames: 3661492 },
  arena2: { file: "hard-battle-1", frames: 3984565 },
};

const SCORES = {
  menu: {
    bpm: 115, swing: 0.11, cutoff: 930, lead: "triangle", color: 0.63, pad: true,
    harmony: [
      cc(49, 56, 59, 63, 64), cc(45, 57, 59, 61, 64),
      cc(52, 56, 59, 63, 66), cc(47, 54, 57, 61, 63),
      cc(49, 56, 59, 63, 64), cc(45, 57, 59, 61, 68),
      cc(52, 56, 59, 64, 66), cc(44, 56, 59, 62, 65),
    ],
    melody: [
      [[2, 73, 2], [5, 76, 1], [8, 71, 3], [13, 68, 2]],
      [[3, 69, 2], [7, 71, 2], [10, 73, 4], [15, 76, 1]],
      [[2, 78, 3], [7, 76, 2], [10, 75, 2], [13, 71, 2]],
      [[4, 73, 2], [9, 71, 3], [14, 66, 2]],
      [[2, 73, 2], [5, 76, 1], [8, 80, 4], [14, 76, 2]],
      [[3, 76, 2], [7, 73, 1], [10, 71, 3], [14, 69, 1]],
      [[2, 68, 2], [5, 71, 1], [8, 76, 3], [13, 78, 2]],
      [[0, 77, 3], [5, 75, 1], [7, 71, 2], [11, 68, 3]],
    ],
    bass: [[0, 0, 3.5], [5, 0, 2], [8, 12, 2], [11, 7, 2], [14, 0, 1]],
    stabs: [0, 7, 10], kicks: [[0, 6, 10], [0, 7, 10, 14]],
    snares: [[4, 12], [4, 12, 15]], hats: [0, 2, 4, 6, 7, 8, 10, 12, 14], open: [6, 14],
  },
  select: {
    bpm: 128, swing: 0.08, cutoff: 1250, lead: "square", color: 0.82, pad: true,
    harmony: [
      cc(43, 55, 58, 62, 69), cc(51, 55, 58, 62, 65),
      cc(48, 55, 58, 60, 63), cc(50, 57, 60, 63, 66),
      cc(43, 55, 58, 62, 67), cc(46, 53, 57, 62, 65),
      cc(51, 55, 58, 63, 67), cc(50, 57, 60, 64, 66),
    ],
    melody: [
      [[1, 67, 1], [3, 70, 1], [6, 74, 2], [11, 72, 1], [13, 70, 2]],
      [[2, 67, 2], [6, 70, 1], [9, 75, 2], [14, 77, 2]],
      [[1, 72, 1], [3, 75, 1], [6, 79, 2], [10, 75, 1], [13, 72, 2]],
      [[2, 69, 2], [6, 72, 2], [10, 78, 1], [12, 77, 1], [14, 75, 2]],
      [[1, 67, 1], [3, 70, 1], [6, 74, 1], [8, 79, 3], [14, 77, 2]],
      [[2, 77, 2], [6, 74, 1], [9, 69, 2], [13, 70, 2]],
      [[1, 67, 1], [3, 70, 1], [7, 75, 2], [10, 77, 1], [12, 79, 3]],
      [[2, 81, 2], [6, 78, 2], [10, 76, 1], [12, 72, 1], [14, 69, 2]],
    ],
    bass: [[0, 0, 2], [3, 0, 1], [6, 7, 1.5], [8, 12, 2.5], [11, 0, 1], [14, 7, 1]],
    stabs: [2, 6, 10, 14], kicks: [[0, 6, 10], [0, 3, 8, 11, 14]],
    snares: [[4, 12], [4, 12]], hats: [0, 2, 3, 4, 6, 8, 10, 11, 12, 14, 15], open: [2, 10],
  },
  arena0: {
    bpm: 144, swing: 0.07, cutoff: 1030, lead: "sawtooth", color: 0.86, pad: false,
    harmony: [
      cc(41, 53, 56, 60, 67), cc(41, 53, 56, 60, 63),
      cc(49, 53, 56, 60, 65), cc(48, 55, 58, 61, 64),
      cc(41, 53, 56, 60, 65), cc(44, 56, 60, 63, 70),
      cc(46, 53, 56, 61, 65), cc(48, 55, 58, 64, 68),
    ],
    melody: [
      [[0, 65, 1], [3, 68, 1], [6, 72, 1], [9, 70, 1], [11, 68, 2], [14, 65, 1]],
      [[0, 65, 1], [3, 68, 1], [6, 75, 2], [10, 72, 2], [14, 70, 1]],
      [[0, 73, 2], [5, 72, 1], [7, 68, 2], [11, 65, 2], [14, 68, 1]],
      [[0, 67, 2], [3, 70, 1], [8, 76, 2], [12, 73, 1], [14, 72, 1]],
      [[0, 77, 2], [4, 75, 1], [6, 72, 1], [9, 68, 1], [12, 70, 2]],
      [[0, 72, 2], [3, 75, 1], [6, 80, 2], [11, 77, 1], [13, 75, 1]],
      [[0, 73, 1], [3, 70, 2], [8, 77, 2], [11, 73, 1], [14, 68, 1]],
      [[0, 72, 1], [3, 76, 1], [6, 80, 2], [10, 76, 1], [13, 70, 2]],
    ],
    bass: [[0, 0, 2.8], [3, 0, 1], [6, 12, 1], [8, 0, 1.8], [11, 0, 1], [13, 7, 1], [15, 0, 1]],
    stabs: [0, 3, 8, 14], kicks: [[0, 3, 7, 10], [0, 6, 8, 11, 14]],
    snares: [[4, 12], [4, 9, 12, 15]], hats: [0, 2, 3, 4, 6, 7, 8, 10, 11, 12, 14, 15], open: [6, 14],
  },
  arena1: {
    bpm: 153, swing: 0.04, cutoff: 1760, lead: "triangle", color: 1.05, pad: false,
    harmony: [
      cc(45, 57, 60, 64, 71), cc(48, 55, 60, 64, 67),
      cc(50, 57, 60, 65, 69), cc(52, 59, 62, 68, 71),
      cc(45, 57, 60, 64, 69), cc(53, 60, 64, 65, 69),
      cc(48, 55, 60, 64, 72), cc(52, 59, 62, 65, 68),
    ],
    melody: [
      [[0, 81, 2], [3, 76, 1], [5, 79, 1], [7, 72, 1], [10, 74, 2], [14, 76, 1]],
      [[0, 84, 2], [3, 79, 1], [6, 76, 1], [8, 72, 2], [12, 79, 1], [14, 77, 1]],
      [[0, 77, 1], [2, 81, 2], [5, 84, 1], [7, 81, 1], [10, 77, 2], [14, 74, 1]],
      [[0, 76, 1], [2, 80, 1], [4, 83, 1], [6, 86, 3], [11, 83, 1], [14, 80, 1]],
      [[0, 81, 2], [3, 76, 1], [5, 79, 1], [7, 84, 1], [10, 83, 2], [14, 81, 1]],
      [[0, 77, 2], [3, 81, 1], [5, 84, 1], [9, 88, 2], [13, 84, 2]],
      [[0, 79, 1], [2, 76, 2], [6, 84, 1], [8, 79, 2], [12, 76, 1], [14, 72, 1]],
      [[0, 71, 1], [2, 76, 1], [4, 80, 1], [6, 83, 2], [10, 86, 1], [13, 80, 2]],
    ],
    bass: [[0, 0, 2], [3, 12, 1], [5, 7, 1], [7, 0, 1], [8, 0, 2], [11, 7, 1], [13, 12, 1], [15, 0, 1]],
    stabs: [1, 5, 9, 13], kicks: [[0, 3, 6, 10, 14], [0, 2, 7, 8, 11, 14]],
    snares: [[4, 12, 15], [4, 10, 12]], hats: [0, 1, 2, 3, 5, 6, 7, 8, 9, 10, 11, 13, 14, 15], open: [2, 10],
  },
  arena2: {
    bpm: 137, swing: 0.13, cutoff: 760, lead: "square", color: 0.65, pad: false,
    harmony: [
      cc(40, 52, 55, 59, 66), cc(41, 53, 57, 60, 64),
      cc(48, 55, 59, 64, 67), cc(47, 54, 57, 60, 63),
      cc(40, 52, 55, 59, 64), cc(43, 55, 59, 62, 69),
      cc(45, 57, 60, 64, 67), cc(47, 54, 57, 63, 67),
    ],
    melody: [
      [[1, 64, 2], [5, 67, 1], [7, 71, 1], [10, 78, 3], [15, 76, 1]],
      [[1, 77, 2], [5, 76, 1], [7, 72, 1], [10, 69, 3], [15, 67, 1]],
      [[1, 67, 2], [5, 71, 1], [7, 76, 1], [10, 79, 3], [15, 76, 1]],
      [[1, 75, 2], [5, 72, 1], [7, 69, 1], [10, 66, 3], [15, 63, 1]],
      [[1, 64, 2], [5, 67, 1], [7, 71, 1], [10, 76, 3], [15, 79, 1]],
      [[1, 81, 2], [5, 79, 1], [7, 74, 1], [10, 71, 3], [15, 69, 1]],
      [[1, 72, 2], [5, 76, 1], [7, 79, 1], [10, 84, 3], [15, 79, 1]],
      [[1, 78, 2], [5, 75, 1], [7, 72, 1], [10, 71, 3], [15, 66, 1]],
    ],
    bass: [[0, 0, 3.5], [4, 0, 1.8], [7, 12, 1], [9, 7, 1], [10, 0, 2.5], [14, 12, 1.5]],
    stabs: [0, 6, 11], kicks: [[0, 5, 8, 10], [0, 2, 7, 10, 14]],
    snares: [[4, 12], [4, 11, 12, 15]], hats: [0, 2, 3, 5, 6, 8, 10, 11, 13, 14, 15], open: [3, 11],
  },
};

const SIGNATURES = {
  move: { notes: [76, 81], spacing: 0.035, time: 0.07, gain: 0.085 },
  confirm: { notes: [68, 73, 76, 80], spacing: 0.048, time: 0.17, gain: 0.13 },
  back: { notes: [75, 70, 65], spacing: 0.048, time: 0.09, gain: 0.12 },
  pause: { notes: [71, 66], spacing: 0.07, time: 0.16, gain: 0.115 },
  round: { notes: [52, 59, 64], spacing: 0.073, time: 0.3, gain: 0.16, chord: [59, 64, 67] },
  fight: { notes: [57, 64, 69, 76], spacing: 0.039, time: 0.21, gain: 0.17, chord: [57, 64, 69, 72] },
  ko: { notes: [60, 55, 48, 43], spacing: 0.095, time: 0.34, gain: 0.18, chord: [43, 50, 55] },
  victory: { notes: [69, 73, 76, 81, 80, 83, 85], spacing: 0.078, time: 0.25, gain: 0.16, chord: [57, 64, 73, 80] },
  lose: { notes: [67, 63, 60, 55], spacing: 0.13, time: 0.28, gain: 0.15, chord: [48, 55, 60, 63] },
};

const IMPACTS = {
  hit: { start: 185, end: 63, length: 0.16, noise: 1260, gain: 0.35 },
  heavy: { start: 158, end: 39, length: 0.24, noise: 870, gain: 0.47 },
  block: { start: 590, end: 284, length: 0.14, noise: 2330, gain: 0.22 },
  throw: { start: 184, end: 43, length: 0.29, noise: 720, gain: 0.42 },
};

const SWEEPS = {
  swing: { start: 630, end: 1410, length: 0.115, gain: 0.11, pitch: 190, finish: 96 },
  dash: { start: 310, end: 1150, length: 0.15, gain: 0.145, pitch: 105, finish: 63 },
  jump: { start: 720, end: 1860, length: 0.115, gain: 0.09, pitch: 130, finish: 288 },
  projectile: { start: 1800, end: 520, length: 0.24, gain: 0.17, pitch: 490, finish: 118 },
};

const IMPACT_SAMPLES = {
  hit: ["hit-1", "hit-2", "hit-3"],
  heavy: ["heavy-1", "heavy-2"],
  block: ["block"],
  throw: ["throw"],
};

const ANNOUNCEMENT_SAMPLES = ["ready", "fight", "ko", "round-1", "round-2", "round-3"];
const SAMPLE_NAMES = [
  ...Object.values(IMPACT_SAMPLES).flat(),
  ...ANNOUNCEMENT_SAMPLES.map(name => "voice-" + name),
];

const has = (object, key) => Object.prototype.hasOwnProperty.call(object, key);

// Low, nearly subliminal textures under the music. No downloaded ambience,
// convolution, per-frame nodes, or one-shot timers are needed.
const AMBIENCE = {
  arena0: { low: 66, high: 610, rate: 0.73, wash: 0.059, tones: [57, 116], buzz: 0.011, motion: 0.17, sweep: 122 },
  arena1: { low: 105, high: 1180, rate: 0.58, wash: 0.080, tones: [], buzz: 0, motion: 0.11, sweep: 295 },
  arena2: { low: 126, high: 2570, rate: 0.92, wash: 0.074, tones: [41, 83], buzz: 0.009, motion: 0.23, sweep: 495 },
};
const CONTACT_DUCK = {
  heavy: [0.83, 0.043, 0.11],
  counter: [0.72, 0.077, 0.15],
  super: [0.55, 0.300, 0.21],
  superHit: [0.61, 0.124, 0.18],
  clash: [0.77, 0.065, 0.16],
  throw: [0.78, 0.061, 0.15],
};
const LAND = {
  arena0: { thud: 113, grit: 1160, tail: 0.116 },
  arena1: { thud: 152, grit: 690, tail: 0.096 },
  arena2: { thud: 99, grit: 2090, tail: 0.147 },
};

export function combatCue(event = {}) {
  const { type, x, damage, combo, move, counter, armored, super: superMove, knockdown } = event;
  const force = Number.isFinite(damage) ? Math.max(0.22, clamp(damage / 21, 0, 1)) : undefined;
  let name = type;
  if (type === "hit") {
    name = superMove ? "super-hit" : counter ? "counter" : (damage > 9 || knockdown) ? "heavy" : "hit";
  } else if (type === "timeout") {
    name = "ko";
  }
  return {
    name,
    options: {
      pan: Number.isFinite(x) ? clamp(x / 640 - 1, -0.85, 0.85) : 0,
      intensity: force,
      combo: Number.isFinite(combo) ? combo : 0,
      move,
      counter: Boolean(counter),
      armored: Boolean(armored),
      super: Boolean(superMove),
      knockdown: Boolean(knockdown),
    },
  };
}

const ACTIVATION_EVENTS = new Set(["touchend", "pointerup", "click", "keydown"]);
const activeGesture = (event) => {
  if (event?.isTrusted === false || event?.repeat || event?.key === "Escape") return false;
  if (event?.type === "pointerdown" && event.pointerType !== "mouse") return false;
  // Trusted release and click events cover browsers without UserActivation,
  // and WebKit hosts that omit it on release after pointer capture.
  return globalThis.navigator?.userActivation?.isActive === true ||
    (event?.isTrusted === true && (ACTIVATION_EVENTS.has(event.type) || event.type === "pointerdown"));
};
const decodeAudio = (context, data) => new Promise((resolve, reject) => {
  // Old WebKit uses callbacks. New browsers accept the callbacks and return
  // the same result as a promise. Fit both forms without a second decode.
  const pending = context.decodeAudioData(data, resolve, reject);
  pending?.then?.(resolve, reject);
});

export class AudioEngine {
  constructor() {
    this.context = null;
    this.scene = "off";
    this.fightBuffer = null;
    this.fightOffset = 0;
    this.track = null;
    this.timer = null;
    const defaults = soundPreferences();
    this.musicVolume = defaults.music / 10;
    this.effectsVolume = defaults.effects / 10;
    this.muted = defaults.muted;
    this.lastMove = -Infinity;
    this.resumePending = null;
    this.suspendPending = null;
    this.pendingEffect = null;
    this.samples = new Map();
    this.impactCursor = new Map();
    this.announcement = null;
    this.ambience = null;
    this.impactDuckUntil = 0;
    this.impactDuckLevel = 1;
    this.onStatusChange = null;
    this.lastStatus = "";
    this.everRunning = false;
    this.pageParked = false;
    this.hooked = false;
    this.onVisibility = this.onVisibility.bind(this);
    this.onPageHide = () => { this.pageParked = true; this.park(); };
    this.onPageShow = () => {
      this.pageParked = false;
      if (!this.hidden()) void this.resume();
    };
    this.onFocus = () => { if (!this.hidden() && this.everRunning) void this.resume(); };
  }

  hidden() {
    return this.pageParked || !!globalThis.document?.hidden;
  }

  getStatus() {
    if (this.muted) return "muted";
    if (this.context?.state === "running" && !this.hidden()) return "running";
    if (this.resumePending) return "starting";
    if (this.everRunning) return "interrupted";
    if (!globalThis.window?.AudioContext && !globalThis.window?.webkitAudioContext) {
      return this.context ? "locked" : "unavailable";
    }
    return "locked";
  }

  reportStatus() {
    const status = this.getStatus();
    if (status !== this.lastStatus) {
      this.lastStatus = status;
      this.onStatusChange?.(status);
    }
  }

  unlock(event) {
    if (this.muted || typeof window === "undefined" || this.hidden()) return Promise.resolve(false);
    const gesture = activeGesture(event);
    if (!this.context || this.context.state === "closed") {
      if (!gesture) return Promise.resolve(false);
      const Context = window.AudioContext || window.webkitAudioContext;
      if (!Context) { this.reportStatus(); return Promise.resolve(false); }
      try {
        if (this.context?.state === "closed") {
          this.park();
          this.resumePending = null;
          this.suspendPending = null;
        }
        const context = this.context = new Context();
        this.primedContext = null;
        this.createMixer();
        if (!this.hooked) {
          document.addEventListener("visibilitychange", this.onVisibility);
          window.addEventListener("pagehide", this.onPageHide);
          window.addEventListener("pageshow", this.onPageShow);
          window.addEventListener("focus", this.onFocus);
          this.hooked = true;
        }
        context.addEventListener?.("statechange", () => {
          if (context !== this.context) return;
          if (context.state === "running" && !this.hidden()) this.resumed(context);
          else if (context.state === "running") this.park();
          else this.reportStatus();
        });
        // Defer asset requests until after native resume starts in this
        // exact gesture handler. The context and graph are created only once.
        queueMicrotask(() => { if (this.context === context) void this.loadSamples(); });
      } catch {
        const context = this.context;
        this.context = null;
        context?.close?.()?.catch?.(() => {});
        this.reportStatus();
        return Promise.resolve(false);
      }
    }
    if (!gesture && !this.everRunning && this.context.state !== "running") return Promise.resolve(false);
    // resume() and the silent sample start before returning to the event loop.
    const pending = this.resume({ gesture });
    if (gesture && this.primedContext !== this.context) {
      try {
        const context = this.context, source = context.createBufferSource();
        source.buffer = context.createBuffer(1, 1, context.sampleRate);
        source.connect(context.destination);
        source.onended = () => source.disconnect();
        source.start();
        this.primedContext = context;
      } catch { /* resume is still sufficient on browsers without this path */ }
    }
    return pending;
  }

  music(scene) {
    const next = has(SCORES, scene) ? scene : "off";
    if (this.scene === next) return;
    this.scene = next;
    this.resetDucking();
    this.fightBuffer = null;
    this.fightOffset = 0;
    this.startTrack();
  }

  volume(music01, effects01) {
    this.musicVolume = volume(music01, this.musicVolume);
    this.effectsVolume = volume(effects01, this.effectsVolume);
    this.updateMixer();
  }

  mute(muted) {
    this.muted = Boolean(muted);
    this.updateMixer();
    this.reportStatus();
  }

  createMixer() {
    const context = this.context;
    this.musicBus = context.createGain();
    this.effectsBus = context.createGain();
    this.speechDuck = context.createGain();
    this.actionDuck = context.createGain();
    this.output = context.createGain();
    this.output.gain.value = this.muted ? 0 : 0.83;
    this.musicBus.gain.value = this.musicVolume;
    this.effectsBus.gain.value = this.effectsVolume;

    const compressor = context.createDynamicsCompressor();
    compressor.threshold.value = -12;
    compressor.knee.value = 18;
    compressor.ratio.value = 3.4;
    compressor.attack.value = 0.004;
    compressor.release.value = 0.13;
    this.musicBus.connect(this.speechDuck);
    this.speechDuck.connect(this.actionDuck);
    this.actionDuck.connect(compressor);
    this.effectsBus.connect(compressor);
    compressor.connect(this.output);
    this.output.connect(context.destination);

    this.noiseBuffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
    const samples = this.noiseBuffer.getChannelData(0);
    let seed = 826371;
    for (let i = 0; i < samples.length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      samples[i] = seed / 2147483648 - 1;
    }
  }

  async loadSamples() {
    if (typeof fetch !== "function") return;
    const context = this.context;
    await Promise.all(SAMPLE_NAMES.map(async name => {
      try {
        const url = new URL(`./assets/sfx/${name}.mp3`, import.meta.url);
        const response = await fetch(url);
        if (!response.ok) return;
        const bytes = await response.arrayBuffer();
        const sample = await decodeAudio(context, bytes);
        if (this.context === context) this.samples.set(name, sample);
      } catch {
        // Keep synthesized feedback available when a clip cannot be loaded.
      }
    }));
  }

  updateMixer() {
    if (!this.context) return;
    const now = this.context.currentTime;
    this.musicBus.gain.setTargetAtTime(this.musicVolume, now, 0.025);
    this.effectsBus.gain.setTargetAtTime(this.effectsVolume, now, 0.025);
    this.output.gain.setTargetAtTime(this.muted ? 0 : 0.83, now, 0.025);
  }

  resumed(context) {
    if (context !== this.context || context.state !== "running" || this.hidden()) return false;
    this.everRunning = true;
    if (!this.track) this.startTrack();
    else if (!this.track.source && this.timer === null && !this.track.fallback) this.startSynth(this.track);
    const effect = this.pendingEffect;
    this.pendingEffect = null;
    if (effect && Date.now() - effect.requested < 350) this.sfx(effect.name, effect.opts);
    this.reportStatus();
    return true;
  }

  resume({ gesture = false } = {}) {
    const context = this.context;
    if (!context || context.state === "closed" || this.hidden() || (this.suspendPending && !gesture)) {
      return Promise.resolve(false);
    }
    if (context.state === "running" && !this.suspendPending) {
      return Promise.resolve(this.resumed(context));
    }
    const at = Date.now();
    const older = this.resumePending;
    // Untrusted autoplay promises may never settle. A real new gesture is
    // allowed to supersede them. Coalesce pointerup, touchend and click from
    // the same tap, but never make later taps wait forever.
    if (older && (!gesture || (older.gesture && at - older.at < 125))) return older.promise;
    const attempt = { at, gesture };
    this.resumePending = attempt;
    let resolve;
    const promise = attempt.promise = new Promise(done => { resolve = done; });
    let timeout;
    const done = () => {
      clearTimeout(timeout);
      if (this.resumePending === attempt) this.resumePending = null;
      const ok = this.resumed(context);
      this.reportStatus();
      resolve(ok);
    };
    timeout = setTimeout(done, 850);
    try {
      Promise.resolve(context.resume()).then(done, done);
    } catch {
      done();
    }
    this.reportStatus();
    return promise;
  }

  suspend() {
    const context = this.context;
    if (this.suspendPending || context?.state !== "running") return;
    try {
      this.suspendPending = Promise.resolve(context.suspend()).catch(() => {}).finally(() => {
        if (context !== this.context) return;
        this.suspendPending = null;
        if (!this.hidden()) void this.resume();
      });
    } catch { this.reportStatus(); }
  }

  park() {
    if (!this.context) return;
    this.pendingEffect = null;
    const speech = this.announcement;
    this.announcement = null;
    try { speech?.stop(); } catch { /* ended during the visibility event */ }
    const gain = this.speechDuck?.gain, now = this.context.currentTime;
    if (gain) {
      this.holdParam(gain, now);
      gain.setTargetAtTime(1, now, 0.045);
    }
    if (this.track?.source) {
      this.fightOffset = Math.max(0, now - this.track.origin) % this.track.period;
    }
    this.stopTrack(true);
    this.stopAmbience(true);
    this.resetDucking();
    this.suspend();
    this.reportStatus();
  }

  onVisibility() {
    if (this.hidden()) this.park();
    else void this.resume();
  }

  stopTrack(immediate = false) {
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
    if (!this.track) return;
    const { bus, source, request, fallback } = this.track;
    this.track = null;
    clearTimeout(fallback);
    request?.abort();
    const now = this.context.currentTime;
    try { source?.stop(now + (immediate ? 0 : 0.25)); } catch { /* source already ended */ }
    if (immediate) bus.disconnect();
    else {
      bus.gain.setTargetAtTime(0, now, 0.045);
      setTimeout(() => bus.disconnect(), 260);
    }
  }

  startTrack() {
    this.stopTrack();
    if (this.scene === "off" || !this.context || this.context.state !== "running" || this.hidden()) {
      this.stopAmbience();
      return;
    }
    this.syncAmbience(this.scene);
    const bus = this.context.createGain();
    const duck = this.context.createGain();
    const now = this.context.currentTime;
    const score = SCORES[this.scene];
    bus.gain.value = 0;
    bus.gain.setTargetAtTime(0.87, now, 0.045);
    duck.connect(bus);
    bus.connect(this.musicBus);
    const track = this.track = { bus, duck, score, step: 0, tick: 60 / score.bpm / 4 };
    const music = FIGHT_MUSIC[this.scene];
    if (!music) {
      this.startSynth(track);
      return;
    }
    // Very brief wait for a cached decode. Slow, rejected and even hung
    // responses fall back promptly; a late successful decode crossfades.
    track.fallback = setTimeout(() => {
      track.fallback = null;
      this.startSynth(track);
    }, 280);
    void this.playFightMusic(track, music);
  }

  resetDucking() {
    const now = this.context?.currentTime ?? 0;
    const gain = this.actionDuck?.gain;
    if (gain) {
      this.holdParam(gain, now);
      gain.setTargetAtTime(1, now, 0.055);
    }
    this.impactDuckUntil = 0;
    this.impactDuckLevel = 1;
  }

  holdParam(param, time) {
    // Safari and older browsers may lack cancelAndHoldAtTime.
    if (typeof param.cancelAndHoldAtTime === "function") param.cancelAndHoldAtTime(time);
    else param.cancelScheduledValues(time);
  }

  duckImpact(type, time) {
    const recipe = CONTACT_DUCK[type];
    const gain = this.actionDuck?.gain;
    if (!recipe || !gain) return;
    const [requested, hold, recover] = recipe;
    const stillDucked = this.impactDuckUntil > time;
    const level = stillDucked ? Math.min(requested, this.impactDuckLevel) : requested;
    const end = Math.max(time + hold, this.impactDuckUntil);
    const now = this.context.currentTime;
    this.impactDuckLevel = level;
    this.impactDuckUntil = end;
    this.holdParam(gain, now);
    gain.setTargetAtTime(level, now, 0.012);
    gain.setTargetAtTime(1, end, recover * 0.42);
  }

  syncAmbience(scene) {
    if (this.ambience?.scene === scene) return;
    this.stopAmbience();
    const profile = AMBIENCE[scene], ctx = this.context;
    if (!profile || !this.noiseBuffer || !this.effectsBus) return;
    const now = ctx.currentTime;
    const bus = ctx.createGain(), texture = ctx.createGain();
    const wash = ctx.createBufferSource(), low = ctx.createBiquadFilter(), high = ctx.createBiquadFilter();
    wash.buffer = this.noiseBuffer;
    wash.loop = true;
    wash.playbackRate.value = profile.rate;
    high.type = "highpass";
    high.frequency.value = profile.low;
    high.Q.value = 0.4;
    low.type = "lowpass";
    low.frequency.value = profile.high;
    low.Q.value = 0.35;
    texture.gain.value = profile.wash;
    wash.connect(high);
    high.connect(low);
    low.connect(texture);
    texture.connect(bus);
    bus.connect(this.effectsBus);
    const lfo = ctx.createOscillator(), sweep = ctx.createGain();
    lfo.frequency.value = profile.motion;
    sweep.gain.value = profile.sweep;
    lfo.connect(sweep);
    sweep.connect(low.frequency);
    bus.gain.value = 0;
    bus.gain.setTargetAtTime(1, now, 0.19);
    const hums = profile.tones.map((frequency, n) => {
      const oscillator = ctx.createOscillator();
      const gain = ctx.createGain();
      oscillator.type = n ? "triangle" : "sine";
      oscillator.frequency.value = frequency;
      gain.gain.value = profile.buzz / (n ? 2.2 : 1);
      oscillator.connect(gain);
      gain.connect(bus);
      return [oscillator, gain];
    });
    this.ambience = { scene, bus, wash, low, high, texture, lfo, sweep, hums };
    wash.start(now);
    lfo.start(now);
    for (const [oscillator] of hums) oscillator.start(now);
  }

  stopAmbience(immediate = false) {
    if (!this.ambience) return;
    const now = this.context.currentTime;
    const { bus, wash, low, high, texture, lfo, sweep, hums } = this.ambience;
    this.ambience = null;
    const dispose = () => {
      for (const node of [bus, wash, low, high, texture, lfo, sweep, ...hums.flat()]) node.disconnect();
    };
    if (immediate) {
      dispose();
    } else {
      bus.gain.setTargetAtTime(0, now, 0.039);
      wash.onended = dispose;
    }
    const stop = now + (immediate ? 0 : 0.24);
    wash.stop(stop);
    lfo.stop(stop);
    for (const [oscillator] of hums) oscillator.stop(stop);
  }

  startSynth(track) {
    if (this.track !== track || this.timer !== null || track.source ||
        this.context.state !== "running" || this.hidden()) return;
    track.next = this.context.currentTime + 0.027;
    this.schedule();
    this.timer = setInterval(() => this.schedule(), 24);
  }

  async playFightMusic(track, { file, frames }) {
    const ctx = this.context;
    try {
      if (!this.fightBuffer) {
        const url = new URL(`./assets/music/${file}.mp3`, import.meta.url);
        track.request = new AbortController();
        const res = await fetch(url, { signal: track.request.signal });
        if (!res.ok) throw new Error("Fight music unavailable");
        const data = await res.arrayBuffer();
        if (track !== this.track) return;
        const buffer = await decodeAudio(ctx, data);
        // Decode cannot be aborted. Never revive a score after leaving a fight.
        if (track !== this.track || this.hidden()) return;
        if (buffer.duration < 0.1 + frames / 44100) throw new Error("Incomplete fight music");
        this.fightBuffer = buffer; // Keep only the current stage for tab resume.
      }
      const now = ctx.currentTime;
      const source = ctx.createBufferSource();
      source.buffer = this.fightBuffer;
      source.loop = true;
      source.loopStart = 0.1;
      source.loopEnd = source.loopStart + frames / 44100;
      const bus = ctx.createGain();
      bus.gain.value = 0;
      bus.gain.setTargetAtTime(0.75, now, 0.045);
      source.connect(bus);
      bus.connect(this.musicBus);
      source.onended = () => source.disconnect();
      source.start(now, source.loopStart + this.fightOffset);
      this.stopTrack(); // Also fades any slow-network fallback underway.
      this.track = { bus, source, origin: now - this.fightOffset, period: frames / 44100 };
    } catch {
      clearTimeout(track.fallback);
      track.fallback = null;
      this.startSynth(track);
    }
  }

  schedule() {
    const track = this.track;
    if (!track || this.context.state !== "running") return;
    const now = this.context.currentTime;
    if (track.next < now - 0.12) track.next = now + 0.025;
    while (track.next < now + 0.096) {
      const swing = track.step % 2 ? track.score.swing * track.tick : 0;
      this.playBeat(track, Math.max(now + 0.004, track.next + swing));
      track.step++;
      track.next += track.tick;
    }
  }

  playBeat(track, time) {
    const { bus, duck, score, tick } = track;
    const step = track.step % 16;
    const phrase = Math.floor(track.step / 16);
    const bar = phrase % score.harmony.length;
    const variation = bar % 2;
    const [root, chord] = score.harmony[bar];

    if (score.kicks[variation].includes(step)) {
      this.kick(bus, time, score.color);
      duck.gain.setValueAtTime(1, time);
      duck.gain.linearRampToValueAtTime(0.69, time + 0.009);
      duck.gain.exponentialRampToValueAtTime(1, time + 0.08);
    }
    if (score.snares[variation].includes(step)) {
      this.snare(bus, time, (step === 4 || step === 12 ? 1 : 0.41) * score.color);
    }
    if (score.hats.includes(step)) {
      this.hat(bus, time, step % 4 === 2 ? 0.95 : 0.52, score.open.includes(step));
    }
    if (bar === 7 && step >= 12) {
      this.noise(bus, time, 0.07 + (step - 12) * 0.022, {
        frequency: 4100 + (step - 12) * 450, gain: 0.035 * (step - 11),
        filter: "highpass", pan: (step - 13.5) * 0.23,
      });
    }
    if (step === 0 && bar % 4 === 0) {
      this.noise(bus, time, tick * 8, { frequency: 5300, gain: 0.1, filter: "highpass", pan: -0.18 });
    }

    const bass = score.bass.find(([at]) => at === step);
    if (bass) {
      const frequency = midi(root - 12 + bass[1]);
      const length = tick * bass[2];
      const accent = step % 4 === 0 ? 1 : 0.73;
      this.tone(duck, time, length, { frequency, gain: 0.22 * accent, type: "sine", attack: 0.008 });
      this.tone(duck, time, length * 0.9, {
        frequency, gain: 0.102 * accent * score.color, type: "sawtooth", cutoff: score.cutoff * 0.58,
        attack: 0.005,
      });
    }

    if (score.stabs.includes(step)) {
      for (const [index, note] of chord.entries()) {
        this.tone(duck, time, tick * (step % 4 === 0 ? 2.3 : 1.5), {
          frequency: midi(note), gain: step % 4 === 0 ? 0.052 : 0.038,
          type: index % 2 ? "triangle" : "sawtooth", cutoff: score.cutoff,
          pan: (index - 1.5) * 0.24, attack: 0.012,
        });
      }
    }

    if (step === 0 && (score.pad || bar === 2 || bar === 6)) {
      for (const [index, note] of chord.slice(1).entries()) {
        this.tone(duck, time, tick * 15, {
          frequency: midi(note + (index === 2 ? 12 : 0)), gain: 0.026, type: "triangle",
          cutoff: 920, pan: (index - 1) * 0.46, attack: tick * 2.5, hold: tick * 4,
        });
      }
    }

    const melody = score.melody[bar].find(([at]) => at === step);
    if (melody) {
      const [, note, length] = melody;
      const frequency = midi(note + (phrase % 16 === 13 && step > 7 ? 12 : 0));
      this.tone(duck, time, tick * (length + 0.48), {
        frequency, gain: length > 1 ? 0.114 : 0.079, type: score.lead,
        cutoff: score.cutoff * 1.85, attack: 0.009, pan: -0.13,
      });
      this.tone(duck, time + tick * 3, tick * (length + 1), {
        frequency, gain: 0.031, type: "triangle", cutoff: 1720, attack: 0.015, pan: 0.43,
      });
    }
  }

  kick(bus, time, accent) {
    this.tone(bus, time, 0.22, { frequency: 150, to: 43, glide: 0.086, gain: 0.45 * accent, type: "sine" });
    this.tone(bus, time, 0.071, { frequency: 241, to: 68, gain: 0.095 * accent, type: "triangle" });
    this.noise(bus, time, 0.029, { frequency: 1850, gain: 0.102 * accent, filter: "bandpass" });
  }

  snare(bus, time, accent) {
    this.noise(bus, time, 0.16, { frequency: 1830, gain: 0.39 * accent, filter: "bandpass", q: 0.71, pan: 0.08 });
    this.noise(bus, time + 0.014, 0.074, { frequency: 4740, gain: 0.19 * accent, filter: "highpass", pan: -0.1 });
    this.tone(bus, time, 0.108, { frequency: 225, to: 135, gain: 0.19 * accent, type: "triangle" });
  }

  hat(bus, time, accent, open) {
    this.noise(bus, time, open ? 0.118 : 0.052, {
      frequency: open ? 6560 : 7550, gain: (open ? 0.098 : 0.115) * accent,
      filter: "highpass", q: 0.35, pan: open ? 0.31 : -0.26,
    });
  }

  sfx(name, opts = {}) {
    opts ??= {};
    if (!this.context || this.muted || this.effectsVolume <= 0 || this.hidden()) return;
    if (this.context.state !== "running") {
      if (this.resumePending && name !== "step") this.pendingEffect = { name, opts, requested: Date.now() };
      return;
    }
    const now = this.context.currentTime + 0.005;
    if (name === "move") {
      if (now - this.lastMove < 0.043) return;
      this.lastMove = now;
    }

    const pan = Number.isFinite(opts?.pan) ? clamp(opts.pan, -1, 1) : 0;
    const force = opts?.power ?? opts?.intensity;
    const strength = Number.isFinite(force) ? 0.71 + 0.52 * clamp(force, 0, 1) : 1;
    if (has(SIGNATURES, name)) {
      const speaking = this.announce(name, opts?.round, now);
      this.signature(name, now, speaking ? strength * 0.39 : strength, pan);
    } else if (name === "step") {
      // Account for the shortest stride and simulation catch-up. Don't queue
      // footsteps on resume, interrupt the music, or evict important cues.
      const slot = opts.slot === 1 ? 1 : 0;
      this.lastPlant ??= [-Infinity, -Infinity];
      if (now >= this.lastPlant[slot] && now - this.lastPlant[slot] < 0.115) return;
      this.lastPlant[slot] = now;
      const surface = LAND[this.scene] || LAND.arena1;
      this.tone(this.effectsBus, now, surface.tail * 0.58, {
        frequency: surface.thud * 1.24, to: 69, gain: 0.047, type: "sine", pan,
      });
      this.noise(this.effectsBus, now + 0.003, surface.tail * 0.45, {
        frequency: surface.grit, to: surface.grit * 0.62, gain: 0.043, filter: "bandpass", q: 0.63, pan,
      });
    } else if (name === "land") {
      this.landing(now, strength, pan, opts);
    } else if (has(IMPACTS, name) || name === "counter" || name === "super-hit" ||
        name === "clash" || name === "throwtech") {
      const layer = name === "counter" ? "counter" : name === "super-hit" ? "superHit" : name;
      const cue = name === "super-hit" || name === "clash" || name === "counter" ? "heavy" :
        name === "throwtech" ? "block" : name;
      this.duckImpact(layer, now);
      this.impact(cue, now, strength, pan, { ...opts, layer });
    } else if (has(SWEEPS, name)) {
      this.sweep(name, now, strength, pan, opts);
    } else if (name === "special" || name === "super") {
      if (name === "super") this.duckImpact("super", now);
      this.energy(name === "super", now, strength, pan);
    }
  }

  announce(name, round, time) {
    if (name === "round") name = [1, 2, 3].includes(round) ? `round-${round}` : "ready";
    if (!ANNOUNCEMENT_SAMPLES.includes(name)) return false;
    const source = this.playSample("voice-" + name, time, 0.95, 0);
    if (!source) return false;

    this.announcement?.stop(time + 0.012);
    this.announcement = source;
    this.speechDuck.gain.setTargetAtTime(0.48, time, 0.028);
    source.addEventListener("ended", () => {
      if (this.announcement !== source) return;
      this.announcement = null;
      this.speechDuck.gain.setTargetAtTime(1, this.context.currentTime, 0.095);
    }, { once: true });
    return true;
  }

  playSample(name, time, gain, pan, rate = 1) {
    const sample = this.samples.get(name);
    if (!sample) return null;

    const source = this.context.createBufferSource();
    const length = sample.duration / rate;
    source.buffer = sample;
    source.playbackRate.value = rate;
    this.voice(source, null, this.effectsBus, time, length, {
      gain, pan, attack: 0.002, hold: Math.max(0, length - 0.036),
    });
    source.start(time);
    return source;
  }

  signature(name, time, strength, pan) {
    const bus = this.effectsBus;
    const sound = SIGNATURES[name];
    for (const [index, note] of sound.notes.entries()) {
      const start = time + index * sound.spacing;
      this.tone(bus, start, sound.time, {
        frequency: midi(note), gain: sound.gain * strength, type: "triangle", cutoff: 2440, pan,
      });
      if (sound.chord) {
        this.tone(bus, start, sound.time * 0.69, {
          frequency: midi(note + 12), gain: sound.gain * strength * 0.21,
          type: "sine", attack: 0.009, pan: -pan,
        });
      }
    }
    if (sound.chord) {
      const start = time + (sound.notes.length - 1) * sound.spacing;
      for (const [index, note] of sound.chord.entries()) {
        this.tone(bus, start, sound.time * 1.6, {
          frequency: midi(note), gain: 0.055 * strength, type: "sawtooth", cutoff: 1230,
          attack: 0.016, pan: pan + (index - 1) * 0.2,
        });
      }
      if (name === "fight" || name === "ko") this.kick(bus, start, 0.78 * strength);
    }
  }

  impact(name, time, strength, pan, { layer, combo, armored, counter } = {}) {
    const bus = this.effectsBus;
    const { start, end, length, noise, gain } = IMPACTS[name];
    const block = name === "block";
    const heavy = name === "heavy" || name === "throw";
    const pitch = 0.98 + 0.065 * Math.sin(time * 107) + 0.016 * clamp(combo || 0, 0, 5);
    const choices = IMPACT_SAMPLES[name]?.filter(clip => this.samples.has(clip));
    if (choices?.length) {
      const cursor = (this.impactCursor.get(name) ?? 0) % choices.length;
      this.impactCursor.set(name, cursor + 1);
      this.playSample(choices[cursor], time, strength * (heavy ? 0.82 : 0.72), pan, pitch);
      strength *= 0.57;
    }
    this.tone(bus, time, length, {
      frequency: start * pitch, to: end * pitch, glide: length * 0.43,
      gain: gain * strength, type: block ? "triangle" : "sine", pan,
    });
    this.noise(bus, time, length * 0.59, {
      frequency: noise, to: noise * 0.52, gain: gain * 0.92 * strength,
      filter: "bandpass", q: block ? 1.61 : 0.72, pan,
    });
    if (block || heavy) {
      this.tone(bus, time + 0.014, length * 0.82, {
        frequency: block ? 1140 : 104, to: block ? 880 : 52,
        gain: (block ? 0.067 : 0.15) * strength, type: block ? "sine" : "triangle", pan,
      });
    }
    if (block || armored) {
      this.noise(bus, time + 0.002, 0.061, {
        frequency: armored ? 2240 : 2980, to: 1040, gain: (armored ? 0.116 : 0.088) * strength,
        filter: "bandpass", q: 1.97, pan,
      });
    }
    if (layer === "counter" || (counter && layer === "superHit")) {
      // Thin two-note metallic accent after the transient; not another thump.
      this.tone(bus, time + 0.015, 0.123, { frequency: 1730 * pitch, to: 1220, gain: 0.112 * strength, type: "sine", pan });
      this.tone(bus, time + 0.052, 0.102, { frequency: 2120 * pitch, to: 1900, gain: 0.061 * strength, type: "sine", pan });
    }
    if (layer === "superHit" || layer === "clash") {
      const superHit = layer === "superHit";
      this.noise(bus, time + 0.011, superHit ? 0.265 : 0.106, {
        frequency: superHit ? 1550 : 3700, to: superHit ? 580 : 1800, gain: 0.145 * strength,
        filter: "bandpass", q: superHit ? 0.79 : 1.8, pan: pan * 0.75,
      });
      if (superHit) this.tone(bus, time + 0.01, 0.29, { frequency: 135, to: 46, gain: 0.16 * strength, type: "sine", pan });
    }
    // One quiet reflection changes per space, without a reverb CPU bill.
    const reflection = this.scene === "arena2" ? 0.061 : this.scene === "arena0" ? 0.046 : 0.026;
    if (heavy) this.noise(bus, time + reflection, 0.087, {
      frequency: noise * 0.67, to: noise * 0.34, gain: 0.065 * strength,
      filter: "bandpass", q: 0.49, pan: pan * 0.53,
    });
  }

  landing(time, strength, pan, { knockdown } = {}) {
    const bus = this.effectsBus;
    const profile = LAND[this.scene] || LAND.arena1;
    const force = strength * (knockdown ? 1.24 : 1);
    this.tone(bus, time, profile.tail, {
      frequency: profile.thud, to: 51, gain: 0.113 * force, type: "sine", pan,
    });
    this.noise(bus, time + 0.005, profile.tail * 0.72, {
      frequency: profile.grit, to: profile.grit * 0.52, gain: 0.125 * force,
      filter: "bandpass", q: 0.75, pan,
    });
    this.noise(bus, time + 0.022, 0.057, {
      frequency: profile.grit * 1.48, gain: 0.041 * force, filter: "highpass", pan: pan * 0.86,
    });
  }

  sweep(name, time, strength, pan, { move } = {}) {
    const bus = this.effectsBus;
    const { start, end, length, gain, pitch, finish } = SWEEPS[name];
    const broad = name === "swing" && /kick|heavy|sweep|upper/i.test(String(move || ""));
    const speed = 1 + 0.047 * Math.cos(time * 173);
    const span = length * (broad ? 1.27 : 1);
    const color = speed * (broad ? 0.72 : 1);
    this.noise(bus, time, span, {
      frequency: start * color, to: end * color, gain: gain * strength, filter: "bandpass", q: 0.86,
      attack: span * 0.16, pan,
    });
    if (name === "swing" || name === "dash") {
      this.noise(bus, time + 0.013, span * 0.51, {
        frequency: (broad ? 610 : 1150) * color, gain: gain * strength * 0.55,
        filter: "highpass", attack: 0.008, pan: pan * 0.80,
      });
    } else {
      this.tone(bus, time + 0.004, span * 0.89, {
        frequency: pitch, to: finish, gain: gain * strength * 0.54,
        type: "triangle", cutoff: 1640, attack: 0.012, pan,
      });
    }
  }

  energy(superMove, time, strength, pan) {
    const bus = this.effectsBus;
    const notes = superMove ? [48, 55, 60, 67, 71, 76] : [55, 62, 67, 74];
    const spacing = superMove ? 0.046 : 0.029;
    const burst = time + notes.length * spacing;
    for (const [index, note] of notes.entries()) {
      const frequency = midi(note);
      this.tone(bus, time + index * spacing, 0.15 + index * 0.009, {
        frequency, to: frequency * 1.06, gain: 0.117 * strength, type: "sawtooth", cutoff: 1910,
        attack: 0.011, pan: pan + (index % 2 ? -0.26 : 0.26),
      });
    }
    this.noise(bus, time, notes.length * spacing + 0.06, {
      frequency: 420, to: 2390, gain: 0.22 * strength, filter: "bandpass",
      attack: spacing * 1.5, hold: spacing * 2.9, pan,
    });
    // Charge and release must sound different from a landed strike: this
    // cue fires before contact, including a super that is guarded or misses.
    this.tone(bus, burst, superMove ? 0.35 : 0.16, {
      frequency: superMove ? 88 : 267, to: superMove ? 42 : 134,
      gain: (superMove ? 0.168 : 0.061) * strength, type: "sine", attack: 0.016, pan,
    });
    this.noise(bus, burst + 0.014, superMove ? 0.27 : 0.11, {
      frequency: superMove ? 2730 : 1750, to: superMove ? 790 : 560,
      gain: (superMove ? 0.153 : 0.075) * strength, filter: "bandpass", attack: 0.013, pan,
    });
  }

  tone(bus, time, length, options) {
    const source = this.context.createOscillator();
    const { frequency, to, glide = length * 0.75, type = "triangle", cutoff } = options;
    source.type = type;
    source.frequency.setValueAtTime(frequency, time);
    if (to) source.frequency.exponentialRampToValueAtTime(to, time + glide);
    const filter = cutoff ? this.context.createBiquadFilter() : null;
    if (filter) {
      filter.type = "lowpass";
      filter.frequency.value = cutoff;
      filter.Q.value = 0.3;
    }
    this.voice(source, filter, bus, time, length, options);
    source.start(time);
    source.stop(time + length + 0.01);
  }

  noise(bus, time, length, options) {
    const source = this.context.createBufferSource();
    const filter = this.context.createBiquadFilter();
    source.buffer = this.noiseBuffer;
    filter.type = options.filter;
    filter.frequency.setValueAtTime(Math.min(options.frequency, this.context.sampleRate * 0.46), time);
    if (options.to) filter.frequency.exponentialRampToValueAtTime(options.to, time + length * 0.86);
    filter.Q.value = options.q ?? 0.58;
    this.voice(source, filter, bus, time, length, options);
    source.start(time, (time * 1.37) % Math.max(0.01, 0.98 - length), length);
  }

  voice(source, filter, bus, time, length, options) {
    const { gain, attack = 0.003, hold = 0, pan = 0 } = options;
    const envelope = this.context.createGain();
    const level = Math.max(0.00011, gain);
    envelope.gain.setValueAtTime(0.0001, time);
    envelope.gain.linearRampToValueAtTime(level, time + attack);
    if (hold) envelope.gain.setValueAtTime(level * 0.9, time + attack + hold);
    envelope.gain.exponentialRampToValueAtTime(0.0001, time + length);

    if (filter) {
      source.connect(filter);
      filter.connect(envelope);
    } else {
      source.connect(envelope);
    }

    const stereo = pan && this.context.createStereoPanner ? this.context.createStereoPanner() : null;
    if (stereo) {
      stereo.pan.value = clamp(pan, -1, 1);
      envelope.connect(stereo);
      stereo.connect(bus);
    } else {
      envelope.connect(bus);
    }
    source.onended = () => {
      source.disconnect();
      filter?.disconnect();
      envelope.disconnect();
      stereo?.disconnect();
    };
  }
}
