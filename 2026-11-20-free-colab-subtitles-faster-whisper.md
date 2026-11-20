---
layout: post
title: "Free subtitles on a Colab T4: what actually fixed my Whisper output"
date: 2026-11-20
tags: [whisper, faster-whisper, colab, asr, subtitles]
---

I wanted one thing: paste an audio link, wait about a minute, get a clean `.srt` file. For free, on a Colab T4.

faster-whisper `large-v3-turbo` was already fast enough. The part that took real work was **accuracy**: missing words, garbage text, and hallucinations. This post covers what broke, what fixed it, and what didn't help.

## TL;DR

- A ~26 minute file transcribes in **about 45 seconds** on a free T4 (RTF ≈ 0.03), plus ~10 seconds of audio prep.
- The default settings dropped quiet speech and sometimes produced text in random languages. Five small changes fixed it.
- Batched inference, Qwen3-ASR and Cohere Transcribe all looked good on paper and **lost to the plain setup** on my audio.
- Leaderboard rankings did not predict what worked on my files. Diffing the subtitle outputs did.

## The setup

- **Model:** faster-whisper `large-v3-turbo`, `float16`
- **Hardware:** Colab free tier, T4
- **Downloads:** `aria2c` with 16 connections. I keep the converted model in a GitHub release ([my model repo](https://github.com/arthiccc/whisper-models)), so each session pulls it fast instead of depending on slower downloads.
- **Output:** `.srt`, segment-level timestamps (I want longer subtitles so I can read them on a player with no fancy features)

<!-- TODO: add a link to the full notebook here -->

## The problem

My test files were long voice recordings: quiet passages, sound effects, and non-speech sounds mixed in with the dialogue. On one 24 minute file, the first version of my notebook produced this:

- the opening 30 seconds was **one repeated character** from the wrong writing system
- the rest mixed English with random Korean, Cyrillic and Chinese text
- a loop of "this this this this…"
- 51 segments in total, and roughly a third of the speech was gone

That pattern (text in languages that aren't in the audio) usually means language detection went wrong in the first 30 seconds, and the garbage then carried forward into every following segment.

## What fixed it

### 1. Set the language

```python
language="en"
```

Auto-detect looks at the first 30 seconds. If that part is quiet or noisy, it can guess wrong, and everything after is decoded in the wrong language.

### 2. Stop carrying text between segments

```python
condition_on_previous_text=False
```

With this on, one bad segment poisons the next ones. Turning it off stopped the cascade.

### 3. Loosen the VAD

```python
vad_filter=True,
vad_parameters=dict(threshold=0.25, speech_pad_ms=500, min_speech_duration_ms=100),
```

The default voice-activity detector treats quiet speech as silence and cuts it out. A lower threshold and more padding around each speech chunk kept those words. I kept VAD on rather than turning it off, because without it Whisper invents text over silence.

### 4. Don't let Whisper skip "no speech" segments

```python
beam_size=5,
no_speech_threshold=None,
```

Whisper discards segments it thinks contain no speech, and that guess is wrong for quiet speech. Beam size 5 costs a little speed and gains a little accuracy.

### 5. Level the audio first

```python
ffmpeg -i in.m4a -vn -ac 1 -ar 16000 \
  -af "highpass=f=70,dynaudnorm=f=150:g=15:p=0.9:m=20" out.wav
```

This was the surprise. I had assumed leveling would also boost noise and effects and make things worse. Comparing subtitle files showed the opposite: with leveling on, whole sentences that had been dropped came back, and the output matched my previous best run at the word level 97.5% of the time, without its junk. It costs about 10 seconds on a 26 minute file.

### 6. A safety net for hallucinations

Since I turned off Whisper's own silence skipping (step 4), I filter the results myself:

```python
# simplified pseudo-code of the real loop
for seg in segments:
    if seg.start >= info.duration:
        skip                      # starts after the audio ends
    elif seg.start > info.duration - 30 and text in {"you", "thank you", "bye"}:
        skip                      # classic end-of-file hallucination
    elif seg.compression_ratio > 2.4:
        skip                      # repetition loop
    elif seg.no_speech_prob > 0.6 and seg.avg_logprob < -1.0:
        skip                      # no speech and low confidence
```

The script prints every segment it drops, so I can check that it never removes real speech. The thresholds are Whisper's own defaults. I haven't tuned them.

## What didn't help

**Batched inference** (`BatchedInferencePipeline`). Same speed or slower on a T4 (54 s vs 47 s transcribe time), and the output was worse: six segments that were just one sound repeated over 100 times, and fewer real words overall. I switched it off.

**Qwen3-ASR 1.7B + ForcedAligner.** It ranks higher than Whisper large-v3 on the Open ASR Leaderboard. On my files it was slower and not more accurate than the tuned Whisper turbo.

**Cohere Transcribe.** It has no timestamps, so I had to cut the audio into VAD chunks myself and use the chunk boundaries as subtitle times. The result was worse.

The lesson: leaderboards are mostly clean speech. My audio isn't, and the ranking didn't carry over.

## How I compared runs

I had no hand-corrected reference transcript, so I couldn't measure WER. Instead I diffed the SRT files word by word:

```python
import re, difflib
def words(path):
    t = open(path, encoding="utf-8").read()
    t = re.sub(r"^\d+\n.*-->.*\n", "", t, flags=re.M)
    return re.findall(r"[\w']+", t.lower())

a, b = words("run_a.srt"), words("run_b.srt")
for tag, i1, i2, j1, j2 in difflib.SequenceMatcher(None, a, b, autojunk=False).get_opcodes():
    if tag != "equal":
        print(tag, "| A:", " ".join(a[i1:i2]), "| B:", " ".join(b[j1:j2]))
```

This shows exactly where two configurations disagree, and the big gaps jump out: a whole sentence in one file and a single word in the other. I also counted segments, long segments, repeated-word loops and any text that starts after the audio ends. Those counts are rough (they don't tell you which transcript is *right*), but they caught every serious failure.

One more thing I learned: **identical settings still differ run to run**, by about 2% of words in my tests (Whisper samples randomly when it falls back on hard segments). One run is not a result.

## Numbers

| File | Audio | Transcribe | Prep | RTF |
|---|---|---|---|---|
| File A | 26:22 | 43.8–46.9 s | ~10 s | 0.028–0.030 |
| File B | 24:05 | 30.6 s | 8.2 s | 0.021 |

On the problem file, the original setup gave 51 segments and about 1,265 real words (rough count, not counting sounds like "oh" and "uh"); the final setup gave 175 segments and about 1,924. For my thesis I also compared Faster-Whisper against Wav2Vec 2.0 on a 174 second clip, and it was close on speed (RTF 0.040 vs 0.037).

## Colab limits

Free Colab does not publish a reset time for the GPU quota. Plan for hours to about a day, disconnect the runtime when you're done, and test on a short clip first. Kaggle is the backup: its GPU quota is weekly and shown in your account.

## Takeaways

1. **Set the language.** It's free and prevents the worst failures.
2. **Turn off `condition_on_previous_text`** for noisy or quiet audio.
3. **Loosen the VAD instead of removing it.**
4. **Test audio leveling.** It's cheap and might surprise you either way.
5. **Filter hallucinations yourself and print what you drop.**
6. **Trust your own audio over a leaderboard.** Diff outputs and look.

If you have a file where this still breaks, I'd like to see it.
