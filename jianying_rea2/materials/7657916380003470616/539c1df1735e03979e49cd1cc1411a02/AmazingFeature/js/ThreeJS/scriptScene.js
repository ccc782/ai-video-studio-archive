/**
 * 场景核心模块
 * 
 * 包含Three.js核心对象的创建和管理
 * 提供场景管理的核心功能：初始化、配置和更新
 */

// ThreeJS Env
// 导入TWEEN库
// const TWEEN = require('../lib/tween');
// 导入Three.js库
// const THREE = require('three');


// Effect Env
// 导入TWEEN库
const TWEEN = require('./tween');
// 导入自定义缓动函数库（OutIn 模式等官方未提供的组合）
const customEasings = require('./customEasings').customEasings;
// 导入Three.js 的 wrapper库
const THREE = require('./three-amg-wrapper').THREE;
const { ShaderPass } = require('./ShaderPass.js');
/**
 * ScriptScene类 - 3D场景管理器
 * 负责创建和管理Three.js场景、相机、渲染器及场景对象
 */
class ScriptScene {
    /**
   * 构造函数，创建场景管理器
   * @param {effect.Amaz.Scene} [amgScene] - AMG场景对象，可选参数
   * @param {HTMLElement} [container] - 放置渲染器的DOM容器，可选参数
   */
  constructor(amgScene = null, container = null) {
    // 核心对象初始化
    if (amgScene) {
      this.scene = new THREE.Scene();
      this.scene._amgScene = amgScene;
    } else {
      this.scene = new THREE.Scene();
    }
    this.effect_type = "transition";
    this.camera = null;
    this.renderer = null;
    this.scene.background = new THREE.Color(0x333333);
    this.isAnimating = false;
    this.animationFrameId = null;
    this.sceneObjects = null;

    this.texture1 = null;
    this.texture2 = null;

    // 后处理相关属性
    this.composer = null;
    this.renderPass = null;
    this.usePostProcessing = true; // 是否启用后处理效果

 // 初始化核心对象和基本场景
    this.initCoreObjects();
    if (container) {
      this.init(container);
    }
  }
  
  /**
   * 析构函数，清理场景并释放资源
   * 在不再需要场景时调用，确保正确释放内存和停止动画循环
   */
  destroy() {
    // 停止动画循环
    this.isAnimating = false;

        // 取消动画帧请求
    if (this.animationFrameId !== null && typeof cancelAnimationFrame !== 'undefined') {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }

    // 清理渲染器
    if (this.renderer) {
      this.renderer.setAnimationLoop(null);
      this.renderer.dispose();

      // 移除渲染器的DOM元素
      if (this.renderer.domElement && this.renderer.domElement.parentNode) {
        this.renderer.domElement.parentNode.removeChild(this.renderer.domElement);
      }
    }

    // 清理纹理资源
    if (this.texture1) {
      if (typeof this.texture1.dispose === "function") this.texture1.dispose();
      this.texture1 = null;
    }
    if (this.texture2) {
      if (typeof this.texture2.dispose === "function") this.texture2.dispose();
      this.texture2 = null;
    }



    // 清理场景中的对象
    if (this.scene) {
      this.scene.dispose();
    }

    // 移除窗口事件监听器
    if (typeof window !== 'undefined') {
      window.removeEventListener('resize', this.handleResize);
    }

    // 清理TWEEN动画
    if (this.sceneObjects && this.sceneObjects.tweens) {
      this.sceneObjects.tweens.forEach(tween => {
        if (tween && typeof tween.stop === 'function') {
          tween.stop();
        }
      });
      this.sceneObjects.tweens = [];
    }

    // 清理多pass
    if (this.shaderPasses && this.shaderPasses.length) {
      this.shaderPasses.forEach((pass) => {
        if (pass && typeof pass.dispose === "function") {
          try {
            pass.dispose();
          } catch (e) {}
        }
      });
      this.shaderPasses = [];
    }
    if (this.shaderPass && typeof this.shaderPass.dispose === "function") {
      try {
        this.shaderPass.dispose();
      } catch (e) {}
    }
    this.shaderPass = null;
    // 清理后处理效果
    if (this.composer) {
      this.composer.dispose();
      this.composer = null;
    }

    this.renderPass = null;

    // 清理引用
    this.scene = null;
    this.camera = null;
    this.renderer = null;
    this.sceneObjects = null;
  }
  
