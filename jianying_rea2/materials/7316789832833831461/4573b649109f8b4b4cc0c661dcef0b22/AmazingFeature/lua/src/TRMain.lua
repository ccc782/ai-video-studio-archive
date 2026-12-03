local Utils = require("common/Utils")
local AETools = require("common/AETools")
local Helper = require("cc/Helper")
local AE = require("AE")


local TRMain = {}
TRMain.__index = TRMain
function TRMain.new ()
    local self =  setmetatable({}, TRMain)
    self.AE = AE
    return self
end

function TRMain:create (env, scene)
    local order = 0
    order = Helper.initPipeline(scene, "@Pipeline1", order)

    self.blend = scene:findEntityBy("blend"):getComponent("MeshRenderer").material
    self.animMask = scene:findEntityBy("blend"):getComponents("AnimSeqComponent"):get(0)
    self.animLight = scene:findEntityBy("blend"):getComponents("AnimSeqComponent"):get(1)

    self.ae = AETools.new(self.AE)
    self.ae:setAnimFrameRange(0, 37)
end

function TRMain:layout (env, w, h)
    local w1 = math.max(w, h)
    local h1 = math.max(w, h)
    self.blend:setVec2("u_screenSize", Amaz.Vector2f(w, h))
    self.blend:setVec2("u_spriteSize", Amaz.Vector2f(w1, h1))
    self.blend:setFloat("u_rotate", w > h and 90 or 0)
end

function TRMain:update (env, tex0, tex1, progress)
    self.blend:setTex("u_texA", tex0)
    self.blend:setTex("u_texB", tex1)

    local scaleA = self.ae:GetVal("Scale_A", progress)[1] * 0.01
    local scaleB = self.ae:GetVal("Scale_B", progress)[1] * 0.01
    self.blend:setFloat("u_scaleA", scaleA)
    self.blend:setFloat("u_scaleB", scaleB)

    local frame = math.floor(progress * 37)
    self.animMask:seek(frame)
    self.animLight:seek(frame)
end

return TRMain