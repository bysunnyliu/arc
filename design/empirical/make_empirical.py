"""Build design/empirical/05_EmpiricalSummary.html from the archive rows."""
import json, sys, html

ROOT = sys.argv[1]  # .../design/empirical
rows = json.load(open(ROOT + '/archive_rows_2026-12-10.json', encoding='utf-8'))['rows']
dec6 = [r for r in rows if r['device'] == 'room12']

GREEN, PLUM, AMBER, GRAY = '#1f8a70', '#6b4aa0', '#c98a1b', '#9aa1aa'
INK, INK2, LINE = '#1d1f23', '#4a4f57', '#d5d8de'
CUSH = {'Empty': ('#eef0f2', INK2), 'Holding': ('#e6dff2', PLUM), 'Letting out': ('#fbefdc', '#8a5200'), 'Filling': ('#e3f2f0', GREEN)}

def mins(r):  # minutes after midnight ET
    hh, mm = r['time_et'][11:16].split(':')
    return int(hh) * 60 + int(mm)

# ---------- Figure 1: Dec 6 session timeline ----------
W, L, R = 900, 52, 14
T0, T1 = 15 * 60 + 45, 22 * 60
x = lambda m: L + (m - T0) / (T1 - T0) * (W - L - R)
YLO, YHI = -60, 120               # knee scale; outside = off-scale marker
KT, KB = 46, 236                  # knee plot top / bottom
y = lambda v: KT + (1 - (v - YLO) / (YHI - YLO)) * (KB - KT)
clip = lambda v: max(YLO, min(YHI, v))
s = []
# gaps (no rows)
ms = sorted(mins(r) for r in dec6)
gaps = []
for a, b in zip(ms, ms[1:]):
    if b - a > 15: gaps.append((a + 5, b))
for a, b in gaps:
    s.append(f'<rect x="{x(a):.1f}" y="{KT}" width="{x(b)-x(a):.1f}" height="{KB-KT}" fill="#f3f4f6"/>')
    s.append(f'<text x="{(x(a)+x(b))/2:.1f}" y="{KB-8}" font-size="9" text-anchor="middle" fill="{INK2}">no data</text>')
# plausible band shading
s.append(f'<rect x="{L}" y="{y(150 if 150<YHI else YHI):.1f}" width="{W-L-R}" height="{y(-10)-y(YHI):.1f}" fill="none"/>')
for v in (-60, -30, 0, 30, 60, 90, 120):
    s.append(f'<line x1="{L}" x2="{W-R}" y1="{y(v):.1f}" y2="{y(v):.1f}" stroke="{LINE}" stroke-width="{1.4 if v==0 else 0.8}"/>')
    s.append(f'<text x="{L-6}" y="{y(v)+3.5:.1f}" font-size="9" text-anchor="end" fill="{INK2}">{v}°</text>')
for h in range(16, 23):
    s.append(f'<text x="{x(h*60):.1f}" y="{KB+14}" font-size="9" text-anchor="middle" fill="{INK2}">{h}:00</text>')
    s.append(f'<line x1="{x(h*60):.1f}" x2="{x(h*60):.1f}" y1="{KB}" y2="{KB+4}" stroke="{INK2}"/>')
# min-max band + avg, runs split at gaps > 5 min
runs, cur = [], []
for r in sorted(dec6, key=mins):
    if cur and mins(r) - mins(cur[-1]) > 5: runs.append(cur); cur = []
    cur.append(r)
runs.append(cur)
cx = lambda r: x(mins(r) + 2.5)
for run in runs:
    for r in run:
        lo, hi = clip(r['knee_min']), clip(r['knee_max'])
        s.append(f'<rect x="{cx(r)-6:.1f}" y="{y(hi):.1f}" width="12" height="{max(1.5, y(lo)-y(hi)):.1f}" fill="{GREEN}" opacity=".18" rx="2"/>')
        for v, top in ((r['knee_max'], True), (r['knee_min'], False)):
            if v > YHI or v < YLO:
                yy = KT - 2 if v > YHI else KB + 2
                tri = f'{cx(r)-4:.1f},{yy+ (6 if v>YHI else -6):.1f} {cx(r)+4:.1f},{yy+(6 if v>YHI else -6):.1f} {cx(r):.1f},{yy:.1f}'
                s.append(f'<polygon points="{tri}" fill="{AMBER}"/>')
    if len(run) > 1:
        d = 'M' + 'L'.join(f'{cx(r):.1f},{y(clip(r["knee_avg"])):.1f}' for r in run)
        s.append(f'<path d="{d}" fill="none" stroke="{GREEN}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>')
    for r in run:
        s.append(f'<circle cx="{cx(r):.1f}" cy="{y(clip(r["knee_avg"])):.1f}" r="3" fill="{GREEN}" stroke="#fff" stroke-width="1.2"/>')
