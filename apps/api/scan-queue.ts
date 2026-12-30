// One memory-intensive graph worker per server. Pending requests retain only
// their continuation and deadline, never unverified source or a visibility grant.
export class ScanQueue {
  private active = false;
  private pending = new Set<() => void>();
  async acquire(signal: AbortSignal) {
    signal.throwIfAborted();
    if (this.active) {
      if (this.pending.size >= 4) throw Error("quota");
      await new Promise<void>((resolve, reject) => {
        const ready = () => {
          signal.removeEventListener("abort", abort);
          resolve();
        };
        const abort = () => {
          this.pending.delete(ready);
          reject(signal.reason);
        };
        this.pending.add(ready);
        signal.addEventListener("abort", abort, { once: true });
      });
    } else this.active = true;
    let released = false;
    return () => {
      if (released) return;
      released = true;
      const next = this.pending.values().next().value;
      if (next) {
        this.pending.delete(next);
        next();
      } else this.active = false;
    };
  }
}
