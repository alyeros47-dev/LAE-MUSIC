/* Natural microphone capture. The output stays silent: no microphone feedback,
   processing, voice cloning, or transfer to an external provider. */
class NaturalCapture extends AudioWorkletProcessor {
  constructor(options) {
    super();
    this.start = options.processorOptions.startFrame;
    this.end = options.processorOptions.endFrame;
    this.next = this.start;
    this.count = 0;
    this.block = new Float32Array(2048);
    this.done = false;
    this.port.onmessage = (event) => {
      if (event.data === 'stop') this.finish();
    };
  }
  flush() {
    if (this.count) {
      const samples = this.block.slice(0, this.count);
      this.port.postMessage({ type: 'samples', startFrame: this.next - this.count, samples }, [
        samples.buffer,
      ]);
      this.count = 0;
    }
  }
  finish() {
    if (!this.done) {
      this.flush();
      this.done = true;
      this.port.postMessage({ type: 'done', endFrame: this.next });
    }
  }
  process(inputs) {
    if (this.done) return false;
    const input = inputs[0]?.[0];
    const size = input?.length || 128;
    for (let i = 0; i < size; i++) {
      const frame = currentFrame + i;
      if (frame < this.start) continue;
      if (frame >= this.end) {
        this.finish();
        return false;
      }
      const value = input?.[i] || 0;
      this.block[this.count++] = Number.isFinite(value) ? value : 0;
      this.next = frame + 1;
      if (this.count === this.block.length) this.flush();
    }
    return true;
  }
}
registerProcessor('lae-natural-capture', NaturalCapture);
