--@input float curTime = 0.0{"widget":"slider","min":0,"max":1}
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
	["CS_Vignette_0001_0_0"]={
		{{0.15, 0.36914162, 0.366994186, 0.999029852, }, {43, 45, }, {{0, }, {65, }, }, }, 
		{{0.551311092, 0.007789395, 0.9, 0.708542847, }, {45, 47, }, {{65, }, {0, }, }, }, 
	}, 
	["ADBE_Opacity_1_1"]={
		{{0.33333333, 0, 0.66666667, 1, }, {45, 49, }, {{100, }, {40, }, }, }, 
	}, 
	["ADBE_Opacity_2_2"]={
		{{0.075, 0.288019443, 0, 0.976939713, }, {41, 45, }, {{40, }, {100, }, }, }, 
	}, 
	["ADBE_IE_f27e10b94d011bf31c57ec1-0002_3_3"]={
		{{1, 0.002892908, 0.913032932, 0.99818927, }, {41, 45, }, {{0, }, {50, }, }, }, 
		{{0.06, 0.00055064, 0.13302772, 0.999999908, }, {45, 50, }, {{50, }, {0, }, }, }, 
	}, 
}

local exports = exports or {}
local SeekModeScript = SeekModeScript or {}
SeekModeScript.__index = SeekModeScript

function SeekModeScript.new(construct, ...)
    local self = setmetatable({}, SeekModeScript)
    if construct and SeekModeScript.constructor then
        SeekModeScript.constructor(self, ...)
    end
    self.startTime = 0.0
    self.endTime = 3.0
    self.curTime = 0.0
    return self
end

function SeekModeScript:constructor()
end

function SeekModeScript:onUpdate(comp, detalTime)
    self.curTime = self.curTime + detalTime
    self:seekToTime(comp, self.curTime - self.startTime)
end

function SeekModeScript:onStart(comp)
    self.mixImgMaterial = comp.entity.scene:findEntityBy("mixPass"):getComponent("MeshRenderer").material
    self.guassian = comp.entity.scene:findEntityBy("Gaussian_Blur_Root"):getComponent("ScriptComponent").properties
    self.AnimSeq = comp.entity.scene:findEntityBy("seqPass"):getComponent("AnimSeqComponent")
    self.Vignette = comp.entity.scene:findEntityBy("SeekModeScript_2"):getComponent("ScriptComponent").properties
    self.attrs = AETools:new(ae_attribute)
end

function SeekModeScript:seekToTime(comp, time)
    local props = comp.entity:getComponent("ScriptComponent").properties
    if props:has("curTime") and isEditor then
        time = props:get("curTime")
    end
    local input1 = Amaz.BuiltinObject.getUserTexture("#TransitionInput0")
    local input2 = Amaz.BuiltinObject.getUserTexture("#TransitionInput1")
    if input1 and input2 then
        self.input1 = input1
        self.input2 = input2
        self.mixImgMaterial:setTex("inputTexture", input1)
        self.mixImgMaterial:setTex("inputTexture1", input2)
        -- self.curTime = Amaz.Input.frameTimestamp;
        time = Amaz.Input.frameTimestamp;
    end
    
    -- Amaz.LOGI("Time",time);
    local AEprogress = (time * 6.0 + 42) / 50
    local fps = AEprogress * 50
    self.AnimSeq:seekToTime(8.0/30 - time * 8.0/30)
    
    if fps < 45 then
        self.mixImgMaterial:setFloat("mixImgIns", 0.0);
    else
        self.mixImgMaterial:setFloat("mixImgIns", 1.0);
    end
    local guassianIns = self.attrs:GetVal("ADBE_IE_f27e10b94d011bf31c57ec1-0002_3_3", AEprogress)[1]
    self.guassian:set("intensity", guassianIns)
    local VignetteIns = self.attrs:GetVal("CS_Vignette_0001_0_0", AEprogress)[1]/100
    self.Vignette:set("huagan", VignetteIns/8.0)
    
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
