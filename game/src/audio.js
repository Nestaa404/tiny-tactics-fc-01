// Generative WebAudio sound for TINY TACTICS FC. Every sound is
// synthesised in code - whistle, boot on ball, tackle thud, keeper's parry
// and a crowd that murmurs through the match and roars at a goal - so the
// game ships no audio files and never touches the network. Sound starts
// only after the player's first interaction, as browsers require.

export function createAudio() {
  let ctx = null;
  let master = null;
  let crowdGain = null;
  let muted = false;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);
    startCrowdMurmur();
    return true;
  }

  function noiseBuffer(seconds) {
    const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  // A looping wash of filtered noise, kept very quiet: the crowd breathing.
  function startCrowdMurmur() {
    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer(2.5);
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    crowdGain = ctx.createGain();
    crowdGain.gain.value = 0.016;
    source.connect(filter).connect(crowdGain).connect(master);
    source.start();
  }

  function burst({ seconds, freq, type, gain, slideTo }) {
    if (!ensure()) return;
    const now = ctx.currentTime;
    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer(seconds);
    const filter = ctx.createBiquadFilter();
    filter.type = type || 'bandpass';
    filter.frequency.setValueAtTime(freq, now);
    if (slideTo) filter.frequency.exponentialRampToValueAtTime(slideTo, now + seconds);
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + seconds);
    source.connect(filter).connect(g).connect(master);
    source.start(now);
    source.stop(now + seconds);
  }

  function tone({ freq, seconds, gain, type, slideTo }) {
    if (!ensure()) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + seconds);
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + seconds);
    osc.connect(g).connect(master);
    osc.start(now);
    osc.stop(now + seconds);
  }

  return {
    unlock() {
      ensure();
    },
    setMuted(value) {
      muted = value;
      if (master) master.gain.value = muted ? 0 : 0.5;
    },
    isMuted() {
      return muted;
    },
    play(event) {
      if (!ctx || muted) return;
      switch (event) {
        case 'kick':
          burst({ seconds: 0.09, freq: 900, type: 'lowpass', gain: 0.5 });
          tone({ freq: 140, seconds: 0.08, gain: 0.35, slideTo: 70 });
          break;
        case 'tackle':
          burst({ seconds: 0.14, freq: 300, type: 'lowpass', gain: 0.55 });
          break;
        case 'save':
          tone({ freq: 520, seconds: 0.12, gain: 0.3, type: 'triangle', slideTo: 260 });
          break;
        case 'out':
          tone({ freq: 330, seconds: 0.1, gain: 0.18, type: 'triangle' });
          break;
        case 'whistle': {
          // Two short peeps with a trill, like a referee's whistle.
          for (let i = 0; i < 2; i++) {
            const start = ctx.currentTime + i * 0.22;
            const osc = ctx.createOscillator();
            osc.type = 'square';
            osc.frequency.setValueAtTime(2350, start);
            const lfo = ctx.createOscillator();
            lfo.frequency.value = 42;
            const lfoGain = ctx.createGain();
            lfoGain.gain.value = 260;
            lfo.connect(lfoGain).connect(osc.frequency);
            const g = ctx.createGain();
            g.gain.setValueAtTime(0.07, start);
            g.gain.setValueAtTime(0.07, start + 0.15);
            g.gain.exponentialRampToValueAtTime(0.001, start + 0.18);
            osc.connect(g).connect(master);
            osc.start(start);
            osc.stop(start + 0.19);
            lfo.start(start);
            lfo.stop(start + 0.19);
          }
          break;
        }
        case 'goal': {
          // The roar: crowd noise swelling, a few stray whistles on top.
          if (crowdGain) {
            const now = ctx.currentTime;
            crowdGain.gain.cancelScheduledValues(now);
            crowdGain.gain.setValueAtTime(0.016, now);
            crowdGain.gain.linearRampToValueAtTime(0.14, now + 0.25);
            crowdGain.gain.exponentialRampToValueAtTime(0.016, now + 2.2);
          }
          burst({ seconds: 1.6, freq: 800, type: 'bandpass', gain: 0.32, slideTo: 1400 });
          tone({ freq: 880, seconds: 0.4, gain: 0.12, type: 'triangle', slideTo: 1320 });
          break;
        }
        default:
          break;
      }
    },
  };
}
