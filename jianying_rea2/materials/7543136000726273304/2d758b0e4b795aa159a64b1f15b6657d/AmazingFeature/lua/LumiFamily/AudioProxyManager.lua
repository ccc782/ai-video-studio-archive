local function remap(value, srcMin, srcMax, dstMin, dstMax)
    return dstMin + (value - srcMin) * (dstMax - dstMin) / (srcMax - srcMin)
end
local function mix(a, b, v)
    return a + (b - a) * v
end
local function step(edge0, edge1, value)
    return math.min(math.max(0, (value - edge0) / (edge1 - edge0)), 1)
end



local AudioSource = AudioSource or {}
AudioSource.__index = AudioSource

function AudioSource.new(audioGraph, sourcePath, defaultFeatureDuration, audioPlayInfo)
    local self = setmetatable({}, AudioSource)

    local fileSourceMap = Amaz.Map()
    self.node = audioGraph:createAudioNode("FileSourceNode", fileSourceMap)
    self.node:setSource(sourcePath)

    self.defaultAudioDuration = self.node:getDuration()
    self.audioDuration = self.defaultAudioDuration

    self.defaultFeatureDuration = defaultFeatureDuration or 0
    self.featureDuration = defaultFeatureDuration or 0

    self.defaultDelayTime = audioPlayInfo.defaultDelayTime or 0
    self.delayTime = audioPlayInfo.defaultDelayTime or 0

    self.defaultStopTime = audioPlayInfo.defaultStopTime
    self.stopTime = audioPlayInfo.defaultStopTime

    self.needsLoop = audioPlayInfo.needsLoop or false
    self.loopType = audioPlayInfo.loopType or 0  -- 1:None  2:WaitAudioStop

    self.played = false
    self._prevCycleIdx = -1

    return self
end


function AudioSource:connectToGain(gainNode)
    if self.node and gainNode then
        self.node:connect(gainNode)
    end
end

function AudioSource:calcCycleInfo(seekTime, speed)
    local effDur = self.featureDuration

    local cycleIdx = math.floor(seekTime / effDur)
    local t_In_Cycle = seekTime - cycleIdx * effDur
    if t_In_Cycle < 0 then t_In_Cycle = t_In_Cycle + effDur end

    local enterCycle = (self._prevCycleIdx ~= nil) and (cycleIdx > self._prevCycleIdx)

    self._prevCycleIdx = cycleIdx
    return enterCycle, cycleIdx, t_In_Cycle
end

function AudioSource:playOnce(t_In_Cycle, speed)
    if self.played then
        return
    end

    if (self.delayTime <= t_In_Cycle and t_In_Cycle < self.delayTime + self.audioDuration) then
        self.node:stop()
        if speed > 1 then
            self.node:setStartTime((t_In_Cycle - self.delayTime)*speed)
        else
            self.node:setStartTime((t_In_Cycle - self.delayTime))
        end
        self.node:start()
        self.played = true
    end
end

function AudioSource:onUpdate(seekTime, speed, offset)
    local seek = seekTime - offset
    if self.needsLoop and self.loopType == 1 then
        local enterCycle, cycleIdx, t_In_Cycle = self:calcCycleInfo(seek, speed)

        if enterCycle then
            self.played = false
        end
        self:playOnce(t_In_Cycle, speed)
    elseif self.needsLoop and self.loopType == 2 then
        local state = self.node:getState()
        local audioProgress = self.node:getProgress()
        if (state == 3 or (audioProgress >= 1 or audioProgress == 0)) then
            self.node:setStartTime(0)
            self.node:start()
        end

    else
        self:playOnce(seek, speed)
    end
end

function AudioSource:stop()
    if self.node then
        self.node:stop()
        self.played = false
    end
end
function AudioSource:updateDelayTime(speed)
    if speed > 1 then
        self.delayTime = self.defaultDelayTime / speed
    else
        self.delayTime = self.defaultDelayTime
    end
end
function AudioSource:updateFeatureDuration(speed)
    if speed > 1 then
        self.featureDuration = self.defaultFeatureDuration / speed
    else
        self.featureDuration = self.defaultFeatureDuration
    end
end
function AudioSource:updateAudioDuration(speed)
    if speed > 1 then
        self.audioDuration = self.defaultAudioDuration / speed
    else
        self.audioDuration = self.defaultAudioDuration
    end