  /**
   * 初始化Three.js核心对象
   * 包括场景、相机和渲染器
   */
  initCoreObjects() {
    if (typeof window !== "undefined") {
      if (!window.innerWidth || !window.innerHeight) {
        window.innerWidth = 600;
        window.innerHeight = 600;
      }
      window.devicePixelRatio = window.devicePixelRatio || 1;
      if (this.scene && this.scene._amgScene && this.scene._amgScene.assetMgr) {
        const inputTexture = this.scene._amgScene.assetMgr.SyncLoad("share://input.texture");
        if (inputTexture && inputTexture.width > 0 && inputTexture.height > 0) {
          window.innerWidth = inputTexture.width;
          window.innerHeight = inputTexture.height;
        }
      }
    }
    this.camera = new THREE.PerspectiveCamera(
      53.1,                                 // 视场角
      window.innerWidth / window.innerHeight, // 纵横比
      0.1,                                // 近平面
      10000                                // 远平面
    );
    this.camera.position.z = 10;  // 设置默认相机位置
    this.scene.add(this.camera);

    // 创建渲染器，启用抗锯齿
    // 当amgScene为null时，创建渲染器
    if (this.scene._amgScene == null) 
    {
      this.renderer = new THREE.WebGLRenderer({ antialias: true });
      this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    }
    if (this.renderer) 
    {
      this.renderer.setSize(window.innerWidth, window.innerHeight);
      this.renderer.setPixelRatio(window.devicePixelRatio);
    }

    // 滑竿列表
    this.sliders = {};

    // 创建TWEEN实例
    this.TWEEN = TWEEN;
    // 自定义缓动函数库：使用方式 this.customEasings.OutIn.Back 等
    this.customEasings = customEasings;

    // 时长 毫秒
    this.Duration = 2000;
  }

  /** 
   * 添加ShaderPass
   * @param {Array} shaderPassConfigs - ShaderPass配置数组
   * @return {void}
   */
  addShaderPass(shaderPassConfigs) {
    if (!Array.isArray(shaderPassConfigs)) {
      shaderPassConfigs = [shaderPassConfigs];
    }

    shaderPassConfigs.forEach(config => {
      const atomicName = config.name;
      const className = atomicName.startsWith('Lumi') ? atomicName.substring(4) : atomicName;
      const shaderPassModule = require('../pp/Lumi' + className + '/' + className + 'ShaderPass.js');
      const ShaderPassClass = shaderPassModule[className + 'ShaderPass'];
      const initConfig = (config && (config.initConfig || config.config || config.params)) || {};
      const shaderPass = new ShaderPassClass(initConfig);
      // console.log('ShaderPass created:', shaderPass, className);
      this.composer.addPass(shaderPass);
      this.shaderPasses.push(shaderPass);
    });
  }

  /**
   * 设置后处理
   * @param {Array} shaderPassConfigs - ShaderPass配置数组
   * @return {void}
  */
  setupPostProcessing(shaderPassConfigs) {
    const { EffectComposer } = require('./EffectComposer.js');
    const { RenderPass } = require('./RenderPass.js');

    // 创建后处理渲染目标
    this.composer = new EffectComposer(this.renderer);
    this.renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(this.renderPass);
    this.shaderPasses = [];

    this.addShaderPass(shaderPassConfigs);
  }

//===begin_pp===
initPostProcessing() {
}
//===end_pp===

