"""自动漫游: lay the guided walk over the floor the garden really has, and write web/src/film/tour.json. Usage: python3 film/web/tour.py   (after reach.py says that all is well)
Between the stops the way is the cheapest on foot: along the paving, clear of walls and rails, never where the walker of walk.js could not go."""
import json, os, sys
from unittest.mock import MagicMock
import numpy as np
from scipy.ndimage import distance_transform_edt as edt, map_coordinates
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(HERE, '../..'))
for m in ('bpy', 'bmesh', 'mathutils', 'mathutils.bvhtree', 'mathutils.kdtree', 'mathutils.noise'): sys.modules.setdefault(m, MagicMock())   # the plan of the roads needs no Blender
from film.world import yuan as Y, garden as G
from film.web import reach

# name, words from the novel, where to stand (x, z), what to look at (x, z, height above the feet); a place without a name is only passed through
STOPS = [
    ('大觀園正門', '只見正門五間，上面桶瓦泥鰍脊，那門欄窗槅，皆是細雕新鮮花樣，并無朱粉涂飾，一色水磨群牆。', 17, (0, 169), (0, 148, 3.0)),
    ('曲徑通幽', '只見迎面一帶翠嶂擋在前面。', 17, (0, 140.5), (0, 126, 3.2)),
    ('沁芳亭', '白石為欄，環抱池沿，石橋三港，獸面銜吐。橋上有亭。', 17, (.3, 97), (0, 76, 3.6)),
    (None, '', 0, (0, 76), None), (None, '', 0, (-3.9, 61.7), None),   # round the end of the balustrade, a tight corner
    ('瀟湘館', '只見兩邊翠竹夾路，土地下蒼苔布滿，中間羊腸一條石子漫的路。', 40, (-58, 77), (-58, 66, 2.2)),
    ('有鳳來儀', '寶鼎茶閒煙尚綠，幽窗棋罷指猶涼。', 17, (-58, 61.5), (-58, 50, 2.0)),
    ('稻香村', '轉過山怀中，隱隱露出一帶黃泥筑就矮牆，牆頭皆用稻莖掩護。有幾百株杏花，如噴火蒸霞一般。', 17, (-115.8, 44.5), (-122, 20, 2.0)),
    (None, '', 0, (-123.5, 18.6), None),
    ('蘆雪庵', '一帶幾間，茅檐土壁，槿篱竹牖，推窗便可垂釣，四面都是蘆葦掩覆。', 49, (-40, 9), (-40, -2, 1.7)),
    ('藕香榭', '原來這藕香榭蓋在池中，四面有窗，左右有曲廊可通，亦是跨水接岸，後面又有曲折竹橋暗接。', 38, (-29.6, -9.5), (-26.5, -34, 2.6)),
    ('凹晶溪館', '這山之高處，就叫凸碧；山之低洼近水處，就叫作凹晶。', 76, (-36.6, -36), (-38, -64, 5.0)),
    ('暖香塢', '從里邊游廊過去，便是惜春臥房，門斗上有“暖香塢”三個字。', 50, (-80, -18.5), (-80, -32, 2.2)),
    ('折帶朱欄板橋', '忽見柳陰中又露出一個折帶朱欄板橋來，度過橋去，諸路可通，便見一所清涼瓦舍。', 17, (-110.5, -74.6), (-112, -88, 2.4)),
    ('蘅蕪苑', '因而步入門時，忽迎面突出插天的大玲瓏山石來，四面群繞各式石塊，竟把里面所有房屋悉皆遮住。', 17, (-112, -92.4), (-112.5, -101, 2.2)),
    ('凸碧山莊', '因在山之高脊，故名曰凸碧山庄。', 75, (-40, -72), (-49, -95, 9.0)),
    ('山上回望', '這山之高處，就叫凸碧；山之低洼近水處，就叫作凹晶。', 76, (-46.6, -88), (-14, -30, -9.0)),
    ('嘉蔭堂', '嘉蔭堂前月台上，焚著斗香，秉著風燭，陳獻著瓜餅及各色果品。', 75, (-26, -66.6), (-26, -78, 2.0)),
    ('省親別墅', '正面現出一座玉石牌坊來，上面龍蟠螭護，玲瓏鑿就。', 17, (10, -73.5), (10, -90, 5.0)),
    ('顧恩思義', '則見崇閣巍峨，層樓高起，面面琳宮合抱，迢迢复道縈紆，青松拂檐，玉欄繞砌，金輝獸面，彩煥螭頭。', 17, (10, -95.5), (10, -117, 5.5)),
    ('紫菱洲', '見其軒窗寂寞，屏帳翛然。再看那岸上的蓼花葦葉，池內的翠荇香菱。', 79, (44.8, -74.5), (52, -59, 4.0)),
    ('沁芳閘', '見水如晶帘一般奔入。原來這橋便是通外河之閘，引泉而入者。', 18, (151.6, -119), (162, -126, 1.0)),
    ('花冢', '那畸角上我有一個花冢，如今把他掃了，裝在這絹袋里，拿土埋上，日久不過隨土化了，豈不乾淨。', 23, (168.4, -111.4), (171.3, -115, .5)),
    ('秋爽齋', '探春素喜闊朗，這三間屋子并不曾隔斷。', 40, (86, -14), (100, -14, 2.0)),
    ('滴翠亭', '原來這亭子四面俱是游廊曲橋，蓋造在池中水上，四面雕鏤隔子糊著紙。', 27, (19.6, 8), (20, -16, 2.6)),
    ('櫳翠庵', '恰是妙玉門前櫳翠庵中有十數株紅梅如胭脂一般。', 49, (41.4, 42.5), (42, 31, 2.2)),
    ('怡紅院', '院中點襯幾塊山石，一邊种著數本芭蕉，那一邊乃是一棵西府海棠，其勢若傘，絲垂翠縷，葩吐丹砂。', 17, (98, 52.5), (98, 66, 2.2)),
    ('怡紅快綠', '', 0, (98, 66.5), (98, 80, 2.2)),
    ('沁芳亭畔', '一帶清流，從花木深處曲折瀉于石隙之下。', 17, (3.4, 103), (-2.5, 80, 2.4)),
]
STEP = .5

