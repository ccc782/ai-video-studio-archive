local Class = require("common/Class")

---@class AESGlow
---@field input Texture2D
---@field output RenderTexture
---@field brightness number [0, 50]
---@field threshold number [0, 1]
---@field thresholdAddColor Vector3f
---@field glowColor Vector3f
---@field glowWidth number [0, 1]
---@field widthX number [0, 5]
---@field widthY number [0, 5]
---@field widthR number [0, 5]
---@field widthG number [0, 5]
---@field widthB number [0, 5]
---@field combine number [Screen, Add, Mult, Difference, Overlay]
---@field edgeMode number [Transparent, Reflect]
---@field glowFromAlpha number [0, 1]
---@field glowUnderSource number [0, 1]
---@field sourceOpacity number [0, 1]
---@field bgTexture Texture2D
---@field lightBackground number [0, 1]
---@field bgBrightness number [0, 1]
---@field quality number [0, 1]
local AESGlow = Class:extend()
AESGlow.Combine = {
    Screen = 0, Add = 1, Mult = 2, Difference = 3, Overlay = 4
}
AESGlow.EdgeMode = {
    Transparent = 0, Reflect = 1
}


---@param scene Scene
---@param pipeline string
function AESGlow:constructor (scene, pipeline)
    local root = scene:findEntityBy(pipeline)

    self.matMask = root:searchEntity("adjustGlowMask"):getComponent("MeshRenderer").material
    self.matBlurH1 = root:searchEntity("adjustGlowBlurH1"):getComponent("MeshRenderer").material
    self.matBlurV1 = root:searchEntity("adjustGlowBlurV1"):getComponent("MeshRenderer").material
    self.matBlurH2 = root:searchEntity("adjustGlowBlurH2"):getComponent("MeshRenderer").material
    self.matBlurV2 = root:searchEntity("adjustGlowBlurV2"):getComponent("MeshRenderer").material
    self.matBlend = root:searchEntity("adjustGlowBlend"):getComponent("MeshRenderer").material
    self.outCamera = root:searchEntity("camera_adjustGlowBlend"):getComponent("Camera")
    self.rt0 = root:searchEntity("camera_adjustGlowBlurH1"):getComponent("Camera").renderTexture
    self.rt1 = root:searchEntity("camera_adjustGlowBlurV1"):getComponent("Camera").renderTexture
    self.rt2 = root:searchEntity("camera_adjustGlowBlurV2"):getComponent("Camera").renderTexture

    self.threshold = 0.5
    self.thresholdAddColor = Amaz.Vector3f(0, 0, 0)
    self.glowWidth = 0.1
    self.widthX = 1.
    self.widthY = 1.
    self.widthR = 1.
    self.widthG = 1.2
    self.widthB = 1.4
    self.brightness = 2.
    self.glowColor = Amaz.Vector3f(1, 1, 1)
    self.combine = self.Combine.Screen
    self.edgeMode = self.EdgeMode.Reflect
    self.glowFromAlpha = 0.
    self.glowUnderSource = 0.
    self.sourceOpacity = 1.
    self.bgTexture = nil
    self.lightBackground = 0.0
    self.bgBrightness = 1.0
    self.quality = 0.2
end

---@param rw number
---@param rh number
function AESGlow:layout (rw, rh, vw, vh)
    if vw > 360 then
        self.h = vh / vw * 360
        self.w = 360
    else
        self.w = vw
        self.h = vh
    end
    self.rt0.width = self.w
    self.rt0.height = self.h
    self.rt1.width = self.w
    self.rt1.height = self.h
    self.rt2.width = self.w
    self.rt2.height = self.h
end

