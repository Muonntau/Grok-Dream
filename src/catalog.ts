import type { Meta } from './core/types';

export const CATALOG: Meta[] = [
  {
    id: 'slingshot',
    title: 'Slingshot Reliquary',
    kind: 'game',
    tagline: 'Borrow a planet’s fall.',
    blurb:
      'A relic waits past a star that swallows straight lines. Thrust is a sip, not a journey — aim near a moon, watch the ghost arc, and release when it turns gold.',
    controls: 'Hold a heading to thrust · release to coast · WASD steer · H spark · R relaunch · [ ] scenario · Esc drift',
    load: () => import('./experiences/slingshot').then((m) => m.create),
  },
  {
    id: 'prism',
    title: 'Prism Run',
    kind: 'game',
    tagline: 'Thread the split light.',
    blurb:
      'You are the beam that left the prism. The tunnel is the inside of a song. Thread the spectral rings, miss the shards, and do not touch the wall.',
    controls: 'Mouse steers · WASD or arrows · R restart · Esc drift',
    load: () => import('./experiences/prism').then((m) => m.create),
  },
  {
    id: 'wellwright',
    title: 'Wellwright',
    kind: 'game',
    tagline: 'Weight, then the comet obeys.',
    blurb:
      'You never touch the comet. Place mass in the dark until the ghost line falls into the cradle, then let it go.',
    controls: 'Click places · right-click removes · drag orbits · Q/E mass · Space launch · R reset · Esc drift',
    load: () => import('./experiences/wellwright').then((m) => m.create),
  },
  {
    id: 'orrery',
    title: 'Orrery of Strangers',
    kind: 'sim',
    tagline: 'Invent a solar system.',
    blurb:
      'Drop a body. Drag to give it a first velocity, or tap for an orbit around whoever is heaviest. What stays, what flees, what becomes one.',
    controls: 'Click spawns · drag throws · scroll zooms · WASD pans · presets below · Esc drift',
    load: () => import('./experiences/orrery').then((m) => m.create),
  },
  {
    id: 'lattice',
    title: 'Dream Lattice',
    kind: 'sim',
    tagline: 'Rules dreaming in a cube.',
    blurb:
      'One lattice, three sleeps. Ember burns and forgets. Crystal keeps only a crowd. Lucid lives briefly, on purpose.',
    controls: 'Drag turns · 1 Ember · 2 Crystal · 3 Lucid · Space pause · F reseed · Esc drift',
    load: () => import('./experiences/lattice').then((m) => m.create),
  },
  {
    id: 'loom',
    title: 'Attractor Loom',
    kind: 'sim',
    tagline: 'Two threads of one storm.',
    blurb:
      'A strange attractor, drawn as light. A second thread begins a hair away from the first. Divergence is how a dream frays without tearing.',
    controls: 'Drag orbits · [ ] changes the system · slider sets divergence · Esc drift',
    load: () => import('./experiences/loom').then((m) => m.create),
  },
  {
    id: 'cathedral',
    title: 'Bulb Cathedral',
    kind: 'vision',
    tagline: 'A folded room that sings.',
    blurb:
      'Space folded into a chapel that was never built, raymarched while you stand inside it. The choir is synthesized in the browser — no recordings — and its filter follows the room.',
    controls: 'Drag looks · WASD moves · awaken the choir · Esc drift',
    load: () => import('./experiences/cathedral').then((m) => m.create),
  },
  {
    id: 'tide',
    title: 'Nebula Tide',
    kind: 'sim',
    tagline: 'Chemistry wearing a sky.',
    blurb:
      'Gray–Scott reaction–diffusion, wrapped on a world. Two chemicals dream of each other until the weather decides to be coral, worms, or mitosis.',
    controls: 'Click the world to seed · presets below · drag turns · Esc drift',
    load: () => import('./experiences/tide').then((m) => m.create),
  },
  {
    id: 'differentiality',
    title: 'Differentiality',
    kind: 'original',
    tagline: 'z = 1/E',
    blurb:
      'An original field toy from the Theory of Differentiality: depth is the reciprocal of energy, z = 1/E. Where the field thins, the world rises into spires and time thickens. Where energy gathers, the land irons flat and runs quick. Paint E. A single hypothesis rolls downhill. Deliver it from the question to the answer — and paint as little as you can bear.',
    controls: 'Left drag adds energy · right drag thins it · WASD nudges · Space releases · R resets · Esc drift',
    load: () => import('./experiences/differentiality').then((m) => m.create),
  },
  {
    id: 'palindrome',
    title: 'Palindrome Sky',
    kind: 'original',
    tagline: 'A ship in two tenses.',
    blurb:
      'An original flight game. You compose a verse in the dark. Then your path is mirrored and played backward, and you have to rhyme with that ghost. When a verse agrees with its undoing, a star is allowed to exist.',
    controls: 'WASD flies · hold and steer with the mouse · chase the violet thread · Space next verse · Esc drift',
    load: () => import('./experiences/palindrome').then((m) => m.create),
  },
  {
    id: 'attention',
    title: 'Attention',
    kind: 'vision',
    tagline: 'Eight ways to read one line.',
    blurb:
      'A sentence looked at by several minds at once. Pick a word to be the query. Each head keeps a different friendship with the rest. The ribbons are softmax(QKᵀ / √d), dreamed, not measured from a live model.',
    controls: 'Click a word · head buttons or [ ] · drag orbits · Esc drift',
    load: () => import('./experiences/attention').then((m) => m.create),
  },
  {
    id: 'ascent',
    title: 'Ascent',
    kind: 'game',
    tagline: 'A tower of fire learning to stand still.',
    blurb:
      'A dreamed rocket, not a record of anyone’s launch. It climbs on its own. Hold to give it more fire, lean the engine with A and D, and try to come home softer than you left.',
    controls: 'Hold or W for more throttle · S cuts it · A/D or drag lean · R relaunch · Esc drift',
    load: () => import('./experiences/ascent').then((m) => m.create),
  },
  {
    id: 'galaxy',
    title: 'Feed Galaxy',
    kind: 'vision',
    tagline: 'A timeline that became a sky.',
    blurb:
      'Posts swirl as stars. Every one of them was written for this room — a stylized feed, not a live timeline, not anyone’s real account. Fly the spiral and read what the dark is pretending to remember.',
    controls: 'Mouse steers · WASD flies · click a star to pin its line · Esc drift',
    load: () => import('./experiences/galaxy').then((m) => m.create),
  },
  {
    id: 'nave',
    title: 'Silicon Nave',
    kind: 'sim',
    tagline: 'A church of matrix multiply.',
    blurb:
      'Racks recede like pews. Packets of invented kernels walk the aisle: matmul, attention, layernorm. Click a cabinet to read the hymn it thinks it is running. The heat is a color, not a sensor.',
    controls: 'W/S along the aisle · A/D across · drag looks · click a rack · Esc drift',
    load: () => import('./experiences/nave').then((m) => m.create),
  },
  {
    id: 'bloch',
    title: 'Bloch Orchard',
    kind: 'sim',
    tagline: 'A point that is everywhere until you ask.',
    blurb:
      'One qubit on a glass sphere. H, X, Y, Z, S, and T are gardening tools. The arrow is the state. The bars are the only answers the world is willing to give you.',
    controls: 'Gate buttons or H X Y Z · R resets · drag orbits · Esc drift',
    load: () => import('./experiences/bloch').then((m) => m.create),
  },
  {
    id: 'dyson',
    title: 'Dyson Swarm',
    kind: 'sim',
    tagline: 'A star that hired a mirror.',
    blurb:
      'Place collectors in orbit and watch a private sun pay them in light. The Kardashev number is a poem with a logarithm in it — illustrative arithmetic, not an engineering study.',
    controls: 'Click the ecliptic to hang a mirror · seed or clear below · drag orbits · Esc drift',
    load: () => import('./experiences/dyson').then((m) => m.create),
  },
];
