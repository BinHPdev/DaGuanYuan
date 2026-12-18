# CC0 素材来源

全部来自 Poly Haven（https://polyhaven.com），CC0 公有领域许可，可自由使用。

- `web/public/tex/painted_plaster_wall/` — 粉墙 white plaster wall — https://polyhaven.com/a/painted_plaster_wall
- `web/public/tex/brick_wall_08/` — 青砖 grey brick — https://polyhaven.com/a/brick_wall_08
- `web/public/tex/large_grey_tiles/` — 方砖 courtyard paving — https://polyhaven.com/a/large_grey_tiles
- `web/public/tex/multicolored_pebble_floor/` — 石子甬路 pebble path — https://polyhaven.com/a/multicolored_pebble_floor
- `web/public/tex/forest_ground_06/` — 园地 soil — https://polyhaven.com/a/forest_ground_06
- `web/public/tex/forest_leaves_02/` — 苔藓落叶 moss/leaf litter — https://polyhaven.com/a/forest_leaves_02
- `web/public/tex/marble_rock_02/` — 太湖石/山石 rock — https://polyhaven.com/a/marble_rock_02
- `web/public/tex/concrete_floor_worn_001/` — 汉白玉/石作 worn stone — https://polyhaven.com/a/concrete_floor_worn_001
- `web/public/tex/arch/grey_roof_tiles_02/` — 屋面微观反照率/粗糙度叠加 roof tile micro detail (world-space overlay on procedural 筒瓦) — https://polyhaven.com/a/grey_roof_tiles_02
- `web/public/tex/arch/wood_peeling_paint_weathered/` — 油饰剥落木：柱/枋木纹法线与粗糙度 peeling paint over timber — https://polyhaven.com/a/wood_peeling_paint_weathered
- `web/public/tex/arch/stone_wall/` — 虎皮石墙裙 乱石砌 rubble masonry dado — https://polyhaven.com/a/stone_wall
- `web/public/tex/arch/worn_mossy_plasterwall/` — 旧粉墙水渍/返潮 worn plaster stains — https://polyhaven.com/a/worn_mossy_plasterwall
- `web/public/tex/nature/bark_willow/` — 柳树皮 willow bark — https://polyhaven.com/a/bark_willow
- `web/public/tex/nature/bark_brown_02/` — 其余乔木树皮 tree bark — https://polyhaven.com/a/bark_brown_02
- `web/public/tex/nature/brown_mud_leaves_01/` — 树下落叶泥土 leaf litter under canopies — https://polyhaven.com/a/brown_mud_leaves_01
- `web/public/tex/nature/leafy_grass/` — 园内草地地被（亮度/法线结构，色相取顶点色）turf ground cover — https://polyhaven.com/a/leafy_grass
- `web/public/tex/site/rock_face_03/` — 太湖石/山石 扫描岩面 rock face — https://polyhaven.com/a/rock_face_03
- `web/public/tex/site/lichen_rock/` — 石面地衣斑 lichen rock — https://polyhaven.com/a/lichen_rock
- `web/public/tex/site/mossy_rock/` — 石顶/北面苔藓 mossy rock — https://polyhaven.com/a/mossy_rock
- `web/public/tex/site/rock_boulder_dry/` — 驳岸平卧块石/叠石 dry boulder — https://polyhaven.com/a/rock_boulder_dry
- `web/public/tex/nature/forrest_ground_01/` — 树冠下裸土落叶 forest floor — https://polyhaven.com/a/forrest_ground_01
- `web/public/hdri/kloofendal_48d_partly_cloudy_puresky_1k.hdr` + `kloofendal_48d_partly_cloudy_puresky_sky.jpg` — 昼 partly cloudy sky — https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky
- `web/public/hdri/belfast_sunset_puresky_1k.hdr` + `belfast_sunset_puresky_sky.jpg` — 暮 sunset sky — https://polyhaven.com/a/belfast_sunset_puresky
- `web/public/hdri/kloofendal_overcast_puresky_1k.hdr` + `kloofendal_overcast_puresky_sky.jpg` — 雨/雪 overcast sky — https://polyhaven.com/a/kloofendal_overcast_puresky
- `web/public/hdri/qwantani_night_puresky_1k.hdr` + `qwantani_night_puresky_sky.jpg` — 月夜/元宵 night sky — https://polyhaven.com/a/qwantani_night_puresky
- `web/public/hdri/kloofendal_misty_morning_puresky_1k.hdr` + `kloofendal_misty_morning_puresky_sky.jpg` — 昼 薄云遮日 misty overcast morning sky（R1 sky-light-grade 替换昼用 partly cloudy）— https://polyhaven.com/a/kloofendal_misty_morning_puresky
- `web/public/hdri/kloppenheim_03_puresky_sky.jpg` — 昼 可见天穹（高层卷层云+云隙蓝天；仅作可见天穹，光照仍用 kloofendal_misty_morning 1k HDR）。Poly Haven tonemapped JPG 8192×4096 取上半球缩至 4096×1024 q85 — https://polyhaven.com/a/kloppenheim_03_puresky （CC0）

每套贴图打包为 diff.jpg（sRGB 反照率）、nor.jpg（OpenGL 法线）、orm.jpg（R=AO，G=粗糙度）。`group/id` 形式的目录（arch/、nature/、site/）对应 Poly Haven 上的 id。HDRI 为 1k .hdr 等距柱状全景（光照）+ tonemapped jpg 上半幅（可见天空）。

## ambientCG（CC0 1.0，ambientcg.com）
- `web/public/tex/nature/leafset009/`（color.jpg / opacity.jpg / normalgl.jpg，1K）— 卵形阔叶（榆/槐/杂木小枝叶片）ovate broadleaf set — https://ambientcg.com/view?id=LeafSet009
- `web/public/tex/nature/leafset010/`（color.jpg / opacity.jpg / normalgl.jpg，1K）— 掌状裂叶（梧桐）palmate leaf set — https://ambientcg.com/view?id=LeafSet010

注：scripts/fetch_cc0.py 只管 Poly Haven 贴图表，重跑会重写本文件；HDRI 第 5 条与 ambientCG 一节需手工保留。
