# Robot in the browser (Three.js)

Individual project, designed and written by me.

**[Open the demo](https://zeyadhvrb.github.io/robot-simulation-webgl/)** - it runs in the browser with nothing to install.

A 3D scene built with Three.js where a robot made of jointed parts walks, runs, fires a laser from its eyes, and shares the stage with a dancer and a singer. The heart of the project is hierarchical transforms: every part of the robot hangs off its parent joint, so moving a shoulder moves the arm with it.

![The robot](preview.png)

## Controls

| Key | What it does |
| --- | --- |
| W A S D or the arrow keys | walk in four directions |
| Shift while walking | run, about 2.5 times faster, with a quicker stride |
| T (hold) | laser from the eyes while the key is held |
| 1 | the dance scene |
| 2 | the singer on stage |
| Y | the about card |
| R | reset the robot and the camera |
| Mouse drag / wheel | orbit and zoom the camera |

## How it works

- The robot is a tree of `THREE.Object3D` joints, not one model. `root` holds `hips`, which holds `torso`, which holds `neck`, shoulders and so on down to the feet. A joint draws nothing itself; the visible body part is a mesh parented inside it. That way a rotation applied to a parent carries every child with it.
- The walk cycle is driven from `update()`: the speed comes from the keys, the position moves along `root.position`, and the legs, arms and hips get their angles from a running phase so the limbs stay in step with the movement.
- The camera orbits the robot with the mouse. The speech uses the browser's own speech synthesis, so there is no audio file for it and it works offline.

## Run it

Open `index.html` in a browser, or use the demo link at the top. No install, no build, no server, and no internet: Three.js and the two audio tracks are in the folder.

## What is in the folder

| File | What it is |
| --- | --- |
| `index.html` | the page: the canvas, the HUD, the controls panel, the about card |
| `main.js` | the scene, the robot hierarchy, the walk cycle, the laser, the dance and the singing |
| `lib/three.min.js` | Three.js, so nothing has to be downloaded at runtime |
| `dance-song.mp3`, `song-singer.mp3` | the two audio tracks the scenes are timed to |

## Built with

Plain JavaScript and Three.js r150. No framework, no build step, no external assets.
