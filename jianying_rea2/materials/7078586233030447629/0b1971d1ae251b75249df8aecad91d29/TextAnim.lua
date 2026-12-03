local util = nil ---@class Util

local exports = exports or {}
local TextAnim = TextAnim or {}
TextAnim.__index = TextAnim
---@class TextAnim : ScriptComponent
---@field autoplay boolean
---@field isBlur boolean
---@field duration number
---@field curTime number
---@field progress number [UI(Range={0, 1}, Slider)]
---@field blurStep number
---@field angle number
---@field rotation Vector3f
---@field movement Vector3f
---@field movementInfo Vector4f
---@field blurInfo Vector4f
---@field blurProgressBezier Vector4f

local function print(f,b)
    Amaz.LOGI("lrc "..tostring(f), tostring(b))
end

local function getRootDir()
    local rootDir = nil
    if rootDir == nil then
        local str = debug.getinfo(2, "S").source
        rootDir = str:match("@?(.*/)")
    end
    return rootDir
end

function TextAnim.new(construct, ...)
    local self = setmetatable({}, TextAnim)

    -- online attr
    self.duration = 0
    self.curTime = 0

    self.sharedMaterial = nil
	self.materials = nil
    self.renderer = nil
    self.isVertical = 0.0
    self.first = true

    -- Editor about ---
    self.autoplay = false
    self.isBlur = true
    self.duration = 2

    -- Runtime ---
    self.progress = 0

    -- Init Attr ----
    self.blurStep = 3
    self.angle = 3
    self.rotation = Amaz.Vector3f(0,0,0)
    self.movement = Amaz.Vector3f(0,0,0)
    self.movementInfo = Amaz.Vector4f(0,0.5,4,1)
    self.blurInfo = Amaz.Vector4f(0,0.2,4,1)
    self.blurProgressBezier = Amaz.Vector4f(.22, .12, .88, .08)

    self:registerParams("blurInfo", "vec4")
    self:registerParams("angle", "float")
    self:registerParams("blurProgressBezier", "vec4")
    self:registerParams("movementInfo", "vec4")

    if construct and TextAnim.constructor then TextAnim.constructor(self, ...) end
    return self
end

function TextAnim:registerParams(_name, _type)
    local _data = self[_name]
    if util == nil then
        util = includeRelativePath("Util")
        util.registerRootDir(getRootDir())
    end
    util.registerParams(_name, _data, _type)
end

function TextAnim:constructor()

end

function TextAnim:transInitial(trans)
    if trans then
        trans.localPosition = Amaz.Vector3f(0,0,0)
        trans.localScale = Amaz.Vector3f(1,1,1)
        trans.localEulerAngle = Amaz.Vector3f(0,0,0)
    end
end

function TextAnim:onStart(comp) 
    EffectSdk.LOG_LEVEL(8, "lrc ========>>: onstart "..tostring(0))
    if util == nil then
        util = includeRelativePath("Util")
        util.registerRootDir(getRootDir())
    end

    self.entity = comp.entity
	self.text = comp.entity:getComponent("SDFText")
    if self.text == nil then
        local text = comp.entity:getComponent('Text')
        if text ~= nil then
			self.text = comp.entity:addComponent('SDFText')
            self.text:setTextWrapper(text)
        end
    end
    self.trans = comp.entity:getComponent("Transform")
	self.transParent = self.trans.parent

    self.renderer = nil
	if self.text ~= nil then
		self.renderer = comp.entity:getComponent("MeshRenderer")
	else
		self.renderer = comp.entity:getComponent("Sprite2DRenderer")
	end

    self:transInitial(self.trans)

    self.first = true
    self.progress = 0
    if Amaz.Macros and Amaz.Macros.EditorSDK then
    else
        self:ReadFromJson()
    end

    -- self:seek(0)
end