  /**
   * 初始化场景
   * 设置基本的Three.js环境，添加渲染器到DOM
   * @param {HTMLElement} container - 放置渲染器的DOM容器
   */
  init(container) {
    if (this.renderer) {
      if (container) {
        container.appendChild(this.renderer.domElement);
      } else if (typeof document !== 'undefined') {
        document.body.appendChild(this.renderer.domElement);
      }
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('resize', () => this.handleResize());
    }
  }

  /**
   * 开始场景动画循环
   * @param {Function} updateCallback - 每帧调用的更新函数
   */
  start(updateCallback) {
    if (this.isAnimating) return;

    this.isAnimating = true;

    // 如果提供了更新回调，使用requestAnimationFrame
    if (updateCallback) {
      const animateFrame = () => {
        if (!this.isAnimating) return;
        updateCallback();
        this.animationFrameId = requestAnimationFrame(animateFrame);
      };

      animateFrame();
    } else {
      // 否则使用Three.js的setAnimationLoop，直接调用update渲染场景
      this.renderer.setAnimationLoop(() => {
        this.update();
      });
    }
  }



  /**
   * 更新场景（由外部动画循环调用）
   * @param {number} timestamp - 当前时间戳
   */
  updateScene(timestamp) {
    // 标记动画开始
    if (!this.isAnimating) {
      this.isAnimating = true;
    }

    // 直接调用默认更新函数，传入时间戳
    this.defaultUpdate(timestamp);
  }

  /**
   * 更新并渲染场景
   * 在每一帧调用，将当前场景通过渲染器绘制到屏幕
   */
  update() {
    if (this.usePostProcessing && this.composer) {
      // 确保composer使用当前活动的相机
      if (this.renderPass) {
        this.renderPass.camera = this.camera;
      }
            
      // 使用后处理效果渲染
      this.composer.render();
    } else if (this.renderer) {
      // 直接渲染场景
      this.renderer.render(this.scene, this.camera);
    }
  }

  /**
   * 窗口大小调整处理
   * 在窗口大小变化时调整相机和渲染器
   */
  handleResize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    if (this.renderer) {
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    }

    // 调整后处理效果的大小
    // if (this.composer) {
    //   this.composer.setSize(window.innerWidth, window.innerHeight);
    // }

