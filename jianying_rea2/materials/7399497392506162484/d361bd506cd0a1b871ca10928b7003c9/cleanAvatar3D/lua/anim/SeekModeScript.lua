local exports = exports or {}
local SeekModeScript = SeekModeScript or {}
SeekModeScript.__index = SeekModeScript

function SeekModeScript.new(construct, ...)
    local self = setmetatable({}, SeekModeScript)
    if construct and SeekModeScript.constructor then SeekModeScript.constructor(self, ...) end
    self.curTime = 0.0
    self.startTime = 0.0
    self.size = 3.0
    self.hue = 1.5
    self.vertical = -0.2
    return self
end

function SeekModeScript:constructor()

end

function SeekModeScript:start(comp)

    self.filterMat = comp.entity.scene:findEntityBy("emolianAnim"):getComponent("MeshRenderer").material
    self.filterMat1 = comp.entity.scene:findEntityBy("filter_pass"):getComponent("Sprite2DRenderer").material
    self.transform = comp.entity.scene:findEntityBy("emolianAnim"):getComponent("Transform")
    self.animComp = comp.entity.scene:findEntityBy("emolianAnim"):getComponent("AnimSeqComponent")
end

function SeekModeScript:onUpdate(comp, detalTime)
    self.curTime = self.curTime + detalTime
    self:seekToTime(comp, self.curTime - self.startTime)
end


function SeekModeScript:onEvent(sys, event)
    if "effects_adjust_size" == event.args:get(0) then
        local intensity = event.args:get(1)
        self.size = intensity * 4.0 + 3.0
    end
    if "effects_adjust_color" == event.args:get(0) then
        local intensity = event.args:get(1)
        self.hue = intensity
    end
    if "effects_adjust_vertical_shift" == event.args:get(0) then
        local intensity = event.args:get(1)
        self.vertical = intensity-0.6
    end
end

function SeekModeScript:seekToTime(comp, time)
    if self.first == nil then
        self.first = true
        self:start(comp)
    end
    
    local tmpValue = math.abs(math.sin(time * math.pi * 2))
    self.filterMat1:setFloat("isBlackValue", 1)
    self.filterMat1:setFloat("blackSmooth", tmpValue)

    self.transform.localPosition = Amaz.Vector3f(0.0,self.vertical,0.0)
    self.transform.localScale = Amaz.Vector3f(self.size,self.size,self.size)
    self.filterMat:setFloat("hue", self.hue )

end

exports.SeekModeScript = SeekModeScript
return exports
