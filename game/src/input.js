// Keyboard and mouse input, translated into one command per simulation step.
// Arrow keys and WASD move, Space (hold and release) shoots, a mouse click
// passes toward the click, Shift sprints, Tab switches player, P pauses.

export function createInput(canvas) {
  const down = new Set();
  const tapped = new Set();
  let clickPoint = null;
  let mousePoint = null;

  function logicalPoint(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * 1280,
      y: ((event.clientY - rect.top) / rect.height) * 720,
    };
  }

  window.addEventListener('keydown', (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(event.code)) {
      event.preventDefault();
    }
    if (!event.repeat) tapped.add(event.code);
    down.add(event.code);
  });
  window.addEventListener('keyup', (event) => {
    down.delete(event.code);
    // A Space release is the shot trigger, so it gets its own edge.
    if (event.code === 'Space') tapped.add('SpaceUp');
  });
  window.addEventListener('blur', () => {
    down.clear();
  });
  canvas.addEventListener('mousedown', (event) => {
    clickPoint = logicalPoint(event);
  });
  canvas.addEventListener('mousemove', (event) => {
    mousePoint = logicalPoint(event);
  });

  return {
    /** The movement + action command for this step. */
    readCommand() {
      let mx = 0;
      let my = 0;
      if (down.has('ArrowLeft') || down.has('KeyA')) mx -= 1;
      if (down.has('ArrowRight') || down.has('KeyD')) mx += 1;
      if (down.has('ArrowUp') || down.has('KeyW')) my -= 1;
      if (down.has('ArrowDown') || down.has('KeyS')) my += 1;
      const len = Math.hypot(mx, my) || 1;
      const cmd = {
        mx: mx / len,
        my: my / len,
        sprint: down.has('ShiftLeft') || down.has('ShiftRight'),
        shootHeld: down.has('Space'),
        shootUp: tapped.has('SpaceUp'),
        passTo: null,
        switchPlayer: tapped.has('Tab'),
        aimY: my,
      };
      if (clickPoint) {
        cmd.passTo = clickPoint;
        clickPoint = null;
      }
      return cmd;
    },
    /** True once for a key pressed since the last frame. */
    wasTapped(code) {
      return tapped.has(code);
    },
    mouse() {
      return mousePoint;
    },
    /** Clear the per-frame edge set; called once per rendered frame. */
    endFrame() {
      tapped.clear();
    },
  };
}