    // 如果不在动画循环中，触发一次渲染以更新视图
    if (!this.isAnimating) {
      this.update();
    }
  }

  loadTextures() {
    const textureLoader = new THREE.TextureLoader();
    return Promise.all([
      new Promise(resolve => {
        this.texture1 = textureLoader.load('image/Sample1.jpg', resolve);
        this.texture1.colorSpace = THREE.LinearSRGBColorSpace;
        this.texture1.wrapS = THREE.RepeatWrapping;
        this.texture1.wrapT = THREE.RepeatWrapping;
      }),
        new Promise(resolve => {
        this.texture2 = textureLoader.load('image/Sample2.jpg', resolve);
        this.texture2.colorSpace = THREE.LinearSRGBColorSpace;
        this.texture2.wrapS = THREE.RepeatWrapping;
        this.texture2.wrapT = THREE.RepeatWrapping;
      })
    ]);
  }

  _applyTweenInitialState(tween) {
    if (!tween._propertiesAreSetUp) {
      tween.start(0);
    }
    if (!tween._valuesStart || !tween._valuesEnd) {
      return;
    }
    tween._updateProperties(tween._object, tween._valuesStart, tween._valuesEnd, 0);
    if (typeof tween._onUpdateCallback === 'function') {
      tween._onUpdateCallback(tween._object, 0);
    }
  }

  _applyTweenFinalState(tween) {
    if (!tween._propertiesAreSetUp) {
      tween.start(0);
    }
    if (!tween._valuesStart || !tween._valuesEnd) {
      return;
    }
    tween._updateProperties(tween._object, tween._valuesStart, tween._valuesEnd, 1);
    if (typeof tween._onUpdateCallback === 'function') {
      tween._onUpdateCallback(tween._object, 1);
    }
  }

  /**
   * 根据时间直接设置动画状态（用于时间跳转）
   * @param {number} time - 动画时间（毫秒）
   */
  seekToTime(time) {
    // 标记动画开始
    if (!this.isAnimating) {
      this.isAnimating = true;
    }

    // 限制时间范围
    const clampedTime = Math.max(0, Math.min(time, this.Duration));

    // seek ShaderPass后处理逻辑，该函数已预先定义，无需生成_predef_seekShaderPass实现
    if (this._predef_seekShaderPass) 
    {
      this._predef_seekShaderPass(clampedTime);
    }

    if (!this.sceneObjects.tweens || this.sceneObjects.tweens.length === 0) {
      return;
    }
    
    // 使用逆序遍历 TWEEN，确保正确的属性覆盖优先级
    // 逆序处理：让开始时间晚的tween先处理，开始时间早的tween后处理并覆盖

    let notStartTweens = [];
    let runningTweens = [];
    let finishedTweens = [];

    for (let i = 0; i <= this.sceneObjects.tweens.length - 1; i++) {
      const tween = this.sceneObjects.tweens[i];

      let TweenStartTime = tween._delayTime + 10;
      let TweenEndTime = tween._delayTime + tween._duration;

      // 将tween分为三种，未开始，进行中，已结束  
      // 分到3个列表中

      if (clampedTime <= TweenStartTime) {
        notStartTweens.push({time: TweenStartTime, tween: tween}); 
      }
      else if (clampedTime >= TweenEndTime) {
        finishedTweens.push({time: TweenEndTime, tween: tween});
      } 
      else 
      {
        runningTweens.push(tween);
      }
    }

    // 按照开始时间排序
    notStartTweens.sort((a, b) => b.time - a.time);
    // 按照结束时间排序
    finishedTweens.sort((a, b) => a.time - b.time);

    notStartTweens.forEach(item => {
      this._applyTweenInitialState(item.tween);
    });

    finishedTweens.forEach(item => {
      this._applyTweenFinalState(item.tween);
    });

    runningTweens.forEach(tween => {
      tween.stop();
      tween.start(0);
      tween.update(clampedTime);
    });

    this.update();
  }

//===begin===
/**
 * 初始化一个完整的基本场景（不包含动画循环）
 * 包括相机、场景对象的创建
 * @returns {Object} 场景中的对象引用
 */
setupScene() {
  // 初始化场景对象容器
  this.initSceneObjects();

  // 设置场景背景为深灰色
  this.scene.background = new THREE.Color(0x333333);

  // 创建水滴溶解转场平面
  this.createDropletDissolvePlane();

  // 初始化动画
  this.setupAnimations();

  return this.sceneObjects;
}

/**
 * 初始化场景对象容器
 */
initSceneObjects() {
  this.Duration = 1500; // 设置转场时长为1.5秒
  this.sceneObjects = {
    dropletPlane: null, // 水滴溶解转场平面
    tweens: [] // 存储动画对象
  };

  // 设置相机初始位置
  this.camera.position.set(0, 0, 10.00);
  this.camera.lookAt(0, 0, 0);
}

/**
 * 创建水滴溶解转场平面
 */
createDropletDissolvePlane() {
  // 创建平面几何体
  const geometry = new THREE.PlaneGeometry(10, 10);
  
  // 创建自定义着色器材质
  const material = this.createDropletShaderMaterial();
  material.name = "DropletDissolveMaterial";
  
  // 创建网格对象
  const plane = new THREE.Mesh(geometry, material);
  plane.name = "DropletDissolvePlane";
  plane.position.set(0, 0, 0);
  
  // 添加到场景和场景对象容器
  this.scene.add(plane);
  this.sceneObjects.dropletPlane = plane;
}

/**
 * 创建水滴溶解效果的着色器材质
 * @returns {THREE.ShaderMaterial} 着色器材质
 */
