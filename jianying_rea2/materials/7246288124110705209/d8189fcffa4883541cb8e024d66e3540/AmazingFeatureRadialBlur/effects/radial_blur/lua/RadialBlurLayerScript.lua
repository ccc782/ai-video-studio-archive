
local isEditor = (Amaz.Macros and Amaz.Macros.EditorSDK) and true or false
local exports = exports or {}
local RadialBlurLayerScript = RadialBlurLayerScript or {}

---@class RadialBlurLayerScript : ScriptComponent
---@field Type int [UI(Range={1, 6}, Slider)]
---@field Amount number [UI(Range={-250, 250}, Slider)]
---@field Quality number [UI(Range={10, 100}, Slider)]
---@field Center Vector2f
---@field progress number [UI(Range={0, 1}, Slider)]
---@field duration number
---@field autoPlay boolean
RadialBlurLayerScript.__index = RadialBlurLayerScript

local cc_radial_blur_type = {
    "Straight Zoom", "Fading Zoom", "Centered Zoom", "Rotate", "Scratch", "Rotate Fading"
}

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

    self.all_frame = max_frame - min_frame + 1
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

local ae_attribute = {
	["ADBE_IE_f27e10b94d011bf31c57ec1-0002_0_0"]={
		{{0.78525372, 0, 0.66666667, 1, }, {4, 9, }, {{0, }, {5, }, }, }, 
		{{0.33333333, 0, 0.098601112, 1, }, {9, 16, }, {{5, }, {0, }, }, }, 
	}, 
	["ADBE_IE_a5be906a74ef7c9be2a4ec6-0004_1_1"]={
		{{1, 0, 0.66666667, 1, }, {0, 9, }, {{0, }, {50, }, }, }, 
		{{0.123754466, 0, 0, 1, }, {9, 21, }, {{50, }, {0, }, }, }, 
	}, 
	["ADBE_Position_2_2"]={
		{{0.333333, 0, 0.314938, 1, }, {0, 5, }, {{640, 640, 0, }, {670.131948406, 645.333438796, 0, }, }, }, 
		{{0.333333, 0, 0.342155, 0.984167, }, {5, 12, }, {{670.131948406, 645.333438796, 0, }, {619.870887393, 629.59572222, 0, }, }, }, 
		{{0.333333, 0, 0.174665, 1, }, {12, 21, }, {{619.870887393, 629.59572222, 0, }, {640, 640, 0, }, }, }, 
	}, 
	["ADBE_Scale_2_3"]={
		{{0.239891426,0.239891426,0.33333333, 0,0,0.33333333, 0.781255198,0.786793156,0.66666667, 0.402385728,0.159424026,0.66666667, }, {0, 5, }, {{100, 100, 100, }, {124.173118, 115, 100, }, }, }, 
		{{0.116318072,0.263721211,0.33333333, -0.823292594,-2.31330962,0.33333333, 0.035769512,0.076726792,0.666666667, 0.890361541,1.313019609,0.666666667, }, {5, 18, }, {{124.173118, 115, 100, }, {99.913596841, 97.471218176, 100, }, }, }, 
		{{0.308012496,0.304475186,0.333333335, -8.320555753,0.605456468,0.333333335, 0.66666667,0.66666667,0.66666667, 1,1,0.66666667, }, {18, 29, }, {{99.913596841, 97.471218176, 100, }, {100, 100, 100, }, }, }, 
	}, 
	["ADBE_Rotate_Z_2_4"]={
		{{0.33333333, 0, 0.66666667, 1, }, {0, 4, }, {{0, }, {2, }, }, }, 
		{{0.33333333, 0, 0.66666667, 1, }, {4, 10, }, {{2, }, {-2, }, }, }, 
		{{0.410795915, 0, 0.387404386, 0.840995321, }, {10, 18, }, {{-2, }, {0.017119, }, }, }, 
		{{0.216569431, -9.232583807, 0.654950456, -2.491683928, }, {18, 29, }, {{0.017119, }, {0, }, }, }, 
	}, 
	["ADBE_Optics_Compensation_0001_3_5"]={
		{{0.710847537, 0, 0.731087767, 1, }, {0, 9, }, {{0, }, {110, }, }, }, 
	}, 
	["ADBE_Optics_Compensation_0001_4_6"]={
		{{0.33333333, 0, 0, 1, }, {8, 21, }, {{110, }, {0, }, }, }, 
	}, 
}

