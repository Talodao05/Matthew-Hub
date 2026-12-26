# PATH OF MATTHEW

**Godot edition · v0.3.0**

This repository folder contains the native Godot 4 project. The former browser prototype is no longer the main game; the Godot project is the source of truth going forward.

## Project

- Engine: Godot 4.4.1
- Renderer: Compatibility (OpenGL)
- Target: Windows x86_64
- Main scene: `godot/scenes/main.tscn`
- Main gameplay script: `godot/scripts/main.gd`

## Controls

- Left mouse button: move / select and engage an enemy
- Right mouse button: move to a location and clear target
- Q: Ashen Whirlwind
- 1: health potion
- Esc: pause (pause menu is a work in progress)

## Build

Open the `godot/` directory in Godot 4.4.1 and export using the **Windows Desktop** preset.

GitHub Actions also builds a portable Windows package whenever the Godot project changes on `main`. The latest package is published in the repository's Releases.

## Version

v0.3.0 — low-end PC performance optimization and portable Windows package fixes. The previous HTML prototype remains in the parent folder as a legacy reference and is not the active game.