createDropletShaderMaterial() {
  // 确保纹理已加载
  if (!this.texture1 || !this.texture2) {
    console.error("纹理未加载！");
    return new THREE.MeshBasicMaterial({ color: 0xff0000 });
  }

  // 创建着色器材质
  return new THREE.ShaderMaterial({
    uniforms: {
      texture1: { value: this.texture1 },
      texture2: { value: this.texture2 },
      u_seed: { value: 12345 },
      u_dropletCount: { value: 20 },
      u_blurStrength: { value: 0.1 },
      u_progress: { value: 0.0 },
      ratio: { value: 1.0 } // 屏幕宽高比，用于分辨率适配
    },
    vertexShader: `
      varying vec2 vUv;
      
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D texture1;
      uniform sampler2D texture2;
      uniform float u_seed;
      uniform float u_dropletCount;
      uniform float u_blurStrength;
      uniform float u_progress;
      uniform float ratio;
      
      varying vec2 vUv;
      
      // 伪随机函数
      float random(vec2 st) {
          return fract(sin(dot(st.xy, vec2(12.9898, 78.233))) * 43758.5453123);
      }
      
      // 噪声函数
      float noise(vec2 st) {
          vec2 i = floor(st);
          vec2 f = fract(st);
          
          float a = random(i);
          float b = random(i + vec2(1.0, 0.0));
          float c = random(i + vec2(0.0, 1.0));
          float d = random(i + vec2(1.0, 1.0));
          
          vec2 u = f * f * (3.0 - 2.0 * f);
          
          return mix(a, b, u.x) + 
                  (c - a)* u.y * (1.0 - u.x) + 
                  (d - b) * u.x * u.y;
      }
      
      // 分辨率适配函数
      vec2 getAspectCorrectUV(vec2 uv) {
          vec2 aspectUV = uv;
          if (ratio > 1.0) {
              aspectUV.y /= ratio;
              aspectUV.y += (1.0 - 1.0 / ratio) * 0.5;
          } else {
              aspectUV.x *= ratio;
              aspectUV.x += (1.0 - ratio) * 0.5;
          }
          return aspectUV;
      }
      
      // 创建水滴形状
      float createDroplet(vec2 uv, vec2 center, float size, float seed) {
          vec2 aspectUV = getAspectCorrectUV(uv);
          vec2 dist = aspectUV - center;
          
          // 基础圆形
          float circle = length(dist) - size;
          
          // 添加噪声扰动，模拟水滴不规则边缘
          float noiseDisturb = noise(dist * 10.0 + seed) * 0.03;
          circle += noiseDisturb;
          
          return circle;
      }
      
      void main() {
          vec2 aspectUV = getAspectCorrectUV(vUv);
          
          // 采样两张纹理
          vec4 color1 = texture2D(texture1, vUv);
          vec4 color2 = texture2D(texture2, vUv);
          
          // 初始化遮罩值
          float mask = 0.0;
          
          // 创建多个水滴遮罩
          for (float i = 0.0; i < u_dropletCount; i++) {
              // 基于随机种子生成水滴位置和大小
              float dropSeed = u_seed + i;
              vec2 center = vec2(
                  random(vec2(dropSeed, 1.0)),
                  random(vec2(dropSeed, 2.0))
              );
              
              // 计算水滴的扩散进度
              float dropProgress = u_progress + random(vec2(dropSeed, 3.0)) * 0.5 - 0.25;
              dropProgress = clamp(dropProgress, 0.0, 1.0);
              
              // 水滴大小随进度变化
              float size = dropProgress * 0.3;
              
              // 创建水滴形状
              float droplet = createDroplet(aspectUV, center, size, dropSeed);
              
              // 添加到遮罩中（使用max实现叠加效果）
              mask = max(mask, smoothstep(u_blurStrength, 0.0, droplet));
          }
          
          // 混合两张纹理
          gl_FragColor = mix(color1, color2, mask);
      }
    `,
    transparent: true,
    side: THREE.DoubleSide
  });
}

/**
 * 初始化动画
 */
