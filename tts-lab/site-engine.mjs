let enginePromise;
let pending = Promise.resolve();

function loadEngine() {
  enginePromise ??= import("./runtime/nabra.mjs")
    .then(({ NabraTTS }) => NabraTTS.load({
      dtype: "fp16",
      device: "wasm",
      numThreads: 1,
      wasmPaths: new URL("./runtime/ort/", import.meta.url).href,
      normalize: false,
      cache: true,
    }))
    .catch(error => {
      enginePromise = undefined;
      throw error;
    });
  return enginePromise;
}

export function generateWav(text, speed, signal) {
  const result = pending.then(async () => {
    signal.throwIfAborted();
    const engine = await loadEngine();
    signal.throwIfAborted();
    const { audio } = await engine.generate(text, { speed });
    signal.throwIfAborted();
    if (!audio?.length) throw new Error("Nabra produced empty speech");
    return engine.toWav(audio);
  });
  // The worker finishes an in-flight inference before processing a new request.
  pending = result.catch(() => {});
  return result;
}
