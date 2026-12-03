
local exports = exports or {}
local AnimScript = AnimScript or {}

---@class AnimScript : ScriptComponent
---@field progress number [UI(Range={0, 1}, Slider)]
---@field auto_play boolean
---@field duration number
AnimScript.__index = AnimScript

------------------------------------ util ------------------------------------
local util = {}     ---@class Util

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

local function changeVec4ToTable(val)
    return {val.x, val.y, val.z, val.w}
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

function util.mix(a, b, x)
    return a * (1-x) + b * x
end

local res_trans = {
    localPosition = {0, 0, -1},
    localScale = {1,1,1},
    localEulerAngle = {0, 0, 0},
}

local function updateTrans(entityMaterial)
    local move = res_trans.localPosition
    local scale = res_trans.localScale
    local rotation = res_trans.localEulerAngle
    
    move[3] = -1 + move[3]

    rotation[1] = -rotation[1]
    rotation[3] = -rotation[3]

    entityMaterial:setVec3("move_info", Amaz.Vector3f(move[1], move[2], move[3]))
    entityMaterial:setVec3("scale_info", Amaz.Vector3f(scale[1], scale[2], scale[3]))
    entityMaterial:setVec3("rotation_info", Amaz.Vector3f(rotation[1], rotation[2], rotation[3]))
end



function AnimScript.new()
    local self = {}
    setmetatable(self, AnimScript)
    -- self.transform = {}
    self.progress = 0.0
    self.auto_play = false
    self.curTime = 0.0
    self.duration = 1.5
    return self
end

---@param comp Component
function AnimScript:onStart(comp)
    self.entityMaterial = comp.entity.scene:findEntityBy("entity"):getComponent("MeshRenderer").material

    -- self.input1 = comp.entity.scene.assetMgr:SyncLoad("image/1.png")
    -- self.input2 = comp.entity.scene.assetMgr:SyncLoad("image/2.png")
end

