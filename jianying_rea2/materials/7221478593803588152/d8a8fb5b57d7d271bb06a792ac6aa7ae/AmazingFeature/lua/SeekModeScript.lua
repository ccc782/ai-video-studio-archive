      
local isEditor = (Amaz.Macros and Amaz.Macros.EditorSDK) and true or false
local exports = exports or {}
local SeekModeScript = SeekModeScript or {}
SeekModeScript.__index = SeekModeScript
---@class SeekModeScript : ScriptComponent
---@field progress number [UI(Range={0, 1}, Slider)]
---@field duration number
---@field autoPlay boolean
---@field inCornerPosition Vector2f
---@field inFoldPosition Vector2f
---@field back_offset Vector2f
---@field iTime number
---@field foldRadius number

function SeekModeScript.new(construct, ...)
    local self = setmetatable({}, SeekModeScript)
    self.startTime = 0.0
    self.endTime = 3.0
    self.width = 0
    self.height = 0
    self.progress = 0.0
    self.autoPlay = true
    self.curTime = 0.0
    self.duration = 1.0

    self.inCornerPosition = Amaz.Vector2f(0, 0)
    self.inFoldPosition = Amaz.Vector2f(0, 0)
    self.iTime = 0
    self.foldRadius = 0
    self.back_offset = Amaz.Vector2f(0, 0)

    if construct and SeekModeScript.constructor then SeekModeScript.constructor(self, ...) end
    return self
end

function SeekModeScript:constructor()

end

local AETools = AETools or {}
AETools.__index = AETools

function AETools:new(attrs)
    local self = setmetatable({}, AETools)
    self.attrs = attrs

    local max_frame = 0
    local min_frame = 100000
    for _,v in pairs(attrs) do
        for i = 1, #v do
            local content = v[i]
            local cur_frame_min = content[2][1]
            local cur_frame_max = content[2][2]
            max_frame = math.max(cur_frame_max, max_frame)
            min_frame = math.min(cur_frame_min, min_frame)
        end
    end

    self.all_frame = max_frame - min_frame
    self.min_frame = min_frame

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

function AETools:GetVal(_name, _progress)
    local content = self.attrs[_name]
    if content == nil then
        return nil
    end

    local cur_frame = _progress * self.all_frame + self.min_frame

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


local util = {}

function util.clamp(min, max, value)
	return math.min(math.max(value, min), max)
end

function util.remap01(a,b,x)
    if x < a then return 0 end
    if x > b then return 1 end
    return (x-a)/(b-a)
end

function util.mix(a, b, x)
    return a * (1-x) + b * x
end

local function getBezierValue(controls, t)
    local ret = {}
    local xc1 = controls[1]
    local yc1 = controls[2]
    local xc2 = controls[3]
    local yc2 = controls[4]
    ret[1] = 3*xc1*(1-t)*(1-t)*t+3*xc2*(1-t)*t*t+t*t*t
    ret[2] = 3*yc1*(1-t)*(1-t)*t+3*yc2*(1-t)*t*t+t*t*t
    return ret
end

local function getBezierTfromX(controls, x)
    local ts = 0
    local te = 1
    -- divide and conque
    repeat
        local tm = (ts+te)/2
        local value = getBezierValue(controls, tm)
        if(value[1]>x) then
            te = tm
        else
            ts = tm
        end
    until(te-ts < 0.0001)

    return (te+ts)/2
end

function util.bezier(controls)
    local control = controls
    return function (t, b, c, d)
        t = t/d
        local tvalue = getBezierTfromX(control, t)
        local value =  getBezierValue(control, tvalue)
        return b + c * value[2]
    end
end

