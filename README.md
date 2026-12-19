# Robot in the browser (Three.js)

**[Open the demo](https://zeyadhvrb.github.io/robot-simulation-webgl/)** - it runs in the browser with nothing to install.

A 3D scene built with Three.js where a robot made of jointed parts walks, runs, fires a laser from its eyes, and shares the stage with a dancer and a singer. The point of the project was hierarchical transforms: every part of the robot hangs off its parent joint, so moving a shoulder moves the arm with it.

![The robot](preview.png)

## Controls

| Key | What it does |
| --- | --- |
| W A S D or the arrow keys | walk in four directions |
| Shift while walking | run, about 2.5 times faster, with a quicker stride |
| T (hold) | laser from the eyes while the key is held |
| 1 | the dance scene |
| 2 | the singer on stage |
| Y | the team card |
| R | reset the robot and the camera |
| Mouse drag / wheel | orbit and zoom the camera |

## How it works

- The robot is a tree of `THREE.Object3D` joints, not one model. `root` holds `hips`, which holds `torso`, which holds `neck`, shoulders and so on down to the feet. A joint draws nothing itself; the visible body part is a mesh parented inside it. That way a rotation applied to a parent carries every child with it.
- The walk cycle is driven from `update()`: the speed comes from the keys, the position moves along `root.position`, and the legs, arms and hips get their angles from a running phase so the limbs stay in step with the movement.
- The camera orbits the robot with the mouse. Everything runs from `index.html` and `main.js`, with the Three.js build in `lib/`.

## Run it

Open `index.html` in a browser. No install, no build, no server, and no internet: Three.js and the two audio tracks are in the folder.

## About the submission

This is the full build from the computer graphics course project. The version handed to the TA was stripped to the walking robot only, because the assignment asked for a robot of moving parts and nothing else on screen. The extra scenes are kept here because they show the rest of the rig.

The team card reads its names from `CONFIG.team` in `main.js`.
