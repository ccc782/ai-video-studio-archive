local Utils = require("common/Utils")
local Helper = require("cc/Helper")
local AEAdapter = require("common/AEAdapter")
local AE = require("AE")


local TRMain = {}
TRMain.__index = TRMain
function TRMain.new ()
    local self =  setmetatable({}, TRMain)
    self.TIME_S = 10/30
    self.TIME_E = 29/30
    self.DESIGN_W = 720
    self.DESIGN_H = 1280
    self.ANCHOR = Amaz.Vector2f(169.3, self.DESIGN_H - 1090)
    self.CENTER = Amaz.Vector2f(178, self.DESIGN_H - 1088)
    self.RENDER_RATIO = 2.0
    self.AE = AE
    return self
end

function TRMain:create (env, scene)
    Helper.initPipeline(scene, "@Pipeline")

    self.expand0 = scene:findEntityBy("expand0"):getComponent("MeshRenderer").material
    self.expand0:setVec2("u_position", Amaz.Vector2f(0.5, 0.5))
    self.expand0:setVec2("u_anchor", Amaz.Vector2f(0.5, 0.5))
    self.expand0:setFloat("u_scale", 1)
    self.expand0:setFloat("u_angle", 0)
    self.blur0 = scene:findEntityBy("blur0"):getComponent("MeshRenderer").material
    self.blur0:setFloat("u_step", 5.0)
    self.move0 = scene:findEntityBy("move0"):getComponent("MeshRenderer").material
    self.move0:setVec2("u_anchor", Amaz.Vector2f(self.ANCHOR.x/self.DESIGN_W, self.ANCHOR.y/self.DESIGN_H))

    self.expand1 = scene:findEntityBy("expand1"):getComponent("MeshRenderer").material
    self.expand1:setVec2("u_position", Amaz.Vector2f(0.5, 0.5))
    self.expand1:setVec2("u_anchor", Amaz.Vector2f(0.5, 0.5))
    self.expand1:setFloat("u_scale", 1)
    self.expand1:setFloat("u_angle", 0)
    self.blur1 = scene:findEntityBy("blur1"):getComponent("MeshRenderer").material
    self.blur1:setFloat("u_step", 5.0)
    self.move1 = scene:findEntityBy("move1"):getComponent("MeshRenderer").material
    self.move1:setVec2("u_anchor", Amaz.Vector2f(self.ANCHOR.x/self.DESIGN_W, self.ANCHOR.y/self.DESIGN_H))

    self.blend = scene:findEntityBy("blend"):getComponent("MeshRenderer").material

    self.rt0 = scene:findEntityBy("camera_move0"):getComponent("Camera").renderTexture
    self.rt1 = scene:findEntityBy("camera_move1"):getComponent("Camera").renderTexture
    self.rt2 = scene:findEntityBy("camera_blur0"):getComponent("Camera").renderTexture
    self.rt3 = scene:findEntityBy("camera_expand0"):getComponent("Camera").renderTexture

    self.ae = AEAdapter:new()
    self.ae:addKeyframes("fg", self.AE.fg)
    self.ae:addKeyframes("bg", self.AE.bg)
end

function TRMain:layout (env, w, h)
    local ew = w * self.RENDER_RATIO
    local eh = h * self.RENDER_RATIO

    self.rt0.width = ew
    self.rt0.height = eh
    self.rt1.width = ew
    self.rt1.height = eh
    self.rt2.width = ew
    self.rt2.height = eh
    self.rt3.width = ew
    self.rt3.height = eh

    local s = math.min(w, h) / self.DESIGN_W
    w = w / s
    h = h / s
    ew = ew / s
    eh = eh / s
    local screenSize = Amaz.Vector2f(w, h)
    local expandedScreenSize = Amaz.Vector2f(ew, eh)

    self.expand0:setVec2("u_screen_size", expandedScreenSize)
    self.expand0:setVec2("u_size", screenSize)
    self.blur0:setVec2("u_screen_size", expandedScreenSize)
    self.blur0:setVec2("u_center", Amaz.Vector2f(self:tr(self.CENTER.x/self.DESIGN_W) * ew, self:tr(self.CENTER.y/self.DESIGN_H) * eh))
    self.move0:setVec2("u_screen_size", expandedScreenSize)
    self.move0:setVec2("u_size", expandedScreenSize)
    self.move0:setVec2("u_anchor", Amaz.Vector2f(self:tr(self.ANCHOR.x/self.DESIGN_W), self:tr(self.ANCHOR.y/self.DESIGN_H)))

    self.expand1:setVec2("u_screen_size", expandedScreenSize)
    self.expand1:setVec2("u_size", screenSize)
    self.blur1:setVec2("u_screen_size", expandedScreenSize)
    self.blur1:setVec2("u_center", Amaz.Vector2f(self:tr(self.CENTER.x/self.DESIGN_W) * ew, self:tr(self.CENTER.y/self.DESIGN_H) * eh))
    self.move1:setVec2("u_screen_size", expandedScreenSize)
    self.move1:setVec2("u_size", expandedScreenSize)
    self.move1:setVec2("u_anchor", Amaz.Vector2f(self:tr(self.ANCHOR.x/self.DESIGN_W), self:tr(self.ANCHOR.y/self.DESIGN_H)))

    self.blend:setVec2("u_screen_size", screenSize)
    self.blend:setVec2("u_size", expandedScreenSize)

    self.ew = ew
    self.eh = eh
end

function TRMain:update (env, tex0, tex1, t)
    local elapsed = Utils.mix(self.TIME_S, self.TIME_E, t)

    self.expand0:setTex("u_tex", tex0)
    local b0 = self.ae:get("bg/ADBE Radial Blur-0001_13", elapsed)[1]
    self.blur0:setFloat("u_radian", math.rad(b0))
    local p0 = self.ae:get("bg/ADBE Position_21", elapsed)
    local x0 = self:tr(p0[1] / self.DESIGN_W)
    local y0 = self:tr(1 - p0[2] / self.DESIGN_H)
    self.move0:setVec2("u_position", Amaz.Vector2f(x0, y0))
    local s0 = self.ae:get("bg/ADBE Scale_25", elapsed)[1] * 0.01
    self.move0:setFloat("u_scale", s0)
    local r0 = -self.ae:get("bg/ADBE Rotate Z_29", elapsed)[1]
    self.move0:setFloat("u_angle", r0)
    local a0 = self.ae:get("bg/ADBE Opacity_30", elapsed)[1] * 0.01
    self.blend:setFloat("u_opacity0", a0)

    self.expand1:setTex("u_tex", tex1)
    local b1 = self.ae:get("fg/ADBE Radial Blur-0001_13", elapsed)[1]
    self.blur1:setFloat("u_radian", math.rad(b1))
    local p1 = self.ae:get("fg/ADBE Position_21", elapsed)
    local x1 = self:tr(p1[1] / self.DESIGN_W)
    local y1 = self:tr(1 - p1[2] / self.DESIGN_H)
    self.move1:setVec2("u_position", Amaz.Vector2f(x1, y1))
    local s1 = self.ae:get("fg/ADBE Scale_25", elapsed)[1] * 0.01
    self.move1:setFloat("u_scale", s1)
    local r1 = -self.ae:get("fg/ADBE Rotate Z_29", elapsed)[1]
    self.move1:setFloat("u_angle", r1)

end

function TRMain:tr (x)
    return ((self.RENDER_RATIO - 1) * 0.5 + x) / self.RENDER_RATIO
end

return TRMain