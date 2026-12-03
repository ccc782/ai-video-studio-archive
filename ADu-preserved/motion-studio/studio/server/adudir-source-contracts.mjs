// ADuDir: audited generated source helpers. A changed helper is a capability mismatch, never a guessed rewrite.
export const sourceHelperHashes = {
  "mk": [
    "470bf379291841cc2bc04d65c6e456dc6693b29deb32cd42730b640d07d7748e"
  ],
  "img": [
    "be816a38bc9b008065c9a3c90ce485bf319242a624f604bc7ca56062f8272aa5"
  ],
  "place": [
    "f6830e1be46299e68d850cc602dfe5db381a99d3d28793378367efe09bd7230b"
  ],
  "show": [
    "68252a4093413ae743f15dc209661cd2563e02080d3ffe347c7d7a587400151a"
  ],
  "tx": [
    "88cc6f165916bb23fd1a5324d5a4af7bd7f93928312c74f243c34edce32088e9",
    "eedfda65a89b57bc1af73fd7378d318d44c7a8406a1e56bd3ae5134fac42cddf"
  ],
  "mono": [
    "04ff1184b1673f7410e276b822b9a0645535cf9b0a1a6815e6e31c028c454879",
    "384611fdc4f37a15cc16a36a7fa22cfad95c12463918d583af21fd1c912f6e58"
  ],
  "slamAt": [
    "b65be5edaddfe9d11e0a6e9d561d5742921456da8c9393c3990c7493c186e6fe"
  ],
  "stamp": [
    "7f3f77dc00ba5c5b7f79a606d9a2952db3e630f157e6a57094750bdb556d70a7",
    "5b508126944df2fc914055470abc8a590bd01f501834f7b4e6ceb2fc4e15ca63"
  ],
  "stampAt": [
    "d1f8c1e5049b5305bf9ef438587da0c8230aa30182d964f9570eb94c47b91fad"
  ],
  "hlBox": [
    "ad3b87e62007f931610e01d5dbb962164e0d817a0a054a2ac98607687a3b4b7a"
  ],
  "hlAt": [
    "a43ffd06609f7b075bc74d3c6c1c39f118d67f8f7254b18522dc5e6f47f690db"
  ],
  "popAt": [
    "319b004a2beaa9cae7437e21357da501ef32994069bd7b6d6deb3c9e1c337075"
  ],
  "sty": [
    "d2d8f32e44121976f5bc7fd6cd3de4677788cb7a537e744bc651efdf12f2c943"
  ],
  "kids": [
    "0bdc388edc244f145fb2a380e5e2e0c3f9a08041c08af8a3065ac946cfb174c2"
  ],
  "rowPop": [
    "54f52b04007b1364264d81bb6fcf099b0c835ad30cfcb97907e3106ccddd6034"
  ],
  "title2": [
    "3b57953ac22748c75be9f527457ca235e3a3561c7c511206bab8b0f25063632c"
  ],
  "title2At": [
    "a6a48fda2954261f1d23ed467819ef4e4595664a53146c8b52b8c48b303e6c5d"
  ],
  "glass": [
    "c16590cc72a0d82cb922c17ff82aa10414380f8df82374ebbd7c48353a4fcedb"
  ],
  "persp": [
    "2788fd36da052f658de49694cd80cbd6ee0794420abdfb2a90d70e4f701f4bb2"
  ]
};
export const sourceConstructors = {
  mk: { xy: [2,3], helpers: ['mk'] },
  img: { xy: [2,3], helpers: ['img','mk'], role: '图片', dimensions: [['height','素材高度',4]] },
  tx: { xy: [2,3], helpers: ['tx','mk'], role: '文字' },
  mono: { xy: [2,3], helpers: ['mono','tx','mk'], role: '文字' },
  stamp: { xy: [2,3], helpers: ['stamp','mk'], role: '印章' },
  hlBox: { xy: [2,3], helpers: ['hlBox','mk'], role: '高亮标题' },
  title2: { xy: [3,4], helpers: ['title2','mk'], role: '组合标题' },
  glass: { xy: [3,4], helpers: ['glass','mk'], role: '面板', dimensions: [['width','面板宽度',1],['height','面板高度',2]] },
};
export const sourceAnimations = {
  show: { opts:3, at:2, d:'d', od:'od', out:'out', exit:.35, rotate:true },
  slamAt: { opts:3, at:2, d:'d', od:'od', out:'out', exit:.3, rotate:true },
  popAt: { opts:3, at:2, d:'d', out:'out', exit:.3, rotate:true },
  hlAt: { opts:3, at:2, d:'d', out:'out', exit:.3, rotate:true, dLabel:'底色展开时长' },
  stampAt: { opts:4, at:2, out:'out', exit:.3, rotation:3 },
  title2At: { opts:4, at:2, outArg:3, exit:.3, gap:'gap', atLabel:'首行入场', gapLabel:'次行延时', note:'首行与次行按原动画错峰；章节标注保持原有显示。' },
  place: { opts:1, inherited:true, rotate:true, scaleMin:0 },
  rowPop: { opts:4, at:2, gapArg:3, gapLabel:'逐项延时', geometryOptions:false, helpers:['kids','sty','rowPop'], role:'标签组' },
};
