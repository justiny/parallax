# Parallax

Parallax is an interactive WebGL 2 flight from a ridge in the French Alps to the edge of the observable universe. The opening dialog shows the original prompt and how the experience was built. Choose **Begin flight** to dismiss it. Reopen it from the flight controls (?) at any time. The guided flight starts about 255 m above the terrain at 2,675 m above sea level. It takes about two and a half minutes at normal speed. Browsers requesting reduced motion start paused.

## Open without a server

Save the standalone `Parallax.html` and open it in a browser with WebGL 2. It contains all maps, code, credits and the font. The experience runs entirely on your computer.

To rebuild this file from source, run `npm ci` followed by `npm run offline`. Use `TEST_OFFLINE=1 npm test` to run the interaction checks on the embedded document in Chromium with the network disabled.

## Run a server

With Node.js 22.12 or newer, run `npm ci`, then `npm run dev` and open [the local app](http://localhost:3000/). For a production build, run `npm run build` and then `npm run preview`. The two servers use the same port, so run one at a time. Serve the contents of `dist` at the root of an HTTP site. All textures and the font are local.

## Fly

| Input | Action |
| --- | --- |
| Wheel or W / S | Move outward or back along the route. In free flight, move along the viewing direction. |
| Drag or arrow keys | Enter free flight and look around. |
| A / D, R / F, Q / E | Move sideways, move vertically, or roll in free flight. |
| Pinch | Move forward or back on touchscreens. |
| Object or label | Curve toward the selected object. |
| Space | Pause or resume the outward flight. Resuming from free flight eases the camera back onto the guided path. |
| Previous / next or a dot on the right | Fly to a scale and stop there. |
| Home / End | Return to the launch site or fly to the observable limit. |
| H / ? | Hide the interface or open the controls guide. |

At the end of the outward journey, play starts a return flight. The speed selector covers 0.25× to 4×. Choose a soundtrack before launch or use the waveform button during either flight. **Drift** layers slowly changing chords and **Glass** plays a stereo bell melody. Each can play alone or with suit audio. **Suit only** and **Silence** are also available.

The suit mix imagines sounds inside a pressurized helmet. Air circulation, breathing and a double heartbeat accompany an instrument tone that pans and shifts in pitch with a modeled patch of orbiting gas. Vacuum carries no external sound. The Web Audio score is generated locally and begins on user interaction.

## Rendering

Select **Graphics** on the opening dialog or open the waveform menu in flight. **Auto** adjusts resolution to the device and tracks the black hole and the rest of the flight separately. **High detail** favors display resolution over frame rate. It renders at up to twice the CSS dimensions, capped at 5.76 megapixels on hardware. Software rendering uses smaller budgets in both modes, especially when the camera moves.

- The camera uses kilometer coordinates and a quaternion orientation. Scale changes follow a logarithmic curve. Manual velocity is damped and adapts to the nearest modeled surface.
- The opening terrain comes from elevation tiles around Mont Blanc. A displacement mesh, integrated valley fog, exponential Rayleigh and Mie scattering approximations, and a spherical Earth shader overlap during ascent.
- Planet shaders, orbital paths, stellar particle fields, spiral galaxies and filament volumes share the same camera. Separate local units keep large distances out of the GPU depth buffer.
- The distance display reports Earth altitude along the route, then distance from Earth. During an approach it reports distance to the selected body's modeled surface.
- This is an illustrative flight. Large-scale structure and stellar neighborhoods are procedural. Orbit orientations and planet positions are arranged for the view. Some objects grow in apparent size at wide scales to stay visible. Distances, lighting and travel times are unsuitable for astronomical measurement.
- A hardware-accelerated browser is recommended. On software renderers the app reduces scene resolution during movement.

## Verify

With the app running, `npm test` drives Chromium using Playwright. Set `CHROMIUM_PATH` if your browser is outside `/usr/bin/chromium`. Set `TEST_URL` to test a different server. The check exercises playback, scale navigation, object selection, direction reversal, keyboard movement and the return to Earth.

## Data

See [credits and licenses](public/credits.txt). The terrain files are already included. To regenerate them, `python scripts/terrain.py` uses NumPy, SciPy, Pillow and curl to download and process Mapzen Terrarium elevation data.

## How Parallax was built

OpenAI Codex, powered by GPT-6, built Parallax in a Codex Cloud workspace running Debian GNU/Linux 13 (trixie), Node.js 24.22.3 and npm 11.19.1. The app uses TypeScript, Three.js, WebGL 2 and Vite. Browser testing used Playwright and Chromium. The hosted version runs on Cloudflare Workers.

### Original prompt

> Build a real-time, first-person 3D experience that moves continuously from Earth's surface to the edge of the observable universe, with no cuts or loading screens.
>
> **Ascent.** The camera starts near the ground and rises. The sky shifts from blue to black as the air thins, using Rayleigh and Mie scattering. The horizon begins to curve. A thin blue line of atmosphere appears along Earth's edge. Clouds, city lights, and the day/night boundary are visible below.
>
> **Scale.** Pulling back reveals Earth as a globe, then the Moon, the solar system, nearby stars, the Milky Way, the Local Group, and the cosmic web. Each scale crossfades into the next.
>
> **Control.** The user has six degrees of freedom. Scroll or W/S moves forward and back, and drag looks around. Speed is proportional to distance from the nearest object, so movement feels consistent at every scale. Motion has inertia and eases to a stop. Choosing an object gently curves the path toward it. The user can reverse at any time and return to Earth.
>
> **Feel.** Slow, weightless, quiet, and vast. Use a minimal interface, with a small readout of current distance and scale.

## Sagittarius A*

At the Milky Way, guided playback flies toward Sagittarius A*, orbits once and continues to the Local Group. The flyby lasts 34 seconds at 1×. Drag to change the view, scroll to adjust distance, choose **Continue** to depart early or **Free fall** to dive. Space takes over in a hover.

For an independent visit, choose **Black hole** in the introduction or toolbar, or select **Sagittarius A*** at the center of the Milky Way. The approach settles into a hover at 14 horizon radii. The camera pans as the shadow grows to keep its edge in view.

Drag to orbit or toggle **Look around** to turn in place. Scroll, pinch, press W/S or hold +/− to approach or retreat. A/D and R/F change the orbit. The arrow keys turn the view. Press Space to hover. Set Doppler beaming to 1× for the full effect or lower it to compare the two sides of the disk. H hides the interface.

**Free fall** switches to an infalling observer. You can still hover or retreat until the radius reaches 1 Rₛ. Outside the guided flyby, holding W all the way in also triggers the plunge. Inside the horizon you can turn but cannot stop or reverse. After the fade, replay the encounter or exit to the paused journey.

### Model and limits

The simulation assumes a non-spinning black hole of 4.3 million solar masses. It uses a fourth-order Runge–Kutta solver for the null orbit equation in Schwarzschild geometry. Each fragment traces a past-directed ray, sampling a procedural gas volume from 3 to 11 Rₛ and a star panorama with an added near-aligned source. The photon sphere lies at 1.5 Rₛ. A narrow analytic highlight at the critical impact parameter of 3√3/2 Rₛ supplements the finite ray steps.

The disk shader samples a thin, hot midplane at each ray crossing and integrates the surrounding gas vertically. It filters narrow filaments and compact background stars at their projected size. The disk uses circular orbital velocities, a frequency shift for the observer and emitter, and fourth-power bolometric beaming with illustrative colors. The camera orbit is a sequence of viewpoints. Disk motion and the exterior descent are accelerated. The final radial plunge follows free fall from rest at infinity, with roughly 28 seconds of simulated proper time inside the horizon. The interior is a theoretical extrapolation that fades out before the singularity.

Run `node scripts/graphics-check.mjs` in software Chromium to check both detail settings and high-DPI resizing. Run `node scripts/tour-check.mjs` to verify guided playback and all six audio settings. Run `node scripts/hole-check.mjs` against the Vite development server to test the encounter, including the one-way crossing. Use `TEST_URL` to specify a different development port.
