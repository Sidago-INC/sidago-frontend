// Voicemail recordings must reach the backend as WAV, 8000 Hz, mono, 16-bit
// PCM: that is what the dialer plays, and the server has no audio tools to
// convert with. So a recording in another format (the owner's are .m4a) is
// converted here, in the browser, before upload: decoded with the Web Audio
// API, mixed to mono, resampled to 8000 Hz and written as a 16-bit PCM WAV.
// No library is involved. A file that is already in the right format is
// passed through untouched.

export const DIALER_WAV_RATE = 8000;
/** The backend's limits on a recording's length, in seconds. */
export const MIN_RECORDING_SECONDS = 3;
export const MAX_RECORDING_SECONDS = 120;

export const NEEDED_FORMAT = "WAV, 8000 Hz, mono, 16-bit PCM";

export type PreparedRecording = {
  /** What to upload: the original file, or the converted WAV. */
  blob: Blob;
  /** The name to upload it under (always ends in .wav). */
  fileName: string;
  durationSeconds: number;
  /** False when the file was already a correct WAV and is uploaded as it is. */
  converted: boolean;
};

type WavInfo = { audioFormat: number; channels: number; sampleRate: number; bits: number; dataBytes: number };

function ascii(view: DataView, offset: number, length: number): string {
  let out = "";
  for (let i = 0; i < length; i += 1) out += String.fromCharCode(view.getUint8(offset + i));
  return out;
}

/** Reads a WAV header the same way the backend does. Null when it is not a readable WAV. */
export function readWavInfo(buffer: ArrayBuffer): WavInfo | null {
  const view = new DataView(buffer);
  if (view.byteLength < 44 || ascii(view, 0, 4) !== "RIFF" || ascii(view, 8, 4) !== "WAVE") return null;
  let offset = 12;
  let format: Omit<WavInfo, "dataBytes"> | null = null;
  while (offset + 8 <= view.byteLength) {
    const id = ascii(view, offset, 4);
    const size = view.getUint32(offset + 4, true);
    const start = offset + 8;
    if (id === "fmt " && start + 16 <= view.byteLength) {
      format = {
        audioFormat: view.getUint16(start, true),
        channels: view.getUint16(start + 2, true),
        sampleRate: view.getUint32(start + 4, true),
        bits: view.getUint16(start + 14, true),
      };
    } else if (id === "data") {
      return format ? { ...format, dataBytes: Math.min(size, view.byteLength - start) } : null;
    }
    offset = start + size + (size % 2);
  }
  return null;
}

/** Is this already exactly what the dialer needs? */
export function isDialerWav(info: WavInfo | null): info is WavInfo {
  return Boolean(info) && info!.audioFormat === 1 && info!.channels === 1 && info!.sampleRate === DIALER_WAV_RATE && info!.bits === 16;
}

/** All channels averaged into one. */
export function mixToMono(channels: Float32Array[]): Float32Array {
  if (channels.length === 1) return channels[0];
  const length = channels[0]?.length ?? 0;
  const out = new Float32Array(length);
  for (const channel of channels) {
    for (let i = 0; i < length; i += 1) out[i] += channel[i];
  }
  for (let i = 0; i < length; i += 1) out[i] /= channels.length;
  return out;
}

/**
 * A plain resampler, used only when the browser cannot decode straight to
 * 8000 Hz. Going down in rate, each output sample is the average of the input
 * samples it covers, which also removes the high tones that would otherwise
 * turn into noise; going up, it reads between the two nearest samples.
 */
export function resampleMono(input: Float32Array, fromRate: number, toRate: number): Float32Array {
  if (fromRate === toRate) return input;
  const ratio = fromRate / toRate;
  const length = Math.max(0, Math.floor(input.length / ratio));
  const out = new Float32Array(length);
  for (let i = 0; i < length; i += 1) {
    const start = i * ratio;
    if (ratio > 1) {
      const from = Math.floor(start);
      const to = Math.min(input.length, Math.max(from + 1, Math.floor(start + ratio)));
      let sum = 0;
      for (let k = from; k < to; k += 1) sum += input[k];
      out[i] = sum / (to - from);
    } else {
      const left = Math.floor(start);
      const right = Math.min(input.length - 1, left + 1);
      const t = start - left;
      out[i] = input[left] * (1 - t) + input[right] * t;
    }
  }
  return out;
}

