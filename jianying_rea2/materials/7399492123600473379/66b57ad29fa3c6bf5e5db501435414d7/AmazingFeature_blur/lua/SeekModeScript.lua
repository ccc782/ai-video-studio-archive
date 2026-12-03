
local exports = exports or {}
local SeekModeScript = SeekModeScript or {}
SeekModeScript.__index = SeekModeScript
---@class SeekModeScript : ScriptComponent
---@field autoplay boolean
---@field _duration number
---@field curTime number
---@field progress number [UI(Range={0, 1}, Slider)]
---@field threshould number [UI(Range={0, 1}, Slider)]
---@field blurSize number
---@field glow_intensity number
---@field cross_blur_radius Vector2f
---@field progress_bezier Vector4f
---@field effects_adjust_speed number [UI(Range={0, 1}, Slider)]
---@field effects_adjust_horizontal_shift number [UI(Range={0, 1}, Slider)]
---@field effects_adjust_vertical_shift number [UI(Range={0, 1}, Slider)]
---@field effects_adjust_luminance number [UI(Range={0, 1}, Slider)]
---@field effects_adjust_range number [UI(Range={0, 1}, Slider)]
---@field effects_adjust_blur number [UI(Range={0, 1}, Slider)]


local util = {}     ---@class Util
local json = cjson.new()
local rootDir = nil
local record_t = {}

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

local function getBezierDerivative(controls, t)
    local ret = {}
    local xc1 = controls[1]
    local yc1 = controls[2]
    local xc2 = controls[3]
    local yc2 = controls[4]
    ret[1] = 3*xc1*(1-t)*(1-3*t)+3*xc2*(2-3*t)*t+3*t*t
    ret[2] = 3*yc1*(1-t)*(1-3*t)+3*yc2*(2-3*t)*t+3*t*t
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

local function changeVec2ToTable(val)
    return {val.x, val.y}
end

local function changeVec3ToTable(val)
    return {val.x, val.y, val.z}
end

local function changeVec4ToTable(val)
    return {val.x, val.y, val.z, val.w}
end

local function changeCol3ToTable(val)
    return {val.r, val.g, val.b}
end

local function changeCol4ToTable(val)
    return {val.r, val.g, val.b, val.a}
end

local function changeTable2Vec4(t)
    return Amaz.Vector4f(t[1], t[2], t[3], t[4])
end

local function changeTable2Vec3(t)
    return Amaz.Vector3f(t[1], t[2], t[3])
end

local function changeTable2Vec2(t)
    return Amaz.Vector2f(t[1], t[2])
end

local function changeTable2Col3(t)
    return Amaz.Color(t[1], t[2], t[3])
end

local function changeTable2Col4(t)
    return Amaz.Color(t[1], t[2], t[3], t[4])
end

local _typeSwitch = {
    ["vec4"] = function(v)
        return changeVec4ToTable(v)
    end,
    ["vec3"] = function(v)
        return changeVec3ToTable(v)
    end,
    ["vec2"] = function(v)
        return changeVec2ToTable(v)
    end,
    ["float"] = function(v)
        return tonumber(v)
    end,
    ["string"] = function(v)
        return tostring(v)
    end,
    ["col3"] = function(v)
        return changeCol3ToTable(v)
    end,
    ["col4"] = function(v)
        return changeCol4ToTable(v)
    end,

    -- change table to userdata
    ["_vec4"] = function(v)
        return changeTable2Vec4(v)
    end,
    ["_vec3"] = function(v)
        return changeTable2Vec3(v)
    end,
    ["_vec2"] = function(v)
        return changeTable2Vec2(v)
    end,
    ["_float"] = function(v)
        return tonumber(v)
    end,
    ["_string"] = function(v)
        return tostring(v)
    end,
    ["_col3"] = function(v)
        return changeTable2Col3(v)
    end,
    ["_col4"] = function(v)
        return changeTable2Col4(v)
    end,
}

local function typeSwitch()
    return _typeSwitch
end

local function createTableContent()
    -- Amaz.LOGI("lrc", "createTableContent")
    local t = {}
    for k,v in pairs(record_t) do
        t[k] = {}
        t[k]["type"] = v["type"]
        t[k]["val"] = v["func"](v["val"])
    end
    return t
end

function util.registerParams(_name, _data, _type)
    record_t[_name] = {
        ["type"] = _type,
        ["val"] = _data,
        ["func"] = _typeSwitch[_type]
    }
end

function util.getRegistedParams()
    return record_t
end

function util.setRegistedVal(_name, _data)
    record_t[_name]["val"] = _data
end

