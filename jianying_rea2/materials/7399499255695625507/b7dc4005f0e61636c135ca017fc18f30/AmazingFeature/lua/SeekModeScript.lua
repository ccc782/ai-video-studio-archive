--@input float curTime = 0.0{"widget":"slider","min":0,"max":1}

local exports = exports or {}
local SeekModeScript = SeekModeScript or {}
SeekModeScript.__index = SeekModeScript
---@class SeekModeScript : ScriptComponent
---@field u_NoiseIntensity number [UI(Range={0, 1}, Slider)]
---@field u_Speed number [UI(Range={0, 1}, Slider)]
---@field unialpha number [UI(Range={0, 1}, Slider)]
---@field effects_adjust_vertical_shift number [UI(Range={0, 1}, Slider)]

local FACE_ID = "id"
local INTENSITY_TAG = "intensity"
local EPSC = 0.001
local Item_All = "face_adjust_mosaic"
local RESET_PARAMS = "reset_params"
local LOG_TAG = "AE_EFFECT_TAG SeekModeScript.lua"

function SeekModeScript.new(construct, ...)
    local self = setmetatable({}, SeekModeScript)
    if construct and SeekModeScript.constructor then SeekModeScript.constructor(self, ...) end
    self.startTime = 0.0
    self.endTime = 3.0
    self.curTime = 0.0
    self.width = 0
    self.height = 0
    self.entityAnimSeqCom = {}
    self.faceTrans = {}
    self.entityTrans = {}
    self.sprite2DMaterials = {}
    self.trans = {}
    self.faceCaptureCount = 5
    self.u_Speed = 0.50

    self.u_NoiseIntensity = 1
    self.unialpha = 0.3
    self.effects_adjust_vertical_shift = 0

    self.width = 0
    self.height = 0
    self.filterIntensity = 1
    self.noiseIntensity = 0.5
    self.horzIntensity = 0.5
    self.vertIntensity = 0.5
    self.effects_adjust_blur = 0.9
    self.maxFaceNum = 10
    self.maxDisplayNum = 5
    self.faceAdjustMaps = {}
    self.faceInfoBySize = {}
    self.intensityKeys = {
        Item_All
    }
    self.face_disable = nil
    self.faceCapture = {}
    return self
end

function SeekModeScript:constructor()

end

function SeekModeScript:onStart(comp)
    for i = 1, self.faceCaptureCount do
        self.sprite2DMaterials[i] = comp.entity.scene:findEntityBy("entity_"..i):getComponent("Sprite2DRenderer").material
        self.trans[i] = comp.entity.scene:findEntityBy("entity_"..i):getComponent("Transform")
        self.faceCapture[i] = comp.entity.scene:findEntityBy("FaceCapture_"..i)
    end

    self.pass0Material = comp.entity.scene:findEntityBy("Untitled3"):getComponent("MeshRenderer").material
    self.pass1Material = comp.entity.scene:findEntityBy("Pass1"):getComponent("MeshRenderer").material
    self.pass2Material = comp.entity.scene:findEntityBy("Pass2"):getComponent("MeshRenderer").material


    self.ObscureMaterial1 = comp.entity.scene:findEntityBy("Untitled"):getComponent("MeshRenderer").material
    self.ObscureMaterial2 = comp.entity.scene:findEntityBy("Untitled2"):getComponent("MeshRenderer").material

end

function SeekModeScript:onUpdate(comp, detalTime)
  
    --local props = comp.entity:getComponent("ScriptComponent").properties
    --if props:has("curTime") then
        --self:seekToTime(comp, props:get("curTime"))
    --end
   

    self.curTime = self.curTime + detalTime
    self:seekToTime(comp, self.curTime - self.startTime)
end

function SeekModeScript:seekToTime(comp, time)
    local result = Amaz.Algorithm.getAEAlgorithmResult()
    if (result == nil) then
        return
    end
    -- Amaz.LOGE("face_disable",tostring(self.face_disable))

    self:updateFaceInfoBySize()
    for i = 1,5 do
        self.faceCapture[i].visible = false
        local comp = self.faceCapture[i]:getComponent("FaceCapture")
        comp.faceid = -1
    end

    local w = Amaz.BuiltinObject:getInputTextureWidth()
    local h = Amaz.BuiltinObject:getInputTextureHeight()
    if w ~= self.width or h ~= self.height then
        self.width = w
        self.height = h
        self.pass2Material:setInt("baseTexWidth", self.width)
        self.pass2Material:setInt("baseTexHeight", self.height)

        local w = Amaz.BuiltinObject:getInputTextureWidth()
        local h = Amaz.BuiltinObject:getInputTextureHeight()

        local camera0 = comp.entity.scene:findEntityBy("Camera"):getComponent("Camera")
        local rt = camera0.renderTexture
        rt.width = w/4.0
        rt.height = h/4.0
        
        local camera1 = comp.entity.scene:findEntityBy("Camera_2"):getComponent("Camera")
        local rt2 = camera1.renderTexture
        rt2.width = w/4.0
        rt2.height = h/4.0

    end


    self.pass2Material:setFloat("uTime",time)
    self.pass0Material:setFloat("filterIntensity", self.filterIntensity)
    self.pass2Material:setFloat("slider_value", self.noiseIntensity * 2)
    self.pass1Material:setFloat("horzIntensity", 2 * self.horzIntensity)
    self.pass1Material:setFloat("vertIntensity", 2 * self.vertIntensity)
    self.ObscureMaterial1:setFloat("blurSize", 10.0*self.effects_adjust_blur)
    self.ObscureMaterial2:setFloat("blurSize", 10.0*self.effects_adjust_blur)


    for i = 1,self.maxFaceNum do
        local faceInfo = self.faceInfoBySize[i]
        local id = faceInfo.id
        local index = faceInfo.index
        local x = faceInfo.x
        local faceAlgID = faceInfo.faceAlgID
        local state = false
        if id ~= -1 and i <= self.maxDisplayNum then
            state = self:getState(id,true)
            -- Amaz.LOGE("state",tostring(state))
            -- Amaz.LOGE("id",id)
            if state then
                self.faceCapture[i].visible = true
                local comp = self.faceCapture[i]:getComponent("FaceCapture")
                comp.faceid = index
                self.sprite2DMaterials[i]:setFloat("unialpha", self.effects_adjust_blur)
                local pos = self.trans[i].localPosition
                self.trans[i].localPosition = Amaz.Vector3f(pos.x, 1.0 - self.effects_adjust_vertical_shift, pos.z)
            end
        end
    end