# cushion strip
CT = KB + 24
s.append(f'<text x="{L-6}" y="{CT+11}" font-size="9" text-anchor="end" fill="{INK2}">cushion</text>')
for r in dec6:
    fill, ink = CUSH.get(r['cushion'], ('#fff', INK2))
    s.append(f'<rect x="{x(mins(r))+1:.1f}" y="{CT}" width="{x(mins(r)+5)-x(mins(r))-2:.1f}" height="16" fill="{fill}" stroke="{ink}" stroke-width=".8" rx="2"/>')
    ab = {'Empty': 'E', 'Holding': 'H', 'Letting out': 'L'}.get(r['cushion'], '')
    s.append(f'<text x="{cx(r):.1f}" y="{CT+11.5}" font-size="8.5" text-anchor="middle" fill="{ink}" font-weight="600">{ab}</text>')
# moves row
MT = CT + 22
s.append(f'<text x="{L-6}" y="{MT+11}" font-size="9" text-anchor="end" fill="{INK2}">moves</text>')
for r in dec6:
    if r['moves']:
        s.append(f'<text x="{cx(r):.1f}" y="{MT+11}" font-size="9" text-anchor="middle" fill="{INK}" font-weight="600">{r["moves"]}</text>')
# annotations (callouts above plot)
def note(m, v, text, dx=0, ty=None, anchor='middle'):
    px, py = x(m), y(clip(v))
    ty = ty if ty is not None else 18
    s.append(f'<line x1="{px:.1f}" y1="{py-5:.1f}" x2="{px+dx:.1f}" y2="{ty+4}" stroke="{INK2}" stroke-width=".8"/>')
    for i, line in enumerate(text.split('|')):
        s.append(f'<text x="{px+dx:.1f}" y="{ty - 10*(len(text.split("|"))-1-i):.1f}" font-size="9" text-anchor="{anchor}" fill="{INK}">{html.escape(line)}</text>')
note(16*60+47.5, -16.2, 'A  still, cushion inflated:|reads −16° (wrong zero)', dx=0, ty=30)
note(17*60+2.5, 120, 'B  sensors off the leg:|−135° to +216°', dx=60, ty=30, anchor='start')
note(19*60+7.5, -0.8, 'C  sensors back on:|close to 0°', dx=10, ty=30)
note(21*60+42.5, 120, 'D  sensors off the leg:|±200°, 9 fake moves', dx=-6, ty=30, anchor='end')
H1 = MT + 22
fig1 = f'<svg viewBox="0 0 {W} {H1}" role="img" aria-label="Dec 6 session: knee angle, cushion state and moves per 5-minute row">' + ''.join(s) + '</svg>'

# ---------- Figure 2: resting jitter vs move threshold ----------
W2, L2, R2 = 900, 210, 30
XMAX = 10
x2 = lambda v: L2 + v / XMAX * (W2 - L2 - R2)
bars = [
    ('First sleeve, Nov 15–16', 'leg still', 5.5, 6.0, GRAY),
    ('New sensors, Dec 6 16:50', 'leg still for 5 min', 0.2, None, GREEN),
    ('New sensors, Dec 6 16:45', 'leg still for 5 min', 0.5, None, GREEN),
    ('New sensors, Dec 6 19:05', 'leg still for 5 min', 1.4, None, GREEN),
]
s2, rowh = [], 26
for i, (lab, sub, v, vmax, col) in enumerate(bars):
    yy = 14 + i * rowh
    s2.append(f'<text x="{L2-8}" y="{yy+9}" font-size="9.5" text-anchor="end" fill="{INK}">{lab}</text>')
    s2.append(f'<text x="{L2-8}" y="{yy+19}" font-size="8" text-anchor="end" fill="{INK2}">{sub}</text>')
    s2.append(f'<path d="M{L2},{yy+2}H{x2(v)-3:.1f}q3,0 3,3V{yy+14}q0,3 -3,3H{L2}Z" fill="{col}"/>')
    lbl = f'{v:g}–{vmax:g}°' if vmax else f'{v:g}°'
    if vmax: s2.append(f'<rect x="{x2(v):.1f}" y="{yy+2}" width="{x2(vmax)-x2(v):.1f}" height="15" fill="{col}" opacity=".45"/>')
    s2.append(f'<text x="{x2(vmax or v)+6:.1f}" y="{yy+13}" font-size="9" fill="{INK}">{lbl}</text>')
base = 14 + len(bars) * rowh
for v in range(0, XMAX + 1, 2):
    s2.append(f'<line x1="{x2(v):.1f}" x2="{x2(v):.1f}" y1="10" y2="{base}" stroke="{LINE}" stroke-width=".8"/>')
    s2.append(f'<text x="{x2(v):.1f}" y="{base+12}" font-size="9" text-anchor="middle" fill="{INK2}">{v}°</text>')
