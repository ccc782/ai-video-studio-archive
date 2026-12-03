local exports = exports or {}
local MotionBlur2D = MotionBlur2D or {}
MotionBlur2D.__index = MotionBlur2D
---@class MotionBlur2D: ScriptComponent
---@field CompositeSize Vector2f
---@field CurrRotate double [UI(Range={0, 360}, Slider)]
---@field CurrAnchor Vector2f [UI(Drag=0.01)]
---@field CurrOffset Vector2f [UI(Drag=0.01)]
---@field CurrScale Vector2f [UI(Drag=0.01)]
---@field vIntensity double [UI(Range={0, 2}, Slider)]
---@field vCenter double [UI(Range={-1, 1}, Slider)]
---@field minSamples double [UI(Range={0, 256}, Slider)]
---@field maxSamples double [UI(Range={0, 256}, Slider)]
---@field curveOffset number
---@field tileMaskRect Vector2f [UI(Drag=0.01)]
---@field InputTex Texture
---@field OutputTex Texture

function MotionBlur2D.new(construct, ...)
    local self = setmetatable({}, MotionBlur2D)
    if construct and MotionBlur2D.constructor then
        MotionBlur2D.constructor(self, ...)
    end
    self.CompositeSize = Amaz.Vector2f(950, 950)
    self.startTime = 0.0
    self.endTime = 1.0
    self.curTime = 0.0
    self.curveOffset = 0.0
    self.offsetVector = Amaz.Vec2Vector()
    self.firstSeek = true
    self.tileMaskRect = Amaz.Vector2f(1, 1)
    self.InputTex = nil
    self.OutputTex = nil

    self.PrevRotate = 0
    self.PrevOffset = Amaz.Vector2f(0., 0.)
    self.PrevAnchor = Amaz.Vector2f(0., 0.)
    self.PrevScale = Amaz.Vector2f(1, 1)
    self.CurrRotate = 0
    self.CurrOffset = Amaz.Vector2f(0., 0.)
    self.CurrAnchor = Amaz.Vector2f(0., 0.)
    self.CurrScale = Amaz.Vector2f(1, 1)
    return self
end

local function normalize_position(position)
    return Amaz.Vector2f((position.x - self.CompositeSize.x * 0.5)/self.CompositeSize.x, (self.CompositeSize.y * 0.5 - position.y)/self.CompositeSize.y)
end

-- local function CvtOffset(val)
--     if type(val) == "table" then
--         if #val >= 2 then
--             return Amaz.Vector2f((val[1]-400)/800, (400-val[2])/800)
--         end
--     else
--         return Amaz.Vector2f(0,0)
--     end
-- end 

-- function SeekModeScript:getOffset(progress)
--     local val1 = self.attrs:GetVal("ADBE_Position_0_0", progress);
--     local val3 = self.attrs:GetVal("ADBE_Position_1_1", progress);
--     local o1 = CvtOffset(val1)
--     local o3 = CvtOffset(val3)
--     return Amaz.Vector2f(o1.x+o3.x - 51/800,o1.y+o3.y - 107/800)
-- end

function MotionBlur2D:constructor()
end

function MotionBlur2D:onUpdate(comp, detalTime)
    local props = comp.entity:getComponent("ScriptComponent").properties
    if props:has("CurrAnchor") then
        self.CurrAnchor = props:get("CurrAnchor")
    end
    if props:has("CurrOffset") then
        self.CurrOffset = props:get("CurrOffset")
    end
    if props:has("CurrScale") then
        self.CurrScale = props:get("CurrScale")
    end
    if props:has("CurrRotate") then
        self.CurrRotate = props:get("CurrRotate")
    end
    if props:has("PrevOffset") then
        self.PrevOffset = props:get("PrevOffset")
    end
    if props:has("PrevScale") then
        self.PrevScale = props:get("PrevScale")
    end
    if props:has("PrevRotate") then
        self.PrevRotate = props:get("PrevRotate")
    end
    if props:has("PrevAnchor") then
        self.PrevAnchor = props:get("PrevAnchor")
    end
    if props:has("CompositeSize") then
        self.CompositeSize = props:get("CompositeSize")
    end
    if props:has("curveOffset") then
        self.curveOffset = props:get("curveOffset")
    end
    if props:has("offsetVector") then
        self.offsetVector = props:get("offsetVector")
    end
    self:seekToTime(comp, detalTime)

    self.material:setTex("inputImageTexture", self.InputTex)
    self.cam.renderTexture = self.OutputTex
end

function MotionBlur2D:start(comp)
    self.first = true
    self.material = comp.entity:searchEntity("motion_blur_2d"):getComponent("MeshRenderer").material
    self.cam = comp.entity:searchEntity("cam"):getComponent("Camera")

end

function MotionBlur2D:seekToTime(comp, time)
    if self.first == nil then
        self:start(comp)
    end

    if self.firstSeek then
        self.PrevRotate = self.CurrRotate;
        self.PrevOffset:Set(self.CurrOffset.x, self.CurrOffset.y);
        self.PrevScale:Set(self.CurrScale.x, self.CurrScale.y);
        self.firstSeek = false
    end


    self.curTime = (self.curTime + time)%(self.endTime - self.startTime)

    -- Offset keyframe with curve
    self.material:setFloat("curveOffset", self.curveOffset)
    -- local vec2 = Amaz.Vec2Vector()
    -- for i = 0, 17 do
    --     local progress = (self.curTime-self.startTime-(i/4-2.0)*0.03333)/(self.endTime - self.startTime)
    --     vec2:pushBack(self:getOffset(progress))
    -- end
    if self.curveOffset > 0.5 then
        self.material:setVec2Vector("offsetPoints", self.offsetVector)
    end

    -- -- Offset keyframe without curve
    -- self.material:setFloat("curveOffset", 0.0)
    -- local progress = (self.curTime-self.startTime)/(self.endTime - self.startTime)
    -- local preProgress = (self.curTime-self.startTime-0.03333)/(self.endTime - self.startTime)
    -- self.CurrOffset = self:getOffset(progress)
    -- self.PrevOffset = self:getOffset(preProgress)
    self.material:setVec2("uTileMaskRect", self.tileMaskRect)
    self.material:setFloat("CurrRotate", self.CurrRotate);
    self.material:setVec2("CurrOffset", self.CurrOffset)
    self.material:setVec2("CurrAnchor", self.CurrAnchor)
    self.material:setVec2("CurrScale", self.CurrScale)
    self.material:setFloat("PrevRotate", self.PrevRotate);
    self.material:setVec2("PrevOffset", self.PrevOffset)
    self.material:setVec2("PrevAnchor", self.CurrAnchor)
    self.material:setVec2("PrevScale", self.PrevScale)
    self.material:setFloat("vIntensity", self.vIntensity);
    self.material:setFloat("minSamples", self.minSamples);
    self.material:setFloat("maxSamples", self.maxSamples);
    self.material:setFloat("vCenter", self.vCenter);
    
end

function MotionBlur2D:onLateUpdate(comp, detalTime)

end

local function clamp(val, min, max)
    return math.max(math.min(val, max), min)
end

exports.MotionBlur2D = MotionBlur2D
return exports
