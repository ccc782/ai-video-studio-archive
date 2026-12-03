      
local isEditor = (Amaz.Macros and Amaz.Macros.EditorSDK) and true or false
local exports = exports or {}
local LumiDirectionBlur = LumiDirectionBlur or {}
LumiDirectionBlur.__index = LumiDirectionBlur
---@class LumiDirectionBlur : ScriptComponent
---@field InputTex Texture
---@field FlowTex Texture
---@field OutputTex Texture
---@field angle double
---@field intensity number
---@field mirrorEdge boolean
---@field steps number

function LumiDirectionBlur.new(construct, ...)
    local self = setmetatable({}, LumiDirectionBlur)

    if construct and LumiDirectionBlur.constructor then LumiDirectionBlur.constructor(self, ...) end

    self.InputTex = nil
    self.OutputTex = nil
    self.FlowTex = nil
    self.angle = 0.0
    self.intensity = 0.0
    self.steps = 1.0
    self.expandFlag = false
    self.mirrorEdge = false

    self.flowshow = 0.0

    return self
end

function LumiDirectionBlur:constructor()
end

function LumiDirectionBlur:onStart(comp)
    self.camera = comp.entity:searchEntity("BlitCamera"):getComponent("Camera")
    self.material = comp.entity:searchEntity("BlitPass"):getComponent("MeshRenderer").material
end

function LumiDirectionBlur:onUpdate(comp, deltaTime)
    
    if self.OutputTex then
        self.camera.renderTexture = self.OutputTex
    end
    self.material:setTex("u_InputTexture", self.InputTex)
    self.material:setTex("opticalFlow", self.FlowTex)
    
    self.material:setFloat('u_Angle', 90-self.angle)
    self.material:setFloat('u_Steps', self.steps)
    self.material:setFloat('u_Sample',  math.floor(self.intensity))
    self.material:setFloat('u_ExpandFlag', self.expandFlag and 1 or 0)
    self.material:setFloat('u_mirrorEdge', self.mirrorEdge and 1 or 0)
    self.material:setFloat('show', self.flowshow)

    -- float rate = u_ScreenParams.x/u_ScreenParams.y;
    -- vec2 u_flowParams = vec2(0.0);
    -- float ref_longth = 1280.;
    -- if (u_ScreenParams.y > u_ScreenParams.x){
    --     u_flowParams.y = ref_longth;
    --     u_flowParams.x = ref_longth * rate;
    -- }
    -- else{
    --     u_flowParams.x = ref_longth;
    --     u_flowParams.y = ref_longth / rate;
    -- }
    -- vec2 flowScale = vec2(0.1/u_flowParams.x,0.1/u_flowParams.y);

    -- self.material:setVec2('u_flowParams', Amaz.Vector2f(self.width, self.height))
    self.material:setVec2('u_flowParams', Amaz.Vector2f(720., 1280.))
end

function LumiDirectionBlur:onEvent(sys, event)
    -- if event.args:get(0) == "effects_adjust_filter" then
    --     local intensity = event.args:get(1)
    --     self.flowshow = intensity 
    -- end
end

exports.LumiDirectionBlur = LumiDirectionBlur
return exports