local ae_attribute = {
	["ADBE_Scale_0_0"]={
		{{0.388066729,0.388066729,0.409839828, 0,0,0.409839828, 0.7159721,0.7159721,0.735791354, 0.263152375,0.263152375,0.735791354, }, {15, 27.5, }, {{60, 60, 100, }, {61, 61, 100, }, }, }, 
		{{0.462293928,0.462293928,0.496420149, 0.018924173,0.018924173,0.496420149, 0.05825671,0.05825671,0.229954237, 1,1,0.229954237, }, {27.5, 36, }, {{61, 61, 100, }, {100, 100, 100, }, }, }, 
	}, 
	["ADBE_Exposure2_0003_2_1"]={
		{{0.166666667, 0, 0.833333333, 1, }, {15, 18, }, {{0, }, {0.9, }, }, }, 
		{{0.301982386, -0.203504569, 0, 1, }, {18, 36, }, {{0.9, }, {0, }, }, }, 
	}, 
	["ADBE_Exposure2_0004_2_2"]={
		{{0.166666667, 0, 0.833333333, 1, }, {15, 18, }, {{0, }, {0.1, }, }, }, 
		{{0.301982386, -0.203504569, 0, 1, }, {18, 36, }, {{0.1, }, {0, }, }, }, 
	}, 
	["ADBE_Exposure2_0005_2_3"]={
		{{0.166666667, 0, 0.833333333, 1, }, {15, 18, }, {{1, }, {0.9, }, }, }, 
		{{0.301982386, -0.203504569, 0, 1, }, {18, 36, }, {{0.9, }, {1, }, }, }, 
	}, 
	["ADBE_Opacity_3_4"]={
		{{0.33333333, 0, 0.66666667, 1, }, {15, 18, }, {{0, }, {100, }, }, }, 
		{{0.33333333, 0.33333333, 0.66666667, 0.66666667, }, {18, 26, }, {{100, }, {100, }, }, }, 
		{{0.33333333, 0, 0.66666667, 1, }, {26, 36, }, {{100, }, {0, }, }, }, 
	}, 
	["CC_Page_Turn_0001_4_5"]={
		{{0.295179, 0.139402, 0.748148, 0.896136, }, {15, 21, }, {{-1796, -2072, }, {597.983176282, 503.723679661, }, }, }, 
		{{0.122222, 0.341918, 0.522222, 1, }, {21, 33, }, {{597.983176282, 503.723679661, }, {1283, 1282, }, }, }, 
	}, 
	["CC_Page_Turn_0003_4_6"]={
		{{0.692144532, -0.04745364, 0.269817486, 0.987713477, }, {15, 33, }, {{350, }, {300, }, }, }, 
	}, 
	["ADBE_Motion_Blur_0002_4_7"]={
		{{0.46913584, 0.590295263, 0.126598551, 0.999999919, }, {15, 33, }, {{10, }, {0, }, }, }, 
	}, 
	["CC_Page_Turn_0001_5_8"]={
		{{0.295179, 0.139402, 0.748148, 0.896136, }, {15, 21, }, {{-1796, -2072, }, {597.983176282, 503.723679661, }, }, }, 
		{{0.122222, 0.341918, 0.522222, 1, }, {21, 33, }, {{597.983176282, 503.723679661, }, {1283, 1282, }, }, }, 
	}, 
	["CC_Page_Turn_0003_5_9"]={
		{{0.692144532, -0.04745364, 0.269817486, 0.987713477, }, {15, 33, }, {{350, }, {300, }, }, }, 
	}, 
	["ADBE_Motion_Blur_0002_5_10"]={
		{{0.46913584, 0.590295263, 0.126598551, 0.999999919, }, {15, 33, }, {{10, }, {0, }, }, }, 
	}, 
	["CC_Page_Turn_0001_6_11"]={
		-- {{0.295179, 0.139402, 0.748148, 0.896136, }, {15, 21, }, {{-1796, -2072, }, {597.983176282, 503.723679661, }, }, }, 
		-- {{0.122222, 0.341918, 0.522222, 1, }, {21, 33, }, {{597.983176282, 503.723679661, }, {1280, 1280, }, }, }, 
        -- {{0.295179, 0.139402, 0.748148, 0.896136, }, {15, 21, }, {{0,0, }, {0,0, }, }, }, 
		{{0.122222, 0.341918, 0.522222, 1, }, {15, 33, }, {{0,0, }, {1280, 1280, }, }, },
	}, 
	["CC_Page_Turn_0003_6_12"]={
		{{0.692144532, -0.04745364, 0.269817486, 0.987713477, }, {15, 33, }, {{350, }, {300, }, }, }, 
	}, 
	-- ["ADBE_Motion_Blur_0002_6_13"]={
	-- 	{{0.46913584, 0.590295263, 0.126598551, 0.999999919, }, {15, 33, }, {{10, }, {0, }, }, }, 
	-- }, 
	["ADBE_Exposure2_0003_6_14"]={
		{{0.166666667, 0, 0.833333333, 1, }, {15, 18, }, {{0, }, {0.7, }, }, }, 
		{{0.301982386, -0.261648732, 0, 1, }, {18, 36, }, {{0.7, }, {0, }, }, }, 
	}, 
	["ADBE_Exposure2_0004_6_15"]={
		{{0.166666667, 0, 0.833333333, 1, }, {15, 18, }, {{0, }, {0.1, }, }, }, 
		{{0.301982386, -0.203504569, 0, 1, }, {18, 36, }, {{0.1, }, {0, }, }, }, 
	}, 
	["ADBE_Exposure2_0005_6_16"]={
		{{0.166666667, 0, 0.833333333, 1, }, {15, 18, }, {{1, }, {0.9, }, }, }, 
		{{0.301982386, -0.203504569, 0, 1, }, {18, 36, }, {{0.9, }, {1, }, }, }, 
	}, 
	["ADBE_Gaussian_Blur_2_0001_7_17"]={
		{{0.166666667, 0, 0.833333333, 1, }, {15, 18, }, {{0, }, {20, }, }, }, 
		{{0.383204096, 0, 0.435909132, 0.989724053, }, {18, 36, }, {{20, }, {0, }, }, }, 
	}, 

    ["self_fold_position"]={
		{{0,0,1,1, }, {15, 16, }, {{0, 0, }, {0, 0, }, }, }, 
		{{0,0,1,1, }, {16, 17, }, {{0, 0, }, {20, 20, }, }, }, 
		{{0,0,1,1, }, {17, 18, }, {{20, 20, }, {50, 50, }, }, }, 
		{{0,0,1,1, }, {18, 19, }, {{50, 50, }, {337.900, 229.100, }, }, }, 
		{{0,0,1,1, }, {19, 20, }, {{337.900, 229.100, }, {553.650, 459.010, }, }, }, 
		{{0,0,1,1, }, {20, 21, }, {{553.650, 459.010, }, {646.770, 544.200, }, }, }, 
		{{0,0,1,1, }, {21, 22, }, {{646.770, 544.200, }, {730.870, 661.800, }, }, }, 
		{{0,0,1,1, }, {22, 23, }, {{730.870, 661.800, }, {827.970, 799.400, }, }, }, 
		{{0,0,1,1, }, {23, 24, }, {{827.970, 799.400, }, {879.480, 862.470, }, }, }, 
		{{0,0,1,1, }, {24, 26, }, {{879.480, 862.470, }, {1280, 1280, }, }, }, 
	}, 
    ["self_back_offset"]={
		{{0,0,1,1, }, {15, 16, }, {{0.5, -0.5}, {0.33, -0.33, }, }, }, 
		{{0,0,1,1, }, {16, 17, }, {{0.33, -0.33, }, {0.25, -0.25, }, }, }, 
		{{0,0,1,1, }, {17, 18, }, {{0.25, -0.25, }, {0.06, -0.06, }, }, }, 
		{{0,0,1,1, }, {18, 19, }, {{0.06, -0.06, }, {0.0, -0.0, }, }, }, 
	}, 
    ["self_fold_radius"]={
		{{0,0,1,1, }, {15, 16, }, {{0.05, }, {0.05, }, }, }, 
		{{0,0,1,1, }, {16, 17, }, {{0.05, }, {0.14, }, }, }, 
		{{0,0,1,1, }, {17, 18, }, {{0.14, }, {0.18, }, }, }, 
		{{0,0,1,1, }, {18, 19, }, {{0.18, }, {0.18, }, }, }, 
		{{0,0,1,1, }, {19, 20, }, {{0.18, }, {0.18, }, }, }, 
		{{0,0,1,1, }, {20, 21, }, {{0.18, }, {0.24, }, }, }, 
		{{0,0,1,1, }, {21, 22, }, {{0.24, }, {0.26, }, }, }, 
	}, 
}

