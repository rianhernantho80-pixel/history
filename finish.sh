#!/usr/bin/env bash
# Encode frames + mix_raw.wav -> mp4, then QA.   bash finish.sh "Title Of Short"
# Loudness: ONE linear gain to ~-14 LUFS + peak limiter (never loudnorm, whose dynamic mode
# would change the voice/music/SFX ratio that mix.py locked).
set -e; T="${1:-short}"; F="out/${T// /-}.mp4"; mkdir -p out
I=$(ffmpeg -nostats -i mix_raw.wav -af ebur128 -f null - 2>&1 | grep -E "^\s+I:" | tail -1 | awk '{print $2}')
G=$(python3 -c "print(round(-14-float('${I:--20}'),2))")
echo "measured ${I} LUFS -> linear gain ${G} dB"
ffmpeg -v error -y -i mix_raw.wav -af "volume=${G}dB,alimiter=limit=0.89:attack=2:release=50:level=disabled" -ar 48000 -ac 2 mix.wav
VF=""; [ "${CAPTIONS:-0}" = "1" ] && [ -f work/captions.ass ] && VF="-vf ass=work/captions.ass"
ffmpeg -v error -y -framerate 30 -i frames/f%04d.jpg -i mix.wav $VF -map 0:v:0 -map 1:a:0 -c:v libx264 -preset slow -crf 15 -profile:v high -pix_fmt yuv420p -c:a aac -b:a 192k -shortest -movflags +faststart "$F"
ffprobe -v error -show_entries format=duration -show_entries stream=width,height,r_frame_rate -of compact "$F"
echo "--- QA (empty = no black/frozen spans)"; ffmpeg -i "$F" -vf "freezedetect=n=0.0005:d=0.4,blackdetect=d=0.05" -an -f null - 2>&1 | grep -E "freeze_start|black_start" || true
ffmpeg -i "$F" -af ebur128 -f null - 2>&1 | grep -E "^\s+I:" | tail -1
ffmpeg -v error -y -i "$F" -vf "fps=2,scale=180:-1,tile=10x4" -frames:v 1 out/qa_sheet.jpg; echo "$F"
