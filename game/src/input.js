// Starlight Salvage — keyboard and mouse input.
// One clear job: turn raw events into a clean, queryable input state.

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.pressed = new Set();
    this.mouse = { x: 0, y: 0, inside: false };
    this.clicked = null;
    this.wheel = 0;

    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
      if (!e.repeat) this.pressed.add(e.key.toLowerCase());
      this.keys.add(e.key.toLowerCase());
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.key.toLowerCase());
    });
    canvas.addEventListener('mousemove', (e) => {
      const rect = canvas.getBoundingClientRect();
      this.mouse.x = ((e.clientX - rect.left) / rect.width) * canvas.width;
      this.mouse.y = ((e.clientY - rect.top) / rect.height) * canvas.height;
      this.mouse.inside = true;
    });
    canvas.addEventListener('mouseleave', () => {
      this.mouse.inside = false;
    });
    canvas.addEventListener('click', (e) => {
      const rect = canvas.getBoundingClientRect();
      this.clicked = {
        x: ((e.clientX - rect.left) / rect.width) * canvas.width,
        y: ((e.clientY - rect.top) / rect.height) * canvas.height,
      };
    });
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.wheel += e.deltaY;
    }, { passive: false });
    window.addEventListener('blur', () => this.keys.clear());
  }

  down(...keys) {
    return keys.some((k) => this.keys.has(k));
  }

  /** True once, on the frame the key went down. */
  wasPressed(...keys) {
    return keys.some((k) => this.pressed.has(k));
  }

  takeClick() {
    const c = this.clicked;
    this.clicked = null;
    return c;
  }

  takeWheel() {
    const w = this.wheel;
    this.wheel = 0;
    return w;
  }

  /** Clear per-frame edge state. Call once per frame, after update. */
  endFrame() {
    this.pressed.clear();
  }
}
