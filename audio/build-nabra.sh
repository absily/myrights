#!/usr/bin/env bash
# Rebuild the versioned browser assets. Requires Node 24, git, npm, curl and tar.
set -euo pipefail

project=$(cd "$(dirname "$0")/.." && pwd)
out="$project/audio/nabra-v1"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
nabra=16b5281ce61993df3526740990cf845a3f3036f4
espeak=4870adfa25b1a32b4361592f1be8a40337c58d6c
model=bbac0f1e6b001bfae89871be366a4b000180deb2

fetch_source() {
  git init -q "$2"
  git -C "$2" fetch --depth=1 "$1" "$3"
  git -C "$2" checkout -q --detach FETCH_HEAD
  test "$(git -C "$2" rev-parse HEAD)" = "$3"
}

mkdir -p "$out/ort" "$out/licenses" "$tmp/corresponding-source"
fetch_source https://github.com/Oddadmix/nabra-tts.git "$tmp/nabra" "$nabra"
fetch_source https://github.com/espeak-ng/espeak-ng.git "$tmp/espeak" "$espeak"
git -C "$tmp/nabra" archive --format=tar --prefix=nabra-tts/ HEAD |
  tar -xf - -C "$tmp/corresponding-source"
git -C "$tmp/espeak" archive --format=tar --prefix=espeak-ng/ HEAD |
  tar -xf - -C "$tmp/corresponding-source"
cp "$project/audio/build-nabra.sh" "$tmp/corresponding-source/"
printf 'Nabra %s\neSpeak NG %s\nONNX Runtime Web 1.30.0\nModel %s\n' "$nabra" "$espeak" "$model" > "$tmp/corresponding-source/versions.txt"
tar -czf "$out/corresponding-source.tar.gz" -C "$tmp/corresponding-source" .

cp "$tmp/nabra/LICENSE" "$out/licenses/Nabra-Apache-2.0.txt"
cp "$tmp/nabra/THIRD_PARTY_NOTICES.md" "$out/licenses/THIRD_PARTY_NOTICES.md"
cp "$tmp/espeak/COPYING" "$out/licenses/eSpeak-GPL.txt"
curl --fail --silent --show-error --location --retry 3 \
  "https://huggingface.co/oddadmix/Nabra-7M-Distill-ONNX/resolve/$model/onnx/model_fp16.onnx" \
  -o "$out/model_fp16.onnx"
curl --fail --silent --show-error --location --retry 3 \
  "https://huggingface.co/oddadmix/Nabra-7M-Distill-ONNX/resolve/$model/voices/af_msa.bin" \
  -o "$out/af_msa.bin"
(
  cd "$out"
  printf '%s\n' \
    'cafb38ee0d39629c1e228fd7f120bb8dbec896342880f3ac8318cfc10e3f19ff  model_fp16.onnx' \
    '129d447a7c9bdce1d5b6cb5ecb789bbfd9f427b7775131a97dfa5638583b3b92  af_msa.bin' | sha256sum -c -
)
cd "$tmp/nabra"
npm ci --ignore-scripts --no-audit --no-fund
npm run build
./node_modules/.bin/esbuild dist/index.js --bundle --format=esm --platform=browser \
  --target=es2022 --minify --external:node:* --external:fs --external:path \
  --external:module --external:url --external:worker_threads --external:crypto \
  --outfile="$out/nabra.mjs"
cp node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded{,.jsep}.{wasm,mjs} "$out/ort/"
ort_source=https://raw.githubusercontent.com/microsoft/onnxruntime/f2c39fe2f838cf35ce7da92824f5a5e3ee6e88a7
curl --fail --silent --show-error --location --retry 3 "$ort_source/LICENSE" -o "$out/licenses/ONNX-Runtime-MIT.txt"
curl --fail --silent --show-error --location --retry 3 "$ort_source/ThirdPartyNotices.txt" -o "$out/licenses/ONNX-ThirdPartyNotices.txt"
wc -c "$out/nabra.mjs" "$out/model_fp16.onnx" "$out/af_msa.bin" "$out/ort/"*
