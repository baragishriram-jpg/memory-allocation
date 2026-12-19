# Buddy Memory Allocation Simulator

## Install and run
Nothing to install. Open `index.html` in a modern browser, or serve the folder with `python3 -m http.server` and visit http://localhost:8000. Web fonts need internet; system fonts are used otherwise.

Tests (Node 17+): `node tests/test.js`

## Files
- `index.html`: three sections (1 Processes, 2 Simulator, 3 Theory)
- `css/style.css`: theme, layout, animations
- `js/buddy.js`: allocator (binary tree, XOR buddy, split, merge, statistics)
- `js/app.js`: controls, step history, rendering
- `tests/test.js`: algorithm tests

## Using it
1. Section 1 loads example processes. Add or delete processes, set memory sizes, then press Initialize and open simulator.
2. Start replays from step 0. Previous, Next, Autoplay, Pause and Speed control playback.
3. Allocate or free processes on the dashboard. These always apply to the latest state.
4. Reset returns to the saved configuration and removes manual operations.
5. Statistics sit under the simulator and match the step on screen. Section 3 holds the theory and a table for your processes.

Policy: smallest fitting free block, lowest address on ties. Utilization = requested memory / total memory.
Data is kept in memory only, so reloading the page restores the example.
