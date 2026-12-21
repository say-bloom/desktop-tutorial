// history.js — Undo / Redo for one skin. Stores full 64x64 snapshots (16 KB each).

const MAX_STEPS = 80;

export class History {
  constructor(skin) {
    this.skin = skin;
    this.undoStack = [];
    this.redoStack = [];
    this.listeners = [];
  }
  onChange(fn) { this.listeners.push(fn); }
  emit() { for (const fn of this.listeners) fn(); }

  /** Call BEFORE changing pixels. */
  record() {
    this.undoStack.push(this.skin.snapshot());
    if (this.undoStack.length > MAX_STEPS) this.undoStack.shift();
    this.redoStack.length = 0;
    this.emit();
  }
  /** Throw away the last record() (used when a tap changed nothing). */
  dropLast() { this.undoStack.pop(); this.emit(); }

  get canUndo() { return this.undoStack.length > 0; }
  get canRedo() { return this.redoStack.length > 0; }

  undo() {
    if (!this.canUndo) return false;
    this.redoStack.push(this.skin.snapshot());
    this.skin.restore(this.undoStack.pop());
    this.emit();
    return true;
  }
  redo() {
    if (!this.canRedo) return false;
    this.undoStack.push(this.skin.snapshot());
    this.skin.restore(this.redoStack.pop());
    this.emit();
    return true;
  }
  reset() { this.undoStack.length = 0; this.redoStack.length = 0; this.emit(); }
}
