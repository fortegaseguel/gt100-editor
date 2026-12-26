// Símbolos de cada efecto, dibujados en 24 x 24.
const P = {
  comp: 'M3 12h18M12 2v7M9 6l3 3 3-3M12 22v-7M9 18l3-3 3 3',
  limit: 'M3 6h18M3 18c2 0 2-8 4-8h3c2 0 2 6 4 6s2-6 4-6h3',
  drive: 'M2 12c1-4 2-6 3-6h4c1 0 2 2 3 6s2 6 3 6h4c1 0 2-2 3-6',
  amp: 'M4 3h16v18H4zM4 8h16M7 5.5h.01M10 5.5h.01M13 5.5h.01M12 10.500a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 14.500h.01',
  eq: 'M5 3v18M12 3v18M19 3v18M3 8h4M10 15h4M17 6h4',
  delay: 'M4 4v16M9 7v10M14 9.500v5M19 11v2',
  chorus: 'M2 9c3-6 5-6 7 0s4 6 6 0 4-6 7 0M2 16c3-6 5-6 7 0s4 6 6 0 4-6 7 0',
  reverb: 'M4 12h.01M7 8.500a5 5 0 0 1 0 7M11 5.500a9 9 0 0 1 0 13M15 3a13 13 0 0 1 0 18',
  gate: 'M2 12l1.500-6 2 12 2-9 1.500 3M11 3v18M13 12h9',
  wah: 'M3 20h18M5 16l13-9 3 3-13 7zM5 16v4',
  volume: 'M3 19h18V5z',
  send: 'M3 8h14l-4-4M21 16H7l4 4',
  usb: 'M12 21V4M9.500 6.500L12 3l2.500 3.500M12 17l-5-3v-3M12 14l5-3V8M7 10.500h.01M17 7h.01',
  accel: 'M13 2L5 13h6l-1 9 8-12h-6z',
  phaser: 'M2 6h2c2 0 2 12 4 12s2-12 4-12 2 12 4 12 2-12 4-12h2',
  flanger: 'M2 18C9 18 9 5 12 5s3 13 10 13M2 13c5 0 6-3 10-3s5 3 10 3',
  tremolo: 'M3 10v4M6 7v10M9 4v16M12 7v10M15 10v4M18 7v10M21 4v16',
  rotary: 'M20 12a8 8 0 1 1-2.500-5.800M18 2v4.500h-4.500M12 9.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5',
  univ: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M6 12c2-5 4-5 6 0s4 5 6 0',
  pan: 'M7 7l-5 5 5 5M17 7l5 5-5 5M2 12h20M12 8v8',
  slicer: 'M2 17V7h4v10h4V7h4v10h4V7h4',
  vibrato: 'M2 12c1-3 2-3 3 0s2 3 3 0 2-6 4-6 2 12 4 12 2-9 3-9 2 3 3 3',
  ring: 'M9 6a6 6 0 1 0 0 12A6 6 0 0 0 9 6M15 6a6 6 0 1 0 0 12 6 6 0 0 0 0-12',
  voice: 'M3 12c4-6 6-5 9-3 3-2 5-3 9 3-4 6-14 6-18 0zM3 12h18',
  pitch: 'M9 18a3 2.500 0 1 1-6 0 3 2.500 0 0 1 6 0zM9 18V5M18 20V5M14.500 8.500L18 5l3.500 3.500',
  harmony: 'M9 18a3 2.500 0 1 1-6 0 3 2.500 0 0 1 6 0zM21 16a3 2.500 0 1 1-6 0 3 2.500 0 0 1 6 0zM9 18V6l12-2v12',
  octave: 'M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 21a5 5 0 1 0 0-10 5 5 0 0 0 0 10z',
  guitar: 'M14 10l7-7M19 3l2 2M14 10c-2-2-5-2-6 1-1 2-5 1-5 5a5 5 0 0 0 5 5c4 0 3-4 5-5 3-1 3-4 1-6zM8.500 15.500h.01',
  hold: 'M7 8c-6 0-6 8 0 8 4 0 6-8 10-8 6 0 6 8 0 8-4 0-6-8-10-8z',
  swell: 'M3 19h18M3 17C12 17 13 5 21 5',
  synth: 'M2 17L8 7v10l6-10v10l6-10v10h2',
  tone: 'M3 16l18-8M3 8h4M17 16h4M5 6v4',
  fork: 'M8 3v8a4 4 0 0 0 8 0V3M12 15v6M9 21h6',
  tera: 'M6 3v6M3 6h6M15 8v8M11 12h8M7 16v5M4.500 18.500h5M20 3v3M18.500 4.500h3',
  overtone: 'M2 12c6-12 14-12 20 0M2 12c3 8 7 8 10 0s7-8 10 0M2 19h20',
  split: 'M2 12h5M7 12C9 5 12 5 22 5M7 12c2 7 5 7 15 7', merge: 'M22 12h-5M17 12C15 5 12 5 2 5M17 12c-2 7-5 7-15 7',
  out: 'M4 4v16M8 12h13M16 7l5 5-5 5', in: 'M20 4v16M3 12h13M11 7l5 5-5 5', pedal: 'M6 3h12v18H6zM9 6h6M12 13a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5',
  gear: 'M12 8.500a3.500 3.500 0 1 0 0 7a3.500 3.500 0 1 0 0-7M12 2.500v3M12 18.500v3M2.500 12h3M18.500 12h3M5.300 5.300l2.100 2.100M16.600 16.600l2.100 2.100M18.700 5.300l-2.100 2.100M7.400 16.600l-2.100 2.100', list: 'M9 6h12M9 12h12M9 18h12M4 6h.01M4 12h.01M4 18h.01', pencil: 'M4 20l1-5L16 4l4 4L9 19zM13 7l4 4', save: 'M12 4v11M7 11l5 5 5-5M4 20h16', undo: 'M8 5L3 10l5 5M3 10h11a6 6 0 0 1 0 12h-3', redo: 'M16 5l5 5-5 5M21 10H10a6 6 0 0 0 0 12h3', menu: 'M5 12h.01M12 12h.01M19 12h.01', plus: 'M12 5v14M5 12h14', left: 'M15 5l-7 7 7 7', right: 'M9 5l7 7-7 7', down: 'M5 9l7 7 7-7', close: 'M5 5l14 14M19 5L5 19',
  grip: 'M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01',
};
export const icon = (name, size = 24) => `<svg class="i" viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true"><path d="${P[name] || P.tone}"/></svg>`;

