# 大观园电影工程

```
python3 film/fetch.py            # 下载 CC0 素材（约 700 MB）
python3 film/gen_textures.py     # 生成彩画贴图
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P film/shots.py -- qinfang --w 1920 --h 1080 --s 64
```

全园的两个镜头共用一次构建，写成 `-- aerial,pond --name '{}_1080'`，内存峰值约 20GB。

镜头列表在 `film/shots.py`，成片输出到 `film/out`。Blender 5.2，要用应用包里的路径，homebrew 的 `blender` 软链找不到自带资源。

- `lib/core.py` 网格工具　`lib/mats.py` 做旧材质　`lib/roof.py` 瓦屋面（攒尖、歇山、卷棚）
- `lib/arch.py` 木构与石作　`lib/plants.py` 扫描植物与柳、荷、竹　`world/` 各景点　`stage.py` 光、镜头、渲染

改造方案与进度见 [docs/r11/PLAN.md](../docs/r11/PLAN.md)。

一镜到底：`-- take --w 1920 --h 1080 --s 40 --name final --total 960`，逐帧写到 `film/out/take/final/`，中断后重跑会跳过已有的帧；`--frames 起:止:步长` 只渲一部分。

## 可游走的网页场景
```
film/web/check.sh <地点> <输出目录>          # 重新导出并截图、测帧率（1～8 分钟，省亲别墅约 30 分钟）；需要先在 web/ 里跑 npx vite
film/web/check.sh <地点> <输出目录> plants   # 只重导花木（约 1～2 分钟，建筑与地面用缓存）
film/web/check.sh <地点> <输出目录> none     # 不导出，只截图
python3 film/web/reach.py [地点…]            # 检查从起点能不能走到每个去处
```
地点在 `film/web/places.py` 里配置，现有 qinfang、xiaoxiang、yihong、zhengmen、xingqin。数据写到 `web/public/film/<地点>/`（每处 70～290MB，不进 git）。打开 `http://localhost:5173/walk.html?at=<地点>` 游走，走到路口可去下一处。

### 全园（连成一片）
`http://localhost:5173/walk.html` 打开的就是全园，`?to=<景点>` 直接到某处。场景由 `film/world/yuan.py` 按 `layout.json` 拼成，切成 42 个 60 米的格子（`y<西→东 0–6><南→北 0–5>`），网页只载入人身边的几格。数据在 `web/public/film/yuan/`（约 2GB，不进 git）。
```
B=/Applications/Blender.app/Contents/MacOS/Blender
$B -b --factory-startup -P film/web/export.py -- y30     # 烘一格，2～20 分钟；各格要逐个跑
$B -b --factory-startup -P film/web/yuan_index.py        # 总图、远景、草皮、景点；换过格子后要重跑
python3 film/web/chunk.py                                # 建筑切块（只画视野内），换过格子后要重跑
python3 film/web/reach.py yuan                           # 从正门能不能走到每一处
cd web && node shoot-yuan.mjs <目录> [名:x,y,z,tx,ty,tz,fov …]   # 截图
```
各格共用的花木在 `yuan/common/`，已有就不重做；改了某种花木，要先放一个同名的 `<编号>.redo`。

室内陈设在 `film/world/shinei.py`：每间房一个函数，按匾额文字登记在 `ROOMS`；厅堂的匾额在表里，建筑就会开门并布置。导出时室内的光单独烘焙，房间范围写进 `scene.json` 的 `rooms`，网页据此在人进屋后提亮画面。

内存：显卡烘焙固定多占约 7GB，单处峰值约 13GB；省亲别墅面数太多，改用 CPU 烘焙（峰值约 7GB，约 30 分钟）。新地点若吃紧，在 `places.py` 里加 `device='CPU'`。
