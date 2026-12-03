local Utils = require("common/Utils")
local Helper = require("cc/Helper")
local AEAdapter = require("common/AEAdapter")
local AE = require("AE")

local AEDisplacement = require("effect/AE_Displacement/AEDisplacement")
local AEGaussianBlur = require("effect/AE_GaussianBlur/AEGaussianBlur")
local AEExposure = require("effect/AE_Exposure/AEExposure")
local AESGlow = require("effect/AE_SGlow/AESGlow")


local TRMain = {}
TRMain.__index = TRMain
function TRMain.new ()
    local self =  setmetatable({}, TRMain)
    self.TIME_S = 26/30
    self.TIME_E = 54/30
    self.TIMING = 39/30
    self.AE = AE
    return self
end

function TRMain:create (env, scene)
    local order = 0
    order = Helper.initPipeline(scene, "@Selector", order)
    order = Helper.initPipeline(scene, "@DisplacementR", order)
    order = Helper.initPipeline(scene, "@GaussianBlurR", order)
    order = Helper.initPipeline(scene, "@DisplacementG", order)
    order = Helper.initPipeline(scene, "@GaussianBlurG", order)
    order = Helper.initPipeline(scene, "@DisplacementB", order)
    order = Helper.initPipeline(scene, "@GaussianBlurB", order)
    order = Helper.initPipeline(scene, "@BlendRGB", order)
    order = Helper.initPipeline(scene, "@Exposure", order)
    order = Helper.initPipeline(scene, "@SGlow", order)

    self.rtR = scene.assetMgr:SyncLoad("rt/rtR.rt")
    self.rtG = scene.assetMgr:SyncLoad("rt/rtG.rt")
    self.rtB = scene.assetMgr:SyncLoad("rt/rtB.rt")
    self.rtTmp0 = scene.assetMgr:SyncLoad("rt/rtTmp0.rt")
    self.rtTmp1 = scene.assetMgr:SyncLoad("rt/rtTmp1.rt")

    self.selector = scene:findEntityBy("selector"):getComponent("MeshRenderer").material

    self.displacementR = AEDisplacement:new(scene, "@DisplacementR")
    self.displacementR.quantity = 1
    self.displacementR.complexity = 1
    self.displacementR.evolution = 19

    self.gaussianBlurR = AEGaussianBlur:new(scene, "@GaussianBlurR")
    self.gaussianBlurR.type = self.gaussianBlurR.Type.Both
    self.gaussianBlurR.steps = 1

    self.displacementG = AEDisplacement:new(scene, "@DisplacementG")
    self.displacementG.quantity = 1
    self.displacementG.complexity = 1
    self.displacementG.evolution = 9

    self.gaussianBlurG = AEGaussianBlur:new(scene, "@GaussianBlurG")
    self.gaussianBlurG.type = self.gaussianBlurG.Type.Both
    self.gaussianBlurG.steps = 1

    self.displacementB = AEDisplacement:new(scene, "@DisplacementB")
    self.displacementB.quantity = 1
    self.displacementB.complexity = 1
    self.displacementB.evolution = 3

    self.gaussianBlurB = AEGaussianBlur:new(scene, "@GaussianBlurB")
    self.gaussianBlurB.type = self.gaussianBlurB.Type.Both
    self.gaussianBlurB.steps = 1

    self.blendRGB = scene:findEntityBy("blendRGB"):getComponent("MeshRenderer").material
    self.exposure = AEExposure:new(scene, "@Exposure")
    self.sGlow = AESGlow:new(scene, "@SGlow")
    self.sGlow.widthX = 1
    self.sGlow.widthY = 1
    self.sGlow.quality = 0.2

    self.displacementR.input = self.rtTmp0
    self.displacementR.output = self.rtTmp1
    self.gaussianBlurR.input = self.rtTmp1
    self.gaussianBlurR.output = self.rtR

    self.displacementG.input = self.rtTmp0
    self.displacementG.output = self.rtTmp1
    self.gaussianBlurG.input = self.rtTmp1
    self.gaussianBlurG.output = self.rtG

    self.displacementB.input = self.rtTmp0
    self.displacementB.output = self.rtTmp1
    self.gaussianBlurB.input = self.rtTmp1
    self.gaussianBlurB.output = self.rtB

    self.exposure.input = self.rtTmp0
    self.exposure.output = self.rtTmp1
    self.sGlow.input = self.rtTmp1

    self.ae = AEAdapter:new()
    self.ae:addKeyframes("R", self.AE.R)
    self.ae:addKeyframes("G", self.AE.G)
    self.ae:addKeyframes("B", self.AE.B)
    self.ae:addKeyframes("E", self.AE.E)
