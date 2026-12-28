#!/bin/bash
# 音声モデル(Qwen3-TTS 1.7B の VoiceDesign と Base, 計約9GB)を engine/voice_model に置く。メモリは12GB以上
set -e; cd "$(dirname "$0")"
python3 -c "
from huggingface_hub import snapshot_download as d
for m in ('VoiceDesign','Base'): d(f'Qwen/Qwen3-TTS-12Hz-1.7B-{m}', local_dir=f'voice_model/{m}')"