end
function AudioSource:updateLoopType_WaitAudioStop(seekTime, offset)
    if self.needsLoop and self.loopType == 2 then
        self.node:setStartTime((seekTime - offset) % self.audioDuration)
        self.node:start()
    end
end



local AudioProxyManager = AudioProxyManager or {}
AudioProxyManager.__index = AudioProxyManager

function AudioProxyManager.new(comp)
    local self = setmetatable({}, AudioProxyManager)
    self.comp = comp

    self.audioProxy = nil
    self.audioGraph = nil
    self.audioSources = {}
    self.gainNode = nil
    self.sinkNode = nil

    self.offset = 0
    self.volume = nil
    self.speed = 1.0
    self:init()
    
    return self
end

function AudioProxyManager:init()
    if self.audioProxy == nil and self.comp ~= nil then
        local audioProxyMap = Amaz.Map()
        audioProxyMap:insert("samplerate", 44100)
        self.audioProxy = Amaz.AMGAudioModule.createAudioProxy(audioProxyMap)
        self.audioGraph = self.audioProxy:createAudioGraph()

        local fileSourceMap = Amaz.Map()
        self.gainNode = self.audioGraph:createAudioNode("GainNode", fileSourceMap)

        local sinkMap = Amaz.Map()
        self.sinkNode = self.audioGraph:createAudioNode("SinkNode", sinkMap)

        local audioDir = self.comp.entity.scene.assetMgr.rootDir .. "audio/"
        self.audioSources = {
            AudioSource.new(self.audioGraph, audioDir .. "6896679958656158989.mp3", 3, {defaultDelayTime = nil, defaultStopTime = nil, needsLoop = true, loopType = 1}),
        }
        for _, source in ipairs(self.audioSources) do
            source:connectToGain(self.gainNode)
        end
        self.gainNode:connect(self.sinkNode)
        self.audioProxy:useAudioGraph(self.audioGraph)
        self.audioProxy:start()
    end
end

function AudioProxyManager:onStart(comp)
    -- set entities visible
    local entities = comp.entity.scene.entities
    local seekModeScriptEntities = {}
    -- 1. find SeekModeScript Entities
    for i = 0, entities:size() - 1 do
        local entity = entities:get(i)
        if entity.name == "SeekModeScript" and entity.selfvisible then
            table.insert(seekModeScriptEntities, entity)
        else
            entity.visible = false
        end
    end
    -- 2. find SeekModeScript Entity
    local seekModeScriptEntity = seekModeScriptEntities[1]
    if #seekModeScriptEntities > 1 then
        for i = 2, #seekModeScriptEntities do
            if seekModeScriptEntities[i].layer < seekModeScriptEntity.layer then
                seekModeScriptEntity.visible = false
                seekModeScriptEntity = seekModeScriptEntities[i]
            else
                seekModeScriptEntities[i].visible = false
            end
        end
    end
    -- 3. find parent entities
    local t = seekModeScriptEntity:getComponent("Transform")
    while t and t.parent do
        t = t.parent
        if not t then break end
        t.entity.visible = true
    end
end

function AudioProxyManager:onUpdate(seekTime)
    self.gainNode.gain = self.volume or self.gainNode.gain
    for _, source in ipairs(self.audioSources) do
        source:onUpdate(seekTime, self.speed, self.offset)
    end
end

function AudioProxyManager:adjustSeekTime(seekTime)
    if self.speed > 1 then
        self.offset = 0
    else
        self.offset = (1 - self.speed) * seekTime
    end

    for _, source in ipairs(self.audioSources) do
        source:stop()
        source:updateDelayTime(self.speed)
        source:updateFeatureDuration(self.speed)
        source:updateAudioDuration(self.speed)
        source:updateLoopType_WaitAudioStop(seekTime, self.offset)
    end

end

function AudioProxyManager:adjustVolume(volume)
    self.volume = volume * 5
    if self.gainNode then
        self.gainNode.gain = self.volume
    end
end

function AudioProxyManager:adjustSpeed(speed)
    self.speed = remap(speed, 0, 1, 0.5, 2)
    if self.audioProxy and self.comp then
        self.comp.entity.scene:setCustomData("audio_speed", self.speed)
    end
end

function AudioProxyManager:destroy()
    if self.audioProxy then
        self.audioProxy:stop()
        Amaz.AMGAudioModule.destroyAudioProxy(self.audioProxy)
        self.audioProxy = nil
    end
end



return AudioProxyManager