s2.append(f'<line x1="{x2(8):.1f}" x2="{x2(8):.1f}" y1="6" y2="{base}" stroke="{PLUM}" stroke-width="2" stroke-dasharray="4 3"/>')
s2.append(f'<text x="{x2(8)+5:.1f}" y="{base-4}" font-size="9" fill="{PLUM}" font-weight="600">a move = more than 8°</text>')
fig2 = f'<svg viewBox="0 0 {W2} {base+18}" role="img" aria-label="Resting jitter compared with the 8 degree move threshold">' + ''.join(s2) + '</svg>'

# ---------- Figure 3: Nov 15 events ----------
ev = [('13:02', 8, 'move'), ('14:35', -6, 'move'), ('14:38', -42, 'move'), ('14:42', -7, 'move'), ('14:50', 14, '3 × "I repositioned them"'), ('15:07', 73, 'move')]
W3, L3, R3, T3, B3 = 900, 52, 20, 14, 150
m3 = lambda t: int(t[:2]) * 60 + int(t[3:])
A0, A1 = 12 * 60 + 50, 15 * 60 + 20
x3 = lambda t: L3 + (m3(t) - A0) / (A1 - A0) * (W3 - L3 - R3)
y3 = lambda v: T3 + (1 - (v + 60) / 140) * (B3 - T3)
s3 = []
s3.append(f'<rect x="{L3}" y="{y3(0):.1f}" width="{W3-L3-R3}" height="{y3(-60)-y3(0):.1f}" fill="#fbefdc" opacity=".55"/>')
s3.append(f'<text x="{W3-R3-4}" y="{y3(-55):.1f}" font-size="9" text-anchor="end" fill="#8a5200">below 0°: the zero was not set with the leg straight</text>')
for v in (-60, -30, 0, 30, 60, 80):
    s3.append(f'<line x1="{L3}" x2="{W3-R3}" y1="{y3(v):.1f}" y2="{y3(v):.1f}" stroke="{LINE}" stroke-width="{1.4 if v==0 else .8}"/>')
    s3.append(f'<text x="{L3-6}" y="{y3(v)+3.5:.1f}" font-size="9" text-anchor="end" fill="{INK2}">{v}°</text>')
for t in ('13:00', '13:30', '14:00', '14:30', '15:00'):
    s3.append(f'<text x="{x3(t):.1f}" y="{B3+14}" font-size="9" text-anchor="middle" fill="{INK2}">{t}</text>')
for t, v, k in ev:
    btn = k != 'move'
    col = PLUM if btn else GREEN
    if btn: s3.append(f'<rect x="{x3(t)-4.5:.1f}" y="{y3(v)-4.5:.1f}" width="9" height="9" fill="{col}" stroke="#fff" stroke-width="1.5"/>')
    else: s3.append(f'<circle cx="{x3(t):.1f}" cy="{y3(v):.1f}" r="5" fill="{col}" stroke="#fff" stroke-width="1.5"/>')
    off = {'14:35': (-8, -6, 'end'), '14:42': (8, 12, 'start')}.get(t, (8, 3.5, 'start'))
    vv = str(v).replace('-', '−')
    s3.append(f'<text x="{x3(t)+off[0]:.1f}" y="{y3(v)+off[1]:.1f}" font-size="8.5" text-anchor="{off[2]}" fill="{INK}">{t} · {vv}°{"  (button test)" if btn else ""}</text>')
fig3 = f'<svg viewBox="0 0 {W3} {B3+20}" role="img" aria-label="Knee angle at each event, Nov 15 session">' + ''.join(s3) + '</svg>'

# ---------- numbers ----------
n_rows = len(dec6)
rec_min = n_rows * 5
span = (max(ms) + 5) - min(ms)
reads = sum(r['readings'] for r in dec6)
offscale = sum(1 for r in dec6 if r['knee_max'] > 150 or r['knee_min'] < -30)

page = open(ROOT + '/template.html', encoding='utf-8').read()
for k, v in dict(FIG1=fig1, FIG2=fig2, FIG3=fig3, N_ROWS=n_rows, REC_MIN=rec_min, REC_H=f'{rec_min/60:.1f}',
                 SPAN=f'{span//60} h {span%60:02d} min', READS=f'{reads:,}', OFFSCALE=offscale,
                 COVER=f'{rec_min/span*100:.0f}', GAPS=', '.join(f'{(b-a)//60} h {(b-a)%60:02d} min' if b-a>=60 else f'{b-a} min' for a,b in gaps)).items():
    page = page.replace('{{' + k + '}}', str(v))
open(ROOT + '/05_EmpiricalSummary.html', 'w', encoding='utf-8').write(page)
print('rows', n_rows, 'rec', rec_min, 'span', span, 'reads', reads, 'offscale', offscale)
