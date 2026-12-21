const runtime = new URL("./nabra-v1/", import.meta.url);
let loading;
let queue = Promise.resolve();

function loadEngine() {
  loading ??= import(new URL("nabra.mjs", runtime).href)
    .then(({ NabraTTS }) => NabraTTS.load({
      dtype: "fp16",
      device: "wasm",
      numThreads: 1,
      modelUrl: new URL("model_fp16.onnx", runtime).href,
      voiceUrl: new URL("af_msa.bin", runtime).href,
      wasmPaths: new URL("ort/", runtime).href,
      normalize: false,
      cache: true,
    }))
    .catch(error => {
      loading = undefined;
      throw error;
    });
  return loading;
}

export function generateWav(text, speed, signal) {
  const task = queue.then(async () => {
    signal.throwIfAborted();
    const engine = await loadEngine();
    signal.throwIfAborted();
    const result = await engine.generate(text, { speed });
    signal.throwIfAborted();
    if (!result.audio?.length) throw new Error("Nabra produced empty speech");
    return engine.toWav(result.audio);
  });
  // An inference that is already running must finish before another one begins.
  queue = task.catch(() => {});
  return task;
}