end

function TRMain:layout (env, w, h)
    self.rtR.width = w
    self.rtR.height = h
    self.rtG.width = w
    self.rtG.height = h
    self.rtB.width = w
    self.rtB.height = h

    self.rtTmp0.width = w
    self.rtTmp0.height = h
    self.rtTmp1.width = w
    self.rtTmp1.height = h

    self.displacementR:layout(w, h, w, h)
    self.gaussianBlurR:layout(w, h, w, h)
    self.displacementG:layout(w, h, w, h)
    self.gaussianBlurG:layout(w, h, w, h)
    self.displacementB:layout(w, h, w, h)
    self.gaussianBlurB:layout(w, h, w, h)
    self.exposure:layout(w, h, w, h)
    self.sGlow:layout(w, h, w, h)
end

function TRMain:update (env, tex0, tex1, t)

    local elapsed = Utils.mix(self.TIME_S, self.TIME_E, t)
    local inputTex = elapsed < self.TIMING and tex0 or tex1

    self.selector:setTex("u_tex", inputTex)

    self.displacementR.size = self.ae:get("R/ADBE IE-92959d1fb849aa97f8ff858-0001_2", elapsed)[1] * 0.01
    self.gaussianBlurR.intensity = self.ae:get("R/ADBE IE-f27e10b94d011bf31c57ec1-0002_25", elapsed)[1]

    self.displacementG.size = self.ae:get("G/ADBE IE-92959d1fb849aa97f8ff858-0001_2", elapsed)[1] * 0.01
    self.gaussianBlurG.intensity = self.ae:get("G/ADBE IE-f27e10b94d011bf31c57ec1-0002_25", elapsed)[1]

    self.displacementB.size = self.ae:get("B/ADBE IE-92959d1fb849aa97f8ff858-0001_2", elapsed)[1] * 0.01
    self.gaussianBlurB.intensity = self.ae:get("B/ADBE IE-f27e10b94d011bf31c57ec1-0002_25", elapsed)[1]

    self.exposure.intensity = self.ae:get("E/ADBE Exposure2-0003_4", elapsed)[1]
    self.sGlow.brightness = self.ae:get("E/ADBE IE-6bef21f3d8718ceb19fdaaf-0001_26", elapsed)[1]
    self.sGlow.threshold = self.ae:get("E/ADBE IE-6bef21f3d8718ceb19fdaaf-0003_28", elapsed)[1]
    self.sGlow.glowWidth = self.ae:get("E/ADBE IE-6bef21f3d8718ceb19fdaaf-0005_30", elapsed)[1] * 0.01
    self.sGlow.widthR = self.ae:get("E/ADBE IE-6bef21f3d8718ceb19fdaaf-0008_33", elapsed)[1]
    self.sGlow.widthG = self.ae:get("E/ADBE IE-6bef21f3d8718ceb19fdaaf-0009_34", elapsed)[1]
    self.sGlow.widthB = self.ae:get("E/ADBE IE-6bef21f3d8718ceb19fdaaf-0010_35", elapsed)[1]

    self.displacementR:update()
    self.gaussianBlurR:update()
    self.displacementG:update()
    self.gaussianBlurG:update()
    self.displacementB:update()
    self.gaussianBlurB:update()
    self.exposure:update()
    self.sGlow:update()
end

function TRMain:tr (x)
    return ((self.RENDER_RATIO - 1) * 0.5 + x) / self.RENDER_RATIO
end

return TRMain