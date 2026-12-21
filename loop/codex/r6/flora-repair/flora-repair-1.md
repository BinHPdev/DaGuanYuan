# 修改单 flora-repair-1（树冠去高度分支、重做叶团、视线全清、疏林、荷叶竹墙外林修色）

## 工作约束（必须遵守）
- 工作目录 /private/tmp/claude-501/s/495321936818/scratchpad/dgy/r6-flora-repair 是项目的独立副本。
- 只允许修改：web/src/flora.js、web/src/seasonalFlora.js、web/src/backdrop.js。其它文件（含 main.js、layout.json、textures.js、loop/*）一律不准动。
- 不能 git commit；不要启动 dev server；不要跑 loop/*.mjs 截图（截图由评审来做）。可以 `node --check` 做语法检查。
- 不许新增贴图文件，只能程序生成（canvas）。
- 禁止新增任何以相机高度 / 俯角为输入的分支。禁止靠删树到 1504 株以下过关。
- 改完在最后回复里列出：改了哪些文件、每处做了什么（带行号）、树木总数前后、自评哪里可能还不够。

## 背景
Three.js 0.187 大观园。目标质感参考 research/ref_video/ref2/m17.jpg（左侧乔木：有体积、枝干穿出叶团、冠内暗部是有细节的蓝灰绿，不是黑块）、m00.jpg、research/ref_video/ymy/y08.jpg。树是本轮最出戏的东西：同一棵树在不同机位颜色不一致（俯瞰发亮黄绿、平视近景被压成墨绿团块），冠是方块拼贴的“团”，俯瞰把池岸和园路全盖住。

## 评审看现状截图看到的问题（before）
- w_road_tree（[40,1.62,112]→[70,2,100]）：整图 p50 只有 42、p5=6、饱和度 0.373。近景树冠被 closeLeaf 压成接近黑的墨绿块（约 #1a2a14），冠是一块块方形色团，轮廓有明显直角台阶；远一点的同种树又是亮黄绿 —— 同树不同色。
- dicui（[34,9,4]→[20,1,-12]）：画面右半部被一片贴脸的大叶片（槐羽状复叶卡片）整片遮住，滴翠亭完全看不到；左下也有叶卡贴脸。
- huajing（俯瞰）：叶团是平面亮黄绿“剪纸片”，地面阴影比树还实；荼蘼架能看到，木香棚、牡丹亭被树冠挡住一半。
- overview：p50 99、饱和度 0.286（超 0.26），树冠铺满全园，池岸线、主园路大段被盖住，看不出园子骨架；柳没成排。
- zhengdian_front / zhengdian：正殿屋脊与大观楼之间冒出三团 courtHuai 树冠（在大观楼二层平座前），非常出戏。
- zhengdian（俯瞰）：墙外林带是一颗颗独立的、发亮的橄榄绿圆球，与园内树冠颜色、形态完全两套。
- lo_ouxiang：荷叶背面是纯黑（#0a0f08 左右）大块，正面一片同色无叶脉；w_pond_bank 远处荷床有黑块。
- bamboo_close：竹竿是发亮的黄绿荧光色（约 #9fb84a），饱和过高，竹叶也偏亮绿。

## 要做的事（艺术总监原单 + 评审补充细节）
1. 删除叶片着色里所有以 cameraPosition.y 为输入的项：flora.js:2005 aerialLeaf、2023 highEye 及其后续 oliveLeaf/localLeaf 混合（2013–2029 整段）；backdrop.js:17、64 同理改成只按到相机的距离（不要用 smoothstep(…,cameraPosition.y) 混 wallDistance/range）。删除后用一套常量：直射漫反射乘 mix(0.55,1.0,ao)，天光补 diffuse*sky*ao*0.9，背面透射 0.18 偏黄绿 (0.62,0.78,0.30)。不允许再出现 closeLeaf 把近景整体乘 0.38–0.54。uOuterDay 若只用于 aerialLeaf 可一并清理。完成后 `grep -n "cameraPosition.y" web/src/flora.js web/src/backdrop.js` 必须为空（seasonalFlora.js 也别有）。
2. 冠内明暗来自几何而不是压黑：aCrownAO 冠心到冠缘 0.35→1.0（检查 flora.js:684 附近 shadow 的计算，按叶片到冠中心的归一化距离 + 朝上程度），叶团底面（法线/位置朝下的叶卡）再乘 0.7；受光叶团线性反照率目标 (0.070,0.105,0.040)±15%，冠心不低于 (0.012,0.018,0.009)。验收看 sRGB：受光叶 #6b7d45–#83935a，冠心 #1e2616–#2c3520。注意 AgX/曝光链路，必要时按树种的 vertexColor / 材质 color 统一调，而不是在 fragment 里按距离/高度改。
3. 叶片卡片：近档每张卡片改成 3–5 片小叶的簇贴图（现有 leafTexture/broadleafTexture 程序生成即可，512²，mipmap 开），卡片边长 ≤ 0.55 m，alphaToCoverage 保留，alphaTest 0.35；冠缘 20% 的卡片缩到 0.6 倍并随机外倾，让轮廓成碎叶而不是方块。200% 放大看不到 6 px 以上的直角台阶。同时让主枝能穿出叶团（叶团别把枝干全包住；w_road_tree 里要能看到枝干穿出叶团）。
4. 密度：把上轮新增的 757 株乔木削到约 +300（园内乔木总数 1800 上下，在代码里打印/注释前后数量），优先删池岸 12 m 内的非柳乔木、园路中线 4 m 内、院墙外 3 m 内的树；林下灌木团在步行路 2.5 m 内不放；被删处露出草坡或裸土。保留沿岸成排柳（间距 6–8 m），俯瞰能沿岸数出成排柳。不得低于 1504。保留花树（桃杏梨海棠），w_road_tree 画面里要能看到至少一株花树和草坡。
5. 视线走廊：stationObstructions 之外再加一张显式表 EXTRA_SIGHTLINES（写在 flora.js 顶部，注释说明与 loop/config.json 同步），至少含下列相机位与目标：
   - dicui [34,9,4]→[20,1,-12]
   - huajing：place huajing (x=-128,z=-38,rot=0)，按 main.js viewFor(p,40) 的公式：a=rot+0.35，ty=heightAt(x,z)+3，pos=(x+sin a*40, ty+22, z+cos a*40)，pos.y=max(pos.y, heightAt(pos)+4)，target=(x,ty,z) —— 在 flora.js 里用同样公式算出
   - lo_ouxiang [-6,1.32,-20]→[-26,2.5,-36]
   - lo_dicui [7.5,0.6,-3]→[20,2.5,-16]
   - lo_qinfang [20,0.72,81]→[0,3.2,76]
   - lo_bank [8,0.72,74]→[13.4,0.62,65.4]
   - neian_view [10,2.2,-50]→[10,8,-116]
   - w_willow [8,1.62,44]→[4,2,20]
   - w_pond_bank [14,1.62,0]→[-26,2,-36]
   - 也加上 w_road_tree [40,1.62,112]→[70,2,100]（只清相机 6 m 半径，不清走廊——这个机位就是要看树）
   规则：相机 6 m 半径内不允许有任何树冠或灌木（按冠中心到相机距离 < 冠半径+6 判断，包括灌木、竹、花树、柳），连线两侧按冠半径+1.5 m 剔除（线段 = 相机→目标，再延伸到目标后 10 m）。stationObstructions 里“走廊起点 8 m 内不剔”的规则只对主体（target）一侧生效：改成离目标端 8 m 内不剔，相机端不豁免。灌木/林下灌木团（osmanthus、shrub 等）也要过这张表。
6. courtHuai：正殿与大观楼之间的槐树冠顶压到 15.8–16.2 m 或移到两侧（flora.js:1883–1908 一带 height 17.62 那段），zhengdian_front（[10,6,-66]→[10,7,-116]）上殿脊与楼之间不见树冠。推荐直接移到院两侧、不在殿楼中轴 x∈[−2,22] 之间。
7. 荷叶：flora.js:2703 背面由 ×0.055 改为 ×0.45 并向 (0.60,0.66,0.50) 灰绿混 0.5；正面加叶脉明暗（径向 12–16 条，幅度 ±8%，可以在 fragment 里用 uv 极角算）和边缘向光透射；受光叶 #5f7a3e–#7a9450，不允许整片同色（加每片叶子的随机色差 ±6%、叶缘稍黄）。背面不得黑于 #3c4630。
8. 竹：culmMaterial 竿色向 #5f6f45 收，饱和度降 35%，竹节处加暗环；竹叶 color 0x698348→0x5c7448。
9. 墙外林带 backdrop.js：圆球冠改成与园内同一套叶团着色（同样 ao、天光、透射常量），亮度与园内同距离树冠差 ≤ 12（sRGB），冠形压扁（y 缩到 0.6–0.7）并相互搭接（间距小于冠径），不是一颗颗独立圆球。

## 验收（评审会逐张截图量）
- flora.js、backdrop.js 搜不到 cameraPosition.y。
- w_road_tree：整图 p50 ≥ 70、p5 ≥ 14，受光叶 #6b7d45–#83935a、冠心不黑于 #1e2616，能看到枝干穿出叶团，200% 放大无 6 px 以上方块台阶，能看到草坡和至少一株花树。
- rock_close、w_willow 的乔木与 w_road_tree 同树种受光叶色差 ≤ 15（sRGB 每通道）。
- dicui：滴翠亭完整可见，相机前无贴脸叶片；huajing：荼蘼架、木香棚、牡丹亭都可见；liaoting、luxue 不回退。
- overview：p50 105–125、饱和度 0.20–0.26，能描出完整池岸线、主园路连续可见、沿岸成排柳；overview_n p50 ≥ 100；yihong/qiushuang/zhuijin/ouxiang/hengwu/xiaoxiang p50 ≥ 95、饱和度 ≤ 0.28。
- zhengdian_front、w_zhengdian：殿脊与大观楼之间没有树冠。
- lo_ouxiang 荷叶背面不黑于 #3c4630，正面有叶脉；w_pond_bank 荷床无黑块。xiaoxiang_in 饱和度 ≤ 0.34。
- zhengdian：墙外林与园内树冠亮度差 ≤ 12，不是独立圆球。dusk、night p50 变化 ≤ 8。
- 控制台 0 错误；三角形数不超过基线（overview 基线 5.69M tris / 650 calls）；fps 不低于基线 0.95 倍。叶簇卡片变小变多时要控制总三角形（用更少但更碎的卡片、实例化共享几何）。
