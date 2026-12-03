      
local isEditor = (Amaz.Macros and Amaz.Macros.EditorSDK) and true or false
local exports = exports or {}
local LumiManager = LumiManager or {}
LumiManager.__index = LumiManager
---@class LumiManager : ScriptComponent
---@field LumiEffectTrans Transform
---@field start_render_layer int
---@field start_render_order int
---@field InputTex Texture
---@field OutputTex Texture
---@field PingPongTex Texture
---@field progress number [UI(Range={0, 1}, Slider)]
---@field auto_play boolean

local function handleAllEntityBySingleParent(_trans, func, ...)
    if _trans.children:size() > 0 then
        for i = 1, _trans.children:size() do
            local child = _trans.children:get(i-1)
            handleAllEntityBySingleParent(child, func, ...)
        end
    end
    func(_trans, ...)
end


function LumiManager.new(construct, ...)
    local self = setmetatable({}, LumiManager)

    self.LumiEffectTrans = nil
    self.start_render_layer = 1
    self.start_render_order = 1

    self.InputTex = nil
    self.OutputTex = nil
    self.PingPongTex = nil

    self.startTime = 0.0
    self.endTime = 6.0
    self.curTime = 0.0

    self.speed = 1.0

    if construct and LumiManager.constructor then LumiManager.constructor(self, ...) end
    return self
end


function LumiManager:onStart(comp)
    self.entity = comp.entity
    self.trans = self.entity:getComponent("Transform")

    -- self.input = comp.entity.scene.assetMgr:SyncLoad("share://input.texture")
    -- self.output = comp.entity.scene.assetMgr:SyncLoad("rt/outputTex.rt")
    self.lumi_obj_extension = includeRelativePath("LumiObjectExtension")
    self.lumi_obj = nil

    self.LumiParamsSetter = includeRelativePath("LumiParamsSetter")
    local ae_export_data = includeRelativePath("LumiExportData")
    if ae_export_data then
        if ae_export_data.ae_keyframes then
            local ae_tools = includeRelativePath("AETools")
            if ae_tools then
                self.keyframes = ae_tools.new(ae_export_data.ae_keyframes)
            end
        end
        self.durations = ae_export_data.ae_durations
        self.params = ae_export_data.ae_attribute
        self.compDurations = ae_export_data.ae_compDurations
        self.durationMode = ae_export_data.ae_durationMode
        self.disappearTime = ae_export_data.ae_disappearTime
        self.sliderInfos = ae_export_data.ae_sliderInfos
    end
    if self.LumiParamsSetter then
        self.lumi_params_setter = self.LumiParamsSetter.new(self.params, self.keyframes, self.sliderInfos)
    end
    self.seqPass = comp.entity.scene:findEntityBy("seqPass"):getComponent("AnimSeqComponent")
    self.seqPassMaterial = comp.entity.scene:findEntityBy("seqPass"):getComponent("MeshRenderer").material
end

function LumiManager:onDestroy(comp)
    if self.LumiEffectTrans and self.lumi_obj_extension then
        self.lumi_obj_extension.deregister(self.LumiEffectTrans.entity)
    end
    self.lumi_obj = nil
end

---@function [UI(Button="ReRender")]
function LumiManager:getCameraCount()
    if self.LumiEffectTrans == nil then
        return 0
    end

    self.lumi_obj = nil
    self:ReRender()

    local cam_count = 0
    if self.lumi_obj then
        cam_count = self.lumi_obj:getCameraCount()
        Amaz.LOGI("AE_LUA_TAG", self.lumi_obj.entity.name .. " camera_count: " .. tostring(cam_count))
    end
    return cam_count
end

function LumiManager:ReRender()
    if self.LumiEffectTrans == nil then
        return
    end

    -- re register
    self.lumi_obj = nil
    self:registerLumiObj(self.LumiEffectTrans, 1)

    if self.lumi_obj == nil then
        Amaz.LOGE('AE_LUA_TAG', 'No lumi_obj register')
        return
    end

    -- change layer & order
    self:updateCameraLayerAndOrder()

    -- change rt pingpong
    self:updateRtPingpong()
end

function LumiManager:registerLumiObj(_trans, _idx)
    if _trans == nil then return end
    -- Amaz.LOGI("lrc ".._idx, _trans.entity.name)
    local script_comp = _trans.entity:getComponent("ScriptComponent")
    if script_comp then
        local lua_obj = Amaz.ScriptUtils.getLuaObj(script_comp:getScript())
        if lua_obj then
            self.lumi_obj_extension.deregister(_trans.entity)
            self.lumi_obj = self.lumi_obj_extension.register(_trans.entity)
        end
    end
end

function LumiManager:updateCameraLayerAndOrder()
    if self.lumi_obj then
        self.lumi_obj:updateCameraLayerAndOrder(self.start_render_layer, self.start_render_order)
    end
end

function LumiManager:updateRtPingpong()
    if self.lumi_obj then
        self.lumi_obj:updateRt(self.InputTex, self.OutputTex, self.PingPongTex)
    end
end

