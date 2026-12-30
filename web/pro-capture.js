import './pro-audio.js';
// Capture the input only. Do not feed the backing or the microphone back to the speakers.
class MultiTake extends AudioWorkletProcessor {
  constructor(o) {
    super();
    Object.assign(this, o.processorOptions);
    this.done = false;
    this.pos = 0;
    this.index = 0;
    // A lightweight display meter between unchanged half-second PCM checkpoints.
    this.windowSize = Math.round(sampleRate / 20);
    this.peak = 0;
    this.buffers = this.make();
    this.port.onmessage = (e) => {
      if (e.data === 'stop') this.finish();
    };
  }
  make() {
    return Array.from({ length: this.channels }, () => new Float32Array(this.size));
  }
  flush() {
    if (!this.pos) return;
    const chunk = this.buffers.map((b) => (b.length === this.pos ? b : b.slice(0, this.pos)));
    this.port.postMessage(
      { index: this.index++, chunk },
      chunk.map((a) => a.buffer),
    );
    this.pos = 0;
    this.buffers = this.make();
  }
  finish() {
    if (this.done) return;
    this.done = true;
    this.flush();
    this.port.postMessage({ done: true });
  }
  process(inputs) {
    if (this.done) return false;
    const data = inputs[0];
    for (let i = 0; i < (data[0]?.length || 128); i++) {
      const at = currentFrame + i;
      if (at < this.start) continue;
      if (at >= this.end) {
        this.finish();
        return false;
      }
      for (let c = 0; c < this.channels; c++) {
        const sample = (data[c] || data[0])?.[i] || 0;
        this.buffers[c][this.pos] = sample;
        this.peak = Math.max(this.peak, Math.abs(sample));
      }
      this.pos++;
      if (this.pos % this.windowSize === 0) {
        this.port.postMessage({ peak: this.peak, frames: this.index * this.size + this.pos });
        this.peak = 0;
      }
      if (this.pos === this.size) this.flush();
    }
    return true;
  }
}
registerProcessor('multi-take', MultiTake);

// Meter and limit the stereo sum after the live channel faders.
class MultiBus extends AudioWorkletProcessor {
  constructor(o) {
    super();
    this.render = globalThis.MultiAudio.bus(o.processorOptions.master, sampleRate);
    this.port.onmessage = () => {
      this.done = true;
    };
  }
  process(inputs, outputs) {
    if (this.done) return false;
    const result = outputs[0];
    for (let i = 0; i < result.length; i++) if (inputs[0]?.[i]) result[i].set(inputs[0][i]);
    this.render(result);
    return true;
  }
}
registerProcessor('multi-bus', MultiBus);
