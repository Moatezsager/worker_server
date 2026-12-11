// Original news bed and timed logo, wipe and price accents. No external media.
module.exports = function soundtrack(seconds, cuts, template = 'pulse') {
  const rate = 48000, count = rate * seconds;
  const file = Buffer.alloc(44 + count * 4);
  file.write('RIFF');
  file.writeUInt32LE(file.length - 8, 4);
  file.write('WAVEfmt ', 8);
  file.writeUInt32LE(16, 16);
  file.writeUInt16LE(1, 20);
  file.writeUInt16LE(2, 22);
  file.writeUInt32LE(rate, 24);
  file.writeUInt32LE(rate * 4, 28);
  file.writeUInt16LE(4, 32);
  file.writeUInt16LE(16, 34);
  file.write('data', 36);
  file.writeUInt32LE(count * 4, 40);
  const tau = 2 * Math.PI;
  const pulse = template === 'pulse';
  const beat = template === 'board' ? .72 : template === 'session' ? .625 : .54545;
  const chords = [[110,130.81,164.81,196],[87.31,130.81,164.81,174.61],[98,146.83,196,220],[82.41,123.47,146.83,196]];
  const notes = pulse ? [.35,2.44,2.62,2.80,7.83,13.64,14.05,16.1] : [.35, ...cuts.map(cut => cut + .18)];
  let seed = 4841, filtered = 0;
  for (let i = 0; i < count; i++) {
    const t = i / rate, barLength = beat * 8;
    seed = (Math.imul(seed,1664525)+1013904223) >>> 0;
    const noise = seed / 2147483648 - 1;
    const chord = chords[Math.floor(t / barLength) % chords.length];
    const bar = t % barLength;
    const stroke = t % beat;
    const pluck = t % (beat / 2);
    const note = Math.floor(t / (beat / 2)) % 8;
    const f = chord[[0,2,1,3,0,1,3,2][note]] * (note % 3 === 0 ? 2 : 4);
    const arp = (Math.sin(tau*f*pluck)+.22*Math.sin(tau*f*2*pluck)) * Math.min(pluck/.009,1)*Math.exp(-pluck*16);
    const bass = Math.sin(tau*chord[0]*stroke/2)*Math.min(stroke/.012,1)*Math.exp(-stroke*7);
    const kick = Math.sin(tau*(47*stroke+2*(1-Math.exp(-stroke*26))))*Math.exp(-36*stroke);
    const pad = chord.slice(1).reduce((sum,n) => sum + Math.sin(tau*n*bar), 0) *
      Math.min(bar/.20,1,(barLength-bar)/.25);
    filtered += .08*(noise-filtered);
    let effects = 0;
    for (const cut of cuts) {
      const x=(t-cut+.28)/.51;
      if(x>0 && x<1) effects += (pulse ? .14 : .055)*Math.sin(Math.PI*x)**2*(filtered+.30*noise);
    }
    for (const hit of notes) {
      const x=t-hit;
      if(x>=0 && x<.48) effects += .088*Math.min(x/.008,1)*Math.exp(-x*16)*
        (Math.sin(tau*659.25*x)+.34*Math.sin(tau*987.77*x));
    }
    const fade = Math.min(1,t/.06, (seconds-t)/.65);
    const center = .11*bass+(pulse ? .065 : .028)*kick+(pulse ? .021 : .035)*pad+effects;
    const hat = noise*(pulse ? .026 : .008)*Math.exp(-((t+beat/2)%beat)*66);
    for(let channel=0;channel<2;channel++){
      const pan=.029+(channel===note%2?.022:0);
      const sample=Math.max(-1,Math.min(1,(center+pan*arp+hat)*fade*1.5));
      file.writeInt16LE(Math.round(sample*32767),44+i*4+channel*2);
    }
  }
  return file;
};
