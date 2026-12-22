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
