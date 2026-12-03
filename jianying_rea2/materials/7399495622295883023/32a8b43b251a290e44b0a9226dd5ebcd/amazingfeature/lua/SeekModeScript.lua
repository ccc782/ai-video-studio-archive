--@input float curTime = 0.0{"widget":"slider","min":0,"max":3.0}

local exports = exports or {}
local SeekModeScript = SeekModeScript or {}
SeekModeScript.__index = SeekModeScript

local minSideLength = 720
local scale = 1.0
local scaleCoeff = 1.0
local stdDevScale = 500.0



local effects_adjust_blur = 0.5
local effects_adjust_horizontal_shift = 0.5
local effects_adjust_vertical_shift = 0.5
-- local touchPoint = {0.5,0.5}

function SeekModeScript.new(construct, ...)
    local self = setmetatable({}, SeekModeScript)
    if construct and SeekModeScript.constructor then SeekModeScript.constructor(self, ...) end
    self.startTime = 0.0
    self.endTime = 3.0
    self.curTime = 0.0
    self.width = 0
    self.height = 0
    return self
end

function SeekModeScript:constructor()

end

function SeekModeScript:onUpdate(comp, detalTime)
    ---2787038086085111358-79500442448962578038740474249214672607
    --local props = comp.entity:getComponent("ScriptComponent").properties
    --if props:has("curTime") then
        --self:seekToTime(comp, props:get("curTime") - self.startTime)
    --end
    ---161275440519917640567922740006313600218740474249214672607
    self:seekToTime(comp, self.curTime - self.startTime)
end

function SeekModeScript:onStart(comp)
    self.EASpeed = 1.0
    -- self.pass0animSeqCom = comp.entity:getComponent("AnimSeqComponent")
    -- self.pass1animSeqCom = comp.entity.scene:findEntityBy("Pass1"):getComponent("AnimSeqComponent")
    self.pass0Material = comp.entity:getComponent("MeshRenderer").material
    self.pass1Material = comp.entity.scene:findEntityBy("Pass1"):getComponent("MeshRenderer").material
end

function SeekModeScript:seekToTime(comp, time)


    local w = Amaz.BuiltinObject:getInputTextureWidth()
    local h = Amaz.BuiltinObject:getInputTextureHeight()
    if w ~= self.width or h ~= self.height then
        self.width = w
        self.height = h
        self.pass1Material:setFloat("baseTexWidth", self.width)
        self.pass1Material:setFloat("baseTexHeight", self.height)
    end

    -- -511660597747946785435364189700083188587778448855628193526-5296155722091309818-47423183874453748167685446813374134824-780338344967629355552098733799768670037218088814926497437607458677028167278-6868882501921992744-5194514145694567830-9036835210659827195
    if(minSideLength>1200.0) then
        scale = minSideLength/1080.0
        scaleCoeff = (scale+1.0)*0.5
        stdDevScale = 500.0
    else
        scale =  math.max( minSideLength/720.0 , 1.5 )
        scaleCoeff = (scale+1.0)*0.5
        stdDevScale = 400.0 * (minSideLength / 4000.0)
        -- stdDevScale = 1000.0
    end

    self.pass1Material:setFloat("scale", scale)
    self.pass1Material:setFloat("radius", scale*2.0)
    self.pass1Material:setFloat("stdDev", 0.406667*stdDevScale*1.5+0.01)
    self.pass1Material:setFloat("blurSize", scaleCoeff*4.0 * effects_adjust_blur)
    -- self.pass1Material:setVec2("touchPoint", Amaz.Vector2f(touchPoint[1], touchPoint[2]))
end


function SeekModeScript:onEvent(sys, event)
    if "effects_adjust_blur" == event.args:get(0) then
        local intensity = event.args:get(1)
        effects_adjust_blur = intensity
    end
    if "effects_adjust_horizontal_shift" == event.args:get(0) then
        local intensity = event.args:get(1)
        effects_adjust_horizontal_shift = intensity
    end
    if "effects_adjust_vertical_shift" == event.args:get(0) then
        local intensity = event.args:get(1)
        effects_adjust_vertical_shift = intensity
    end
    self.pass1Material:setVec2("touchPoint", Amaz.Vector2f(effects_adjust_horizontal_shift, effects_adjust_vertical_shift))
end


exports.SeekModeScript = SeekModeScript
return exports