setupAnimations() {
  const { dropletPlane } = this.sceneObjects;
  const duration = this.Duration;

  // 水滴溶解动画
  const startStatus = { progress: 0.0 };
  const endStatus = { progress: 1.0 };
  
  const dissolveTween = new TWEEN.Tween(startStatus)
    .to(endStatus, duration - 100) // 总时长减去前后各50ms的缓冲
    .delay(50) // 延迟50ms开始
    .easing(TWEEN.Easing.Sinusoidal.InOut)
    .onUpdate(obj => {
      if (dropletPlane.material && dropletPlane.material.uniforms) {
        dropletPlane.material.uniforms.u_progress.value = obj.progress;
      }
    })
    .start();
  
  this.sceneObjects.tweens.push(dissolveTween);
  
  // 分辨率适配动画
  const ratioState = { ratio: 1.0 };
  const ratioTween = new TWEEN.Tween(ratioState)
    .to({}, duration)
    .delay(0)
    .onUpdate(() => {
      if(!this.texture1 || !this.texture1.image || !this.texture1.image.width || !this.texture1.image.height){
        dropletPlane.material.uniforms.ratio.value = 1.0;
      }else{
        dropletPlane.material.uniforms.ratio.value = this.texture1.image.width / this.texture1.image.height;
      }
    })
    .start();
  
  this.sceneObjects.tweens.push(ratioTween);
}
//===end===

  /**
   * 默认的场景更新函数，实现轨道交错转场动画
   */
  defaultUpdate(timestamp) {
    // 更新所有TWEEN动画
    if (this.sceneObjects.tweens && this.sceneObjects.tweens.length > 0) {
      this.sceneObjects.tweens.forEach(tween => {
        if (tween && typeof tween.update === 'function') {
          tween.update(timestamp);
        }
      });
    }

    this.update();
  }

 //===Predefined Function Begin===