function SeekModeScript:onStart(comp)
-- AudioCodeInserted:onStart
-- =========================
if comp.entity.scene:getLaunchMode() == "AUDIO" then
    local AudioProxyManager = includeRelativePath("AudioProxyManager")
    self.audioProxyManager = AudioProxyManager.new(comp.entity.scene, comp.entity)
    self.audioProxyManager:onStart()
    return
end
-- ===========END===========

    self.front_mat = comp.entity.scene:findEntityBy("front"):getComponent("MeshRenderer").material
    self.back_mat = comp.entity.scene:findEntityBy("back"):getComponent("MeshRenderer").material

    self.input1 = comp.entity.scene.assetMgr:SyncLoad("image/1.png")
    self.input2 = comp.entity.scene.assetMgr:SyncLoad("image/2.png")

    self.front_mat:setTex("inputTex", self.input1)
    self.back_mat:setTex("inputTex", self.input2)

    self.blur_mat1 = comp.entity.scene:findEntityBy("blur1"):getComponent("MeshRenderer").material
    self.blur_mat2 = comp.entity.scene:findEntityBy("blur2"):getComponent("MeshRenderer").material

    self.back_shadow_mat = comp.entity.scene:findEntityBy("back_shadow"):getComponent("MeshRenderer").material
    self.final_mat = comp.entity.scene:findEntityBy("final"):getComponent("MeshRenderer").material

    self.attrs = AETools:new(ae_attribute)

    self.final_e = comp.entity.scene:findEntityBy("final")
    self.anim1 = self.final_e:getComponent("AnimSeqComponent")

    self.frame = 0
    
