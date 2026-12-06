"""產生原創拔河／坦克遊戲音效，不採用原版 SWF 或商業遊戲音檔。"""
import math
import random
import struct
import wave
from pathlib import Path

RATE = 24000
OUT = Path(__file__).resolve().parent.parent / 'public/audio/duel'
OUT.mkdir(parents=True, exist_ok=True)

def make(name, duration, synth):
    rng = random.Random(name)
    samples = []
    for i in range(int(RATE * duration)):
        t = i / RATE
        fade = min(1, t / .008, (duration - t) / .03)
        value = max(-.95, min(.95, synth(t, rng))) * max(0, fade)
        samples.append(struct.pack('<h', round(value * 24000)))
    with wave.open(str(OUT / (name + '.wav')), 'wb') as file:
        file.setparams((1, 2, RATE, 0, 'NONE', 'not compressed'))
        file.writeframes(b''.join(samples))

def sine(freq, t): return math.sin(2 * math.pi * freq * t)
make('tug-start', .65, lambda t, r: .65 * sine(1800 + 160 * math.sin(28 * t), t) * (1 if t < .22 or t > .32 else .04))
make('tug-pull', .65, lambda t, r: (.32 * sine(150 + 35 * math.sin(31*t), t) + .17 * r.uniform(-1, 1)) * (.3+.7*abs(math.sin(18*t))) * math.exp(-1.4*t))
make('tank-start', .65, lambda t, r: (.3*sine(75+100*t,t) + .12*r.uniform(-1,1)) * math.exp(-2*t) + (.35*sine(990,t) if .4<t<.55 else 0))
make('tank-fire', .5, lambda t, r: (.7*r.uniform(-1,1)+.45*sine(110*math.exp(-5*t),t))*math.exp(-11*t))
make('tank-hit', .7, lambda t, r: (.6*r.uniform(-1,1)+.4*sine(62,t))*math.exp(-7*t))
for game in ['tug', 'tank']:
    make(game+'-win', 1.0, lambda t, r: .5*sine([523,659,784,1047][min(3,int(t*5))],t)*math.exp(-3*(t% .2)))
print('已產生 7 個原創對決音效')
