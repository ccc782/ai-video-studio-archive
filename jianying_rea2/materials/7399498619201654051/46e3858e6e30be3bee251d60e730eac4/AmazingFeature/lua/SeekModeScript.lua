--@input float curTime = 0.0{"widget":"slider","min":0,"max":3}

local exports = exports or {}
local SeekModeScript = SeekModeScript or {}
SeekModeScript.__index = SeekModeScript

------------------------------------------------------------------
-- Tool function
function printAmazing(...)
    local arg = { ... }
    local msg = ""
    for k, v in pairs(arg) do
        msg = msg .. tostring(v) .. " "
    end
    --Amaz.LOGS("mjd", msg)
end

function makeTableStr(arg)
    local msg = ""
    if type(arg) == "table" then
        for k, v in pairs(arg) do
            if type(v) == "table" then
                local tmp =  makeTableStr(v)
                msg = msg .. tostring(k) .. ":{" .. tmp .. "},"
            else
                msg = msg .. tostring(k) .. "=" .. tostring(v) .. ","
            end
        end
    end
    return msg
end

function printAmazingTable(arg)
    if type(arg) == "table" then
        local msg = makeTableStr(arg)
        printAmazing(msg) 
    else
        printAmazing(arg)
    end
end

function table_leng(t)
    local leng=0
    for k, v in pairs(t) do
      leng=leng+1
    end
    return leng
end
------------------------------------------------------------------

local SEGMENT_ID = "segmentId"
local LOG_TAG = "AE_EFFECT_TAG SeekModeScript.lua"

function SeekModeScript.new(construct, ...)
    local self = setmetatable({}, SeekModeScript)
    if construct and SeekModeScript.constructor then
        SeekModeScript.constructor(self, ...)
    end
    self.startTime = 0.0
    self.endTime = 3.0
    self.curTime = 0.0
    self.width = 0
    self.height = 0
    return self
end

function SeekModeScript:onStart(comp)
    self.tableCom = comp.entity.scene:findEntityBy("Table"):getComponent("TableComponent").table

    self.props = comp.entity:getComponent("ScriptComponent").properties

    self.pass0mat = comp.entity.scene:findEntityBy("Pass0"):getComponent("MeshRenderer").material

    self.pass1mat = comp.entity.scene:findEntityBy("Pass1"):getComponent("MeshRenderer").material

    self.glitchMat = comp.entity.scene:findEntityBy("glitch"):getComponent("MeshRenderer").material

    self.Algorithm = comp.entity.scene:findEntityBy("Algorithm"):getComponent("MeshRenderer").material
    --"Transform"、"AnimSeqComponent"

    self.scriptProps = comp.properties
    local segmentId = self.scriptProps:get(SEGMENT_ID)
    if segmentId ~= nil then
        self.logTag = string.format('%s %s', LOG_TAG, segmentId)
    else
        self.logTag = LOG_TAG
    end
    printAmazing(self.logTag, "onStart")
end

function SeekModeScript:onUpdate(comp, detalTime)
    printAmazing(self.logTag, "onUpdate")
    -- local props = comp.entity:getComponent("ScriptComponent").properties
    -- if props:has("curTime") then
    --     self:seekToTime(comp, props:get("curTime"))
    -- end
    -- self.curTime = (self.curTime + detalTime) % 3
    self:seekToTime(comp, self.curTime - self.startTime)

    -- self.tableCom:set("size",1.5)
    -- self.glitchMat:setFloat("glitchAmplitude", 0.25)
end

function SeekModeScript:seekToTime(comp, time)
    self.pass0mat:setFloat("iTime", time)
    self.glitchMat:setFloat("iTime", time)
    self.Algorithm:setFloat("iTime", time)

    local w = Amaz.BuiltinObject:getInputTextureWidth()
    local h = Amaz.BuiltinObject:getInputTextureHeight()
    self.pass0mat:setInt("inputWidth", w)
    self.pass0mat:setInt("inputHeight", h)
end

local function remap(dmin, dmax, value)
    return value * (dmax - dmin) + dmin
end

function SeekModeScript:onEvent(sys, event)
    printAmazing(self.logTag, "onEvent key=", event.args:get(0))
    -- if "effects_adjust_speed" == event.args:get(0) then
    --     local intensity = event.args:get(1)
    --     self.glitchMat:setFloat("speed", remap(0.5, 2.0, intensity))
    --     self.pass0mat:setFloat("speed", remap(0.1, 0.01, intensity))
    -- end
    -- if "effects_adjust_range" == event.args:get(0) then
    --     -- local intensity = event.args:get(1)
    --     -- self.Algorithm:setFloat("grid_num", 50 - 30 * intensity)
    --     local intensity = event.args:get(1)
    --     self.tableCom:set("size", remap(1, 2, intensity))
    -- end
    -- if "effects_adjust_size" == event.args:get(0) then
    --     -- local intensity = event.args:get(1)
    --     -- self.tableCom:set("size", remap(1, 2, intensity))
    --     local intensity = event.args:get(1)
    --     self.Algorithm:setFloat("grid_num", 50 - 30 * intensity)
    -- end
end

exports.SeekModeScript = SeekModeScript
return exports
