local isEditor = (Amaz.Macros and Amaz.Macros.EditorSDK) and true or false
local exports = exports or {}
local makeup = makeup or {}
---
---@class makeup : ScriptComponent [UI(Display="makeup")]
----@field intensity double [UI(Range={0,1}, Slider)]
---
makeup.__index = makeup

-- output
local FACE_ADJUST = "face_adjust"
local FACE_ID = "id"
local INTENSITY_TAG = "intensity"
local RESET_PARAMS = "reset_params"

-- runtime
local EPSC = 0.001
local SEGMENT_ID = "segmentId"
local LOG_TAG = "AE_EFFECT_TAG makeup.lua"

local nameMap = {
    face_adjust_XiaHeXian = "Stereo"
}

local function splitKey(key)
    local res = {}
    local idx = -1
    for i = 1, string.len(key) do
        if string.sub(key, i, i) == '_' then
            idx = i
        end
    end
    if idx > 0 then
        res[1] = string.sub(key, 1, idx - 1)
        res[2] = string.sub(key, idx + 1)
    end
    return res
end

--- Clamp a value between a minimum and a maximum
---@param value number The value to be clamped
---@param min number The minimum value
---@param max number The maximum value
---@return number The clamped value
local function clamp(value, min, max)
    if value < min then
        return min
    elseif value > max then
        return max
    else
        return value
    end
end

--- Convert degrees to radians
---@param degrees number The value in degrees to be converted
---@return number The converted value in radians
local function degreesToRadians(degrees)
    return degrees * (math.pi / 180)
end

--- Convert radians to degrees
---@param radians number The value in radians to be converted
---@return number The converted value in degrees
local function radiansToDegrees(radians)
    return radians * (180 / math.pi)
end

function makeup.new(construct, ...)
    local self = setmetatable({}, makeup)
    self.entities = {}

    -- param
    self.maxFaceNum = 10
    self.maxDisplayNum = 5
    self.faceAdjustMaps = {}

    return self
end

function makeup:onStart(comp, script)
    local scene = comp.entity.scene
    self.scriptProps = comp.properties
    local segmentId = self.scriptProps:get(SEGMENT_ID)
    if segmentId ~= nil then
        self.logTag = string.format('%s %s', LOG_TAG, segmentId)
    else
        self.logTag = LOG_TAG
    end

    script:clearAllEventType()
    script:addEventType(Amaz.AppEventType.SetEffectIntensity)

    local entities = scene.entities
    for i = 0, entities:size() - 1 do
        local entity = entities:get(i)
        for tagName, entityName in pairs(nameMap) do
            if entityName == entity.name then
                local makeupComp = entity:getComponent("EffectFaceMakeup")
                local renderer = entity:getComponent("MeshRenderer")
                local tableComp = entity:getComponent("TableComponent")
                self.entities[entityName] = {
                    makeup = makeupComp,
                    renderer = renderer,
                    table = tableComp
                }
            end
        end
    end
end

function makeup:onUpdate(comp, deltaTime)
    -- Get face info sorted by size
    self:updateFaceInfoBySize()

    -- Initialize tempIntensity
    local tempIntensity = {}
    for tagName, entityName in pairs(nameMap) do
        tempIntensity[entityName] = {}
        for i = 0, self.maxFaceNum - 1 do
            tempIntensity[entityName][i] = { material = nil, intensity = 0 }
        end
    end
    -- Set tempIntensity based on faceAdjustMaps
    -- Test for single person in editor
    -- if isEditor then
    --     self.faceAdjustMaps = {}
    --     local vec = Amaz.Vector()
    --     local map = Amaz.Map()
    --     map:set(FACE_ID, -1)
    --     map:set(INTENSITY_TAG, 1)
    --     vec:pushBack(map)
    --     self.faceAdjustMaps["face_adjust_XiaHeXian"] = vec
    -- end

    for key, intensityVec in pairs(self.faceAdjustMaps) do
        -- Amaz.LOGW(self.logTag, "onUpdate key " .. key)
        if key ~= nil then
            local entityName = nameMap[key]
            if entityName ~= nil then
                for i = 1, self.maxDisplayNum do -- maxFaceNum
                    local faceInfo = self.faceInfoBySize[i]
                    local id = faceInfo.id
                    local index = faceInfo.index
                    local faceYaw = faceInfo.yaw
                    local facePitch = faceInfo.pitch
                    local faceRoll = faceInfo.roll
                    local intensity = self:getValue(id, key, 0)
                    -- Amaz.LOGW(self.logTag, "onUpdate id " .. id .. " index " .. index .. " input " .. intensity)

                    if intensity ~= 0 then
                        local thresholdYaw = 65.0
                        local thresholdPitch = 65.0
                        local thresholdRoll = 60.0
                        local intensityYaw = (thresholdYaw - clamp(radiansToDegrees(math.abs(faceYaw)), 0, thresholdYaw)) / thresholdYaw
                        local intensityPitch = (thresholdPitch - clamp(radiansToDegrees(math.abs(facePitch)), 0, thresholdPitch)) / thresholdPitch
                        local intensityRoll = (thresholdRoll - clamp(radiansToDegrees(math.abs(faceRoll)), 0, thresholdRoll)) / thresholdRoll
                        intensity = intensity * intensityYaw * intensityPitch * intensityRoll
                        -- Amaz.LOGW(self.logTag, "onUpdate yaw " .. faceYaw .. " intensity " .. intensityYaw .. " thresholdYaw " .. thresholdYaw)
                        -- Amaz.LOGW(self.logTag, "onUpdate pitch " .. facePitch .. " intensity " .. intensityPitch .. " thresholdPitch " .. thresholdPitch)
                        -- Amaz.LOGW(self.logTag, "onUpdate roll " .. faceRoll .. " intensity " .. intensityRoll .. " thresholdRoll " .. thresholdRoll)
                        -- Amaz.LOGW(self.logTag, "onUpdate id " .. id .. " index " .. index .. " output " .. intensity)
                    end
                    -- Amaz.LOGW(self.logTag, "onUpdate id " .. id .. " index " .. index .. " intensity " .. intensity)

                    if intensity ~= 0 then
                        tempIntensity[entityName][index] = { material = nil, intensity = intensity }
                    end
                end
            end
        end
    end

    -- Set material and intensity
    for tagName, entityName in pairs(nameMap) do
        local entity = self.entities[entityName]
        if entity ~= nil then
            local makeupComp = entity['makeup']
            local renderer = entity['renderer']
            if makeupComp ~= nil and renderer ~= nil then
                local isAllZero = true
                for i = 0, self.maxFaceNum - 1 do
                    local params = tempIntensity[entityName][i]
                    local intensity = params['intensity']
                    -- Amaz.LOGW(self.logTag, "onUpdate entityName " .. entityName .. " i " .. i .. " intensity " .. intensity)
                    makeupComp:setFaceUniform("opacity", i, intensity)
                    if intensity ~= 0 then
                        isAllZero = false
                    end
                end
                
                if isAllZero then
                    makeupComp.entity.visible = false
                else
                    makeupComp.entity.visible = true
                end
            end
        end
    end
