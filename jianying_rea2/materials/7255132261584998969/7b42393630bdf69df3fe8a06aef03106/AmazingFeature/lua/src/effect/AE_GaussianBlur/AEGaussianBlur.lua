local Class = require("common/Class")


---@class AEGaussianBlur
---@field input Texture2D
---@field output RenderTexture
---@field type number
---@field steps number
---@field intensity number
local AEGaussianBlur = Class:extend()
AEGaussianBlur.Type = {
    Both = 0, Horizontal = 1, Vertical = 2,
}


---@param scene Scene
---@param pipeline string
function AEGaussianBlur:constructor (scene, pipeline)
    local root = scene:findEntityBy(pipeline)
    self.matH = root:searchEntity("BlurX"):getComponent("MeshRenderer").material
    self.matV = root:searchEntity("BlurY"):getComponent("MeshRenderer").material
    self.rt = root:searchEntity("Camera_BlurX"):getComponent("Camera").renderTexture
    self.out = root:searchEntity("Camera_BlurY"):getComponent("Camera")

    self.type = self.Type.Both
    self.steps = 2.5
    self.intensity = 0
end

function AEGaussianBlur:layout (rw, rh, vw, vh)
    self.rt.width = rw
    self.rt.height = rh
end

function AEGaussianBlur:update ()
    local intensity = math.max(self.intensity, 0.0)
    self.matH:setInt("GLOWSAMPLE", math.floor(intensity))
    self.matV:setInt("GLOWSAMPLE", math.floor(intensity))
    self.matH:setFloat("u_Steps", self.steps)
    self.matV:setFloat("u_Steps", self.steps)
    if self.type == self.Type.Horizontal then
        self.matV:setInt("GLOWSAMPLE", 0)
    elseif self.type == self.Type.Vertical then
        self.matH:setInt("GLOWSAMPLE", 0)
    end
end


AEGaussianBlur.getters.input = function (self)
    return self.matH:getTex("u_InputTex")
end
AEGaussianBlur.setters.input = function (self, v)
    self.matH:setTex("u_InputTex", v)
end


AEGaussianBlur.getters.output = function (self)
    return self.out.renderTexture
end
AEGaussianBlur.setters.output = function (self, v)
    self.out.renderTexture = v
end


return AEGaussianBlur