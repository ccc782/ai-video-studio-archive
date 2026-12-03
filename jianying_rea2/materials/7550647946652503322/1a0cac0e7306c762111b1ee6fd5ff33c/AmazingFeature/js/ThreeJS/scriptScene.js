const TWEEN = require("./tween");
const THREE = require("./three-amg-wrapper").THREE;

class ScriptScene {
  constructor(amgScene = null, container = null) {
    if (amgScene) {
      this.scene = new THREE.Scene;
      this.scene._amgScene = amgScene;
    } else {
      this.scene = new THREE.Scene;
    }
    this.camera = null;
    this.renderer = null;
    this.scene.background = new THREE.Color(3355443);
    this.isAnimating = false;
    this.animationFrameId = null;
    this.sceneObjects = null;
    this.texture1 = null;
    this.texture2 = null;
    this.initCoreObjects();
    if (container) {
      this.init(container);
    }
  }

  destroy() {
    this.isAnimating = false;
    if (this.animationFrameId !== null && typeof cancelAnimationFrame !== "undefined") {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }
    if (this.renderer) {
      this.renderer.setAnimationLoop(null);
      this.renderer.dispose();
      if (this.renderer.domElement && this.renderer.domElement.parentNode) {
        this.renderer.domElement.parentNode.removeChild(this.renderer.domElement);
      }
    }
    if (this.scene) {
      this.scene.dispose();
    }
    if (typeof window !== "undefined") {
      window.removeEventListener("resize", this.handleResize);
    }
    if (this.sceneObjects && this.sceneObjects.tweens) {
      this.sceneObjects.tweens.forEach(tween => {
        if (tween && typeof tween.stop === "function") {
          tween.stop();
        }
      });
      this.sceneObjects.tweens = [];
    }
    this.scene = null;
    this.camera = null;
    this.renderer = null;
    this.sceneObjects = null;
  }

  initCoreObjects() {
    window.innerWidth = 600;
    window.innerHeight = 600;
    window.devicePixelRatio = 1;
    this.camera = new THREE.PerspectiveCamera(53.1, window.innerWidth / window.innerHeight, .1, 1e4);
    this.camera.position.z = 10;
    this.scene.add(this.camera);
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(window.devicePixelRatio);
    this.TWEEN = TWEEN;
    this.Duration = 2e3;
  }

  init(container) {
    if (container) {
      container.appendChild(this.renderer.domElement);
    } else if (typeof document !== "undefined") {
      document.body.appendChild(this.renderer.domElement);
    }
    if (typeof window !== "undefined") {
      window.addEventListener("resize", () => this.handleResize());
    }
  }

  start(updateCallback) {
    if (this.isAnimating) return;
    this.isAnimating = true;
    if (updateCallback) {
      const animateFrame = () => {
        if (!this.isAnimating) return;
        updateCallback();
        this.animationFrameId = requestAnimationFrame(animateFrame);
      };
      animateFrame();
    } else {
      this.renderer.setAnimationLoop(() => {
        this.update();
      });
    }
  }

  updateScene(timestamp) {
    if (!this.isAnimating) {
      this.isAnimating = true;
    }
    this.defaultUpdate(timestamp);
  }

  update() {
    this.renderer.render(this.scene, this.camera);
  }