function TextAnim:initAnim()
    self.text.renderToRT = true
    local materials = Amaz.Vector()
    local InsMaterials = nil
    if self.sharedMaterial then
        InsMaterials = self.sharedMaterial:instantiate()
    else
        InsMaterials = self.renderer.material
    end
    materials:pushBack(InsMaterials)
    self.materials = materials
    self.renderer.materials = self.materials

    if Amaz.Macros and Amaz.Macros.EditorSDK then
    else
        self:ReadFromJson()
    end
    self.text.renderToRT = true

    local rect = self.text.rect
    local w = Amaz.BuiltinObject.getOutputTextureWidth()
    local h = Amaz.BuiltinObject.getOutputTextureHeight()
    local rightup = Amaz.Vector2f(rect.width/w, rect.height/h)
    local leftdown = Amaz.Vector2f(rect.x/w, rect.y/h)
    self:transInitial(self.trans)
    self.trans.localPosition = Amaz.Vector3f(rightup.x, rightup.y, 0)
    self.anchor_mat = self.trans:getWorldMatrix()
    self:transInitial(self.trans)

    self.curve = includeRelativePath("AETools"):new(util)
    self.curve:addKeyFrameInfo({0, 16.6666}, {-0.0007, 57.2604}, 0, 77)
    self.curve:addKeyFrameInfo({-0.00011, 17.9937}, {-0.0008, 25.363}, 4, -24)
    self.curve:addKeyFrameInfo({-0.0003, 47.846}, {0, 33.3333}, 7, 10)
    self.curve:addKeyFrameInfo({-130.99888, 71.97468}, {-133.34241, 20.18391}, 9, -4)
    self.curve:addKeyFrameInfo({0, 40.75513}, {-0.0007, 4.30777}, 11, 1)
    self.curve:addKeyFrameInfo({-0.0007, 32.09104}, {0, 0.01}, 12.5, 0)
end

local function randVal(val, perc)
    return math.random() * val * perc + val * (1-perc)
end

function TextAnim:onUpdate(comp, time)
    if Amaz.Macros and Amaz.Macros.EditorSDK then
        self.curTime = self.curTime + time
        self:seek(self.curTime)
    end
end

---@function [UI(Button="generate json file")]
function TextAnim:CreateJsonFile()
    Amaz.LOGI("lrc", "CreateJsonFile")

    for k,v in pairs(util.getRegistedParams()) do
        if self[k] == nil then
            Amaz.LOGE("lrc ERROR!!!", "no registed value called : "..tostring(k))
        else
            util.setRegistedVal(k, self[k])
        end
    end
    util.CreateJsonFile("data_val.json")
end

---@function [UI(Button="read from json file")]
function TextAnim:ReadFromJson()
    Amaz.LOGI("lrc readfrom json", "read from json")
    local t = util.ReadFromJson("data_val.json")
    for k,v in pairs(t) do 
        self[k] = v
    end
end

local function movement_curve(val)
    local x = val
    local sin = math.sin((x+0.5)*math.pi)
    local exp = math.exp(-x)
    return sin * exp
end

function TextAnim:setMovement()
    local rect = self.text.rect
    local w = Amaz.BuiltinObject.getOutputTextureWidth()
    local h = Amaz.BuiltinObject.getOutputTextureHeight()
    local rightup = Amaz.Vector2f(rect.width/w, rect.height/h)
    local leftdown = Amaz.Vector2f(rect.x/w, rect.y/h)

    local progress = self.progress
    local x = movement_curve(8*progress) * 0.5 + 0.5  -- [-1,1]
    
    self.movement = Amaz.Vector3f(
        util.mix(-rightup.x, rightup.x, x),
        util.mix(-rightup.y, rightup.y, x),
        0
    )

    self.trans.localPosition = self.movement
end

function TextAnim:setAnchor()
    local rect = self.text.rect
    local w = Amaz.BuiltinObject.getOutputTextureWidth() * 0.5
    local h = Amaz.BuiltinObject.getOutputTextureHeight() * 0.5
    local leftdown = Amaz.Vector2f(
        rect.x/w * w/h, 
        rect.y/h
    )

    local ori_pos = self.trans.localPosition:copy()
    local ori_scale = self.trans.localScale:copy()
    local ori_euler = self.trans.localEulerAngle:copy()

    local anchor_point = Amaz.Vector2f(leftdown.x * 2.5, leftdown.y * 0.5)
    -- anchor_point = Amaz.Vector2f(0,0)

    -- father's model matrix must be transformed to world space
    self.trans.localPosition = Amaz.Vector3f(
        ori_pos.x + anchor_point.x, 
        ori_pos.y + anchor_point.y, 
        ori_pos.z)
    self.materials:get(0):setMat4("father_model", self.trans:getWorldMatrix())

    -- child's model matrix caculate in local space
    self.trans.localPosition = Amaz.Vector3f(
        ori_pos.x-anchor_point.x, 
        ori_pos.y-anchor_point.y, 
        ori_pos.z)
    self.trans.localScale = Amaz.Vector3f(1,1,1)
    self.trans.localEulerAngle = Amaz.Vector3f(0,0,0)
    self.materials:get(0):setMat4("local_model", self.trans.localMatrix)

    self.trans.localPosition = ori_pos
    self.trans.localScale = ori_scale
    self.trans.localEulerAngle = ori_euler
