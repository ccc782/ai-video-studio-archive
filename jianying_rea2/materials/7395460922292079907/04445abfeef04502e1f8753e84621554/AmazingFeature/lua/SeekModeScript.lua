--@input float curTime = 0.0{"widget":"slider","min":0,"max":1}

local exports = exports or {}
local SeekModeScript = SeekModeScript or {}

SeekModeScript.__index = SeekModeScript
function SeekModeScript.new(construct, ...)
    local self = setmetatable({}, SeekModeScript)
    if construct and SeekModeScript.constructor then SeekModeScript.constructor(self, ...) end
    self.startTime = 0.0
    self.endTime = 3.0
    self.curTime = 0.0
    self.width = 0
    self.height = 0
    self.entityAnimSeqCom = {}
    self.entityTrans = {}
    self.faceCaptureCount = 4
    self.facesize1=0
    self.facesize2=0
    self.effects_adjust_speed = 1.0
    self.effects_adjust_size = 1.0
    self.Xrange=2.0
    self.Yrange=2.0
    self.YOffset=0.0
    self.lastSize=0.1
    self.centerx = 0
    self.centery = 0
    return self
end

local function lerp(a, b, k)
    return a + k*(b-a)
end

function SeekModeScript:updatePass234(time)
    local fps = 10
    local sumFrames = 30
    local currFrame = math.floor(time*fps)
    if currFrame >= sumFrames then
        local id = math.mod(currFrame-sumFrames,25)
        local order = math.floor((currFrame-sumFrames)/25)
        order = math.mod(order,2)
        currFrame = 5+id
    end
    
    self.pass2animSeqCom:seek(currFrame)
    self.pass3animSeqCom:seek(currFrame)
    self.pass4animSeqCom:seek(currFrame)
end
function SeekModeScript:updatePass1(time)
    local fps = 10
    local sumFrames = 17
    local currFrame = math.floor(time*fps)
    if currFrame >= sumFrames then
        local id = math.mod(currFrame-sumFrames,9)
        local order = math.floor((currFrame-sumFrames)/9)
        order = math.mod(order,2)
        currFrame = 8+id
    end
    self.pass1animSeqCom:seek(currFrame)
end
function SeekModeScript:updateEntity(sucaiID,x,y,sucaiSize)
    local center = Amaz.Vector2f(self.centerx, self.centery)
    local sucaiOri=Amaz.Vector3f(-1.0*self.Xrange/2,-1.0*self.Yrange/2,0.0)
    local normalFacesize=0.263
    local size= math.max(self.facesize1,self.facesize2)*sucaiSize/normalFacesize
    self.entityTrans[sucaiID].localPosition=Amaz.Vector3f(center.x*self.Xrange+x*size,center.y*self.Yrange+y*size+self.YOffset*size,-100.0)+sucaiOri
    self.entityTrans[sucaiID].localScale = Amaz.Vector3f(size,size,1.0)
end
function SeekModeScript:updateEntity1(sucaiID,x,y,sucaiSize)
    local center = Amaz.Vector2f(self.centerx, self.centery)
    local sucaiOri=Amaz.Vector3f(-1.0*self.Xrange/2,-1.0*self.Yrange/2,0.0)
    local normalFacesize=0.263
    local size= math.max(self.facesize1,self.facesize2)*sucaiSize/normalFacesize
    self.entityTrans[sucaiID].localPosition=Amaz.Vector3f(center.x*self.Xrange+x*size,center.y*self.Yrange+y*size+self.YOffset*size*0.2,-100.0)+sucaiOri
    self.entityTrans[sucaiID].localScale = Amaz.Vector3f(size,size,1.0)
end
function SeekModeScript:onUpdate(comp, detalTime)

    self.curTime = self.curTime + detalTime
    self:seekToTime(comp, self.curTime - self.startTime)
end

function SeekModeScript:onStart(comp)
    self.animSeqCom = comp.entity:getComponent("AnimSeqComponent")
    self.material = comp.entity:getComponent("Sprite2DRenderer").material

    for i = 1, self.faceCaptureCount do
        self.entityAnimSeqCom[i] = comp.entity.scene:findEntityBy("entity_" .. i):getComponent("AnimSeqComponent")
        self.entityTrans[i] = comp.entity.scene:findEntityBy("entity_" .. i):getComponent("Transform")
    end
    self.FWmaterial = comp.entity.scene:findEntityBy("entity_1"):getComponent("Sprite2DRenderer").material
    self.EMmaterial1 = comp.entity.scene:findEntityBy("entity_2"):getComponent("Sprite2DRenderer").material
    self.EMmaterial2 = comp.entity.scene:findEntityBy("entity_3"):getComponent("Sprite2DRenderer").material
    self.EMmaterial3 = comp.entity.scene:findEntityBy("entity_4"):getComponent("Sprite2DRenderer").material
    self.pass1animSeqCom = comp.entity.scene:findEntityBy("entity_1"):getComponent("AnimSeqComponent")
    self.pass2animSeqCom = comp.entity.scene:findEntityBy("entity_2"):getComponent("AnimSeqComponent")
    self.pass3animSeqCom = comp.entity.scene:findEntityBy("entity_3"):getComponent("AnimSeqComponent")
    self.pass4animSeqCom = comp.entity.scene:findEntityBy("entity_4"):getComponent("AnimSeqComponent")
    local w = Amaz.BuiltinObject:getInputTextureWidth()
    local h = Amaz.BuiltinObject:getInputTextureHeight()
    self.Xrange=2.0*w/h
    self.Yrange=2.0