def main():
    text = ''.join(open(os.path.join(HERE, '../../research/yuanwen', f)).read() for f in sorted(os.listdir(os.path.join(HERE, '../../research/yuanwen')))).replace('\n', '')
    for s in STOPS:
        for q in filter(None, s[1].replace('。', '，').split('，')): assert q in text, (s[0], q)   # every clause stands in the novel
    lab, home, A, g = reach.garden(True); W = lab == home; low = W.copy(); brink = W.copy()
    for p, q in ((np.s_[1:], np.s_[:-1]), (np.s_[:, 1:], np.s_[:, :-1])): e = np.abs(A[p] - A[q]) >= .42; low[p] &= ~e; low[q] &= ~e; e &= W[p] & W[q]; brink[p] &= ~e; brink[q] &= ~e   # not over the side of a deck
    C = edt(low) * g; h, w = A.shape[0] // 2, A.shape[1] // 2; f = lambda M: M[:2 * h, :2 * w].reshape(h, 2, w, 2); ok_, z_, c_ = f(brink).all((1, 3)), f(A).mean((1, 3)), f(C).max((1, 3)); G2 = 2 * g
    X, Z = np.arange(w) * G2 - 210 + g, 180 - g - np.arange(h) * G2; paved = np.full((h, w), 1e9)
    for r in Y.ROADS + Y.LINKS: paved = np.minimum(paved, G.seg(*np.meshgrid(X, -Z), r))
    cost = (1 + 5 * np.clip(1 - c_ / .9, 0, 1) ** 2 + 6 * (c_ < .22)) * np.where(paved < 1.1, 1, np.where(paved < 2.2, 1.35, 1.7))
    N = np.arange(h * w).reshape(h, w); R, D, V = [], [], []
    for dj, di in ((0, 1), (1, 0), (1, 1), (1, -1)):
        p, q = (slice(dj, None), slice(max(di, 0), w + min(di, 0))), (slice(0, h - dj), slice(max(-di, 0), w - max(di, 0))); ok = ok_[p] & ok_[q] & (np.abs(z_[p] - z_[q]) < .42); R.append(N[p][ok]); D.append(N[q][ok]); V.append((np.hypot(dj, di) * G2 * (cost[p] + cost[q]) / 2 + 60 * np.clip(np.abs(z_[p] - z_[q]) - .22 * np.hypot(dj, di), 0, 1))[ok])   # stairs, not ledges
    M = coo_matrix((np.concatenate(V), (np.concatenate(R), np.concatenate(D))), (h * w,) * 2).tocsr(); J, K = np.nonzero(ok_ & (c_ > .24))
    def cell(x, z): d = np.hypot(X[K] - x, Z[J] - z); k = d.argmin(); assert d[k] < 2.5, (x, z, d[k]); return int(N[J[k], K[k]])
    clear = lambda P: map_coordinates(C, [(180 - P[:, 1]) / g - .5, (P[:, 0] + 210) / g - .5], order=1)
    path, stops, at = [], [], cell(*STOPS[0][3])
    for n, (name, words, chapter, stand, aim) in enumerate(STOPS):
        to = cell(*stand)
        if n:
            x0, x1 = (np.array([v % w for v in (at, to)]), np.array([v // w for v in (at, to)])); d, pr = dijkstra(M, False, at, return_predecessors=True, limit=700); assert np.isfinite(d[to]), 'no way to %s' % (name or stand,)
            P = [to]
            while P[-1] != at: P.append(int(pr[P[-1]]))
            P = np.array(P[::-1]); P = np.stack([X[P % w], Z[P // w]], 1); keep = np.minimum(clear(P), .55)
            for _ in range(60):   # draw the corners round, but no nearer to a wall than the way was
                Q = P.copy(); Q[1:-1] += .5 * ((P[2:] + P[:-2]) / 2 - P[1:-1]); good = clear(Q) >= keep - .02; P[good] = Q[good]
            s = np.r_[0, np.cumsum(np.hypot(*np.diff(P, axis=0).T))]; t = np.linspace(0, s[-1], max(2, round(s[-1] / STEP) + 1)); P = np.stack([np.interp(t, s, P[:, i]) for i in (0, 1)], 1); path += P[1:].tolist(); zz = A[((180 - P[:, 1]) / g).astype(int), ((P[:, 0] + 210) / g).astype(int)]; print('%-7s %4.0f m, narrowest %.2f, steepest %.2f' % (name or '·', s[-1], clear(P).min(), np.abs(np.diff(zz)).max() / STEP))
        else: path.append([float(X[to % w]), float(Z[to // w])])
        at = to
        if name: stops.append(dict(i=len(path) - 1, name=name, text=words, ch=chapter, aim=list(aim)))
    P = np.array(path); s = np.r_[0, np.cumsum(np.hypot(*np.diff(P, axis=0).T))]; t = np.arange(0, s[-1], .03); F = np.stack([np.interp(t, s, P[:, i]) for i in (0, 1)], 1); z = A[((180 - F[:, 1]) / g).astype(int), ((F[:, 0] + 210) / g).astype(int)]; bad = np.flatnonzero((z[1:] < -5) | (np.abs(np.diff(z)) >= .42)); print('walk %.0f m, %d stops, %d bad steps' % (s[-1], len(stops), len(bad)), F[bad][:6].round(1).tolist())
    json.dump(dict(path=[[round(a, 2), round(b, 2)] for a, b in path], stops=stops), open(os.path.join(HERE, '../../web/src/film/tour.json'), 'w'), ensure_ascii=False, separators=(',', ':')); return len(bad)
if __name__ == '__main__': sys.exit(main() > 0)
