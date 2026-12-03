local Class = require("common/Class")

---@class AEDisplacement
---@field input Texture2D
---@field output RenderTexture
---@field size number [0, 1]
---@field quantity number
---@field complexity number
---@field evolution number
---@field cycle number
---@field offset Vector2f [0, 1]
---@field type number []
---@field fix_type number []
local AEDisplacement = Class:extend()
AEDisplacement.Type = {
    Turbulence = 0, Horizontal = 1, Vertical = 2, Cross = 3
}
AEDisplacement.FixType = {
    None = 0, All = 1, Horizontal = 2, Vertical = 3, Left = 4, Right = 5, Top = 6, Bottom = 7,
    LockAll = 8, LockHorizontal = 9, LockVertical = 10, LockLeft = 11, LockRight = 12, LockTop = 13, LockBottom = 14,
}


---@param scene Scene
---@param pipeline string
function AEDisplacement:constructor (scene, pipeline)
    local root = scene:findEntityBy(pipeline)

    self.mat = root:searchEntity("displacement"):getComponent("MeshRenderer").material
    self.out = root:searchEntity("camera_displacement"):getComponent("Camera")

    self.size = 0
    self.quantity = 0
    self.complexity = 0
    self.evolution = 0
    self.cycle = 100
    self.offset = Amaz.Vector2f(0, 0)
    self.type = self.Type.Turbulence
    self.fixType = self.FixType.All
end

function AEDisplacement:layout (rw, rh, vw, vh)
end

function AEDisplacement:update ()
    self.mat:setFloat("u_Contrast", self.size)
    self.mat:setVec2("u_Scale", Amaz.Vector2f(self.quantity, self.quantity))
    self.mat:setFloat("u_Complexity", self.complexity)
    self.mat:setFloat("u_Evolution", math.abs(self.evolution)/36)
    self.mat:setFloat("u_Cycle", math.max(2, math.floor(self.cycle+0.5)))
    self.mat:setFloat("u_type", self.type);
    self.mat:setFloat("u_fix_type", self.fixType);
    self.mat:setVec2("u_Offset", self.offset)
end


AEDisplacement.getters.input = function (self)
    return self.mat:getTex("inputImageTexture")
end
AEDisplacement.setters.input = function (self, v)
    self.mat:setTex("inputImageTexture", v)
end


AEDisplacement.getters.output = function (self)
    return self.out.renderTexture
end
AEDisplacement.setters.output = function (self, v)
    self.out.renderTexture = v
end


return AEDisplacement