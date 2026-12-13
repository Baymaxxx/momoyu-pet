/**
 * Lazy classic Blob Web Worker manager with Transferable buffers, progress events,
 * clean teardown (zero RAM left behind when plugin closes), and automatic in-process
 * fallback when running in environments without Worker (e.g. Node unit tests).
 */
export class LazyWorkerClient {
  /**
   * @param {() => string} getWorkerScript - Returns self-contained classic JS worker source
   * @param {((op: string, payload: any, onProgress: (p: any) => void) => Promise<any>) | null} fallbackExec
   */
  constructor(getWorkerScript, fallbackExec = null) {
    this._getWorkerScript = getWorkerScript;
    this._fallbackExec = fallbackExec;
    this._worker = null;
    this._workerUrl = null;
    this._seq = 0;
    this._pending = new Map();
    this._disposedCount = 0;
  }

  get isAlive() {
    return this._worker !== null;
  }

  get disposedCount() {
    return this._disposedCount;
  }

  _ensureWorker() {
    if (this._worker) return this._worker;
    if (typeof Worker === 'undefined' || typeof Blob === 'undefined' || typeof URL === 'undefined') {
      return null;
    }
    const source = this._getWorkerScript();
    if (!source) return null;
    const blob = new Blob([source], { type: 'text/javascript' });
    this._workerUrl = URL.createObjectURL(blob);
    const worker = new Worker(this._workerUrl);
    worker.onmessage = (ev) => {
      const msg = ev.data || {};
      const entry = this._pending.get(msg.id);
      if (!entry) return;
      if (msg.type === 'progress') {
        entry.onProgress?.(msg.progress);
        return;
      }
      this._pending.delete(msg.id);
      if (msg.type === 'error') {
        entry.reject(new Error(msg.message || '后台处理失败'));
      } else {
        entry.resolve(msg.result);
      }
    };
    worker.onerror = (ev) => {
      const errMsg = ev?.message || '后台工作线程发生异常';
      for (const [, entry] of this._pending) {
        entry.reject(new Error(errMsg));
      }
      this._pending.clear();
      this.dispose();
    };
    this._worker = worker;
    return worker;
  }

  /**
   * Run an operation in the dedicated Web Worker without blocking main-thread pet animation.
   * @param {string} op
   * @param {any} payload
   * @param {{ transfer?: Transferable[], onProgress?: (p: any) => void }} [options]
   */
  run(op, payload, options = {}) {
    const worker = this._ensureWorker();
    if (!worker) {
      if (!this._fallbackExec) {
        return Promise.reject(new Error('当前运行环境不支持后台处理引擎'));
      }
      return this._fallbackExec(op, payload, options.onProgress || (() => {}));
    }
    const id = ++this._seq;
    return new Promise((resolve, reject) => {
      this._pending.set(id, { resolve, reject, onProgress: options.onProgress });
      try {
        worker.postMessage({ id, op, payload }, options.transfer || []);
      } catch (err) {
        this._pending.delete(id);
        reject(err);
      }
    });
  }

  /**
   * Terminate the worker immediately and release blob URL + worker memory.
   */
  dispose() {
    for (const [, entry] of this._pending) {
      entry.reject(new Error('处理已取消'));
    }
    this._pending.clear();
    if (this._worker) {
      try {
        this._worker.terminate();
      } catch {
        // ignore
      }
      this._worker = null;
      this._disposedCount += 1;
    }
    if (this._workerUrl) {
      try {
        URL.revokeObjectURL(this._workerUrl);
      } catch {
        // ignore
      }
      this._workerUrl = null;
    }
  }
}
