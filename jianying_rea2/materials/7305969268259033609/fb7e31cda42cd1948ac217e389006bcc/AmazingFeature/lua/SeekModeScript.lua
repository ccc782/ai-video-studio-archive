--@input float curTime = 0.0{"widget":"slider","min":0,"max":19.}
local isEditor = (Amaz.Macros and Amaz.Macros.EditorSDK) and true or false
local AETools = AETools or {}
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


-- local ae_attribute = {
-- 	["ADBE_Position_0_0"]={
-- 		{{0.166667, 0.218744, 0.833333, 1, }, {15, 17, }, {{540, 540, 0, }, {498, 588, 0, }, {533, 540, 0, }, {434.075016021729, 562.261207580566, 0, }, }, {6413, }, {0, }, }, 
-- 		{{0.166667, 0, 0.42, 1, }, {17, 20, }, {{498, 588, 0, }, {711.245938835, 544.931464862, 0, }, {563.972007751465, 614.563007354736, 0, }, {770.781961021279, 607.581702899109, 0, }, }, {6413, }, {0, }, }, 
-- 		{{0.23182, 0, 0.530709, 1, }, {20, 22, }, {{711.245938835, 544.931464862, 0, }, {221.649694666, 462.639470882, 0, }, {618.028203544473, 446.837691973816, 0, }, {-129.083490148453, 537.295545405926, 0, }, }, {6413, }, {0, }, }, 
-- 		{{0.29702, 0, 0.628171, 0.429435, }, {22, 24, }, {{221.649694666, 462.639470882, 0, }, {497.323475799, 423.070257002, 0, }, {277.874101862045, 450.671702212872, 0, }, {456.19802947942, 352.177800947313, 0, }, }, {6413, }, {0, }, }, 
-- 		{{0.28253, 0.286485, 0.612032, 1, }, {24, 26, }, {{497.323475799, 423.070257002, 0, }, {902, 508.850759801, 0, }, {604.515850982105, 607.849538618211, 0, }, {902, 508.850759801, 0, }, }, {6413, }, {0, }, }, 
-- 		{{0.318194, 0, 0.650428, 0.565111, }, {26, 29, }, {{902, 508.850759801, 0, }, {623.738382649, 531.006839028, 0, }, {902, 508.850759801, 0, }, {871.339227985914, 747.005252113937, 0, }, }, {6413, }, {0, }, }, 
-- 		{{0.304179, 0.608789, 0.944017, 0.938983, }, {29, 31, }, {{623.738382649, 531.006839028, 0, }, {480.647293664, 513.959279237, 0, }, {569.255377125318, 483.477748146652, 0, }, {490.799478150389, 504.133907494751, 0, }, }, {6413, }, {0, }, }, 
-- 		{{0.041697, 0.15733, 0.57234, 1, }, {31, 34, }, {{480.647293664, 513.959279237, 0, }, {540, 540, 0, }, {475.709875679991, 518.737754998414, 0, }, {540.636569857597, 537.472343444824, 0, }, }, {6413, }, {0, }, }, 
-- 	}, 
-- }

