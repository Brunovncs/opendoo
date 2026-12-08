let context: AudioContext | null = null;

/** Só toca após um clique da pessoa: o navegador exige um gesto para liberar o áudio. */
export function playKeySound() {
  try {
    context ??= new AudioContext();
    const length = Math.floor(context.sampleRate * 0.035);
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) samples[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 5;
    const source = context.createBufferSource();
    source.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 2600;
    filter.Q.value = 0.9;
    const gain = context.createGain();
    gain.gain.value = 0.5;
    source.connect(filter).connect(gain).connect(context.destination);
    source.start();
  } catch {
    // Sem áudio, sem clique.
  }
}
