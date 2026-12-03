local exports = exports or {}
local SeekModeScript = SeekModeScript or {}
---@class SeekModeScript:ScriptComponent
SeekModeScript.__index = SeekModeScript

function SeekModeScript.new(construct, ...)
    local self = setmetatable({}, SeekModeScript)
    self.l_eyeLineEntity = {}
    self.l_eyeLineAnim = {}
    self.r_eyeLineEntity = {}
    self.r_eyeLineAnim = {}
    self.curTime = 0
    self.startTime = 0
    self.endTime = 0
    if construct and SeekModeScript.constructor then SeekModeScript.constructor(self, ...) end
    return self
end

function SeekModeScript:constructor()
    self.name = "scriptComp"
end

function SeekModeScript:findEntity(comp, name)
    return comp.entity.scene:findEntityBy(name)
end

function SeekModeScript:onStart(comp)
    for i = 1, 4 do 
        self.l_eyeLineEntity[i] = self:findEntity(comp, "l_"..i)
        self.r_eyeLineEntity[i] = self:findEntity(comp, "r_"..i)
        self.l_eyeLineAnim[i] = self.l_eyeLineEntity[i]:getComponent("AnimSeqComponent")
        self.r_eyeLineAnim[i] = self.r_eyeLineEntity[i]:getComponent("AnimSeqComponent")
    end

    self.l_eyeAnim = self:findEntity(comp, "l_eye"):getComponent("AnimSeqComponent")
    self.r_eyeAnim = self:findEntity(comp, "r_eye"):getComponent("AnimSeqComponent")
end

function SeekModeScript:onUpdate(comp, deltaTime)
    self:seekToTime(comp, self.curTime - self.startTime)
end

function SeekModeScript:seekToTime(comp, time)
    for i = 1, 4 do 
        self.l_eyeLineAnim[i]:seekToTime(time)
        self.r_eyeLineAnim[i]:seekToTime(time)
    end
    self.l_eyeAnim:seekToTime(time)
    self.r_eyeAnim:seekToTime(time)

end

exports.SeekModeScript = SeekModeScript
return exports