end

function SeekModeScript:onEvent(comp, event)
    if "effects_adjust_filter" == event.args:get(0) then
        local intensity = event.args:get(1)
        self.filterIntensity = intensity
    end
    if "effects_adjust_noise" == event.args:get(0) then
        local intensity = event.args:get(1)
        self.noiseIntensity = intensity
    end
    if "effects_adjust_horizontal_chromatic" == event.args:get(0) then
        local intensity = event.args:get(1)
        self.horzIntensity = (intensity - 0.5) * 2
    end
    if "effects_adjust_vertical_chromatic" == event.args:get(0) then
        local intensity = event.args:get(1)
        self.vertIntensity = (intensity - 0.5) * 2
    end

    if "effects_adjust_blur" == event.args:get(0) then
        local intensity = event.args:get(1)
        self.effects_adjust_blur = intensity 
    end

    if "face_disable" == event.args:get(0) then
        self.face_disable = event.args:get(1)
        local disableSize = self.face_disable:size()
        local strOutput = ""
        for i = 0, disableSize-1 do
            if i > 0 then
                strOutput = strOutput .. ","
            end
            strOutput = strOutput .. self.face_disable:get(i)
        end
    end


    if event.args:get(0) == RESET_PARAMS then
        self.face_disable = nil
    end
end


function SeekModeScript:hitKey(key)
    for i = 1, #self.intensityKeys do
        if key == self.intensityKeys[i] then
            return true
        end
    end
    return false
end

function SeekModeScript:handleIntensityEvent(sys, event)
    local key = event.args:get(0)
    -- printAmazing(self.logTag, "key=", key)

    if key == RESET_PARAMS then
        self.faceAdjustMaps = {}
    elseif self:hitKey(key) then
        self.faceAdjustMaps[key] = event.args:get(1)

        -- log
        local strOutput = key .. ";"
        local vec = self.faceAdjustMaps[key]
        local inputSize = vec:size()
        for i = 0, inputSize-1 do
            if i > 0 then
                strOutput = strOutput .. ";"
            end
            local inputMap = vec:get(i)
            local keys = inputMap:getVectorKeys()
            for j = 0, keys:size()-1 do
                if j > 0 then
                    strOutput = strOutput .. ","
            end
                strOutput = strOutput .. keys:get(j) .. "=" .. inputMap:get(keys:get(j))
            end
        end
        -- printAmazing(self.logTag, strOutput)
        -- log
    end
end

function SeekModeScript:getValue(id, key, default)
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

function SeekModeScript:getState(id, default)
    if self.face_disable == nil then
        return default
    end
    local disableSize = self.face_disable:size()
    for i = 0, disableSize-1 do
        if id == self.face_disable:get(i)  then
            return false
        end
    end
    return default
end

function SeekModeScript:updateFaceInfoBySize()
    self.faceInfoBySize = {}

    local result = Amaz.Algorithm.getAEAlgorithmResult()
    local faceCount = result:getFaceCount()
    local freidCount = result:getFreidInfoCount()
    for i = 0, self.maxFaceNum - 1 do
        local trackId = -1
        local faceSize = 0
        local x = 0
        local faceAlgID = -1
        -- local faceNormal = 10000
        if i < faceCount then
            local baseInfo = result:getFaceBaseInfo(i)
            local faceId = baseInfo.ID
            local faceRect = baseInfo.rect
            for j = 0, freidCount - 1 do
                local freidInfo = result:getFreidInfo(j)
                if faceId == freidInfo.faceid then
                    trackId = freidInfo.trackid
                end
            end
            faceSize = faceRect.width * faceRect.height
            x = faceRect.x
            faceAlgID = faceId
        end
        table.insert(self.faceInfoBySize, {
            index = i,
            id = trackId,
            size = faceSize,
            x = x,
            faceAlgID = faceAlgID
        })
    end

    table.sort(self.faceInfoBySize, function(a, b)
        return a.size > b.size
    end)

    -- printAmazing(self.logTag, "faceInfoSize=", makeTableStr(self.faceInfoBySize))
end

exports.SeekModeScript = SeekModeScript
return exports
