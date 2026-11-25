// Universal ECMAScript Stage 4 Promise.withResolvers Polyfill
// Supported natively in Chrome 119+, Firefox 121+, Safari 17.4+
// Critical for iOS Safari (iOS 12-17.3, iPhone 11, etc.) where PDF.js 5.x otherwise crashes
if (typeof Promise !== 'undefined' && typeof (Promise as any).withResolvers === 'undefined') {
  (Promise as any).withResolvers = function <T>() {
    let resolve!: (value: T | PromiseLike<T>) => void;
    let reject!: (reason?: any) => void;
    const promise = new Promise<T>((res, rej) => {
      resolve = res;
      reject = rej;
    });
    return { promise, resolve, reject };
  };
}

// ── Map upsert polyfill (pdf.js 5.x için) ──────────────────────────────
// pdf.js 5.x, Map.prototype.getOrInsertComputed / getOrInsert /
// getOrInsertAll çağırır (pdf.mjs:15801 `#methodPromises.getOrInsertComputed`).
// Bu özellik Safari'de YOK → "this.#methodPromises.getOrInsertComputed is not
// a function" → tüm PDF açma/render RED → hiçbir resim çıkmaz.
// Chrome/Android/PC'de özellik zaten var → bu kod tek satır bile çalışmaz
// (özellik tespiti) → davranış %100 değişmez.
const M = typeof Map !== 'undefined' ? Map.prototype : null;
if (M) {
  const anyM = M as any;
  if (typeof anyM.getOrInsertComputed !== 'function') {
    anyM.getOrInsertComputed = function <K, V>(key: K, make: (k: K) => V): V {
      if (this.has(key)) return this.get(key);
      const val = make(key);
      this.set(key, val);
      return val;
    };
  }
  if (typeof anyM.getOrInsert !== 'function') {
    anyM.getOrInsert = function <K, V>(key: K, value: V): V {
      if (this.has(key)) return this.get(key);
      this.set(key, value);
      return value;
    };
  }
  if (typeof anyM.getOrInsertAll !== 'function') {
    anyM.getOrInsertAll = function <K, V>(key: K, values: Iterable<V>): V {
      if (this.has(key)) return this.get(key);
      const arr = Array.from(values);
      this.set(key, arr);
      return arr as any;
    };
  }
}

export {};
