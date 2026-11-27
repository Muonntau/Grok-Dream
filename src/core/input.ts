export class Input {
  readonly keys = new Set<string>();
  readonly just = new Set<string>();
  pointerX = 0;
  pointerY = 0;
  pointerNX = 0;
  pointerNY = 0;
  dx = 0;
  dy = 0;
  down = false;
  right = false;
  justDown = false;
  justUp = false;
  justRight = false;
  wheel = 0;
  buttons = 0;
  pointerType = 'mouse';

  constructor(private readonly canvas: HTMLCanvasElement) {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    canvas.addEventListener('pointerdown', this.onPointerDown);
    canvas.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    canvas.addEventListener('wheel', this.onWheel, { passive: false });
    canvas.addEventListener('contextmenu', this.onContext);
    canvas.addEventListener('pointerleave', this.onLeave);
  }

  dispose() {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    this.canvas.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    this.canvas.removeEventListener('wheel', this.onWheel);
    this.canvas.removeEventListener('contextmenu', this.onContext);
    this.canvas.removeEventListener('pointerleave', this.onLeave);
  }

  endFrame() {
    this.just.clear();
    this.dx = 0;
    this.dy = 0;
    this.justDown = false;
    this.justUp = false;
    this.justRight = false;
    this.wheel = 0;
  }

  get left() {
    return this.keys.has('KeyA') || this.keys.has('ArrowLeft');
  }
  get rightKey() {
    return this.keys.has('KeyD') || this.keys.has('ArrowRight');
  }
  get forward() {
    return this.keys.has('KeyW') || this.keys.has('ArrowUp');
  }
  get back() {
    return this.keys.has('KeyS') || this.keys.has('ArrowDown');
  }

  private onKeyDown = (e: KeyboardEvent) => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (e.repeat) return;
    this.keys.add(e.code);
    this.just.add(e.code);
    if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private locate(e: PointerEvent) {
    const rect = this.canvas.getBoundingClientRect();
    this.pointerX = e.clientX - rect.left;
    this.pointerY = e.clientY - rect.top;
    const w = Math.max(1, rect.width);
    const h = Math.max(1, rect.height);
    this.pointerNX = (this.pointerX / w) * 2 - 1;
    this.pointerNY = -((this.pointerY / h) * 2 - 1);
    this.dx += e.movementX;
    this.dy += e.movementY;
    this.buttons = e.buttons;
    this.pointerType = e.pointerType;
  }

  private onPointerDown = (e: PointerEvent) => {
    this.locate(e);
    if (e.button === 2) {
      this.right = true;
      this.justRight = true;
    } else if (e.button === 0) {
      this.down = true;
      this.justDown = true;
    }
    this.canvas.setPointerCapture?.(e.pointerId);
  };

  private onPointerMove = (e: PointerEvent) => {
    this.locate(e);
    this.down = (e.buttons & 1) !== 0;
    this.right = (e.buttons & 2) !== 0;
  };

  private onPointerUp = (e: PointerEvent) => {
    this.locate(e);
    if (e.button === 0) {
      this.down = false;
      this.justUp = true;
    }
    if (e.button === 2) this.right = false;
    this.buttons = e.buttons;
  };

  private onWheel = (e: WheelEvent) => {
    e.preventDefault();
    this.wheel += Math.sign(e.deltaY);
  };

  private onContext = (e: Event) => {
    e.preventDefault();
  };

  private onLeave = () => {
    this.dx = 0;
    this.dy = 0;
  };
}