function util.getRootDir()
    if rootDir == nil then
        local str = debug.getinfo(2, "S").source
        rootDir = str:match("@?(.*/)")
    end
    Amaz.LOGI("lrc getRootDir 123", tostring(rootDir))
    return rootDir
end

function util.registerRootDir(path)
    rootDir = path
end

function util.bezier(controls)
    local control = controls
    if type(control) ~= "table" then
        control = changeVec4ToTable(controls)
    end
    return function (t, b, c, d)
        t = t/d
        local tvalue = getBezierTfromX(control, t)
        local value =  getBezierValue(control, tvalue)
        return b + c * value[2]
    end
end

function util.remap01(a,b,x)
    if x < a then return 0 end
    if x > b then return 1 end
    return (x-a)/(b-a)
end
function util.remapNew(a,b,x)
    return (b - a) * x + a
end
function util.mix(a, b, x)
    return a * (1-x) + b * x
end

function util.CreateJsonFile(file_path)
    local t = createTableContent()
    local content = json.encode(t)
    local file = io.open(util.getRootDir()..file_path, "w+b")
    if file then
      file:write(tostring(content))
      io.close(file)
    end
end

function util.ReadFromJson(file_path)
    local file = io.input(util.getRootDir()..file_path)
    local json_data = json.decode(io.read("*a"))
    local res = {}
    for k, v in pairs(json_data) do
        local func = _typeSwitch["_"..tostring(v["type"])]
        res[k] = func(v["val"])
    end
    return res
end

function util.bezierWithParams(input_val_4, min_val, max_val, in_val, reverse)
    if type(input_val_4) == "tabke" then
        if reverse == nil then
            return util.bezier(input_val_4)(util.remap01(min_val, max_val, in_val), 0, 1, 1)
        else
            return util.bezier(input_val_4)(1-util.remap01(min_val, max_val, in_val), 0, 1, 1)
        end
    else
        if reverse == nil then
            return util.bezier(util.changeVec4ToTable(input_val_4))(util.remap01(min_val, max_val, in_val), 0, 1, 1)
        else
            return util.bezier(util.changeVec4ToTable(input_val_4))(1-util.remap01(min_val, max_val, in_val), 0, 1, 1)
        end
    end
end


function util.clamp(min, max, value)
	return math.min(math.max(value, min), max)
end

function util.test()
    Amaz.LOGI("lrc", "test123")
end

local ratio_str_list = {
    '1_1', '235_1', '3_4', '4_3', '9_16', '16_9', '2_1'
}

local ratioList = {1.000,2.3500,0.7500,1.3333,0.5625,1.77777, 2}

local sliders = {
    "effects_adjust_speed",
    "effects_adjust_horizontal_shift",
    "effects_adjust_vertical_shift",
    "effects_adjust_luminance",
    "effects_adjust_range",
    "effects_adjust_blur",
}

local function remap01(a,b,x)
    if x < a then return 0 end
    if x > b then return 1 end
    return (x-a)/(b-a)
end

local function mix(a, b, x)
    return a * (1-x) + b * x
end

function SeekModeScript.new(construct, ...)
    local self = setmetatable({}, SeekModeScript)
    if construct and SeekModeScript.constructor then SeekModeScript.constructor(self, ...) end
    EffectSdk.LOG_LEVEL(8, "lrc ========>>: new")
    self.startTime = 0.0
    self.endTime = 3.0
    self.curTime = 0.0
    self.width = 0
    self.height = 0

    -- Editor about ---
    self.autoplay = false
    self._duration = 3
    self.duration = 2

    -- Runtime ---
    self.progress = 0

    self.frame = 0

    self.threshould = 0.5
    self.blurSize = 0.1
    self.glow_intensity = 1
    self.cross_blur_radius = Amaz.Vector2f(0, 0)

    self.progress_bezier = Amaz.Vector4f(.42,0,.44,1)

    -- self.screen2_alpha_range = Amaz.Vector2f(0.3, 0.7)
    -- self.screen2_pos_range = Amaz.Vector2f(0.2, 0.2)
    -- self.screen2_arrange_info = Amaz.Vector3f(1.5, 0.2, 4)

    -- self.screen3_random_pos_and_scale_info = Amaz.Vector3f(0.05, 0.03, 0.9)
    -- self.screen3_random_alpha_range_and_timer = Amaz.Vector3f(0.6, 0.8, 3)
    -- self.screen3_arrange_info = Amaz.Vector3f(0.007, 1, 0)

    -- self.screen4_wave_info = Amaz.Vector4f(1, 0.2, 0, 0.6)

    -- self.screen1_4_border_size = Amaz.Vector2f(1,1)

    -- self.screen2_extra_scale = 1

    -- self.screen3_animScale = 1

    -- for i = 1, #ratio_str_list do
    --     self["screen2_arrange_info"..ratio_str_list[i]] = Amaz.Vector3f(2.4, 0.06, 4)
    -- end

    for i = 1, #sliders do
        self[sliders[i]] = 1
    end

    return self