  handleResize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    if (!this.isAnimating) {
      this.update();
    }
  }

  loadTextures() {
    const textureLoader = new THREE.TextureLoader;
    return Promise.all([
      new Promise(resolve => {
        this.texture1 = textureLoader.load("image/Sample1.jpg", resolve);
        this.texture1.colorSpace = THREE.SRGBColorSpace;
      }),
      new Promise(resolve => {
        this.texture2 = textureLoader.load("image/Sample2.jpg", resolve);
        this.texture2.colorSpace = THREE.SRGBColorSpace;
      })
    ]);
  }

  seekToTime(time) {
    if (!this.isAnimating) {
      this.isAnimating = true;
    }
    const clampedTime = Math.max(0, Math.min(time, this.Duration));
    if (!this.sceneObjects.tweens || this.sceneObjects.tweens.length === 0) {
      return;
    }
    let notStartTweens = [];
    let runningTweens = [];
    let finishedTweens = [];
    
    for (let i = 0; i <= this.sceneObjects.tweens.length - 1; i++) {
      const tween = this.sceneObjects.tweens[i];
      let TweenStartTime = tween._delayTime + 10;
      let TweenEndTime = tween._delayTime + tween._duration;
      if (clampedTime <= TweenStartTime) {
        notStartTweens.push({ time: TweenStartTime, tween: tween });
      } else if (clampedTime >= TweenEndTime) {
        finishedTweens.push({ time: TweenEndTime, tween: tween });
      } else {
        runningTweens.push(tween);
      }
    }
    
    notStartTweens.sort((a, b) => b.time - a.time);
    finishedTweens.sort((a, b) => a.time - b.time);
    
    notStartTweens.forEach((item, index) => {
      let tween = item.tween;
      tween.start(0);
      tween.update(tween._delayTime + 2 + index * .04);
    });
    
    finishedTweens.forEach(item => {
      let tween = item.tween;
      tween.start(0);
      tween.update(tween._delayTime + tween._duration + 2);
    });
    
    runningTweens.forEach(tween => {
      tween.start(0);
      tween.update(clampedTime);
    });
  }

  setupScene() {
    this.initSceneObjects();
    this.scene.background = new THREE.Color(0);
    this.createImagePlanes();
    this.camera.position.set(0, 0, 10);
    this.camera.lookAt(0, 0, 0);
    this.setupAnimations();
    return this.sceneObjects;
  }

  initSceneObjects() {
    this.sceneObjects = {
      planes: [],
      planesGroup: null,
      tweens: []
    };
    this.Duration = 2e3;
  }

  createImagePlanes() {
    const planesGroup = new THREE.Group;
    planesGroup.name = "PlanesGroup";
    this.scene.add(planesGroup);
    this.sceneObjects.planesGroup = planesGroup;
    
    const planeGeometry = new THREE.PlaneGeometry(10, 10);
    const material1 = new THREE.MeshBasicMaterial({ map: this.texture1, side: THREE.DoubleSide });
    material1.name = "Material_Image1";
    const material2 = new THREE.MeshBasicMaterial({ map: this.texture2, side: THREE.DoubleSide });
    material2.name = "Material_Image2";
    
    const planePositions = [
      { x: 0, material: material1, name: "MainPlane" },
      { x: -10, material: material2, name: "RightPlane1" },
      { x: -20, material: material1, name: "RightPlane2" },
      { x: -30, material: material2, name: "RightPlane3" },
      { x: -40, material: material1, name: "RightPlane4" },
      { x: -50, material: material2, name: "RightPlane5" },
      { x: -60, material: material1, name: "RightPlane6" },
    //   { x: -70, material: material2, name: "RightPlane7" },
      { x: -70, material: material2, name: "TargetPlane" }
    ];
    
    planePositions.forEach((planeInfo, index) => {
      const plane = new THREE.Mesh(planeGeometry, planeInfo.material);
      plane.name = planeInfo.name;
      plane.position.set(planeInfo.x, 0, 0);
      planesGroup.add(plane);
      this.sceneObjects.planes.push(plane);
      if (index === 0) {
        this.sceneObjects.mainPlane = plane;
      } else if (index === planePositions.length - 1) {
        this.sceneObjects.targetPlane = plane;
      }
    });
  }

  setupAnimations() {
    const duration = this.Duration;
    const tweens = this.sceneObjects.tweens;
    const initialPlanePositions = this.sceneObjects.planes.map(plane => ({
      plane: plane,
      initialX: plane.position.x
    }));
    
    const cameraZoomOut = { z: this.camera.position.z };
    const cameraZoomOutTween = new TWEEN.Tween(cameraZoomOut)
      .to({ z: cameraZoomOut.z + 20 }, duration * .3)
      .easing(TWEEN.Easing.Exponential.InOut)
      .onUpdate(() => {
        this.camera.position.z = cameraZoomOut.z;
      })
      .start();
    tweens.push(cameraZoomOutTween);
    
    const planesMovement = { progress: 0 };
    const planesMoveDistance = 70;
    const planesMoveTween = new TWEEN.Tween(planesMovement)
      .to({ progress: 1 }, duration * .5)
      .delay(duration * .2)
      .easing(TWEEN.Easing.Sinusoidal.InOut)
      .onUpdate(() => {
        initialPlanePositions.forEach(({ plane, initialX }) => {
          plane.position.x = initialX + planesMovement.progress * planesMoveDistance;
        });
      })
      .start();
    tweens.push(planesMoveTween);
    
    const cameraZoomIn = { z: cameraZoomOut.z + 20 };
    const cameraZoomInTween = new TWEEN.Tween(cameraZoomIn)
      .to({ z: this.camera.position.z }, duration * .4)
      .delay(duration * .6)
      .easing(TWEEN.Easing.Exponential.InOut)
      .onUpdate(() => {
        this.camera.position.z = cameraZoomIn.z;
        this.camera.lookAt(0, 0, 0);
      })
      .start();
    tweens.push(cameraZoomInTween);
  }

  defaultUpdate(timestamp) {
    if (this.sceneObjects.tweens && this.sceneObjects.tweens.length > 0) {
      this.sceneObjects.tweens.forEach(tween => {
        if (tween && typeof tween.update === "function") {
          tween.update(timestamp);
        }
      });
    }
    this.update();
  }
}

exports.ScriptScene = ScriptScene;