---@param comp Component
---@param deltaTime number
function AnimScript:onUpdate(comp, deltaTime)
    if self.auto_play then
        self.progress = self.curTime / self.duration
        self.curTime = self.curTime + deltaTime
    else
        self.curTime = 0.0
    end

    local input1 = Amaz.BuiltinObject.getUserTexture("#TransitionInput0")
    local input2 = Amaz.BuiltinObject.getUserTexture("#TransitionInput1")
    if input1 and input2 then
        self.input1 = input1
        self.input2 = input2
        self.curTime = Amaz.Input.frameTimestamp
        self.progress = Amaz.Input.frameTimestamp
    end
    self.entityMaterial:setTex("main1Tex", self.input1)
    self.entityMaterial:setTex("main2Tex", self.input2)

    
    local w = Amaz.BuiltinObject:getInputTextureWidth()
    local h = Amaz.BuiltinObject:getInputTextureHeight()

    local dis_from_cam = -1
    local fovy = 60
    fovy = fovy*0.5/180*math.pi
    local y_scale = math.tan(fovy) * math.abs(dis_from_cam)
    local trans_scale = 25
    y_scale = y_scale * trans_scale


    res_trans.localScale = {
        y_scale * w/h, y_scale, y_scale
    }

    self.entityMaterial:setFloat("alpha", util.remap01(0.47, 0.53, self.progress))

    self.entityMaterial:setFloat("trans_scale", trans_scale)
    self.entityMaterial:setVec2("rotate_center", Amaz.Vector2f(0.5, 0.5))
    self.entityMaterial:setFloat("progress", self.progress)


    local end_push_z_time={0.69999998807907,1}
    local rotate_blur_before_bezier={0.76999998092651,0.0099999997764826,0.8299999833107,0.87000000476837}
    local push_z_after_bezier={0.76999998092651,0.0099999997764826,0.8299999833107,0.87000000476837}
    local begin_rotate_x_time={0,0.30000001192093}
    local rotate_after_z_angle={360,180}
    local rotate_blur_after_bezier={0.76999998092651,0.0099999997764826,0.8299999833107,0.87000000476837}
    local end_rotate_x_time={0.69999998807907,1}
    local rotate_z_before_bezier={0.76999998092651,0.0099999997764826,0.8299999833107,0.87000000476837}
    local rotate_before_z_angle={0,180}
    local max_angle=80
    local rotate_x_before_bezier={0.76999998092651,0.0099999997764826,0.8299999833107,0.87000000476837}
    local begin_push_z_time={0,0.30000001192093}
    local rotate_z_after_bezier={0.76999998092651,0.0099999997764826,0.8299999833107,0.87000000476837}
    local push_z_before_bezier={0.76999998092651,0.0099999997764826,0.8299999833107,0.87000000476837}
    local rotate_x_after_bezier={0.60000002384186,0.029999999329448,0.8299999833107,0.87000000476837}
    local rotate_x_angle=55

   
    local progress = self.progress
    local target_angle = {0, 0}

    if self.progress < 0.5 then
        progress = util.remap01(0, 0.49999, self.progress)
        target_angle = {rotate_before_z_angle[1], rotate_before_z_angle[2]}
    else
        progress = util.remap01(0.50001, 0.99999, self.progress)
        progress = 1 - progress
        target_angle = {rotate_after_z_angle[1], rotate_after_z_angle[2]}
    end


    local x_progress = util.bezier({.48,.24,.69,.6})(progress, 0, 1, 1)
    if self.progress < end_rotate_x_time[1] then
        x_progress = util.remap01(begin_rotate_x_time[1], begin_rotate_x_time[2], self.progress)
        x_progress = util.bezier(rotate_x_before_bezier)(x_progress, 0, 1, 1)
    else
        x_progress = util.remap01(end_rotate_x_time[1], end_rotate_x_time[2], self.progress)
        x_progress = 1 - x_progress
        x_progress = util.bezier(rotate_x_after_bezier)(x_progress, 0, 1, 1)
    end

    local angle_z_progress = util.bezier({.48,.24,.69,.6})(progress, 0, 1, 1)
    if self.progress < 0.5 then
        angle_z_progress = util.remap01(0, 0.5, self.progress)
        angle_z_progress = util.bezier(rotate_z_before_bezier)(angle_z_progress, 0, 1, 1)
    else
        angle_z_progress = util.remap01(0.5, 1, self.progress)
        angle_z_progress = 1 - angle_z_progress
        angle_z_progress = util.bezier(rotate_z_after_bezier)(angle_z_progress, 0, 1, 1)
    end

    progress = util.bezier({.81,.07,.89,.37})(progress, 0, 1, 1)

    res_trans.localEulerAngle = {
        util.mix(0, rotate_x_angle, x_progress), 
        0, 
        util.mix(target_angle[1], target_angle[2], angle_z_progress)}
    local z_progress = self.progress
    if self.progress < end_push_z_time[1] then
        z_progress = util.remap01(begin_push_z_time[1], begin_push_z_time[2], self.progress)
        z_progress = util.bezier(push_z_before_bezier)(z_progress, 0, 1, 1)
    else
        z_progress = util.remap01(end_push_z_time[1], end_push_z_time[2], self.progress)
        z_progress = 1 - z_progress
        z_progress = util.bezier(push_z_after_bezier)(z_progress, 0, 1, 1)
    end
    res_trans.localPosition = {0, 0, util.mix(0, .5, z_progress)}

    local angle_intensity_progress = self.progress
    if self.progress < 0.55 then
        angle_intensity_progress = util.remap01(0, 0.55, angle_intensity_progress)
        angle_intensity_progress = util.bezier(rotate_blur_before_bezier)(angle_intensity_progress, 0, 1, 1)
    else
        angle_intensity_progress = util.remap01(0.55, 1, angle_intensity_progress)
        angle_intensity_progress = 1 - angle_intensity_progress
        angle_intensity_progress = util.bezier(rotate_blur_after_bezier)(angle_intensity_progress, 0, 1, 1)
    end
    self.entityMaterial:setFloat("angle_intensity", util.mix(0, 1, angle_intensity_progress))
    self.entityMaterial:setFloat("light_intensity", util.mix(1., 1.2, angle_intensity_progress))
    self.entityMaterial:setFloat("max_angle", max_angle)

    updateTrans(self.entityMaterial)

end

---@param comp Component
---@param event Event
function AnimScript:onEvent(comp, event)
end

exports.AnimScript = AnimScript
return exports
