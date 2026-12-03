local Utils = require("common/Utils")
local Helper = require("cc/Helper")
local AE = require("AE")
local Mat3 = require("common/Mat3")
local AEAdapter = require("common/AEAdapter")

local MAX_RADIUS = 20
local FADE_HALF_RANGE = 0.25

local TRMain = {}
TRMain.__index = TRMain
function TRMain.new (env)
    local self = setmetatable({}, TRMain)
    self.KEY_FRAMES = 80
    self.AE = AE
    return self
end


function TRMain:create (env, scene)
    Helper.initPipeline(scene, "TransitionScript")
    self.ae = AEAdapter:new()
    self.ae:addKeyframes("", self.AE)
    self.DURATION = 17 / 30
    self.scene = scene
    --Helper.initPipeline(scene, "@Pipeline")

    --self.shape0 = scene:findEntityBy("shape0"):getComponent("MeshRenderer").material
    --self.shape1 = scene:findEntityBy("shape1"):getComponent("MeshRenderer").material
    --self.blend = scene:findEntityBy("blend"):getComponent("MeshRenderer").material
    --self.bx = scene:findEntityBy("bx"):getComponent("MeshRenderer").material
    --self.by = scene:findEntityBy("by"):getComponent("MeshRenderer").material
    --self.camera0 = scene:findEntityBy("camera_shape0")
    --self.camera1 = scene:findEntityBy("camera_shape1")
    --self.rt0 = self.camera0:getComponent("Camera").renderTexture
    --self.rt1 = self.camera1:getComponent("Camera").renderTexture

    self.blend0 = scene:findEntityBy("Blend0"):getComponent("MeshRenderer").material
    self.blend1 = scene:findEntityBy("Blend1"):getComponent("MeshRenderer").material

    self.motion = scene:findEntityBy("Motion"):getComponent("MeshRenderer").material
    self.LumiOpticsCompensation = scene:findEntityBy("LumiOpticsCompensation"):getComponent("ScriptComponent")
    self.LumiWarp = scene:findEntityBy("LumiWarp"):getComponent("ScriptComponent")
    self.rt1 = scene.assetMgr:SyncLoad("rt/rt1.rt")
    self.rt2 = scene.assetMgr:SyncLoad("rt/rt2.rt")
end

function TRMain:layout (env, w, h)

    local s = math.min(w, h) / 1080
    w = w / s
    h = h / s
    self.screenSize = Amaz.Vector2f(w, h);
    self.w = w
    self.h = h

    self.motion:setVec2("u_screen_size", self.screenSize)
    self.motion:setVec2("u_sprite_size", self.screenSize)
end

function TRMain:update (env, tex0, tex1, t, duration)
    local elapsed = Utils.mix(15 / 30, 32 / 30, t);

    local pecent = Utils.mix(1.0, 0.75, Utils.step(0.05, 0.15, t) * Utils.step(0.95, 0.85, t) )
    self.rt1.pecentX = pecent
    self.rt1.pecentY = pecent
    self.rt2.pecentX = pecent
    self.rt2.pecentY = pecent

    if not self.LumiOpticsCompensationTool then
        self.LumiOpticsCompensationTool = Helper.getLuaObject(self.LumiOpticsCompensation)
    end

    if not self.LumiWarpTool then
        self.LumiWarpTool = Helper.getLuaObject(self.LumiWarp)
    end

    if self.LumiWarpTool then
        self.LumiWarpTool.bend = self.ae:get("/ADBE IE-54ebc873811258829eb04f0-0003_4", elapsed)[1]
    end

    if self.LumiOpticsCompensationTool then
        self.LumiOpticsCompensationTool.fov = self.ae:get("/FOV", elapsed)[1]
    end


    self.blend0:setTex("u_base", tex0)
    self.blend1:setTex("u_base", tex1)

    local texIndex = math.ceil(Utils.mix(0, 78.00001, t))
    local lightTex = self.scene.assetMgr:SyncLoad("image/xy/xy_00" .. texIndex .. ".png")
    self.blend0:setTex("u_src0", lightTex)
    self.blend1:setTex("u_src0", lightTex)

    local lightOpacity0 = self.ae:get("/LightOpacity1", elapsed)[1] / 100
    local lightOpacity1 = self.ae:get("/LightOpacity2", elapsed)[1] / 100
    self.blend0:setFloat("u_opacity0", lightOpacity0)
    self.blend1:setFloat("u_opacity0", lightOpacity1)


    local time = Utils.mix(0.5, 3, Utils.step(0.05,0.15, t))

    local progress0 = elapsed -- (0.75 / 30)
    local progress1 = progress0 + (time / 30)
    local matrices0 = {}
    local matrices1 = {}
    local opacity1 = Amaz.FloatVector()
    for i = 0, self.KEY_FRAMES do
        elapsed = Utils.mix(progress0, progress1, i/self.KEY_FRAMES)
        --local r0 = -self.ae:GetVal("rotate0", elapsed)[1]
        --local x0 = self.w * 0.5
        --local y0 = self.h * 0.5
        --local p, x1, y1
        local xx = (self.ae:get("/ADBE Position_3", elapsed)[1] / 1080) * self.w
        local yy = (1 - (self.ae:get("/ADBE Position_1_5", elapsed)[1] / 1080)) * self.h
        local ss = self.ae:get("/ADBE Scale_7", elapsed)[1] / 100

        local tex1Move = self.ae:get("/ADBE Position_13", elapsed)
        local xx1 = (tex1Move[1] / 1080) * self.w
        local yy1 = (1 - (tex1Move[2] / 1080)) * self.h

        local tex2Move = self.ae:get("/ADBE Position_14", elapsed)
        local xx2 = (tex2Move[1] / 1080) * self.w
        local yy2 = (1 - (tex2Move[2] / 1080)) * self.h

        table.insert(matrices0, Mat3.makeTransform(nil, {
            {x = 0, y = self.h},
            {x = xx, y = yy, s = ss},
            {x = xx1, y = yy1},
            {w = self.w, h = self.h, ax = 0.5, ay = 0.5},
        }))

        table.insert(matrices1, Mat3.makeTransform(nil, {
            {x = 0, y = self.h},
            {x = xx, y = yy},
            {x = xx2, y = yy2},
            {w = self.w, h = self.h, ax = 0.5, ay = 0.5},
        }))

        local o1 = self.ae:get("/ADBE Opacity_22", elapsed)[1] / 100
        opacity1:pushBack(o1)
    end
    Mat3.toMaterialVector(self.motion, "u_matrices0", matrices0)
    Mat3.toMaterialVector(self.motion, "u_matrices1", matrices1)

    self.motion:setFloatVector("u_opacity1", opacity1)


end


return TRMain