end

function SeekModeScript:_AutoPlay(deltaTime)
    if self.autoPlay == true and isEditor then
        self.curTime = (self.curTime + deltaTime) % self.duration
        self.progress = self.curTime / self.duration
    else
        self.curTime = 0
    end
end

function SeekModeScript:onUpdate(comp, deltaTime)
    -- AudioCodeInserted:onUpdate
    -- =========================
    if comp.entity.scene:getLaunchMode() == "AUDIO" then
        if self.audioProxyManager then
            self.audioProxyManager:onUpdate()
        end
        return
    end
    -- ===========END===========
    self.width = Amaz.BuiltinObject:getInputTextureWidth()
    self.height = Amaz.BuiltinObject:getInputTextureHeight()

    self:_AutoPlay(deltaTime)
    local input1 = Amaz.BuiltinObject.getUserTexture("#TransitionInput0")
    local input2 = Amaz.BuiltinObject.getUserTexture("#TransitionInput1")
    if input1 and input2 then
        self.input1 = input1
        self.input2 = input2
        self.curTime = Amaz.Input.frameTimestamp
        self.progress = Amaz.Input.frameTimestamp
    end

    local p = math.floor(self.progress*21)/21
    p = self.progress

    self.front_mat:setTex("inputTex", self.input1)
    self.back_mat:setTex("inputTex", self.input2)
    self.back_shadow_mat:setTex("inputTex", self.input2)

    self.frame = self.frame + 1

    self:_UpdateFront(p)
    self:_UpdateBack(p)
    self:_UpdateFinal(p)
end

function SeekModeScript:_UpdateFront(_p)
    local p = _p
    local blurSize = self.attrs:GetVal("ADBE_Gaussian_Blur_2_0001_7_17", p)[1]

    self.blur_mat1:setFloat("blurSize", blurSize * 0.0005)
    self.blur_mat2:setFloat("blurSize", blurSize * 0.0005)
end

