local isEditor = (Amaz.Macros and Amaz.Macros.EditorSDK) and true or false
local AETools = AETools or {}     ---@class AETools
AETools.__index = AETools

function AETools:new(attrs)
    local self = setmetatable({}, AETools)
    self.attrs = attrs

    local max_frame = 0
    for _,v in pairs(attrs) do
        for i = 1, #v do
            local content = v[i]
            local cur_frame = content[2][2]
            max_frame = math.max(cur_frame, max_frame)
        end
    end

    self:SetAllFrame(max_frame)

    return self
end

function AETools._remap01(a,b,x)
    if x < a then return 0 end
    if x > b then return 1 end
    return (x-a)/(b-a)
end

function AETools._cubicBezier(p1, p2, p3, p4, t)
    return {
        p1[1]*(1.-t)*(1.-t)*(1.-t) + 3*p2[1]*(1.-t)*(1.-t)*t + 3*p3[1]*(1.-t)*t*t + p4[1]*t*t*t,
        p1[2]*(1.-t)*(1.-t)*(1.-t) + 3*p2[2]*(1.-t)*(1.-t)*t + 3*p3[2]*(1.-t)*t*t + p4[2]*t*t*t,
    }
end

function AETools:_cubicBezier01(_bezier_val, p)
    local x = self:_getBezier01X(_bezier_val, p)
    return self._cubicBezier(
        {0,0},
        {_bezier_val[1], _bezier_val[2]},
        {_bezier_val[3], _bezier_val[4]},
        {1,1},
        x
    )[2]
end

function AETools:_getBezier01X(_bezier_val, x)
    local ts = 0
    local te = 1
    -- divide and conque
    repeat
        local tm = (ts+te)*0.5
        local value = self._cubicBezier(
            {0,0},
            {_bezier_val[1], _bezier_val[2]},
            {_bezier_val[3], _bezier_val[4]},
            {1,1},
            tm)
        if(value[1]>x) then
            te = tm
        else
            ts = tm
        end
    until(te-ts < 0.0001)

    return (te+ts)*0.5
end

function AETools._mix(a, b, x)
    return a * (1-x) + b * x
end

function AETools:SetAllFrame(val)
    self.all_frame = val
end