function RadialBlurLayerScript.new()
    local self = {}
    setmetatable(self, RadialBlurLayerScript)
    self.transform = {}
    self.Type = 1
    self.lastType = ""
    self.Amount = 0.0
    self.Quality = 10
    self.Center = Amaz.Vector2f(0.5, 0.5)
    self.MatTable = {}
    self.progress = 0.0
    self.autoPlay = true
    self.curTime = 0.0
    self.duration = 1.0
    return self
end

function RadialBlurLayerScript:_AutoPlay(deltaTime)
    if self.autoPlay == true and isEditor then
        self.curTime = (self.curTime + deltaTime) % self.duration
        self.progress = self.curTime / self.duration
    else
        self.curTime = 0
    end
end

function RadialBlurLayerScript:onStart(comp)
    -- MultiFeatureAudioGuard
    local audioGuardScene = comp and comp.entity and comp.entity.scene
    if audioGuardScene == nil then return end
    if audioGuardScene:getLaunchMode() == "AUDIO" then
        self.scene = audioGuardScene
        if self.scene == nil then
            return
        end
        -- set entities visible
        local entities = self.scene.entities
        for i = 0, entities:size() - 1 do
            local entity = entities:get(i)
            entity.visible = false
        end
        return
    end
    -- EndMultiFeatureAudioGuard

    -- self.MatTable["Straight Zoom"] = comp.entity.scene:findEntityBy("Straight_Zoom_Radial_Blur"):getComponent("MeshRenderer")
    -- self.MatTable["Fading Zoom"] = comp.entity.scene:findEntityBy("Fading_Zoom_Radial_Blur"):getComponent("MeshRenderer")
    self.MatTable["Centered Zoom"] = comp.entity.scene:findEntityBy("Centered_Zoom_Radial_Blur"):getComponent("MeshRenderer")
    -- self.MatTable["Rotate"] = comp.entity.scene:findEntityBy("Rotate_Radial_Blur"):getComponent("MeshRenderer")
    -- self.MatTable["Scratch"] = comp.entity.scene:findEntityBy("Scratch_Radial_Blur"):getComponent("MeshRenderer")
    -- self.MatTable["Rotate Fading"] = comp.entity.scene:findEntityBy("Rotate_Fading_Radial_Blur"):getComponent("MeshRenderer")

    -- self.MatTable["Straight Zoom"].entity.selfvisible = false
    -- self.MatTable["Fading Zoom"].entity.selfvisible = false
    self.MatTable["Centered Zoom"].entity.selfvisible = false
    -- self.MatTable["Rotate"].entity.selfvisible = false
    -- self.MatTable["Scratch"].entity.selfvisible = false
    -- self.MatTable["Rotate Fading"].entity.selfvisible = false

    self.attrs = AETools:new(ae_attribute)
end

---@param comp Component
---@param deltaTime number
function RadialBlurLayerScript:onUpdate(comp, deltaTime)
    -- MultiFeatureAudioGuard
    if comp.entity.scene:getLaunchMode() == "AUDIO" then return end
    -- EndMultiFeatureAudioGuard

    self:_AutoPlay(deltaTime)
    local input1 = Amaz.BuiltinObject.getUserTexture("#TransitionInput0")
    local input2 = Amaz.BuiltinObject.getUserTexture("#TransitionInput1")
    if input1 and input2 then
        self.input1 = input1
        self.input2 = input2
        self.progress = Amaz.Input.frameTimestamp
    end
    local amount = self.attrs:GetVal("ADBE_IE_a5be906a74ef7c9be2a4ec6-0004_1_1", self.progress)[1]
    if self.lastType ~= self.Type then
        self.MatTable[cc_radial_blur_type[self.Type]].entity.selfvisible = true
        if self.lastType ~= "" then
            self.MatTable[cc_radial_blur_type[self.lastType]].entity.selfvisible = false
        end
        self.lastType = self.Type
    end
    local mat = self.MatTable[cc_radial_blur_type[self.Type]].material
    mat:setFloat("u_Quality", self.Quality)
    mat:setFloat("u_Amount", amount)

    local center = self.Center
    if self.Center_X == nil then
        self.Center_X = self.Center.x
    end
    if self.Center_Y == nil then
        self.Center_Y = self.Center.y
    end
    center = Amaz.Vector2f(self.Center_X, self.Center_Y)
    mat:setVec2("u_Center", center)
end

exports.RadialBlurLayerScript = RadialBlurLayerScript
return exports