end

function makeup:onEvent(comp, event)
    if event.type == Amaz.AppEventType.SetEffectIntensity then
        self:handleIntensityEvent(comp, event)
    end
end

function makeup:handleIntensityEvent(comp, event)
    local key = event.args:get(0)
    -- Amaz.LOGW(self.logTag, "event key " .. key)

    if key == RESET_PARAMS then
        self.faceAdjustMaps = {}
        return
    end
    
    for tagName, entityName in pairs(nameMap) do
        if key == tagName then
            self.faceAdjustMaps[key] = event.args:get(1)
            
            -- Print input event
            local strOutput = key .. ";"
            local vec = self.faceAdjustMaps[key]
            local inputSize = vec:size()
            for i = 0, inputSize - 1 do
                if i > 0 then
                    strOutput = strOutput .. ";"
                end
                local inputMap = vec:get(i)
                local keys = inputMap:getVectorKeys()
                for j = 0, keys:size() - 1 do
                    if j > 0 then
                        strOutput = strOutput .. ","
                    end
                    strOutput = strOutput .. keys:get(j) .. "=" .. inputMap:get(keys:get(j))
                end
            end
            -- Amaz.LOGW(self.logTag, "event key " .. strOutput)
            -- Print input event end
        end
    end
end

function makeup:updateFaceInfoBySize()
    self.faceInfoBySize = {}

    local result = Amaz.Algorithm.getAEAlgorithmResult()
    local faceCount = result:getFaceCount()
    local freidCount = result:getFreidInfoCount()
    -- Amaz.LOGW(self.logTag, "updateFaceInfoBySize faceCount " .. faceCount .. " freidCount " .. freidCount)
    for i = 0, self.maxFaceNum - 1 do
        local trackId = -1
        local faceSize = 0
        local faceYaw = 0
        local facePitch = 0
        local faceRoll = 0
        if i < faceCount then
            local baseInfo = result:getFaceBaseInfo(i)
            local faceId = baseInfo.ID
            local faceRect = baseInfo.rect
            local yaw = baseInfo.yaw
            local pitch = baseInfo.pitch
            local roll = baseInfo.roll
            for j = 0, freidCount - 1 do
                local freidInfo = result:getFreidInfo(j)
                if faceId == freidInfo.faceid then
                    trackId = freidInfo.trackid
                end
            end
            faceSize = faceRect.width * faceRect.height
            faceYaw = yaw
            facePitch = pitch
            faceRoll = roll
        end
        table.insert(self.faceInfoBySize, {
            index = i,
            id = trackId,
            size = faceSize,
            yaw = faceYaw,
            pitch = facePitch,
            roll = faceRoll
        })
        --Amaz.LOGW(self.logTag, "updateFaceInfoBySize add face info index " .. i .. " id " .. trackId .. " size " .. faceSize .. " yaw " .. faceYaw .. " pitch " .. facePitch .. " roll " .. faceRoll)
    end
    table.sort(self.faceInfoBySize, function(a, b)
        return a.size > b.size
    end)
end

function makeup:getValue(id, key, default)
    local vec = self.faceAdjustMaps[key]
    if vec == nil then
        return default
    end
    local intensity = default
    local inputSize = vec:size()
    local hit = false
    local val = default
    for i = 0, inputSize - 1 do
        local inputMap = vec:get(i)
        if id == inputMap:get(FACE_ID) and inputMap:has(INTENSITY_TAG) then
            intensity = inputMap:get(INTENSITY_TAG)
            hit = true
        elseif -1 == inputMap:get(FACE_ID) and inputMap:has(INTENSITY_TAG) then
            val = inputMap:get(INTENSITY_TAG)
        end
    end

    if hit == false then
        intensity = val
    end

    return intensity
end

exports.makeup = makeup
return exports