function AESGlow:update ()
    self.matMask:setFloat("glowFromAlpha", self.glowFromAlpha)
    self.matMask:setFloat("threshold", self.threshold)
    self.matMask:setVec3("color", self.thresholdAddColor)

    local w = self.w
    local radius = self.glowWidth * w
    local widthXR = (radius * self.widthX * self.widthR)
    local widthXG = (radius * self.widthX * self.widthG)
    local widthXB = (radius * self.widthX * self.widthB)
    local widthYR = (radius * self.widthY * self.widthR)
    local widthYG = (radius * self.widthY * self.widthG)
    local widthYB = (radius * self.widthY * self.widthB)
    local colorRadiusX = Amaz.Vector3f(widthXR, widthXG, widthXB)
    local colorRadiusY = Amaz.Vector3f(widthYR, widthYG, widthYB)
    self.matBlurH1:setVec3("ColorRadius", colorRadiusX)
    self.matBlurV1:setVec3("ColorRadius", colorRadiusY)
    self.matBlurH1:setFloat("MaxRadius", 10+math.floor(100*self.quality)) -- w / 2
    self.matBlurV1:setFloat("MaxRadius", 10+math.floor(100*self.quality)) -- h / 2
    self.matBlurH2:setVec3("ColorRadius", colorRadiusX)
    self.matBlurV2:setVec3("ColorRadius", colorRadiusY)
    self.matBlurH2:setFloat("MaxRadius", 10+100*self.quality) -- w / 2
    self.matBlurV2:setFloat("MaxRadius", 10+100*self.quality) -- h / 2
    local colorSigmaX = colorRadiusX / 2.4
    local colorSigmaY = colorRadiusY / 2.4
    colorSigmaX.x = math.pow(colorSigmaX.x, 2) * 2.0
    colorSigmaX.y = math.pow(colorSigmaX.y, 2) * 2.0
    colorSigmaX.z = math.pow(colorSigmaX.z, 2) * 2.0
    colorSigmaY.x = math.pow(colorSigmaY.x, 2) * 2.0
    colorSigmaY.y = math.pow(colorSigmaY.y, 2) * 2.0
    colorSigmaY.z = math.pow(colorSigmaY.z, 2) * 2.0
    self.matBlurH1:setVec3("ColorSigma", colorSigmaX)
    self.matBlurV1:setVec3("ColorSigma", colorSigmaY)
    self.matBlurH1:setFloat("threshold", self.threshold)
    self.matBlurV1:setFloat("threshold", self.threshold)
    self.matBlurH1:setInt("edgeMode", self.edgeMode)
    self.matBlurV1:setInt("edgeMode", self.edgeMode)
    self.matBlurH2:setVec3("ColorSigma", colorSigmaX)
    self.matBlurV2:setVec3("ColorSigma", colorSigmaY)
    self.matBlurH2:setFloat("threshold", self.threshold)
    self.matBlurV2:setFloat("threshold", self.threshold)
    self.matBlurH2:setInt("edgeMode", self.edgeMode)
    self.matBlurV2:setInt("edgeMode", self.edgeMode)
    self.matBlend:setFloat("brightness", self.brightness)
    self.matBlend:setFloat("threshold", self.threshold)
    self.matBlend:setVec3("GlowColor", self.glowColor)
    self.matBlend:setInt("combine", self.combine)
    self.matBlend:setFloat("glowUnderSource", self.glowUnderSource)
    self.matBlend:setFloat("sourceOpacity", self.sourceOpacity)
    if self.bgTexture then
        self.matBlend:setInt("hasBgTex", 1)
        self.matBlend:setTex("bgTexture", self.bgTexture)
        self.matBlend:setVec2("bgTextureSize", Amaz.Vector2f(self.bgTexture.width, self.bgTexture.height))
    else
        self.matBlend:setInt("hasBgTex", 0)
    end
    self.matBlend:setFloat("lightBackground", self.lightBackground)
    self.matBlend:setFloat("bgBrightness", self.bgBrightness)
end


AESGlow.getters.input = function (self)
    return self.matMask:getTex("inputTexture")
end
AESGlow.setters.input = function (self, v)
    self.matMask:setTex("inputTexture", v)
    self.matBlend:setTex("inputTexture", v)
end


AESGlow.getters.output = function (self)
    return self.outCamera.renderTexture
end
AESGlow.setters.output = function (self, v)
    self.outCamera.renderTexture = v
end


return AESGlow