function AETools:GetVal(_name, _progress)
    local content = self.attrs[_name]
    if content == nil then
        return nil
    end

    local cur_frame = _progress * self.all_frame

    for i = 1, #content do
        local info = content[i]
        local start_frame = info[2][1]
        local end_frame = info[2][2]
        if cur_frame >= start_frame and cur_frame < end_frame then
            local cur_progress = self._remap01(start_frame, end_frame, cur_frame)
            local bezier = info[1]
            local value_range = info[3]

            if #bezier > 4 then
                -- currently scale attrs contains more than 4 bezier values
                local res = {}
                for k = 1, 3 do
                    local cur_bezier = {bezier[k], bezier[k+3], bezier[k+3*2], bezier[k+3*3]}
                    local p = self:_cubicBezier01(cur_bezier, cur_progress)
                    res[k] = self._mix(value_range[1][k], value_range[2][k], p)
                end
                return res

            else
                local p = self:_cubicBezier01(bezier, cur_progress)

                if type(value_range[1]) == "table" then
                    local res = {}
                    for j = 1, #value_range[1] do
                        res[j] = self._mix(value_range[1][j], value_range[2][j], p)
                    end
                    return res
                end
                return self._mix(value_range[1], value_range[2], p)
            end

        end
    end

    local first_info = content[1]
    local start_frame = first_info[2][1]
    if cur_frame<start_frame then
        return first_info[3][1]
    end

    local last_info = content[#content]
    local end_frame = last_info[2][2]
    if cur_frame>=end_frame then
        return last_info[3][2]
    end

    return nil
end

function AETools:test()
    Amaz.LOGI("lrc "..tostring(self.key_frame_info), tostring(#self.key_frame_info))
end

local ae_attribute = {
	["ADBE_Optics_Compensation_0001_0_0"]={
        {{0.33333333, 0, 0.66666667, 1, }, {0, 15, }, {{0, }, {150, }, }, }, 
	}, 
	["ADBE_Scale_0_1"]={
		{{0.931290463,0.931290463,0.33333333, 0.224116337,0.224116337,0.33333333, 0.81906924,0.81906924,0.66666667, 0.684517969,0.684517969,0.66666667, }, {0, 15, }, {{100, 100, 100, }, {30, 30, 100, }, }, }, 
	}, 
	["ADBE_Optics_Compensation_0001_1_2"]={
		{{0.349218927, -0.004000699, 0.285380728, 0.992650932, }, {15, 29, }, {{172.099985, }, {0, }, }, }, 
	}, 
	["ADBE_IE_92959d1fb849aa97f8ff858-0001_1_3"]={
		{{0.11111132, -0.000213379, 0.377778189, 0.997928298, }, {15, 24, }, {{-30, }, {0, }, }, }, 
	}, 
	["ADBE_Scale_1_4"]={
		{{0.136039424,0.136039424,0.333333331, 0.000039521,0.000039521,0.333333331, 0.413745224,0.413745224,0.666666669, 1.000571248,1.000571248,0.666666669, }, {15, 23, }, {{500, 500, 100, }, {100, 100, 100, }, }, }, 
	}, 
	["ADBE_Opacity_1_5"]={
		{{0.142569856, 0.000097402, 0, 1.009060355, }, {15, 21, }, {{55, }, {100, }, }, }, 
	}, 
	["ADBE_IE_94ef1214fce0c3a65f82dd6-0002_2_6"]={
		{{0.166666667, 0, 0.66666667, 1, }, {12, 19, }, {{0, }, {53, }, }, }, 
		{{0.135999922, 3.5e-8, 0, 0.999999746, }, {19, 29, }, {{53, }, {0, }, }, }, 
	}, 
	["ADBE_IE_b5a436a58f761f7fd4975e2-0001_2_7"]={
		{{0.33333333, 0, 0.66666667, 1, }, {12, 19, }, {{0, }, {10, }, }, }, 
		{{0.33333333, 0, 0.66666667, 1, }, {19, 29, }, {{10, }, {0, }, }, }, 
	}, 
}

local exports = exports or {}
local SeekModeScript = SeekModeScript or {}

---@class SeekModeScript : ScriptComponent
---@field progress number [UI(Range={0, 1}, Slider)]
---@field auto_play boolean
SeekModeScript.__index = SeekModeScript

function SeekModeScript.new(construct, ...)
    local self = setmetatable({}, SeekModeScript)
    if construct and SeekModeScript.constructor then
        SeekModeScript.constructor(self, ...)
    end
    self.progress = 0.0
    self.startTime = 0.0
    self.endTime = 3.0
    self.curTime = 0.0
    self.auto_play = false
    self.duration = 1.0
    return self
end

function SeekModeScript:constructor()
end

---@param comp Component
---@param deltaTime number
function SeekModeScript:onUpdate(comp, detalTime)
    self.curTime = self.curTime + detalTime
    self:seekToTime(comp, self.curTime - self.startTime)
end




function SeekModeScript:onStart(comp)
    -- self.mixImgMaterial = comp.entity.scene:findEntityBy("mixPass"):getComponent("MeshRenderer").material
    -- self.Blur = comp.entity.scene:findEntityBy("Gaussian_Blur_Root"):getComponent("ScriptComponent").properties
    -- local props = comp.entity:getComponent("ScriptComponent").properties
    -- if props:has("intensity") then
    --     self.intensity = props:get("intensity")
    -- end
    -- self.shadowSeq = comp.entity.scene:findEntityBy("maskPass"):getComponent("AnimSeqComponent")
    -- self.shadowSeq = comp.entity.scene:findEntityBy("maskPass"):getComponents("AnimSeqComponent"):get(0)
    -- self.tree1Seq = comp.entity.scene:findEntityBy("maskPass"):getComponents("AnimSeqComponent"):get(1)
    -- self.mixImgMaterial = comp.entity.scene:findEntityBy("mixPass"):getComponent("MeshRenderer").material
    self.lumi_motion_blur_2d = comp.entity.scene:findEntityBy("lumi_motion_blur_2d"):getComponent("ScriptComponent").properties
    self.FOVScripts = comp.entity.scene:findEntityBy("LuaOpticsCompensation"):getComponent("ScriptComponent").properties
    self.lumi_motion_blur_2d_2 = comp.entity.scene:findEntityBy("lumi_motion_blur_2d_2"):getComponent("ScriptComponent").properties
    self.FOVScripts_2 = comp.entity.scene:findEntityBy("LuaOpticsCompensation_2"):getComponent("ScriptComponent").properties
    self.TurbulenceDisplacement = comp.entity.scene:findEntityBy("TurbulenceDisplacement"):getComponent("ScriptComponent").properties
    self.blendMode = comp.entity.scene:findEntityBy("blendMode"):getComponent("MeshRenderer").material
    self.LumiDirectionBlur = comp.entity.scene:findEntityBy("LumiDirectionBlur"):getComponent("ScriptComponent").properties
    self.LuaGaussianBlur = comp.entity.scene:findEntityBy("LuaGaussianBlur"):getComponent("ScriptComponent").properties
    self.maskSeq = comp.entity.scene:findEntityBy("blendMode"):getComponent("AnimSeqComponent")
    self.attrs = AETools:new(ae_attribute)
    if isEditor then
        self.orderIndex = 1
        self:orderCam(comp)
    end
end

local function _setLayer(_cam, _layer)
    local str = "1"
    for i = 1, _layer do
        str = str.."0"
    end
    local dynamic_bitset = Amaz.DynamicBitset.new(str)
    _cam.layerVisibleMask = dynamic_bitset
end

function SeekModeScript:_findChild(fatherTran, camArray)
    local cam = fatherTran.entity:getComponent("Camera")
    if cam then
        camArray[self.orderIndex] = cam;
        self.orderIndex = self.orderIndex + 1
    end
    if fatherTran.children then
        for i = 1, fatherTran.children:size() do
            local camTrans = fatherTran.children:get(i-1)
            self:_findChild(camTrans, camArray, self.orderIndex)
        end
    end
end

function SeekModeScript:orderCam(comp)
    self.trans = comp.entity.scene:findEntityBy("orderGroup"):getComponent("Transform")
    local camArray = {}
    self:_findChild(self.trans, camArray, 1)
    for i = 1, self.orderIndex - 1 do
        camArray[i].renderOrder = i
        _setLayer(camArray[i], i)
        local transform = camArray[i].entity:getComponent("Transform")
        if transform.children then
            for j = 1, transform.children:size() do
                local rendererTrans = transform.children:get(j-1)
                local renderers = rendererTrans.entity:getComponentsRecursive("Renderer")
                for k = 0, renderers:size() - 1 do
                    local renderer = renderers:get(k)
                    if renderer then
                        renderer.entity.layer = i
                    end
                end
            end
        end
    end
end

function SeekModeScript:seekToTime(comp, time)
    if isEditor then
        if self.auto_play then
            self.progress = time % self.duration
            time = self.progress
        else
            time = self.progress
        end
    end
    local input1 = Amaz.BuiltinObject.getUserTexture("#TransitionInput0")
    local input2 = Amaz.BuiltinObject.getUserTexture("#TransitionInput1")
    if input1 and input2 then
        self.input1 = input1
        self.input2 = input2
        self.lumi_motion_blur_2d:set("InputTex", input1)
        self.TurbulenceDisplacement:set("InputTex", input2)
        -- self.curTime = Amaz.Input.frameTimestamp;
        time = Amaz.Input.frameTimestamp;
    end
   
    
    local AEprogress = time * 29 / 31
    self.maskSeq:seekToTime(time * 32/30)
    local frameTime = 1/31
    local scaleX = self.attrs:GetVal("ADBE_Scale_0_1", math.max(frameTime, AEprogress))[1]/100
    local scaleY = self.attrs:GetVal("ADBE_Scale_0_1", math.max(frameTime, AEprogress))[2]/100
    local preScaleX = self.attrs:GetVal("ADBE_Scale_0_1", math.max(0., AEprogress - frameTime))[1]/100
    local preScaleY = self.attrs:GetVal("ADBE_Scale_0_1", math.max(0., AEprogress - frameTime))[2]/100
    if preScaleX < 0.4 then
        preScaleX = 0.4
        preScaleY = 0.4
    end
    -- scaleX = (scaleX - 1) * 0.5 + 1
    -- scaleY = (scaleY - 1) * 0.5 + 1
    -- preScaleX = (preScaleX - 1) * 0.5 + 1
    -- preScaleY = (preScaleY - 1) * 0.5 + 1
    self.lumi_motion_blur_2d:set("CurrScale", Amaz.Vector2f(scaleX, scaleY))
    self.lumi_motion_blur_2d:set("PrevScale", Amaz.Vector2f(preScaleX, preScaleY))
    local FOVValue = self.attrs:GetVal("ADBE_Optics_Compensation_0001_0_0", AEprogress)[1]
    self.FOVScripts:set("fov", FOVValue)
    -- self.FOVScripts:set("fovOrientation", "Horizontal")

    local scaleX_2 = self.attrs:GetVal("ADBE_Scale_1_4", math.max(frameTime, AEprogress))[1]/100
    local scaleY_2 = self.attrs:GetVal("ADBE_Scale_1_4", math.max(frameTime, AEprogress))[2]/100
    local preScaleX_2 = self.attrs:GetVal("ADBE_Scale_1_4", math.max(0., AEprogress - frameTime))[1]/100
    local preScaleY_2 = self.attrs:GetVal("ADBE_Scale_1_4", math.max(0., AEprogress - frameTime))[2]/100
    
    self.lumi_motion_blur_2d_2:set("CurrScale", Amaz.Vector2f(scaleX_2, scaleY_2))
    self.lumi_motion_blur_2d_2:set("PrevScale", Amaz.Vector2f(preScaleX_2, preScaleY_2))

    local FOVValue_2 = self.attrs:GetVal("ADBE_Optics_Compensation_0001_1_2", AEprogress)[1]

    self.FOVScripts_2:set("fov", FOVValue_2)
    -- self.FOVScripts_2:set("fovOrientation", "Diagonal")
    local turIns = self.attrs:GetVal("ADBE_IE_92959d1fb849aa97f8ff858-0001_1_3", AEprogress)[1]/100
    self.TurbulenceDisplacement:set("size", turIns)
    local myOpacity = self.attrs:GetVal("ADBE_Opacity_1_5", AEprogress)[1]/100
    -- myOpacity = (myOpacity - 1) * 1.6 + 1
    if AEprogress < 15/31 then
        myOpacity = 0.0
    end
    self.blendMode:setFloat("u_opacity", myOpacity)


    -- Amaz.LOGI("scaleX",scaleX);

    local dirBlur = self.attrs:GetVal("ADBE_IE_94ef1214fce0c3a65f82dd6-0002_2_6", AEprogress)[1]
    local guasBlur = self.attrs:GetVal("ADBE_IE_b5a436a58f761f7fd4975e2-0001_2_7", AEprogress)[1]

    self.LumiDirectionBlur:set("intensity", dirBlur)
    self.LuaGaussianBlur:set("intensity", guasBlur)
    
end

local function clamp(val, min, max)
    return math.max(math.min(val, max), min)
end

function SeekModeScript:onEvent(sys, event)
    if self.first == nil then
        self.first = true
    end
    -- if self.material == nil then
    --     return
    -- end
    
    
end

exports.SeekModeScript = SeekModeScript
return exports