/** Mono samples (-1 to 1) as a 16-bit PCM WAV file. */
export function encodeWav16(samples: Float32Array, sampleRate: number): ArrayBuffer {
  const dataBytes = samples.length * 2;
  const buffer = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buffer);
  const text = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i += 1) view.setUint8(offset + i, value.charCodeAt(i));
  };
  text(0, "RIFF");
  view.setUint32(4, 36 + dataBytes, true);
  text(8, "WAVE");
  text(12, "fmt ");
  view.setUint32(16, 16, true); // size of the format block
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // bytes a second
  view.setUint16(32, 2, true); // bytes a sample
  view.setUint16(34, 16, true); // bits a sample
  text(36, "data");
  view.setUint32(40, dataBytes, true);
  for (let i = 0; i < samples.length; i += 1) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(44 + i * 2, Math.round(s < 0 ? s * 0x8000 : s * 0x7fff), true);
  }
  return buffer;
}

type AudioContextCtor = typeof AudioContext;
type OfflineAudioContextCtor = typeof OfflineAudioContext;
type AudioWindow = Window & {
  webkitAudioContext?: AudioContextCtor;
  webkitOfflineAudioContext?: OfflineAudioContextCtor;
};

/** decodeAudioData with both its forms: the promise, and the callbacks older Safari needs. */
function decode(ctx: BaseAudioContext, data: ArrayBuffer): Promise<AudioBuffer> {
  return new Promise<AudioBuffer>((resolve, reject) => {
    const maybe = ctx.decodeAudioData(data, resolve, reject) as Promise<AudioBuffer> | undefined;
    if (maybe && typeof maybe.then === "function") maybe.then(resolve, reject);
  });
}

/**
 * Decodes any audio the browser can play into mono samples at 8000 Hz.
 *
 * The browser resamples while decoding to the rate of the context it decodes
 * in, with its own good resampler; so the file is decoded in an 8000 Hz
 * context where the browser offers one. Where it does not, the file is
 * decoded at the browser's own rate and resampled here.
 */
async function decodeTo8kMono(data: ArrayBuffer): Promise<Float32Array> {
  const w = window as AudioWindow;
  const Offline = window.OfflineAudioContext ?? w.webkitOfflineAudioContext;
  const Live = window.AudioContext ?? w.webkitAudioContext;
  if (!Offline && !Live) throw new Error("no audio decoder");

  let decoded: AudioBuffer | null = null;
  if (Offline) {
    try {
      // decodeAudioData empties the buffer it is given, so each try gets a copy.
      decoded = await decode(new Offline(1, 1, DIALER_WAV_RATE), data.slice(0));
    } catch {
      decoded = null; // No 8000 Hz context, or the file is not decodable: the next try tells which.
    }
  }
  if (!decoded) {
    if (!Live) throw new Error("no audio decoder");
    const ctx = new Live();
    try {
      decoded = await decode(ctx, data.slice(0));
    } finally {
      void ctx.close().catch(() => undefined);
    }
  }

  const channels: Float32Array[] = [];
  for (let c = 0; c < decoded.numberOfChannels; c += 1) channels.push(decoded.getChannelData(c));
  return resampleMono(mixToMono(channels), decoded.sampleRate, DIALER_WAV_RATE);
}

function wavName(name: string): string {
  const base = name.replace(/\.[^.]+$/, "") || "recording";
  return `${base}.wav`;
}

/**
 * Gets a chosen file ready for upload. A correct WAV comes back untouched;
 * anything else the browser can decode comes back converted. Throws an Error
 * with a plain message when the file cannot be used.
 */
export async function prepareRecording(file: File): Promise<PreparedRecording> {
  const data = await file.arrayBuffer();
  const info = readWavInfo(data);

  let prepared: PreparedRecording;
  if (isDialerWav(info)) {
    prepared = { blob: file, fileName: wavName(file.name), durationSeconds: info.dataBytes / (DIALER_WAV_RATE * 2), converted: false };
  } else {
    let samples: Float32Array;
    try {
      samples = await decodeTo8kMono(data);
    } catch {
      throw new Error(
        `This browser cannot read "${file.name}". Choose an M4A, MP3 or WAV recording, or export it yourself as ${NEEDED_FORMAT}.`,
      );
    }
    const wav = encodeWav16(samples, DIALER_WAV_RATE);
    prepared = {
      blob: new Blob([wav], { type: "audio/wav" }),
      fileName: wavName(file.name),
      durationSeconds: samples.length / DIALER_WAV_RATE,
      converted: true,
    };
  }

  if (prepared.durationSeconds < MIN_RECORDING_SECONDS) {
    throw new Error(`The recording is ${prepared.durationSeconds.toFixed(1)} seconds long. It must be at least ${MIN_RECORDING_SECONDS} seconds.`);
  }
  if (prepared.durationSeconds > MAX_RECORDING_SECONDS) {
    throw new Error(`The recording is ${Math.round(prepared.durationSeconds)} seconds long. It must be 2 minutes or less.`);
  }
  return prepared;
}
