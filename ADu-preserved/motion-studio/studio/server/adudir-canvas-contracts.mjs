// ADuDir: audited Canvas2D helper variants. Unknown shader/helper code remains visible without invented controls.
export const canvasHelperHashes = {
  "fill": [
    "55bc9ea23497e71b3f390060794c331452222201b5f59affb0ba445a58bd9c4d"
  ],
  "bgBase": [
    "c8d3a3b90f2e92d7d3dcf4e7338cae4fe4c1a2d3485b5a1888a3ddc70ff397a2",
    "cd60eea609bca071010c95f00fc32cad0c1e2c25d62c0915b1b37fcc8ea34344"
  ],
  "gridLines": [
    "bb300f85c2d26b28a592b5734b73957983bd43b3a78512976c5789cdd1c44293"
  ],
  "glowRing": [
    "f2c323333d92b473ebb66aa7244b9e43200f54d41fda485ee5f98eaf1fdef3f1"
  ],
  "confetti": [
    "bc4331c2f14e71ce41e5b94ed005dcc1fd14f41b6d0d1f727c88c46b2a7356eb"
  ],
  "burst": [
    "dc40376c90078eecf506abb91adfb13949d1c4afb4304d4480dc6a671b3acc6e",
    "1a9c062b45e3a2378c8dfaf69a09abddecb237ddd3b4c8f4d6bfe5282e542af3"
  ],
  "floor": [
    "00ffcc7471e6e8e36179b87cbc765d611039ee5b4f21c44d2a9387ecfbe4c7cd"
  ],
  "ball": [
    "d0f4f8f459e9913b11a0970c0a7619ff7877549c3b6a27e203cc9d0cfb3c08ca"
  ],
  "arcRing": [
    "63df5d66df945395328fe904058079cf8e3b60b74abcca950c2c82b8f6d0d2cf"
  ],
  "dust": [
    "38d20bb7d14532fab40de28153a6141f264528b4cf8acdc2c0371a93a20dae22"
  ],
  "beam": [
    "37c25abe06c3b5a94d0e96660c766e9e24f7451481b752ed39263e3ff2c43d72"
  ]
};
export const canvasBurstVariants = {
  "dc40376c90078eecf506abb91adfb13949d1c4afb4304d4480dc6a671b3acc6e": {
    "format": "css",
    "life": 0.8
  },
  "1a9c062b45e3a2378c8dfaf69a09abddecb237ddd3b4c8f4d6bfe5282e542af3": {
    "format": "triple",
    "life": 1.1
  }
};
// A descriptor is [property,label,argumentIndex,min,max,unit?,integer?]. Option descriptors use a string key.
export const canvasContracts = {
 fill:{label:'背景填色',colors:[['color','颜色',1,'css']]},
 gridLines:{label:'网格',arrays:[['x','竖线位置',1],['y','横线位置',2]],numbers:[['strength','强度',4,0,1]],colors:[['color','线条颜色',3,'css']]},
 glowRing:{label:'发光环',opts:6,numbers:[['x','水平中心',2,-100000,100000,'px'],['y','垂直中心',3,-100000,100000,'px'],['radius','半径',4,0,10000,'px'],['strength','强度',5,0,10],['spin','旋转速度','spin',-100,100],['squash','压缩比例','squash',.001,100],['streak','光带强度','streak',0,10]],nonzero:['spin','squash']},
 confetti:{label:'彩纸粒子组',opts:5,at:2,life:1.8,numbers:[['x','水平中心',3,-100000,100000,'px'],['y','垂直中心',4,-100000,100000,'px'],['count','粒子数量','n',1,2000,'',true],['speed','初始速度','sp',.001,10000],['spread','散开角度','spread',.001,20]],palette:'cols'},
 bgBase:{label:'渐变背景',opts:2,numbers:[['x','水平中心','cx',-100000,100000,'px'],['y','垂直中心','cy',-100000,100000,'px']],colors:[['inner','中心颜色','c0','css'],['outer','外侧颜色','c1','css']],nonzero:['cx','cy']},
 floor:{label:'地面光效',opts:5,numbers:[['y','地平线高度',2,-100000,100000,'px'],['strength','强度',3,0,10],['x','水平中心','cx',-100000,100000,'px'],['speed','流动速度','speed',-100,100]],colors:[['color','颜色',4,'triple'],['grid','网格颜色','gcol','triple']],nonzero:['cx']},
 ball:{label:'玻璃球',opts:6,numbers:[['x','水平中心',1,-100000,100000,'px'],['y','垂直中心',2,-100000,100000,'px'],['radius','半径',3,0,10000,'px'],['strength','强度',5,0,10],['halo','光晕比例','halo',.001,100],['latitude','经纬线转动','lat',-100000,100000]],colors:[['color','颜色',4,'triple']]},
 arcRing:{label:'刻度光环',opts:8,numbers:[['x','水平中心',1,-100000,100000,'px'],['y','垂直中心',2,-100000,100000,'px'],['radius','半径',3,6,10000,'px'],['from','起始角度',4,-36000,36000,'°'],['to','结束角度',5,-36000,36000,'°'],['strength','强度',7,0,10],['step','刻度间距','step',.001,1000],['major','主刻度间隔','major',1,1000,'',true]],colors:[['color','颜色',6,'triple']]},
 dust:{label:'漂浮粒子组',opts:4,numbers:[['count','粒子数量',2,1,2000,'',true],['strength','强度',3,0,10]],colors:[['color','颜色','col','triple']]},
 beam:{label:'连接光束',opts:8,numbers:[['x1','起点水平位置',1,-100000,100000,'px'],['y1','起点垂直位置',2,-100000,100000,'px'],['x2','终点水平位置',3,-100000,100000,'px'],['y2','终点垂直位置',4,-100000,100000,'px'],['strength','强度',6,0,10],['progress','延伸进度','p',0,1],['width','线宽','w',.001,1000,'px'],['count','流光数量','n',1,2000,'',true],['speed','流动速度','speed',.001,100]],colors:[['color','颜色',5,'triple']]},
 burst:{label:'迸发粒子组',opts:5,at:2,numbers:[['x','水平中心',3,-100000,100000,'px'],['y','垂直中心',4,-100000,100000,'px'],['count','粒子数量','n',1,2000,'',true],['speed','初始速度','sp',.001,10000],['gravity','下落强度','g',-10000,10000],['radius','初始半径','r',.001,10000,'px'],['length','扩散长度','len',.001,10000,'px'],['width','线宽','w',.001,1000,'px']],colors:[['color','颜色','col','variant']],nonzero:['g']},
};
export const canvasMethods = {
 fillRect:{label:'矩形填充',numbers:[['x','局部水平位置',0,-100000,100000,'px'],['y','局部垂直位置',1,-100000,100000,'px'],['width','宽度',2,-10000,10000,'px'],['height','高度',3,-10000,10000,'px']]},
 strokeRect:{label:'矩形描边',numbers:[['x','局部水平位置',0,-100000,100000,'px'],['y','局部垂直位置',1,-100000,100000,'px'],['width','宽度',2,-10000,10000,'px'],['height','高度',3,-10000,10000,'px']]},
 createRadialGradient:{label:'径向渐变参数',gradient:true,numbers:[['x0','内侧水平中心',0,-100000,100000,'px'],['y0','内侧垂直中心',1,-100000,100000,'px'],['r0','内侧半径',2,0,10000,'px'],['x1','外侧水平中心',3,-100000,100000,'px'],['y1','外侧垂直中心',4,-100000,100000,'px'],['r1','外侧半径',5,0,10000,'px']]},
 createLinearGradient:{label:'线性渐变参数',gradient:true,numbers:[['x0','起点水平位置',0,-100000,100000,'px'],['y0','起点垂直位置',1,-100000,100000,'px'],['x1','终点水平位置',2,-100000,100000,'px'],['y1','终点垂直位置',3,-100000,100000,'px']]},
};
// ADuDir: scalar defaults are taken from the exact helper variants above, not guessed from a missing AST node.
export function canvasDefaults(family,digest,values,context){
 const common={
  gridLines:{args:{3:'rgba(255,255,255,.55)',4:1}},
  glowRing:{args:{5:1},keys:{spin:.6,squash:.92,streak:1}},
  confetti:{keys:{life:1.8,n:70,sp:1300,spread:2.6,seed:0}},
  floor:{args:{3:1,4:'255,196,120'},keys:{cx:960,speed:.35,gcol:'120,170,255'}},
  ball:{args:{5:1},keys:{halo:2.1,lat:0}},
  arcRing:{args:{7:1},keys:{step:9,major:6}},
  dust:{args:{3:1},keys:{col:'170,205,255'}},
  beam:{args:{6:1,7:0},keys:{p:1,w:2,n:3,speed:.8}},
 };
 if(family==='bgBase')return digest===canvasHelperHashes.bgBase[1]?{keys:{cx:960,cy:600,c0:'#141821',c1:'#0a0c11'}}:null;
 if(family==='burst')return canvasBurstVariants[digest]?.format==='css'?{keys:{life:.8,n:14,col:values.expression('P.ink',context),w:6,r:60,len:90,rot:0}}:{keys:{life:1.1,n:40,col:'255,200,120',sp:900,g:120,seed:0}};
 return common[family]??null;
}
