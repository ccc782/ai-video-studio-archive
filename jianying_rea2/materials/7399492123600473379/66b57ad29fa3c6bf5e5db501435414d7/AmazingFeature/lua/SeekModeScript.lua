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

local MIN_SCALE = 1
local MAX_SCALE = 4
local MIN_SPEED = 0
local MAX_SPEED = 3


local exports = exports or {}
local SeekModeScript = SeekModeScript or {}
SeekModeScript.__index = SeekModeScript

function SeekModeScript:create (node, data, scene)
    node.mosaic = scene:findEntityBy("mosaic"):getComponent("MeshRenderer").material
    node.blur3x = scene:findEntityBy("blur3x"):getComponent("MeshRenderer").material
    node.blur3y = scene:findEntityBy("blur3y"):getComponent("MeshRenderer").material
    node.blend2 = scene:findEntityBy("blend2"):getComponent("MeshRenderer").material

    node.rt1 = scene:findEntityBy("mosaic_camera"):getComponent("Camera").renderTexture
end

function SeekModeScript:layout (node, data, w, h)
    node.rt1.width = w
    node.rt1.height = h

    node.mosaic:setVec2("u_screen_size", Amaz.Vector2f(w, h))
    node.blur3x:setFloat("u_step_x", 1 / w)
    node.blur3y:setFloat("u_step_y", 1 / h)
end

function SeekModeScript:update (node, data, time, w, h)
    local duration = self.endTime - self.startTime
    local progress0, progress1
    if duration <= 0.3 then
        progress0 = step(self.startTime, self.endTime, self.curTime)
        progress1 = self.curTime < self.endTime and 1 or 0
    else
        progress0 = step(self.startTime, self.endTime - 0.3, self.curTime)
        progress1 = step(self.endTime, self.endTime - 0.3, self.curTime)
    end

    local size0 = math.min(w, h) / 50
    local size = mix(size0 * mix(MIN_SCALE, MAX_SCALE, data.scale), 1, progress0)
    if size < 2 then
        size = 1
    elseif size < 3 then
        size = 3
    end
    node.mosaic:setVec2("u_mosaic_size", Amaz.Vector2f(size, size))

    node.blur3x:setFloat("u_intensity", size * 0.02)
    node.blur3y:setFloat("u_intensity", size * 0.02)

    node.blend2:setFloat("u_opacity0", progress1 * data.intensity)
end



function SeekModeScript.new (construct, ...)
    local self = setmetatable({}, SeekModeScript)
    self.w = 0
    self.h = 0
    self.startTime = 0.0
    self.endTime = 10.0
    self.curTime = 0.0
    self.node = {}
    self.data = {
        speed = 0.33333333,
        scale = 0.5,
        blur = 0.8,
        intensity = 1.0,
    }
    return self
end

function SeekModeScript:onStart (comp)
    local scene = comp.entity.scene
    local order = 0
    local layer = 1
    local function setLayerRecursion (node)
        node.entity.layer = order
        for i = 0, node.children:size() - 1 do
            setLayerRecursion(node.children:get(i))
        end
    end
    local nodes = scene:findEntityBy("@Pipeline"):getComponent("Transform").children
    for i = 0, nodes:size() - 1 do
        local node = nodes:get(i)
        local entity = node.entity
        local camera = entity:getComponent("Camera")
        if camera then
            order = order + 1
            layer = layer * 2
            entity.layer = 0
            camera.renderOrder = order
            camera.layerVisibleMask = Amaz.DynamicBitset.new(64, string.format("%#x", layer))
        end
        setLayerRecursion(node)
    end
    self.w = Amaz.BuiltinObject.getInputTextureWidth()
    self.h = Amaz.BuiltinObject.getInputTextureHeight()
    self:create(self.node, self.data, comp.entity.scene)
    self:layout(self.node, self.data, self.w, self.h)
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
    self:update(self.node, self.data, self.curTime - self.startTime, w, h)
end

function SeekModeScript:onEvent (comp, event)
    local data = self.data
    local type = event.args:get(0)
    if "effects_adjust_speed" == type then
        data.speed = event.args:get(1)
    elseif "effects_adjust_size" == type then
        data.scale = event.args:get(1)
    elseif "effects_adjust_intensity" == type then
        data.intensity = event.args:get(1)
    end
end



exports.SeekModeScript = SeekModeScript
return exports