end

function TextAnim:setRotation()
    local progress = util.remap01(self.movementInfo.x, self.movementInfo.y, self.progress)

    self.rotation = Amaz.Vector3f(0,0, self.curve:getCurPartVal(progress))
    
    self.trans.localEulerAngle = self.rotation

end

function TextAnim:seek(time)
    Amaz.LOGE("lrc seek 1", tostring(self.trans.localEulerAngle))
    EffectSdk.LOG_LEVEL(8, "lrc ========>>: seek "..tostring(time))
    if self.first then
        self.second = self.first
        self:initAnim()
        self.first = false
        self.materials:get(0):setFloat("first_frame", 0.)
        -- self:transInitial()
        -- self.trans.localEulerAngle = Amaz.Vector3f(0, 0, 70)
    else
        self.materials:get(0):setFloat("first_frame", 0.)
    end


    if Amaz.Macros and Amaz.Macros.EditorSDK then
        if self.autoplay then
            self.progress = time % self.duration / self.duration
        end
    else
        self.progress = time % (self.duration+0.001) / self.duration
    end


    if self.text then

        if Amaz.Macros and Amaz.Macros.EditorSDK then
        else
            self.isBlur = true
        end

        local blurProgress = util.remap01(self.blurInfo.x, self.blurInfo.y, self.progress)
        local blur_curve = 1.-util.bezier({
            self.blurProgressBezier.x,
            self.blurProgressBezier.y,
            self.blurProgressBezier.z,
            self.blurProgressBezier.w
        })(blurProgress, 0, 1, 1)
        self.blurStep = blur_curve * util.mix(self.blurInfo.z, 1, blurProgress)
        self.materials:get(0):setFloat("blurStep", self.blurStep)

        -- Amaz.LOGI("lrc "..blurProgress, self.blurStep)

        self:setRotation()
        self:setAnchor()
        -- self:setMovement()

        self.materials:get(0):setFloat("fade", util.remap01(0.0, 0.1, self.progress))
        -- self.materials:get(0):setFloat("fade", 1)

        self.materials:get(0):setFloat("isBlur", self.isBlur and 1 or 0)
        self.materials:get(0):setFloat("angle", self.angle)
        -- local texSize = Amaz.Vector2f(Amaz.BuiltinObject:getOutputTextureWidth(), Amaz.BuiltinObject:getOutputTextureHeight())
        self.materials:get(0):setVec2("texSize", Amaz.Vector2f(self.text.rect.width, self.text.rect.height))
    end

    -- if self.second then
    --     self.second = false
    --     self.trans.localEulerAngle = Amaz.Vector3f(0,0,0)
    -- end
    Amaz.LOGE("lrc seek 2 "..tostring(self.text), tostring(self.trans.localEulerAngle))

end

function TextAnim:resetData()
    if self.text and self.text.chars:size() > 0 then
        self.text.renderToRT = false
        self:transInitial(self.trans)
        -- self.materials:get(0):setFloat("fade", 1)
        -- self.materials:get(0):setFloat("progress", 0)
        -- self.materials:get(0):setFloat("isBlur", 0)
        -- self.materials:get(0):setFloat("blurStep", 0)
    end
    Amaz.LOGE("lrc resetdata", tostring(self.trans.localEulerAngle))
end


function TextAnim:setDuration(duration)
    self.duration = duration
end

function TextAnim:clear()
    Amaz.LOGE("lrc sticker", "clear")
    self:resetData()
    self.first = true
    EffectSdk.LOG_LEVEL(8, "lrc ========>>: clear "..tostring(1))
end


function TextAnim:onEnter()
    Amaz.LOGE("lrc sticker", "onEnter "..tostring(self.trans.localEulerAngle))
    -- self:resetData()
    self.first = true

    EffectSdk.LOG_LEVEL(8, "lrc ========>>: onEnter "..tostring(1))
end

function TextAnim:onLeave()
    Amaz.LOGE("lrc sticker", "onLeave")
    self:resetData()
    self.first = true
    EffectSdk.LOG_LEVEL(8, "lrc ========>>: onLeave "..tostring(1))

end

exports.TextAnim = TextAnim
return exports
