# Grok Dream

A browser playground that feels like an AI asleep. One dream-space — a drifting ring of portals — opens onto sixteen rooms: games with scores, simulations you can touch, a chapel that sings without a single audio file, and a second wing of rooms about attention, rockets, timelines, silicon, qubits, and a private star.

Everything runs client-side. There is no backend and no downloaded media. It is a static Vite build, meant to be hosted on GitHub Pages.

## Run it

```bash
npm ci
npm run dev
```

`npm run build` writes `dist/`. The Vite `base` is `./`, so the build works on GitHub Pages project URLs as well as at a domain root.

## The drift

The hub is a slow orbit around a breathing core, with light shafts in the sky. Drag to look, scroll or press W/S to move in and out, and click a ring — or its card, or the keys 1 through 0 for the first ten. **M** or **Map** opens the atlas of every room. Esc, or **← Drift**, always brings you back. Rooms are loaded when you enter them and their GPU resources are released when you leave. A short intro plays over the drift and does not block the rings.

**Light** in the corner is the graphics tier. **High** adds bloom, chromatic aberration, film grain, vignette, and ACES tone mapping. **Gentle** keeps the grade without bloom and slows the drift. **Still** is the low-power path: no post stack and no automatic motion. `prefers-reduced-motion` starts on Still. Sound stays off until a room asks you to wake it.

## The new wing

### Attention — vision

A sentence read by several heads at once. Click a word to make it the query. Ribbons are a dreamed softmax, not a dump from a live model.

### Ascent — game

A rocket that is not a record of anyone’s launch. It climbs alone. You add fire and lean the engine, then try to come home softly.

### Feed Galaxy — vision

A timeline curled into a spiral galaxy. Every post was written for the room. None of them were sent.

### Silicon Nave — experiment

A datacenter aisle: racks like pews, packets of invented kernels walking the nave. Click a cabinet to read the hymn it thinks it is running.

### Bloch Orchard — experiment

One qubit on a glass sphere. H, X, Y, Z, S, and T move the arrow. The bars are the only answers on offer.

### Dyson Swarm — experiment

Hang mirrors on a private sun. The Kardashev readout is illustrative arithmetic, a poem with a logarithm in it.

## The rooms

### Slingshot Reliquary — game

A relic hangs on the far side of a star that eats straight lines. Fuel is only a sip. Hold a heading to burn, watch the ghost arc, and release when it turns gold — that means a coast from here will thread the beacon. Moons lend you their fall. Score rewards fuel you didn't spend and assists you did.

### Prism Run — game

You are the beam after the prism. The tunnel ahead is a song made of stripes. Steer with the mouse or WASD through spectral rings, dodge the shards, and stay off the wall. Combos multiply. A crash keeps your best.

### Wellwright — game

You never fly the comet. You place mass in the dark until the predicted line falls into the cradle, then you launch it. Four cradles, a limited number of wells, and a live ghost trajectory so the puzzle is readable. Right-click lifts a weight. Q and E change its mass.

### Orrery of Strangers — experiment

An n-body sky you author yourself. Tap to drop a body into orbit around whoever is heaviest. Drag to throw one. Shift makes it heavy. Bodies merge when they meet, and the readout is how many are still bound. Presets: a lantern sun, a binary, a crowd of strangers.

### Dream Lattice — experiment

A cube of cells running one of three rules. **Ember** is a 3D Brian's Brain: it burns, smolders, and forgets. **Crystal** is born only in a crowd and survives only in one. **Lucid** is allowed a short life on purpose, then it lets go. Drag to turn the dream over.

### Attractor Loom — experiment

Strange attractors drawn as two threads of light. Lorenz, Aizawa, Thomas, Halvorsen, and Rössler. The second thread starts a hair away from the first. The divergence slider is how far that hair is — how a dream frays without tearing.

### Bulb Cathedral — vision

A raymarched folded space, a chapel that was never built. Drag to look around inside it, WASD to step closer or turn. **Awaken the choir** starts a synthesizer made in the browser: five detuned tones through a low-pass filter whose brightness follows where you are standing. No samples, no audio files.

### Nebula Tide — experiment

Gray–Scott reaction–diffusion, the two-chemical weather, wrapped onto a world instead of a flat petri dish. Mitosis, coral, worms, spirals, solitons. Click the planet to feed one of the chemicals and watch the climate change its mind.

### Differentiality — original

A field toy for the line **z = 1/E**. Depth is the reciprocal of energy. Where the field is thin, the land rises into spires and the fall is steep. Where energy gathers, everything irons flat and runs quick. Paint energy in with the left button and thin it with the right. A single hypothesis sits at the question until you release it; it rolls downhill. Deliver it to the bright basin, and paint as little as you can.

### Palindrome Sky — original

A ship that flies in two tenses. For a few seconds you compose a verse. Then that path is mirrored and played backward, drawn in violet, and you have to rhyme with the ghost of your own reverse. Closeness becomes a percentage. When the verse agrees with its undoing, a star is allowed to exist. Space starts the next verse.

## Controls

Every room prints its controls in the corner. Keyboard and mouse are first; pointer events cover touch, including press-to-steer in Prism Run and press-to-fly in Palindrome Sky.

## Deploy

`.github/workflows/deploy.yml` builds on Node 20 with `npm ci` and `npm run build`, then publishes `dist` to GitHub Pages on pushes to `main` and on manual runs. In the repository settings, set Pages to deploy with GitHub Actions.
