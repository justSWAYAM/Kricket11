export class MatchAudio {
  private ctx?: AudioContext;
  private noise?: AudioBuffer;
  private claps?: AudioBuffer;
  private crowd?: AudioBuffer;
  private loading?: AbortController;
  private enabled = false;
  private reactions = new Set<AudioBufferSourceNode>();
  private async load(ctx: AudioContext, signal: AbortSignal, kind: "claps" | "crowd") {
    try {
      const response = await fetch(`/chase-${kind}.mp3`, { signal });
      if (!response.ok) return;
      const sample = await ctx.decodeAudioData(await response.arrayBuffer());
      if (ctx !== this.ctx || signal.aborted) return;
      this[kind] = sample;
    } catch {
      /* Keep the existing filtered stadium effects when offline or decoding fails. */
    }
  }
  enable(on: boolean) {
    if (!window.AudioContext) return;
    this.enabled = on;
    if (!on) {
      void this.ctx?.suspend().catch(() => {});
      return;
    }
    if (!this.ctx) {
      let ctx: AudioContext;
      try {
        ctx = this.ctx = new AudioContext();
      } catch {
        return;
      }
      this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const data = this.noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      this.loading = new AbortController();
      void this.load(ctx, this.loading.signal, "claps");
      void this.load(ctx, this.loading.signal, "crowd");
    }
    void this.ctx.resume().catch(() => {});
  }
  private rush(volume: number, length: number, hz: number) {
    const ctx = this.ctx!,
      src = ctx.createBufferSource(),
      filter = ctx.createBiquadFilter(),
      gain = ctx.createGain();
    src.buffer = this.noise!;
    filter.type = "bandpass";
    filter.frequency.value = hz;
    gain.gain.value = volume;
    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start();
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + length);
    src.stop(ctx.currentTime + length);
    this.reactions.add(src);
    src.onended = () => this.reactions.delete(src);
  }
  private react(runs: number) {
    if (!runs) return;
    const ctx = this.ctx!;
    const play = (
      buffer: AudioBuffer | undefined,
      offset: number,
      duration: number,
      level: number,
      rate: number,
    ) => {
      if (!buffer) {
        this.rush(level * 0.3, duration, 760);
        return;
      }
      const source = ctx.createBufferSource(),
        gain = ctx.createGain(),
        now = ctx.currentTime;
      source.buffer = buffer;
      source.playbackRate.value = rate;
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(level, now + 0.004);
      gain.gain.setValueAtTime(level, now + duration * 0.55);
      gain.gain.linearRampToValueAtTime(0, now + duration);
      source.connect(gain).connect(ctx.destination);
      this.reactions.add(source);
      source.onended = () => {
        this.reactions.delete(source);
        source.disconnect();
        gain.disconnect();
      };
      source.start(now, offset);
      source.stop(now + duration);
    };
    if (runs === 1) play(this.claps, 4.29, 0.14, 0.22, 1);
    if (runs === 2) play(this.claps, 2.92, 0.49, 0.28, 1.04);
    if (runs === 3) play(this.claps, 1.65, 0.94, 0.36, 1);
    if (runs === 4 || runs === 6) {
      const six = runs === 6;
      play(this.claps, 1.68, six ? 2.45 : 1.34, six ? 0.45 : 0.38, 1);
      play(this.crowd, six ? 0.12 : 0.36, six ? 2.85 : 1.54, six ? 0.74 : 0.55, six ? 0.87 : 1.04);
    }
  }
  stopReactions() {
    for (const source of this.reactions) source.stop();
    this.reactions.clear();
  }
  cue(kind: "contact" | "score", runs: number) {
    const ctx = this.ctx;
    if (!runs || !this.enabled || !ctx || ctx.state !== "running") return;
    if (kind === "score") {
      this.react(runs);
      return;
    }
    this.rush(0.2 + runs * 0.068, runs === 6 ? 0.16 : 0.085, runs === 4 ? 2600 : 1700);
    const start = ctx.currentTime, osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.frequency.value = runs === 6 ? 205 : runs === 4 ? 355 : 290;
    const end = start + (runs === 6 ? 0.15 : 0.09);
    gain.gain.setValueAtTime(0.001, start);
    gain.gain.linearRampToValueAtTime(0.045 + runs * 0.02, start + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, end);
    osc.connect(gain).connect(ctx.destination);
    osc.start(start);
    osc.stop(end);
  }
  dispose() {
    this.enabled = false;
    this.loading?.abort();
    this.stopReactions();
    void this.ctx?.close();
    this.ctx = undefined;
    this.noise = this.claps = this.crowd = undefined;
  }
}
