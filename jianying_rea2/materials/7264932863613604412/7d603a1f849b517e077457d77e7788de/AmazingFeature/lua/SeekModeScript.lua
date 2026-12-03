---@class SeekModeScript : ScriptComponent
----@field blendType int
----@field antiAlphaMulity boolean
----@field animSeqSize Vector2f
----@field progress number
----@field duration number
----@field autoPlay boolean
local isEditor = (Amaz.Macros and Amaz.Macros.EditorSDK) and true or false
local exports = exports or {}
local SeekModeScript = SeekModeScript or {}
SeekModeScript.__index = SeekModeScript
function SeekModeScript.new(construct, ...)
    local self = setmetatable({}, SeekModeScript)
    if construct and SeekModeScript.constructor then
        SeekModeScript.constructor(self, ...)
    end
    self.startTime = 0.0
    self.endTime = 3.0
    self.curTime = 0.0
    self.width = 0
    self.height = 0
    self.progress = 0
    return self
end

function SeekModeScript:constructor()
end
local function mix(a, b, x)
    return a + (b - a) * x
end
function SeekModeScript:onUpdate(comp, detalTime)
    -- --ceshiyong
    -- local props = comp.entity:getComponent("ScriptComponent").properties
    -- if props:has("curTime") then
    --     self:seekToTime(comp, props:get("curTime"))
    -- end
    -- self._startTime = self._startTime or self.curTime
    -- Amaz.LOGI("dkdkkdkdeee",self.curTime)
    --shijiyong
    local nowTime = self.progress
    if isEditor then
        if self.autoPlay then
            self.progress = self.progress + detalTime
        end
    -- nowTime = math.mod(self.progress, 20) / 19
    -- if nowTime > 0.15 then
    --     self.entityLuas["TRS"].material:setTex("u_inputImageTexture", self.tempTex)
    -- else
    --     self.entityLuas["TRS"].material:setTex(
    --         "u_inputImageTexture",
    --         comp.entity.scene.assetMgr:SyncLoad("share://input.texture")
    --     )
    -- end
    end
    self.curTime = nowTime
    self:seekToTime(comp, nowTime)
end

function SeekModeScript:onStart(comp)
    self.renderMaterial = comp.entity:getComponent("MeshRenderer").material
    self.seqTable = comp.entity:getComponent("TableComponent").table
    self.animseqcomp0 = comp.entity:getComponents("AnimSeqComponent"):get(0)
    self.animseqcomp1 = comp.entity:getComponents("AnimSeqComponent"):get(1)
    self.animseqcomp0Count = self.seqTable:get("mattingSeq"):getFrameCount()
    self.animseqcomp1Count = self.seqTable:get("sucaiSeq"):getFrameCount()
    self.animseqcomp0.animSeq = self.seqTable:get("mattingSeq")
    self.animseqcomp1.animSeq = self.seqTable:get("sucaiSeq")
    if isEditor then
        self.tempTex = comp.entity.scene.assetMgr:SyncLoad("image/test1.png")
        self.renderMaterial:setTex("u_inputImageTexture_2", self.tempTex)
    end
end

function SeekModeScript:seekToTime(comp, time)
    -- self.progress = (self.curTime-self.startTime)
    -- self.progress = 0.1
    local progress = Amaz.Input.frameTimestamp * 0.999
    if isEditor then
        progress = math.mod(time/self.duration, 1.0)
        self.animseqcomp0.animSeq = self.seqTable:get("mattingSeq")
        self.animseqcomp1.animSeq = self.seqTable:get("sucaiSeq")
    end
    local w = Amaz.BuiltinObject.getOutputTextureWidth()
    local h = Amaz.BuiltinObject.getOutputTextureHeight()
    local input1 = Amaz.BuiltinObject.getUserTexture("#TransitionInput0")
    local input2 = Amaz.BuiltinObject.getUserTexture("#TransitionInput1")
    if input1 and input2 then
        self.input1 = input1
        self.input2 = input2
        self.renderMaterial:setTex("u_inputImageTexture_1", self.input1)
        self.renderMaterial:setTex("u_inputImageTexture_2", self.input2)
    end
    self.animseqcomp0:seek(math.floor(progress * self.animseqcomp0Count))
    self.animseqcomp1:seek(math.floor(progress * self.animseqcomp1Count))

    self.renderMaterial:setVec2("u_fullBlendTexSize", self.animSeqSize)
    self.renderMaterial:setFloat("u_antiAlphaMulity", self.antiAlphaMulity and 1 or 0)
end

function SeekModeScript:onEvent(sys, event)
end

exports.SeekModeScript = SeekModeScript
return exports
