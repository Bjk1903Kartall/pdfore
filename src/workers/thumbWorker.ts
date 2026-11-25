self.onmessage = async (e: MessageEvent) => {
  (self as any).postMessage({ id: e.data.id, blob: null, pageIndex: e.data.pageIndex, error: 'Worker disabled - use main thread' });
};
