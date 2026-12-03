

local exports = exports or {}
local SeekModeScript = SeekModeScript or {}
SeekModeScript.__index = SeekModeScript
function SeekModeScript.new(construct, ...)
    local self = setmetatable({}, SeekModeScript)
    if construct and SeekModeScript.constructor then SeekModeScript.constructor(self, ...) end
    self.startTime = 0.0
    self.endTime = 3.0
    self.curTime = 0.0
    self.width = 0
    self.height = 0
    self.speed = 1.2
    
    self.makeupEntities = {}
    self.faceComp = {}
    self.faceMat = {}
    self.speedIntensity = 1
    self.sizeIntensity = 1
    self.filterIntensity = 1
    self.firstLoop = true
    self.oldIndex = -1
    return self
end

function SeekModeScript:constructor()
end

function SeekModeScript:onUpdate(comp, detalTime)
   
    -- self.curTime = self.curTime + detalTime
    self:seekToTime(comp, self.curTime - self.startTime)
end

function SeekModeScript:onStart(comp)
    self.blend = comp.entity.scene:findEntityBy("finalCol"):getComponent("MeshRenderer").material
    self.blend:setFloat("u_opacity", 1)
end

function SeekModeScript:seekToTime(comp, time)
end

function SeekModeScript:onEvent(sys, event)

    if "effects_adjust_texture" == event.args:get(0) then
        local intensity = event.args:get(1)
        self.blend:setFloat("u_opacity", intensity)
    end
end

exports.SeekModeScript = SeekModeScript
return exports
