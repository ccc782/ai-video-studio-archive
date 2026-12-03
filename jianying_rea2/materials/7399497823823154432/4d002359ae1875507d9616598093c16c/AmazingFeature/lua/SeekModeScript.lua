--@input float curTime = 0.0{"widget":"slider","min":0,"max":1}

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
    self.entityAnimSeqCom = {}
    self.faceCaptureCount = 5
    return self
end

function SeekModeScript:constructor()

end

function SeekModeScript:onUpdate(comp, detalTime)
  
    --local props = comp.entity:getComponent("ScriptComponent").properties
    --if props:has("curTime") then
        --self:seekToTime(comp, props:get("curTime"))
    --end
   
    -- self.curTime = self.curTime + detalTime
    self:seekToTime(comp, self.curTime - self.startTime)
end

function SeekModeScript:onStart(comp)
    for i = 1, self.faceCaptureCount do
        self.entityAnimSeqCom[i*2-1] = comp.entity.scene:findEntityBy("entity_1_" .. i):getComponent("AnimSeqComponent")
        self.entityAnimSeqCom[i*2] = comp.entity.scene:findEntityBy("entity_2_" .. i):getComponent("AnimSeqComponent")
    end
end

function SeekModeScript:seekToTime(comp, time)
    for i = 1, self.faceCaptureCount do
        self.entityAnimSeqCom[i*2-1]:seekToTime(time)
        self.entityAnimSeqCom[i*2]:seekToTime(time)
    end
end

exports.SeekModeScript = SeekModeScript
return exports