function SeekModeScript:_UpdateBack(_p)
    local p = _p
    local b_scale = self.attrs:GetVal("ADBE_Scale_0_0", p)[1]
    Amaz.LOGI("lrc "..p*21+15, tostring(b_scale))
    self.back_mat:setFloat("b_scale", b_scale*0.01)
    self.back_shadow_mat:setFloat("b_scale", b_scale*0.01 * 1)

    local u_Intensity = self.attrs:GetVal("ADBE_Exposure2_0003_6_14", p)[1]
    self.back_mat:setFloat("u_Intensity", u_Intensity * 0.8)

    local u_Offset = self.attrs:GetVal("ADBE_Exposure2_0004_6_15", p)[1]
    self.back_mat:setFloat("u_Offset", u_Offset)

    local u_GrayscaleCorrect = self.attrs:GetVal("ADBE_Exposure2_0005_6_16", p)[1]
    self.back_mat:setFloat("u_GrayscaleCorrect", u_GrayscaleCorrect)

    self.back_mat:setFloat("u_Alpha", 1)

    self.back_mat:setVec2("inCornerPosition", Amaz.Vector2f(self.width, 0))
    self.back_shadow_mat:setVec2("inCornerPosition", Amaz.Vector2f(self.width, 0))

    local inFoldPosition = self.inFoldPosition
    inFoldPosition = self.attrs:GetVal("self_fold_position", p)
    inFoldPosition = Amaz.Vector2f(inFoldPosition[1]/1280*self.width, inFoldPosition[2]/1280*self.height)
    -- Amaz.LOGI("lrc inFoldPosition "..p*21+15, tostring(inFoldPosition))
    self.back_mat:setVec2("inFoldPosition", inFoldPosition)
    self.back_shadow_mat:setVec2("inFoldPosition", inFoldPosition)


    local foldRadius = self.foldRadius
    foldRadius = self.attrs:GetVal("self_fold_radius", p)[1]
    self.back_mat:setFloat("foldRadius", foldRadius)
    self.back_shadow_mat:setFloat("foldRadius", foldRadius)

    local back_offset = self.back_offset
    back_offset = self.attrs:GetVal("self_back_offset", p)
    back_offset = Amaz.Vector2f(back_offset[1], back_offset[2])
    self.back_mat:setVec2("back_offset", back_offset)
    self.back_shadow_mat:setVec2("back_offset", Amaz.Vector2f(back_offset.x, back_offset.y))

    local shadow_alpha = util.mix(1, 0, util.remap01(0.4, 0.6, p))
    shadow_alpha = 1
    shadow_alpha = shadow_alpha * 0.4
    -- shadow_alpha = 1
    self.final_mat:setFloat("shadow_alpha", shadow_alpha)

    local shadow_offset = util.mix(0, 0.02, util.remap01(0.1, 0.3, p))
    self.final_mat:setFloat("shadow_offset", shadow_offset)
    
end

function SeekModeScript:_UpdateFinal(_p)
    local p = _p
    local u_Intensity = self.attrs:GetVal("ADBE_Exposure2_0003_2_1", p)[1]
    -- Amaz.LOGI("lrc "..p*21+15, u_Intensity)
    self.final_mat:setFloat("u_Intensity", u_Intensity * 0.55)

    local u_Offset = self.attrs:GetVal("ADBE_Exposure2_0004_2_2", p)[1]
    self.final_mat:setFloat("u_Offset", u_Offset)

    local u_GrayscaleCorrect = self.attrs:GetVal("ADBE_Exposure2_0005_2_3", p)[1]
    self.final_mat:setFloat("u_GrayscaleCorrect", u_GrayscaleCorrect)

    self.final_mat:setFloat("u_Alpha", 1)

    local alpha = self.attrs:GetVal("ADBE_Opacity_3_4", p)[1]
    self.final_mat:setFloat("alpha1", alpha*0.01)
    self.final_mat:setFloat("alpha2", alpha*0.01)

    local tsc = math.floor(p*(22-0.0001))
    self.anim1:seek(tsc)
end


function SeekModeScript:onEvent(comp, event)
    -- AudioCodeInserted:onEvent
    -- =========================
    if comp.entity.scene:getLaunchMode() == "AUDIO" then
        if self.audioProxyManager then
            self.audioProxyManager:onEvent(event)
        end
        return
    end
    -- ===========END===========
end
function SeekModeScript:onDestroy()
    -- AudioCodeInserted:onDestroy
    -- =========================
    if self.audioProxyManager then
        self.audioProxyManager:destroy()
        self.audioProxyManager = nil
    end
    -- ===========END===========
end
exports.SeekModeScript = SeekModeScript
return exports