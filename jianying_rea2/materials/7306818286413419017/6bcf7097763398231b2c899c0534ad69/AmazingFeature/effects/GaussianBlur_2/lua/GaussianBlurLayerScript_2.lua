local exports = exports or {}
local GaussianBlurLayerScript_2 = GaussianBlurLayerScript_2 or {}

---@class GaussianBlurLayerScript_2 : ScriptComponent
---@field intensity number
---@field steps number
---@field Blurred_Direction string[UI(Option={"Horizontal and Vertical", "Horizontal", "Vertical"})]
---@field MidTex Texture
---@field InputTex Texture
---@field OutputTex Texture
GaussianBlurLayerScript_2.__index = GaussianBlurLayerScript_2

function GaussianBlurLayerScript_2.new()
    local self = {}
    setmetatable(self, GaussianBlurLayerScript_2)
    self.intensity = 0.0
    self.steps = 1
    self.Blurred_Direction = "Horizontal and Vertical"
    self.transform = {}
    self.MidTex = nil
    self.InputTex = nil
    self.OutputTex = nil
    return self
end

---@param comp Component
function GaussianBlurLayerScript_2:onStart(comp)
    self.HorizontalBlurMat = comp.entity:searchEntity("Horizontal_Blur"):getComponent("MeshRenderer").material
    self.VerticalBlurMat = comp.entity:searchEntity("Vertical_Blur"):getComponent("MeshRenderer").material

    self.hori_cam = comp.entity:searchEntity("Camera_Horizontal_Blur"):getComponent("Camera")
    self.vert_cam = comp.entity:searchEntity("Camera_Vertical_Blur"):getComponent("Camera")
end

---@param comp Component
---@param deltaTime number
function GaussianBlurLayerScript_2:onUpdate(comp, deltaTime)
    local props = comp.entity:getComponent("ScriptComponent").properties
    if props:has("intensity") then
        self.intensity = props:get("intensity")
    end
    local intensity = math.max(self.intensity, 0.0)
    self.HorizontalBlurMat:setFloat("u_Sample", math.floor(intensity))
    self.VerticalBlurMat:setFloat("u_Sample", math.floor(intensity))
    self.HorizontalBlurMat:setFloat("u_Steps", self.steps)
    self.VerticalBlurMat:setFloat("u_Steps", self.steps)
    if self.Blurred_Direction == "Horizontal" then
        self.vert_cam.entity.visible = false
        self.hori_cam.entity.visible = true

        self.HorizontalBlurMat:setTex("u_InputTex", self.InputTex)
        self.hori_cam.renderTexture = self.OutputTex
    elseif self.Blurred_Direction == "Vertical" then
        self.vert_cam.entity.visible = true
        self.hori_cam.entity.visible = false

        self.VerticalBlurMat:setTex("u_InputTex", self.InputTex)
        self.vert_cam.renderTexture = self.OutputTex
    
    else
        self.vert_cam.entity.visible = true
        self.hori_cam.entity.visible = true

        self.HorizontalBlurMat:setTex("u_InputTex", self.InputTex)
        self.hori_cam.renderTexture = self.MidTex
        self.VerticalBlurMat:setTex("u_InputTex", self.MidTex)
        self.vert_cam.renderTexture = self.OutputTex

    end
end

exports.GaussianBlurLayerScript_2 = GaussianBlurLayerScript_2
return exports
