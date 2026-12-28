#!/bin/bash
# 音声モデル(Kokoro-82M, 約310MB)を engine/voice_model に置く
set -e; cd "$(dirname "$0")"; mkdir -p voice_model; B=https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/main
curl -fL -o voice_model/k.onnx $B/onnx/model.onnx
curl -fL -o voice_model/tok.json $B/tokenizer.json
for v in jf_alpha jm_kumo; do curl -fL -o voice_model/$v.bin $B/voices/$v.bin; done
