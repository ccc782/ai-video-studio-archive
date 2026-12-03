--@input float filterAlpha{"widget":"slider","min":0,"max":1.0}

local exports = exports or {}
local Filter = Filter or {}
Filter.__index = Filter
function Filter.new(construct, ...)
    local self = setmetatable({}, Filter)
    if construct and Filter.constructor then Filter.constructor(self, ...) end
    self.startTime = 0.0
    self.endTime = 3.0
    self.curTime = 0.0
    self.width = 0
    self.height = 0
    return self
end

function Filter:constructor()

end

function Filter:onStart(comp)
    self.width = Amaz.BuiltinObject:getInputTextureWidth()
    self.height = Amaz.BuiltinObject:getInputTextureHeight()
    self.filterPassMat = comp.entity:searchEntity("filter_pass"):getComponent("Sprite2DRenderer").material
    self.props = comp.properties
end

function Filter:onUpdate(comp, detalTime)

    local w = Amaz.BuiltinObject:getInputTextureWidth()
    local h = Amaz.BuiltinObject:getInputTextureHeight()
    if math.abs(w/(h + 0.0001) - self.width/(self.height + 0.0001)) > 0.001 then
        self.width = w
        self.height = h
    end

    local filterAlpha = self.props:find("filterAlpha")
    self.filterPassMat:setFloat("uniAlpha", filterAlpha)

end

function Filter:seekToTime(comp, time)

end

function Filter:onEvent(comp, event)

end

function Filter:onDestroy()

end

exports.Filter = Filter
return exports