local ae_attribute = {
	["ADBE_Position_0_0"]={
		{{0.166667, 0.218744, 0.833333, 1, }, {15, 16, }, {{540, 540, 0, }, {498, 588, 0, }, {533, 540, 0, }, {434.075016021729, 562.261207580566, 0, }, }, {6413, }, {0, }, }, 
		{{0.166667, 0, 0.42, 1, }, {16, 19, }, {{498, 588, 0, }, {711.245938835, 544.931464862, 0, }, {563.972007751465, 614.563007354736, 0, }, {770.781961021279, 607.581702899109, 0, }, }, {6413, }, {0, }, }, 
		{{0.23182, 0, 0.530709, 1, }, {19, 21, }, {{711.245938835, 544.931464862, 0, }, {221.649694666, 462.639470882, 0, }, {618.028203544473, 446.837691973816, 0, }, {-129.083490148453, 537.295545405926, 0, }, }, {6413, }, {0, }, }, 
		{{0.29702, 0, 0.628171, 0.429435, }, {21, 23, }, {{221.649694666, 462.639470882, 0, }, {497.323475799, 423.070257002, 0, }, {277.874101862045, 450.671702212872, 0, }, {456.19802947942, 352.177800947313, 0, }, }, {6413, }, {0, }, }, 
		{{0.28253, 0.286485, 0.612032, 1, }, {23, 25, }, {{497.323475799, 423.070257002, 0, }, {902, 508.850759801, 0, }, {604.515850982105, 607.849538618211, 0, }, {902, 508.850759801, 0, }, }, {6413, }, {0, }, }, 
		{{0.318194, 0, 0.650428, 0.565111, }, {25, 28, }, {{902, 508.850759801, 0, }, {623.738382649, 531.006839028, 0, }, {902, 508.850759801, 0, }, {871.339227985914, 747.005252113937, 0, }, }, {6413, }, {0, }, }, 
		{{0.304179, 0.608789, 0.944017, 0.938983, }, {28, 30, }, {{623.738382649, 531.006839028, 0, }, {480.647293664, 513.959279237, 0, }, {569.255377125318, 483.477748146652, 0, }, {490.799478150389, 504.133907494751, 0, }, }, {6413, }, {0, }, }, 
		{{0.041697, 0.15733, 0.57234, 1, }, {30, 34, }, {{480.647293664, 513.959279237, 0, }, {540, 540, 0, }, {475.709875679991, 518.737754998414, 0, }, {540.636569857597, 537.472343444824, 0, }, }, {6413, }, {0, }, }, 
        -- {{0.041697, 0.15733, 0.57234, 1, }, {33, 34, }, {{540, 540, 0, }, {540, 540, 0, }, {475.709875679991, 518.737754998414, 0, }, {540.636569857597, 537.472343444824, 0, }, }, {6413, }, {0, }, }, 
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
    self.frameTime = 14
    self.CompositeSize = Amaz.Vector2f(0.0, 0.0)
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
    self.motionBlur = comp.entity.scene:findEntityBy("lumi_motion_blur_2d"):getComponent("ScriptComponent").properties
    self.attrs = AETools:new(ae_attribute)
end


local function CvtOffset(val)
    if type(val) == "table" then
        if #val >= 2 then
            return Amaz.Vector2f((val[1]-540)/1080, (540-val[2])/1080)
        end
    else
        return Amaz.Vector2f(0,0)
    end
end 

function SeekModeScript:getOffset(progress)
    local val1 = self.attrs:GetVal("ADBE_Position_0_0", progress)
    local o1 = CvtOffset(val1)
    return Amaz.Vector2f(o1.x , o1.y)
    -- return Amaz.Vector2f(o1.x + (498 - 475)/950, o1.y - (664 - 475)/950)----------------------
end


function SeekModeScript:seekToTime(comp, time)
    local props = comp.entity:getComponent("ScriptComponent").properties
    if props:has("curTime") and isEditor then
        time = props:get("curTime")/19.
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
    local AEprogress = (time * 19 + 15) / 34
    

    

    
    local fps = AEprogress * 34
    -- local fps = AEprogress * 33
    -- Amaz.LOGE("fps", fps)
    

    if fps < 23 then
        self.mixImgMaterial:setFloat("reset", 0.0);
    else
        self.mixImgMaterial:setFloat("reset", 1.0);
    end


    if fps > self.frameTime then
        self.motionBlur:set("curveOffset", 1)
        local vec2 = Amaz.Vec2Vector()
        for i = 0, 17 do
            local progress = AEprogress-(i/4-2.0) * 1 / 34
            vec2:pushBack(self:getOffset(progress))

        end
        self.motionBlur:set("offsetVector", vec2)

        self.frameTime = math.floor(fps + 1.) 
    end

    if fps > 33.9 then
        self.frameTime = 35

        self.motionBlur:set("curveOffset", 1)
        local vec2 = Amaz.Vec2Vector()
        for i = 0, 17 do
            local progress = AEprogress-(i/4-2.0) * 1 / 34
            vec2:pushBack(self:getOffset(progress))

        end
        self.motionBlur:set("offsetVector", vec2)
    end
    
    
    if fps < self.frameTime - 1. then
        self.frameTime = math.ceil(fps) 

        self.motionBlur:set("curveOffset", 1)
        local vec2 = Amaz.Vec2Vector()
        for i = 0, 17 do
            local progress = (self.frameTime / 34) - (i / 4 - 2.0) * 1 / 34
            vec2:pushBack(self:getOffset(progress))

        end
        self.motionBlur:set("offsetVector", vec2)
    end

    if fps < 15.1 then
        self.frameTime = 15

        self.motionBlur:set("curveOffset", 1)
        local vec2 = Amaz.Vec2Vector()
        for i = 0, 17 do
            local progress = (self.frameTime / 34) - (i / 4 - 2.0) * 1 / 34
            vec2:pushBack(self:getOffset(progress))

        end
        self.motionBlur:set("offsetVector", vec2)
    end
end

local function clamp(val, min, max)
    return math.max(math.min(val, max), min)
end

function SeekModeScript:onEvent(sys, event)
    if self.first == nil then
        self.first = true
    end
end

exports.SeekModeScript = SeekModeScript
return exports