end

function SeekModeScript:constructor()

end

function SeekModeScript:onStart(comp)
    EffectSdk.LOG_LEVEL(8, "lrc ========>>: onStart")

    self.grey_mat = comp.entity.scene:findEntityBy("grey"):getComponent("MeshRenderer").material
    self.cross_blur_mat = comp.entity.scene:findEntityBy("cross_blur"):getComponent("MeshRenderer").material
    self.glow_mat = comp.entity.scene:findEntityBy("glow"):getComponent("MeshRenderer").material
    -- self.cam_screen_entity = {}
    for i = 1, 6 do
        self["blur"..i.."_mat"] = comp.entity.scene:findEntityBy("blur"..i):getComponent("MeshRenderer").material
    end

end

function SeekModeScript:onUpdate(comp, detalTime)
    if Amaz.Macros and Amaz.Macros.EditorSDK then
        self.curTime = self.curTime + detalTime
    end
    self:seekToTime(comp, self.curTime - self.startTime)
end

function SeekModeScript:autoPlay(time)
    if Amaz.Macros and Amaz.Macros.EditorSDK then
        if self.autoplay then
            self.progress = time % self._duration / (self._duration + 0.01)
        end
    else
        -- self.duration = self.endTime - self.startTime
        -- -- local whole = self._duration / self.duration
        -- self.progress = time % (self._duration+0.001) / (self._duration + 0.001)
        self.progress = util.clamp(0, 1, (time / self._duration))
    end
end

function SeekModeScript:seekToTime(comp, time)

    self.duration = self.endTime - self.startTime
    if self.effects_adjust_speed < 0.33 then
        self._duration = util.mix(self.duration*2, self.duration * 2/3, util.remap01(0.01, 0.33, self.effects_adjust_speed))
    else
        self._duration = util.mix(self.duration * 2/3, self.duration * 1/3, util.remap01(0.33, 1, self.effects_adjust_speed))
    end
    self:autoPlay(time)

    self.grey_mat:setFloat("threshould", self.threshould)
 
    for i = 1, 4 do
        self["blur"..i.."_mat"]:setFloat("blurSize", self.blurSize)
    end

    local bezier_val = {.42,0,.44,1}
    local p = util.bezier(changeVec4ToTable(self.progress_bezier))(self.progress,0,1,1)

    if self.effects_adjust_range > 0.5 then
        p = mix(1, 0, p)
    end

    self["blur5_mat"]:setFloat("blurSize", self.blurSize * self.effects_adjust_blur * (1-p))
    self["blur6_mat"]:setFloat("blurSize", self.blurSize * self.effects_adjust_blur * (1-p))


    local cross_blur_radius = Amaz.Vector2f(
        util.mix(self.cross_blur_radius.x*0., self.cross_blur_radius.x, self.effects_adjust_horizontal_shift),
        util.mix(self.cross_blur_radius.y*0., self.cross_blur_radius.y, self.effects_adjust_vertical_shift)
    )
    self.cross_blur_mat:setVec2("radius", Amaz.Vector2f(
        util.mix(cross_blur_radius.x, 0, p),
        util.mix(cross_blur_radius.y, 0, p)
    ))

    local glow_intensity = util.mix(self.glow_intensity*0., self.glow_intensity, self.effects_adjust_luminance)

    self.glow_mat:setFloat("glow_intensity", util.mix(glow_intensity, 0, p) * 1.)

    if self.effects_adjust_speed < 0.01 then
        self.cross_blur_mat:setVec2("radius", self.cross_blur_radius)
        self.glow_mat:setFloat("glow_intensity", self.glow_intensity)
    end
    Amaz.LOGI("lrc glow", self.glow_mat:getFloat("glow_intensity"))
    Amaz.LOGI("lrc effects_adjust_luminance", self.effects_adjust_luminance)
    Amaz.LOGI("lrc effects_adjust_speed", self.effects_adjust_speed)

    local w = Amaz.BuiltinObject:getInputTextureWidth()
    local h = Amaz.BuiltinObject:getInputTextureHeight()

    if w ~= self.width or h ~= self.height then
        self.width = w
        self.height = h
    end
end
function SeekModeScript:onEvent(sys, event)
    for i = 1, #sliders do
        if sliders[i] == event.args:get(0) then
            self[sliders[i]] = event.args:get(1)
        end

        if condition then
            -- body
        end
    end
end
exports.SeekModeScript = SeekModeScript
return exports
