// The page's side of the worker: send a request, get a promise back.

export class AiClient {
  constructor() {
    this.pending = new Map();
    this.nextId = 1;
    this.open();
  }

  open() {
    this.worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
    this.worker.onmessage = ({ data: { id, result, error } }) => {
      const request = this.pending.get(id);
      this.pending.delete(id);
      if (error) request?.reject(new Error(error));
      else request?.resolve(result);
    };
    this.worker.onerror = (event) => {
      const requests = [...this.pending.values()];
      this.pending.clear();
      for (const r of requests) r.reject(new Error(event.message || 'The engine stopped.'));
    };
  }

  // game is the output of Game.save(); upTo limits how many moves are replayed.
  ask(type, game, options, upTo) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.worker.postMessage({ id, type, game, upTo, options });
    });
  }

  // Stop thinking now. Cancelled requests resolve to null.
  cancel() {
    if (!this.pending.size) return;
    this.worker.terminate();
    const requests = [...this.pending.values()];
    this.pending.clear();
    for (const r of requests) r.resolve(null);
    this.open();
  }
}