function LumiManager:onUpdate(comp, deltaTime)
   

    if self.lumi_obj == nil then
        self:registerLumiObj(self.LumiEffectTrans, 1)
        self:updateCameraLayerAndOrder()
    end

    self.width = Amaz.BuiltinObject.getInputTextureWidth()
    self.height = Amaz.BuiltinObject.getInputTextureHeight()

    self.curTime = self.curTime + deltaTime
    local curTime = (self.curTime - self.startTime) * self.speed + self.startTime
    local startTime = self.startTime
    local endTime = (self.endTime - self.startTime) * self.speed + self.startTime
    
    local aeTime = curTime;
    if endTime - curTime < self.disappearTime then
        aeTime = math.max(self.compDurations[1], self.compDurations[2] - (self.endTime - self.curTime))
    else
        local aeDuration = math.max(0.001, self.compDurations[2]-self.compDurations[1]-self.disappearTime)
        local lvDuration =  math.max(0.001, endTime-startTime-self.disappearTime)
        if self.durationMode == 0 then
            aeTime = curTime + self.compDurations[1]
        elseif self.durationMode == 1 then
            aeTime = (curTime - startTime) % aeDuration + self.compDurations[1]
        elseif self.durationMode == 2 then
            aeTime = (curTime - startTime)*aeDuration/lvDuration + self.compDurations[1]
        end
    end
    
     if isEditor then
        if self.auto_play then
            self.progress = ((curTime + self.compDurations[1]) % (self.compDurations[2]-self.compDurations[1])) / (self.compDurations[2]-self.compDurations[1])
            aeTime = self.progress
        else
            aeTime = self.progress * (self.compDurations[2]-self.compDurations[1]) + self.compDurations[1]
        end
    end

    
    

    local input1 = Amaz.BuiltinObject.getUserTexture("#TransitionInput0")
    local input2 = Amaz.BuiltinObject.getUserTexture("#TransitionInput1")
    if input1 and input2 then
        self.lumi_obj:setSubEffectAttr("LumiBlit_32-effect0", "InputTex", input1)
        self.lumi_obj:setSubEffectAttr("LumiBlit_47-effect0", "InputTex", input2)
        aeTime = Amaz.Input.frameTimestamp * (self.compDurations[2]-self.compDurations[1]) + self.compDurations[1]
    end

    local nowSeekFrame = math.max(0.0, (aeTime - 0.4))
    self.seqPass:seekToTime(nowSeekFrame)

    if self.lumi_obj then
        self.lumi_obj:setEffectAttrRecursively("startTime", self.startTime)
        self.lumi_obj:setEffectAttrRecursively("endTime", self.endTime)
        self.lumi_obj:setEffectAttrRecursively("curTime", self.curTime)
    end

    if self.lumi_params_setter and self.lumi_params_setter.initParams then
        self.lumi_params_setter:initParams(self.lumi_obj)
    end
    if self.lumi_params_setter and self.lumi_params_setter.updateKeyFrameData then
        self.lumi_params_setter:updateKeyFrameData(self.lumi_obj, self.startTime, self.endTime, self.curTime, aeTime)
    end
    if self.lumi_params_setter and self.lumi_params_setter.updateSlider then
        self.lumi_params_setter:updateSlider(self.lumi_obj, self.startTime, self.endTime, self.curTime, aeTime)
    end
    
    if aeTime >= self.compDurations[1] and aeTime <= self.compDurations[2] then
        if self.lumi_obj and self.lumi_obj.setVisible then
            for entityName, durations in pairs(self.durations) do
                local visible = false
                for j = 1, #durations do
                    if durations[j][1] <= aeTime and aeTime <= durations[j][2] then
                        visible = true
                        break
                    end
                end
                self.lumi_obj:setVisible(entityName, visible)
            end
        end
    end

    local scale = Amaz.Vector2f(1.0, 1.0)
    if scale ~= nil then
        if self.width <= self.height then
            scale.x = scale.x * self.width/self.height
            scale.y = 1.0
        else
            scale.y = scale.y * self.height/self.width
            scale.x = 1.0
        end
    end
    self.seqPassMaterial:setVec2("myScale", scale)

    -- local glowIns = self.lumi_obj:getSubEffectAttr("BCCGlow_160-effect0", "glowIntensity")
    -- glowIns = glowIns * 1.2
    -- self.lumi_obj:setSubEffectAttr("BCCGlow_160-effect0", "glowIntensity", glowIns)

    if self.lumi_obj and self.lumi_obj.updateMaterials then
        self.lumi_obj:updateMaterials(deltaTime)
    end
end

function LumiManager:onEvent(comp, event)
    if self.lumi_obj == nil then
        self:registerLumiObj(self.LumiEffectTrans, 1)
        self:updateCameraLayerAndOrder()
    end

    if self.lumi_obj == nil then
        Amaz.LOGE('AE_LUA_TAG', 'Failed to find lumi_obj')
        return
    end

    -- if event.args:get(0) == "effects_adjust_speed" then
    --     local key = event.args:get(0)
    --     local value = event.args:get(1)
    --     self.speed = value*1.5 + 0.5
    -- end

    if self.lumi_params_setter and self.lumi_params_setter.onEvent then
        self.lumi_params_setter:onEvent(self.lumi_obj, event)
    end
end

exports.LumiManager = LumiManager
return exports