_predef_addTopCenterBottomStyleBorder(parent, offset, texture, cutoutAreaPosition, cutoutAreaSize) {
    const aspectRatio = this.texture1.image.width / this.texture1.image.height;
    const parentInitScale = parent.scale.y;
    const parentPosition = parent.position;
    const textureWidth = texture.image.width;
    const textureHeight = texture.image.height;
    const geometry = new THREE.PlaneGeometry(10, 10);

    // center
    const textureCenter = texture.clone();
    textureCenter.repeat.set(1, cutoutAreaSize.y / textureHeight);
    textureCenter.offset.set(0, (textureHeight - cutoutAreaPosition.y - cutoutAreaSize.y) / textureHeight);
    
    const materialCenter = new THREE.MeshBasicMaterial({
        map: textureCenter,
        transparent: true,
        opacity: 1,
        premultipliedAlpha: true,
        side: THREE.DoubleSide
    });
    materialCenter.name = 'PlaneCenterMaterial';
    
    const planeCenter = new THREE.Mesh(geometry, materialCenter);
    planeCenter.name = 'PlaneCenter';
    planeCenter.position.set(parentPosition.x + offset.x, parentPosition.y + offset.y, parentPosition.z + offset.z);
    planeCenter.scale.set(parentInitScale * aspectRatio / (cutoutAreaSize.x / textureWidth), parentInitScale, 1);
    
    this.scene.add(planeCenter);
    parent.attach(planeCenter);

    // top
    const textureTop = texture.clone();
    textureTop.repeat.set(1, cutoutAreaPosition.y / textureHeight);
    textureTop.offset.set(0, 1 - cutoutAreaPosition.y / textureHeight);
    
    const materialTop = new THREE.MeshBasicMaterial({
        map: textureTop,
        transparent: true,
        opacity: 1,
        premultipliedAlpha: true,
        side: THREE.DoubleSide
    });
    materialTop.name = 'PlaneTopMaterial';
    
    const scaleXTop = parentInitScale * aspectRatio / (cutoutAreaSize.x / textureWidth);
    const scaleYTop = scaleXTop * cutoutAreaPosition.y / textureWidth;
    
    const planeTop = new THREE.Mesh(geometry, materialTop);
    planeTop.name = 'PlaneTop';
    planeTop.position.set(parentPosition.x + offset.x, parentPosition.y + offset.y + parentInitScale * 10 * 0.5 + scaleYTop * 10 * 0.5, parentPosition.z + offset.z);
    planeTop.scale.set(scaleXTop, scaleYTop, 1);
    
    this.scene.add(planeTop);
    parent.attach(planeTop);

    // bottom
    const textureBottom = texture.clone();
    textureBottom.repeat.set(1, (textureHeight - cutoutAreaPosition.y - cutoutAreaSize.y) / textureHeight);
    textureBottom.offset.set(0, 0);
    
    const materialBottom = new THREE.MeshBasicMaterial({
        map: textureBottom,
        transparent: true,
        opacity: 1,
        premultipliedAlpha: true,
        side: THREE.DoubleSide
    });
    materialBottom.name = 'PlaneBottomMaterial';
    
    const scaleXBottom = parentInitScale * aspectRatio / (cutoutAreaSize.x / textureWidth);
    const scaleYBottom = scaleXBottom * (textureHeight - cutoutAreaPosition.y - cutoutAreaSize.y) / textureWidth;
    
    const planeBottom = new THREE.Mesh(geometry, materialBottom);
    planeBottom.name = 'PlaneBottom';
    planeBottom.position.set(parentPosition.x + offset.x, parentPosition.y + offset.y - parentInitScale * 10 * 0.5 - scaleYBottom * 10 * 0.5, parentPosition.z + offset.z);
    planeBottom.scale.set(scaleXBottom, scaleYBottom, 1);
    
    this.scene.add(planeBottom);
    parent.attach(planeBottom);
}
_predef_loadVideoTexture(path, loop, playbackRate) {
    if (this.scene._amgScene == null) {
        const video = document.createElement('video');
        video.src = path;
        video.muted = true;
        video.loop = loop;
        //video.play();
        video.load();

        // video.style.position = 'absolute';
        // video.style.top = '400px';
        // video.style.left = '0px';
        // video.style.width = '480px';
        // video.style.height = '360px';
        // video.style.zIndex = '100';
        // document.body.appendChild(video);

        const videoTexture = new THREE.VideoTexture(video);
        videoTexture.currentTime = 0;
        videoTexture.playbackRate = playbackRate;

        this.videoTexture = videoTexture;

        return videoTexture;
    } else if (typeof this.scene._amgScene === 'string') {
      return new THREE.Texture();
    } else {
        const texture = new THREE.VideoTexture(path, loop, playbackRate);
        texture.load();
        return texture;
    }
}
_predef_seekVideoTexture(time) {
  if (this.videoTexture != null) {
    const videoTexture = this.videoTexture;
    const video = videoTexture.image;
    if (video.readyState >= 2) {
      const textureProperties = this.renderer.properties.get(videoTexture);
      var newTime = time / 1000 * videoTexture.playbackRate;
      if (newTime < 0) {
        newTime = 0;
      } else if (newTime > video.duration) {
        if (video.loop) {
          newTime = newTime % video.duration;
        } else {
          newTime = video.duration;
        }
      }
      if (textureProperties.__version == videoTexture.version) {
        videoTexture.currentTime = newTime;
        video.currentTime = videoTexture.currentTime;
      }
    }
  }
}
_predef_seekShaderPass(time) {
  if (!('shaderPasses' in this) || this.shaderPasses == null) {
    return;
  }
  this.shaderPasses.forEach(shaderPass => {
    if (shaderPass.constructor.name === 'AnimSeqLoadAndCropBlendShaderPass') {
      if (this.texture1 && this.texture1.image) {
        const ratio = this.texture1.image.width / this.texture1.image.height;
        if (typeof shaderPass.setAspectRatio === 'function') {
          shaderPass.setAspectRatio(ratio);
        }
      }
    }
  })
}//===Predefined Function End===
}

// 导入Three.js库
// module.exports = ScriptScene;

// 导入Three.js 的 wrapper库
exports.ScriptScene = ScriptScene;
