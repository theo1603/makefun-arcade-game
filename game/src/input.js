// Emberwisp — input: keyboard movement, mouse aim and fire, dash.
// The game reads this one object; nothing else touches key or mouse events.

export class InputState {
  constructor(canvas) {
    this.keys = new Set();
    this.mouseX = 0;
    this.mouseY = 0;
    this.mouseInside = false;
    this.firing = false;
    this.pressedKeys = new Set();
    this.clicked = false;
    this.canvas = canvas;

    window.addEventListener('keydown', (event) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
      if (!event.repeat) this.pressedKeys.add(event.code);
      this.keys.add(event.code);
    });
    window.addEventListener('keyup', (event) => {
      this.keys.delete(event.code);
    });
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.firing = false;
    });

    canvas.addEventListener('mousemove', (event) => {
      const rect = canvas.getBoundingClientRect();
      this.mouseX = (event.clientX - rect.left) * (canvas.width / rect.width);
      this.mouseY = (event.clientY - rect.top) * (canvas.height / rect.height);
      this.mouseInside = true;
    });
    canvas.addEventListener('mousedown', (event) => {
      if (event.button === 0) {
        this.firing = true;
        this.clicked = true;
      }
    });
    window.addEventListener('mouseup', (event) => {
      if (event.button === 0) this.firing = false;
    });
    canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  }

  // Direction from WASD or the arrow keys, normalised to unit length.
  moveVector() {
    let x = 0;
    let y = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) y -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) y += 1;
    if (x !== 0 && y !== 0) {
      const length = Math.hypot(x, y);
      x /= length;
      y /= length;
    }
    return { x, y };
  }

  // True once for the frame in which the key went down, then cleared.
  wasPressed(code) {
    return this.pressedKeys.has(code);
  }

  wasClicked() {
    return this.clicked;
  }

  // Call at the end of every frame: edge-triggered presses live one frame.
  endFrame() {
    this.pressedKeys.clear();
    this.clicked = false;
  }
}