// Bloques de la cadena: código que usa la pedalera -> cómo se llama, qué dibujo lleva y de qué familia es.
export const BLOCKS = {
  0: { key: 'COMP', label: 'Compresor', icon: 'comp', kind: 'dyn' }, 1: { key: 'SEND/RETURN', label: 'Send / Return', icon: 'send', kind: 'util' }, 4: { key: 'EQ', label: 'Ecualizador', icon: 'eq', kind: 'tone' },
  5: { key: 'FX1', label: 'FX1', icon: 'phaser', kind: 'mod' }, 6: { key: 'FX2', label: 'FX2', icon: 'phaser', kind: 'mod' }, 7: { key: 'DELAY', label: 'Delay', icon: 'delay', kind: 'time' }, 8: { key: 'CHORUS', label: 'Chorus', icon: 'chorus', kind: 'mod' },
  9: { key: 'REVERB', label: 'Reverb', icon: 'reverb', kind: 'time' }, 10: { key: 'ACCEL FX', label: 'Accel', icon: 'accel', kind: 'util' }, 11: { key: 'PEDAL FX', label: 'Pedal FX', icon: 'wah', kind: 'tone' }, 12: { key: 'FOOT VOLUME', label: 'Volumen', icon: 'volume', kind: 'util' },
  13: { key: 'NS1', label: 'Noise 1', icon: 'gate', kind: 'dyn' }, 14: { key: 'NS2', label: 'Noise 2', icon: 'gate', kind: 'dyn' }, 15: { key: 'OD/DS', label: 'Overdrive', icon: 'drive', kind: 'drive' }, 16: { key: 'USB', label: 'Salida USB', icon: 'usb', kind: 'util' },
};

