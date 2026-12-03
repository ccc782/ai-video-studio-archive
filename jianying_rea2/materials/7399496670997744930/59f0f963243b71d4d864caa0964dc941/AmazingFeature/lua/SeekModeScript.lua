local exports = exports or {}
local SeekModeScript = SeekModeScript or {}
SeekModeScript.__index = SeekModeScript
---@class SeekModeScript : ScriptComponent
---@field curTime double [UI(Range={0, 10}, Slider)]
---@field autoplay boolean


function print(...)
    local arg = { ... }
    local msg = "effect_lua:"
    for k, v in pairs(arg) do
        msg = msg .. tostring(v) .. " "
    end
    Amaz.LOGE("flow_seekmode", msg)
end

function SeekModeScript.new(construct, ...)
    local self = setmetatable({}, SeekModeScript)

    if construct and SeekModeScript.constructor then SeekModeScript.constructor(self, ...) end
    self.first = true
    self.startTime = 0.
    self.endTime = 3.
    self.curTime = 0.
    self.autoplay = true
    self.width = 0.
    self.height = 0.

    self.frameGap = 6.0
    self.MergeFrameNum = 6.0
    self.blur_intensity = 2.8
    self.lut_intensity = 1.0
    self.blend_instensity = 0.8
    
    -- self.index = 0

    self.mask_protect = 0.
    self.opticalFlowText = Amaz.Texture2D()
    self.opticalFlowText.filterMin = Amaz.FilterMode.LINEAR
    self.opticalFlowText.filterMag = Amaz.FilterMode.LINEAR

    return self
end

function SeekModeScript:constructor()
end

function SeekModeScript:autoPlay(time)
    if Amaz.Macros and Amaz.Macros.EditorSDK then
        if self.autoplay then
            self.curTime = self.curTime + time
            self.curTime = self.curTime % 10.
        end
    else
    end
end

function SeekModeScript:onStart(comp)

    self.entLumiDirectionBlur = comp.entity.scene:findEntityBy("LumiDirectionBlur")
    self.scriptCompLumiDirectionBlur = self.entLumiDirectionBlur:getComponent("ScriptComponent")
    self.CameraFinal1 = comp.entity.scene:findEntityBy("CameraFinal1")
    self.CameraFinal1material = comp.entity.scene:findEntityBy("PassFinal1"):getComponent("MeshRenderer").material
    self.CameraFinal2material = comp.entity.scene:findEntityBy("PassFinal2"):getComponent("MeshRenderer").material
    self.accumulatematerial = comp.entity.scene:findEntityBy("accumulate"):getComponent("MeshRenderer").material
    self.blitCam =  comp.entity.scene:findEntityBy("blitCam"):getComponent("Camera")


end

function SeekModeScript:onUpdate(comp, deltaTime)
    local graphName = "2024_02_21_15_56_45_c1ef0f35d08e11ee8ba842383c80bd25"
    local resNodeName = "nh_script_0"
    -- Amaz.Algorithm.setAlgorithmParamInt(graphName, resNodeName, "frame_steps",  math.max(math.floor(self.frameGap ),1)) 
    -- Amaz.Algorithm.setAlgorithmParamInt(graphName, resNodeName, "frame_steps",  math.max(self.framecalflow_steps,1))  

    local algoResult = Amaz.Algorithm.getAEAlgorithmResult()
    
    
    if algoResult ~= nil then
        local nh_script = algoResult:getScriptInfo(graphName, resNodeName)
        -- print("result: " .. tostring(nh_script))
        if nh_script ~= nil then
            local disMap = nh_script.outputMap
            if disMap ~= nil then
                local disImage = disMap:get("flowImage")
    
                if disImage == nil then
                        print("disImage=" .. tostring(disImage))
                else
                    self.opticalFlowText:storage(disImage)
                end
            else
                print("disMap is nil")
            end
        else
            print("nh_script is nil")
        end
    end


    if self.first then
        self.first = false
        self.luaObjLumiDirectionBlur = Amaz.ScriptUtils.getLuaObj(self.scriptCompLumiDirectionBlur:getScript())
        self.accumulatematerial:setFloat("blend_instensity", 0.);
    else
        self.accumulatematerial:setFloat("blend_instensity", self.blend_instensity);
    end
    -- self.index = self.index + 1
    -- print(self.index)


    local time = self.curTime - self.startTime
    local numFrame = math.floor(time / .033)
    -- self.frameGap = 8.
    if numFrame % math.max(math.floor(self.frameGap ),1)< .1  then
        self.CameraFinal1.visible = true
    else
        self.CameraFinal1.visible = false
    end


    self.luaObjLumiDirectionBlur.FlowTex = self.opticalFlowText
    -- self:autoPlay(deltaTime)


    self.luaObjLumiDirectionBlur.steps = self.blur_intensity

    local totaltime = math.max(self.endTime-self.startTime,8.0)
    local progress = (self.curTime-self.startTime)/(self.endTime-self.startTime)
    local timefade = 1
    if progress>0.9 then
        timefade= 10.*(1.-progress)
    end
    self.CameraFinal2material:setFloat("u_intensity", self.lut_intensity * timefade);
    
    

    local w = Amaz.BuiltinObject:getInputTextureWidth()
    local h = Amaz.BuiltinObject:getInputTextureHeight()
    if w ~= self.width or h ~= self.height then
        self.width = w
        self.height = h
        self.accumulatematerial:setFloat("blend_instensity", 0.);
        self.blitCam.renderTexture.pecentX = 720./math.min(w,h)
        self.blitCam.renderTexture.pecentY = 720./math.min(w,h)
        self.CameraFinal1.visible = true
    end
end


function SeekModeScript:onEvent(sys, event)
    if event.args:get(0) == "effects_adjust_filter" then
        local intensity = event.args:get(1)
        self.lut_intensity = intensity
    end
    if event.args:get(0) == "effects_adjust_blur" then
        local intensity = event.args:get(1)
        self.blur_intensity = intensity * 4.0 *0.5
    end

    if event.args:get(0) == "effects_adjust_range" then
        local intensity = event.args:get(1)
        self.blend_instensity = intensity * 0.95
    end

    if event.args:get(0) == "effects_adjust_speed" then
        local intensity = event.args:get(1)
        self.frameGap = intensity * 15.0 * 0.7
    end
end

exports.SeekModeScript = SeekModeScript
return exports