end

function SeekModeScript:seekToTime(comp, time)
    --time=2.0
    self:updatePass1(time)
    self:updatePass234(time)
    local w = Amaz.BuiltinObject:getInputTextureWidth()
    local h = Amaz.BuiltinObject:getInputTextureHeight()
    if w ~= self.width or h ~= self.height then
        self.width = w
        self.height = h
        self.material:setInt("baseTexWidth", self.width)
        self.material:setInt("baseTexHeight", self.height)
        self.Xrange=2.0*w/h
        self.Yrange=2.0
    end
    local result =  Amaz.Algorithm.getAEAlgorithmResult()
    if result ~= nil then
        local faceinfo = result:getFaceBaseInfo(0)
        if faceinfo ~= nil then
            local points_array = faceinfo.points_array
            local lpt = points_array:get(12) 
            local mpt = points_array:get(16) 
            local rpt = points_array:get(20) 

            if faceinfo.yaw < 0.0 then --left
                self.centerx = lerp(mpt.x,lpt.x, math.abs(faceinfo.yaw)/0.5) 
                self.centery = lerp(mpt.y,lpt.y, math.abs(faceinfo.yaw)/0.5) 
            else --right
                self.centerx = lerp(mpt.x,rpt.x, math.abs(faceinfo.yaw)/0.5) 
                self.centery = lerp(mpt.y,rpt.y, math.abs(faceinfo.yaw)/0.5) 
            end
            local center = Amaz.Vector2f(self.centerx, self.centery)


            local pt46 = points_array:get(46)
            local pt16 = points_array:get(16)
            self.facesize1=26/14*math.sqrt((pt16.x-pt46.x)*(pt16.x-pt46.x)*w*w/h/h+(pt16.y-pt46.y)*(pt16.y-pt46.y))--normal person
            local pt1 = points_array:get(1)
            local pt31 = points_array:get(31) 
            self.facesize2=math.sqrt((pt1.x-pt31.x)*(pt1.x-pt31.x)*w*w/h/h+(pt1.y-pt31.y)*(pt1.y-pt31.y))
            self.YOffset=0.7*(math.sin(faceinfo.pitch))

            self:updateEntity1(1,0,0.2,1.6)--self:updateEntity(ID,x,y,scale)
            self:updateEntity(2,-1.0,-0.1,0.46)
            self:updateEntity(3,-0.2,1.15,0.55)
            self:updateEntity(4,1.0,0.0,0.45)
        else
            self:updateEntity(1,0,0,0)--self:updateEntity(ID,x,y,scale)
            self:updateEntity(2,-0.8,0.25,0)
            self:updateEntity(3,0.8,0.25,0)
            self:updateEntity(4,0.8,0.25,0)
        end
    end 
end
function SeekModeScript:onEvent(sys, event)
    if "effects_adjust_size" == event.args:get(0) then
        local intensity = event.args:get(1)
        self.effects_adjust_size = intensity + 0.5
        self.FWmaterial:setFloat("u_size", self.effects_adjust_size)
        self.EMmaterial1:setFloat("u_size", self.effects_adjust_size)
        self.EMmaterial2:setFloat("u_size", self.effects_adjust_size)
        self.EMmaterial3:setFloat("u_size", self.effects_adjust_size)
    end
    if "effects_adjust_vertical_shift" == event.args:get(0) then
        local intensity = event.args:get(1)
        self.FWmaterial:setFloat("downoffset", 1.6*(intensity-0.5))
        self.EMmaterial1:setFloat("downoffset", 5*(intensity-0.5))
        self.EMmaterial2:setFloat("downoffset", 4.5*(intensity-0.5))
        self.EMmaterial3:setFloat("downoffset", 5*(intensity-0.5))
    end
    if "effects_adjust_horizontal_shift" == event.args:get(0) then
        local intensity = event.args:get(1)
        self.FWmaterial:setFloat("leftoffset", 1.6*(intensity-0.5))
        self.EMmaterial1:setFloat("leftoffset", 5*(intensity-0.5))
        self.EMmaterial2:setFloat("leftoffset", 4.5*(intensity-0.5))
        self.EMmaterial3:setFloat("leftoffset", 5*(intensity-0.5))
    end
    if "effects_adjust_background_animation" == event.args:get(0) then
        local intensity = event.args:get(1)
        self.FWmaterial:setFloat("alphaFactor", intensity)
    end
end




exports.SeekModeScript = SeekModeScript
return exports