// Efectos que pueden ir en FX1 y FX2. `sub` es el nombre de sus parámetros cuando no coincide con el del tipo.
export const FX = {
  'T.WAH': ['Wah por ataque', 'wah', 'Filtros y EQ'], 'AUTO WAH': ['Auto wah', 'wah', 'Filtros y EQ'], 'SUB WAH': ['Wah de pedal', 'wah', 'Filtros y EQ'], 'ADV.COMP': ['Compresor', 'comp', 'Dinámica'], 'LIMITER': ['Limitador', 'limit', 'Dinámica'],
  'SUB OD/DS': ['Overdrive / distorsión', 'drive', 'Drive'], 'GRAPHIC EQ': ['EQ gráfico', 'eq', 'Filtros y EQ'], 'PARAMETRIC EQ': ['EQ paramétrico', 'eq', 'Filtros y EQ'], 'TONE MODIFY': ['Modificador de tono', 'tone', 'Filtros y EQ'], 'GUITAR SIM': ['Simulador de guitarra', 'guitar', 'Guitarra'],
  'SLOW GEAR': ['Slow gear', 'swell', 'Dinámica'], 'DEFRETTER': ['Defretter', 'guitar', 'Guitarra'], 'WAVE SYNTH': ['Sintetizador', 'synth', 'Tono y voces'], 'SITAR SIM': ['Sitar', 'guitar', 'Guitarra'], 'OCTAVE': ['Octavador', 'octave', 'Tono y voces'], 'PITCH SHIFTER': ['Pitch shifter', 'pitch', 'Tono y voces'],
  'HARMONIST': ['Harmonist', 'harmony', 'Tono y voces'], 'SOUND HOLD': ['Sound hold', 'hold', 'Tono y voces'], 'AC.PROCESSOR': ['Procesador acústico', 'guitar', 'Guitarra'], 'PHASER': ['Phaser', 'phaser', 'Modulación'], 'FLANGER': ['Flanger', 'flanger', 'Modulación'], 'TREMOLO': ['Trémolo', 'tremolo', 'Modulación'],
  'ROTARY': ['Rotary', 'rotary', 'Modulación'], 'UNI-V': ['Uni-V', 'univ', 'Modulación'], 'PAN': ['Paneo', 'pan', 'Modulación'], 'SLICER': ['Slicer', 'slicer', 'Modulación'], 'VIBRATO': ['Vibrato', 'vibrato', 'Modulación'], 'RING MOD': ['Ring mod', 'ring', 'Modulación'], 'HUMANIZER': ['Humanizer', 'voice', 'Filtros y EQ'],
  '2X2 CHORUS': ['Chorus 2x2', 'chorus', 'Modulación', '2x2 CHORUS'], 'SUB DELAY': ['Delay adicional', 'delay', 'Delay y reverb'], 'AC.GTR SIM': ['Simulador acústico', 'guitar', 'Guitarra'], 'ROTARY 2': ['Rotary 2', 'rotary', 'Modulación'], 'TERA ECHO': ['Tera echo', 'tera', 'Delay y reverb'], 'OVERTONE': ['Overtone', 'overtone', 'Tono y voces'],
};
const KIND = { 'Dinámica': 'dyn', 'Drive': 'drive', 'Filtros y EQ': 'tone', 'Guitarra': 'tone', 'Tono y voces': 'mod', 'Modulación': 'mod', 'Delay y reverb': 'time' };
export const fxInfo = type => { const x = FX[type]; return x ? { label: x[0], icon: x[1], group: x[2], sub: x[3] || type, kind: KIND[x[2]] } : { label: type, icon: 'tone', group: '', sub: type, kind: 'mod' }; };
// Efectos con bloque propio, para la lista "Agregar": [grupo, código, nombre]
export const OWN = [['Dinámica', 0, 'Compresor'], ['Dinámica', 13, 'Noise suppressor 1'], ['Dinámica', 14, 'Noise suppressor 2'], ['Drive', 15, 'Overdrive / distorsión'], ['Filtros y EQ', 4, 'Ecualizador'], ['Filtros y EQ', 11, 'Pedal wah / bend'], ['Modulación', 8, 'Chorus'], ['Delay y reverb', 7, 'Delay'], ['Delay y reverb', 9, 'Reverb'], ['Conexiones', 1, 'Send / Return']];
export const GROUPS = ['Drive', 'Dinámica', 'Filtros y EQ', 'Modulación', 'Delay y reverb', 'Tono y voces', 'Guitarra', 'Conexiones'];
