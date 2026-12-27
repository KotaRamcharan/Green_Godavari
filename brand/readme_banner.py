"""Builds docs/images/banner.svg: the Green Godavari logo, traced to vectors and animated with CSS."""
import cv2
import numpy as np
from PIL import Image
from scipy import ndimage as nd

A = np.array(Image.open('frontend/public/green_godavari_transparent.png').convert('RGBA'))[:, :, 3]
lab, _ = nd.label(A > 100)

def path(i):
    mask = (lab == i).astype(np.uint8) * 255
    contours, _ = cv2.findContours(mask, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_TC89_KCOS)
    out = []
    for c in contours:
        p = cv2.approxPolyDP(c, 1.4, True)[:, 0]
        out.append('M' + 'L'.join(f'{x} {y}' for x, y in p) + 'Z')
    return ''.join(out)

plan = {3: ('arch', .1), 2: ('arch', .45), 10: ('arch', .55), 13: ('arch', .55),
        11: ('grow', .8), 12: ('grow', .9), 8: ('grow', 1.0), 9: ('grow', 1.1), 16: ('pop', 2.3)}
plan.update({i: ('drop', 1.0 + n * .08) for n, i in enumerate([1, 4, 5, 6, 7])})
plan.update({i: ('rise', 1.3 + n * .08) for n, i in enumerate([15, 17, 14, 18, 21, 19, 20, 22])})
logo = ''.join(f'<path class="{k}" style="animation-delay:{d:.2f}s" d="{path(i)}"/>' for i, (k, d) in plan.items())

def wave(y, amp, length, color, opacity, secs):
    d = f'M{-length} {y}' + ''.join(f'q{length/4} {-amp} {length/2} 0t{length/2} 0' for _ in range(int(1280 / length) + 3)) + 'V440H-400Z'
    return f'<path d="{d}" fill="{color}" opacity="{opacity}" style="animation:flow {secs}s linear infinite;--w:{length}px"/>'

css = '''path.arch,path.grow,path.drop,path.rise,path.pop,.tag{animation:.9s cubic-bezier(.2,.8,.2,1) both}
.arch,.grow,.pop{transform-box:fill-box}
.arch{animation-name:arch!important;transform-origin:left bottom}.grow{animation-name:grow!important;transform-origin:center bottom}
.drop{animation-name:drop!important}.rise{animation-name:rise!important}.pop{animation-name:pop!important}
.tag{animation-name:rise;animation-delay:2.5s}
@keyframes arch{from{opacity:0;transform:scale(.6,.2)}}@keyframes grow{from{transform:scaleY(0)}}
@keyframes drop{from{opacity:0;transform:translateY(-160px)}}@keyframes rise{from{opacity:0;transform:translateY(120px)}}
@keyframes pop{from{opacity:0;transform:scale(0)}}@keyframes flow{to{transform:translateX(var(--w))}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}'''

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 440" role="img" aria-label="Green Godavari">
<style>{css}</style>
<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2F6B1E"/><stop offset="1" stop-color="#0B2E1B"/></linearGradient>
<clipPath id="r"><rect width="1280" height="440" rx="28"/></clipPath></defs>
<g clip-path="url(#r)"><rect width="1280" height="440" fill="url(#bg)"/>
<circle cx="1110" cy="80" r="190" fill="#F2B21B" opacity=".09"/>
<g transform="translate(330 38) scale(.18)" fill="#fff" fill-rule="evenodd">{logo}</g>
<text class="tag" x="640" y="290" text-anchor="middle" fill="#E6F2DA" font-family="Segoe UI,Helvetica,Arial,sans-serif" font-size="27" letter-spacing=".5">Deliveries, accounts and staff, in one place</text>
{wave(372, 26, 320, '#5EC4B6', .28, 7)}{wave(394, 22, 400, '#8FD0A8', .22, 11)}{wave(414, 16, 260, '#E6F2DA', .16, 6)}
</g></svg>'''
open('docs/images/banner.svg', 'w').write(svg)
