local isEditor = (Amaz.Macros and Amaz.Macros.EditorSDK) and true or false
local exports = exports or {}
local LumiFaceFillSticker = LumiFaceFillSticker or {}
LumiFaceFillSticker.__index = LumiFaceFillSticker
---@class LumiFaceFillSticker : ScriptComponent
---@field faceMode string [UI(Option={"Video", "Image", "ImageSlow"})]
---@field faceDetectInterval int [UI(Range={1, 24})]
---@field faceSmoothLevel number [UI(Range={0.1, 1.0}, Drag)]
---@field offsetUV Vector2f
---@field scaleUV Vector2f
---@field rotateUV number [UI(Range={-180, 180}, Drag)]
---@field size number [UI(Range={0., 1.5}, Drag)]
---@field maskImageTex Texture
---@field InputTex Texture
---@field OutputTex Texture

local AE_EFFECT_TAG = 'AE_EFFECT_TAG LumiTag'

local function createRenderTexture(width, height, filterMag, filterMin)
    local rt = Amaz.RenderTexture()
    rt.width = width
    rt.height = height
    rt.depth = 1
    rt.filterMag = filterMag or Amaz.FilterMode.LINEAR
    rt.filterMin = filterMin or Amaz.FilterMode.LINEAR
    rt.filterMipmap = Amaz.FilterMipmapMode.NONE
    rt.attachment = Amaz.RenderTextureAttachment.NONE
    return rt
end

local function updateTexSize(rt, width, height)
    if rt == nil or width <= 0 or height <= 0 then
        return
    end
    if rt.width ~= width or rt.height ~= height then
        rt.width = width
        rt.height = height
    end
end

local function setRenderTexture(camera, rt)
    if rt then
        camera.renderTexture = rt
    end
end

function LumiFaceFillSticker.new(construct, ...)
    local self = setmetatable({}, LumiFaceFillSticker)

    self.__lumi_type = "lumi_obj"
    self.__lumi_rt_pingpong_type = "custom"

    self.faceMode = "Video"
    self.faceModeQuery = {
        ["Video"] = 131072,
        ["Image"] = 262144
    }
    self.faceDetectInterval = 24
    self.faceSmoothLevel = 1.0
    self.offsetUV = Amaz.Vector2f(0.5, 0.5)
    self.scaleUV = Amaz.Vector2f(1, 1)
    self.rotateUV = 0
    self.size = 1.0

    self.maskImageTex = nil
    self.InputTex = nil
    self.OutputTex = nil
    return self
end

function LumiFaceFillSticker:setEffectAttr(key, value, comp)
    local function _setEffectAttr(_key, _value, _force)
        if _force or self[_key] ~= nil then
            self[_key] = _value
            if comp and comp.properties ~= nil then
                comp.properties:set(_key, _value)
            end
        end
    end

    _setEffectAttr(key, value)
end

function LumiFaceFillSticker:onStart(comp)
    self.entity = comp.entity
    self.TAG = AE_EFFECT_TAG .. ' ' .. self.entity.name
    Amaz.LOGI(self.TAG, 'onStart')
    self.camTexture = self.entity:searchEntity("CamTexture"):getComponent("Camera")
    self.matTexture = self.entity:searchEntity("PassTexture"):getComponent("MeshRenderer").material

    self.faceCamera = self.entity:searchEntity("FaceCamera"):getComponent("Camera")
    self.qingyanFace = self.entity:searchEntity("QingyanFace"):getComponent("MeshRenderer").material

    self.faceTex = createRenderTexture(self.OutputTex.width, self.OutputTex.height)
end

function LumiFaceFillSticker:onUpdate(comp, deltaTime)
    setRenderTexture(self.camTexture, self.faceTex)
    setRenderTexture(self.faceCamera, self.OutputTex)

    self.matTexture:setTex("u_inputTexture", self.maskImageTex)
    self.matTexture:setFloat("u_rotateUV", math.rad(self.rotateUV))
    self.matTexture:setVec2("u_offsetUV", Amaz.Vector2f(self.offsetUV.x, self.offsetUV.y))
    self.matTexture:setVec2("u_scaleUV", Amaz.Vector2f(self.scaleUV.x * self.size, self.scaleUV.y * self.size))

    self.qingyanFace:setTex("u_imageTexture", self.faceTex)

    local result = Amaz.Algorithm.getAEAlgorithmResult()
    local graphName = self.entity.scene:getEffectName()
    local algoNodeName_face = (self.algoSlot == 0) and 'face_0' or 'face_1'
    if graphName == '' then
        graphName = "AE2Effect"
    end

    if result ~= nil then
        Amaz.Algorithm.setAlgorithmParamInt(graphName, algoNodeName_face, "face_detect_mode",
            self.faceModeQuery[self.faceMode])
        Amaz.Algorithm.setAlgorithmParamInt(graphName, algoNodeName_face, "face_detect_interval",
            self.faceDetectInterval)
        Amaz.Algorithm.setAlgorithmParamFloat(graphName, algoNodeName_face, "face_base_smooth_level",
            self.faceSmoothLevel)
    end
end

exports.LumiFaceFillSticker = LumiFaceFillSticker
return exports
