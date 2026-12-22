import sys, os, time; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import bpy, numpy as np
from film import stage
from film.lib.core import collection
from film.world import qinfang
s = stage.reset(); t = time.time(); qinfang.build(collection('w'), np.random.default_rng(3)); print('BUILD', time.time() - t, sum(len(o.data.polygons) for o in bpy.data.objects if o.type == 'MESH'))
stage.sky('kloofendal_48d_partly_cloudy_puresky' if os.path.exists(stage.ASSETS + '/hdri/kloofendal_48d_partly_cloudy_puresky.hdr') else '../../../web/public/hdri/kloofendal_48d_partly_cloudy_puresky_1k', .7, 0, (-50, 35, 3.5, (1, .9, .76), 1))
stage.camera((19, -17, 3.4), (0, 0, 4), 38); stage.render('b1', 1280, 720, 32)
stage.camera((8, -9.5, 4.6), (0, -2.6, 5.4), 40); stage.render('b2', 1280, 720, 32)
