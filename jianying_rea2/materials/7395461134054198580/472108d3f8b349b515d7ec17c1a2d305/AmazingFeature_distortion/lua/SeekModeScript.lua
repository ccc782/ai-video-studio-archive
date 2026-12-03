local function Log (fmt, ...)
    Amaz.LOGW("jorgen", string.format(fmt, ...))
end
local function clamp (value, min, max)
    return math.min(math.max(min, value), max)
end
local function mix (x, y, a)
    return x + (y - x) * a
end
local function step (edge0, edge1, value)
    return math.min(math.max(0, (value - edge0) / (edge1 - edge0)), 1)
end
local function smoothstep (edge0, edge1, value)
    local t = math.min(math.max(0, (value - edge0) / (edge1 - edge0)), 1)
    return t * t * (3 - t - t)
end
local function mirror (range, value)
    local round = value / range
    local roundF = 1 - math.abs(round % 2 - 1)
    local roundI = math.floor(round)
    return roundF, roundI
end


local SeekModeScript = SeekModeScript or {}
SeekModeScript.__index = SeekModeScript


function SeekModeScript:create (node, data, w, h, scene)
    node.shape = scene:findEntityBy("FaceDistortionV6_entity"):getComponent("FaceReshapeLiquefy")

    data.shape = 1.0
end

function SeekModeScript:layout (node, data, w, h)
end

function SeekModeScript:update (node, data, w, h, elapsed, duration)
    if Amaz.Algorithm.getAEAlgorithmResult():getFaceCount() > 0 then
        node.shape.intensityParams:set(0, data.shape)
    end
end



function SeekModeScript.new (construct, ...)
    local self = setmetatable({}, SeekModeScript)
    self.w = 0
    self.h = 0
    self.startTime = 0.0
    self.endTime = 10.0
    self.curTime = 0.0
    self.node = {}
    self.data = {}
    return self
end

function SeekModeScript:onStart (comp)
    self.w = Amaz.BuiltinObject.getInputTextureWidth()
    self.h = Amaz.BuiltinObject.getInputTextureHeight()
    self:create(self.node, self.data, self.w, self.h, comp.entity.scene)
    self:layout(self.node, self.data, self.w, self.h)
    self:update(self.node, self.data, self.w, self.h, 0, 1)
end

function SeekModeScript:onUpdate (comp, dt)
    if Editor then
        self.curTime = self.curTime + dt
    end
    local w = Amaz.BuiltinObject.getInputTextureWidth()
    local h = Amaz.BuiltinObject.getInputTextureHeight()
    if w ~= self.w or h ~= self.h then
        self.w = w
        self.h = h
        self:layout(self.node, self.data, w, h)
    end
    local t = self.curTime - self.startTime
    local T = self.endTime - self.startTime
    self:update(self.node, self.data, w, h, t, T)
end

function SeekModeScript:onEvent (comp, event)
    local data = self.data
    local type = event.args:get(0)
    if "effects_adjust_distortion" == type then
        data.shape = event.args:get(1)
    end
end


local exports = exports or {}
exports.SeekModeScript = SeekModeScript
return exports
