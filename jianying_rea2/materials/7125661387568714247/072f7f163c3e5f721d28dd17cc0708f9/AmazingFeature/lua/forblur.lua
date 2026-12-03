local exports = exports or {}
local forblur = forblur or {}
forblur.__index = forblur

function forblur.new(construct, ...)
    local self = setmetatable({}, forblur)
    self.autoPlay = true
    self.curTime = 0.0
    self.progress = 0.0
    self.duration = 1.0
    self.comps = {}
    self.compsdirty = true
    return self
end

function forblur:constructor()
    
end

function forblur:onComponentAdded(sys, comp)
    
end

function forblur:onComponentRemoved(sys, comp)
    
end

function forblur:onStart(sys)
    self.width = Amaz.BuiltinObject:getInputTextureWidth()
    self.height = Amaz.BuiltinObject:getInputTextureHeight()
    self.mat = sys.scene:findEntityBy("Entity"):getComponent("MeshRenderer").material
        
    local output_rt = sys.scene:getOutputRenderTexture()
    output_rt.attachment = Amaz.RenderTextureAttachment.NONE
end

function forblur:_get01(a,b,c)
    return math.max(0,math.min(1,(c-a)/(b-a)))
end

function forblur:_getcubicInOut (t)
    if t < 0.5 then
        return 4 * t * t * t
    else
        t = 2 - t - t
        return 1 - t * t * t * 0.5
    end
end

function forblur:onUpdate(sys,deltaTime)

    self.input1 = Amaz.BuiltinObject.getUserTexture("#TransitionInput0")
    self.input2 = Amaz.BuiltinObject.getUserTexture("#TransitionInput1")

    self.mat:setTex("u_input1",self.input1)
    self.mat:setTex("u_input2",self.input2)

    if self.autoPlay == true then
        self.curTime = (self.curTime + deltaTime) % self.duration
        self.progress = self.curTime / self.duration
    else
        self.curTime = 0
    end

    local T0 = 0.3
    local T1 = 0.5
    local T2 = 0.7
    local curTime = Amaz.Input.frameTimestamp
    local scale = math.sqrt(self.width*self.width + self.height*self.height) / math.sqrt(1280*1280 + 720*720)
    local blurMax = 22 * scale
    local blurpow = self:_get01(T0,T1,curTime)*blurMax
    local blurpow2 = self:_get01(T2,T1,curTime)*blurMax

    self.mat:setFloat("u_direction",0.5)
    self.mat:setFloat("u_step_x",1/self.width)
    self.mat:setFloat("u_step_y",1/self.height)
    self.mat:setFloat("u_intensity1",blurpow)
    self.mat:setFloat("u_intensity2",blurpow*0.5)
    self.mat:setFloat("u_intensity3",blurpow*0.25)
    self.mat:setFloat("u_intensity4",blurpow*0.125)
    self.mat:setFloat("u_intensity5",blurpow2)
    self.mat:setFloat("u_intensity6",blurpow2*0.5)
    self.mat:setFloat("u_intensity7",blurpow2*0.25)
    self.mat:setFloat("u_intensity8",blurpow2*0.125)

    self.mat:setFloat("u_exp0",1)
    self.mat:setFloat("u_exp1",1)
    self.mat:setFloat("u_mix",self:_get01(0.45,0.55,curTime))

    -- sys.scene:findEntityBy("SDFText"):getComponent("SDFText").str = blurpow

    -- Amaz.LOGE("GZH",curTime)
end

exports.forblur = forblur
return exports
