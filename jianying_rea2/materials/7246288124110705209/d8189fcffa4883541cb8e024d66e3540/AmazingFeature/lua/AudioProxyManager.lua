local EPSILON = 0.0001

local function clamp(value, minValue, maxValue)
    return math.min(math.max(value, minValue), maxValue)
end


local AudioSource = {}
AudioSource.__index = AudioSource

function AudioSource.new(audioGraph, sourcePath, playInfo)
    local self = setmetatable({}, AudioSource)

    local fileSourceMap = Amaz.Map()
    self.node = audioGraph:createAudioNode("FileSourceNode", fileSourceMap)
    self.node:setSource(sourcePath)

    self.audioDuration = self.node:getDuration()

    -- windowStart/windowEnd use the effect's normalized progress t (0 to 1).
    -- In fit mode, the complete source audio is mapped to this window.
    -- nonFit* options are only used when fitToWindow is false.
    self.defaultFeatureDuration = playInfo.defaultFeatureDuration
    self.windowStart = clamp(playInfo.windowStart or 0.0, 0.0, 1.0)
    self.windowEnd = clamp(playInfo.windowStart + self.audioDuration/self.defaultFeatureDuration, self.windowStart, 1.0)
    self.fitToWindow = playInfo.fitToWindow ~= false
    self.nonFitDelayTime = math.max(playInfo.nonFitDelayTime or 0.0, 0.0)
    self.nonFitPlaybackSpeed = math.max(playInfo.nonFitPlaybackSpeed or 1.0, EPSILON)
    self.nonFitAudioSpan = playInfo.nonFitAudioSpan
    if self.nonFitAudioSpan ~= nil then
        self.nonFitAudioSpan = math.min(math.max(self.nonFitAudioSpan, EPSILON), self.audioDuration)
    end
    self.nonFitNeedsLoop = playInfo.nonFitNeedsLoop or false

    self.node:setLoop((not self.fitToWindow) and self.nonFitNeedsLoop)

    self.playing = false
    self.needsResync = true
    self.lastEffectTime = nil
    self.lastEffectDuration = nil

    return self
end

function AudioSource:connectToGain(gainNode)
    if self.node and gainNode then
        self.node:connect(gainNode)
    end
end

function AudioSource:getWindow(effectDuration)
    local delayTime = self.fitToWindow and 0.0 or self.nonFitDelayTime
    local windowStartTime = self.windowStart * effectDuration + delayTime
    local windowEndTime = self.windowEnd * effectDuration
    local windowDuration = math.max(windowEndTime - windowStartTime, EPSILON)
    return windowStartTime, windowEndTime, windowDuration
end

function AudioSource:getRuntimeSpeed(effectDuration)
    local _, _, windowDuration = self:getWindow(effectDuration)
    if self.fitToWindow then
        return self.audioDuration / windowDuration
    end

    return self.nonFitPlaybackSpeed
end

function AudioSource:getAudioStartTime(effectTime, windowStartTime, runtimeSpeed, slowWindow)
    local audioStartTime = (effectTime - windowStartTime) * runtimeSpeed
    if slowWindow then
        audioStartTime = effectTime - windowStartTime
    end
    return audioStartTime
end

function AudioSource:requestResync()
    self.needsResync = true
    self.seekAnchor = nil
end

function AudioSource:stop()
    if self.node and self.playing then
        self.node:stop()
    end
    self.playing = false
end

function AudioSource:onUpdate(effectTime, effectDuration, runtimeSpeed)
    local windowStartTime, windowEndTime = self:getWindow(effectDuration)
    local durationChanged = self.lastEffectDuration ~= nil and math.abs(effectDuration - self.lastEffectDuration) > EPSILON
    local movedBack = self.lastEffectTime ~= nil and effectTime + EPSILON < self.lastEffectTime
    if self.seekAnchor == nil or durationChanged or movedBack then
        -- Use the first valid host time after a Seek, not the event's possibly
        -- absolute timestamp. Do not invent a second host clock.
        self.seekAnchor = math.max(effectTime, 0.0)
        self.needsResync = true
    end
    local slowWindow = self.fitToWindow and runtimeSpeed < 1.0
    if slowWindow then
        -- Device-test hypothesis based on track_dur's slow-buffer contract:
        -- schedule the window before the SDK's slow stretch, around the Seek
        -- origin Q. B' = Q + speed*(B-Q), E' = Q + speed*(E-Q).
        -- Both boundaries must use the same domain; changing setStartTime
        -- alone would leave the first-start gate wrong or stop the tail early.
        local offset = (1.0 - runtimeSpeed) * self.seekAnchor
        windowStartTime = offset + windowStartTime * runtimeSpeed
        windowEndTime = offset + windowEndTime * runtimeSpeed
    end
    local inWindow = effectTime >= windowStartTime and effectTime < windowEndTime

    if not inWindow then
        self:stop()
        self.lastEffectTime = effectTime
        self.lastEffectDuration = effectDuration
        return
    end

    if self.lastEffectDuration == nil or math.abs(effectDuration - self.lastEffectDuration) > EPSILON then
        self.needsResync = true
    end
    if self.lastEffectTime ~= nil and effectTime + EPSILON < self.lastEffectTime then
        self.needsResync = true
    end

    local sourceDuration = self.audioDuration
    local loopEnabled = (not self.fitToWindow) and self.nonFitNeedsLoop
    if not self.fitToWindow and self.nonFitAudioSpan ~= nil then
        sourceDuration = self.nonFitAudioSpan
    end

    local audioStartTime = self:getAudioStartTime(
        effectTime, windowStartTime, runtimeSpeed, slowWindow
    )
    if loopEnabled and sourceDuration > EPSILON then
        audioStartTime = audioStartTime % sourceDuration
    elseif audioStartTime >= sourceDuration then
        self:stop()
        self.lastEffectTime = effectTime
        self.lastEffectDuration = effectDuration
        return
    end

    if not self.playing or self.needsResync then
        self.node:stop()
        self.node:setStartTime(math.max(audioStartTime, 0.0))
        self.node:start()
        self.playing = true
        self.needsResync = false
        if Amaz.LOGE then
            Amaz.LOGE("AH_SLOW_WINDOW_V1", string.format("start clock=%.6f anchor=%.6f window=%.6f..%.6f speed=%.6f source=%.6f duration=%.6f", effectTime, self.seekAnchor, windowStartTime, windowEndTime, runtimeSpeed, audioStartTime, sourceDuration))
        end
    end

    self.lastEffectTime = effectTime
    self.lastEffectDuration = effectDuration
end


local AudioProxyManager = {}
AudioProxyManager.__index = AudioProxyManager

function AudioProxyManager.new(scene, owner)
    local self = setmetatable({}, AudioProxyManager)
    self.scene = scene
    self.owner = owner

    self.audioProxy = nil
    self.audioGraph = nil
    self.audioSources = {}
    self.gainNode = nil
    self.sinkNode = nil

    self.volume = nil
    self.lastRuntimeSpeed = nil
    -- Host timing arrives through lifecycle events, not onUpdate arguments.
    self.startTime = nil
    self.endTime = nil
    self.curTime = nil
    self:init()

    return self
end

function AudioProxyManager:init()
    if self.audioProxy ~= nil then
        return true
    end
    if self.scene == nil then
        return false
    end

    do
        local audioProxyMap = Amaz.Map()
        audioProxyMap:insert("samplerate", 44100)
        local ok, proxy = pcall(Amaz.AMGAudioModule.createAudioProxy, audioProxyMap)
        if not ok or proxy == nil then
            self.audioProxy = nil
            return false
        end
        self.audioProxy = proxy

        local graphOk, graph = pcall(function()
            return self.audioProxy:createAudioGraph()
        end)
        if not graphOk or graph == nil then
            pcall(Amaz.AMGAudioModule.destroyAudioProxy, self.audioProxy)
            self.audioProxy = nil
            return false
        end
        self.audioGraph = graph

        local gainMap = Amaz.Map()
        self.gainNode = self.audioGraph:createAudioNode("GainNode", gainMap)

        local sinkMap = Amaz.Map()
        self.sinkNode = self.audioGraph:createAudioNode("SinkNode", sinkMap)

        local audioDir = self.scene.assetMgr.rootDir .. "audio/"
        self.audioSources = {
            AudioSource.new(self.audioGraph, audioDir .. "6967578412978408711.mp3", {
                windowStart = math.min(math.max(0.0, 0.0) / math.max(1.0, EPSILON), 1.0),
                windowEnd = 1.0,
                fitToWindow = true,
                defaultFeatureDuration = 1.0,
            }),
        }
        for _, source in ipairs(self.audioSources) do
            source:connectToGain(self.gainNode)
        end
        self.gainNode:connect(self.sinkNode)
        self.gainNode.gain = 1
        self.audioProxy:useAudioGraph(self.audioGraph)
        self.audioProxy:start()
        return true
    end
end

function AudioProxyManager:onStart()
    -- Component owners retain the reference visibility rule. A System Script
    -- has no owner Entity, so it must not hide all scene entities by guessing.
    if self.scene == nil or self.owner == nil then
        return
    end
    -- set entities visible
    local entities = self.scene.entities
    local seekModeScriptEntities = {}
    -- 1. find SeekModeScript Entities
    for i = 0, entities:size() - 1 do
        local entity = entities:get(i)
        if entity.name == self.owner.name and entity.selfvisible then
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
    if seekModeScriptEntity == nil then
        return
    end
    local t = seekModeScriptEntity:getComponent("Transform")
    while t and t.parent do
        t = t.parent
        if not t then break end
        t.entity.visible = true
    end
end

function AudioProxyManager:setRuntimeSpeed(runtimeSpeed)
    if self.lastRuntimeSpeed ~= nil and math.abs(runtimeSpeed - self.lastRuntimeSpeed) <= EPSILON then
        return
    end

    self.lastRuntimeSpeed = runtimeSpeed
    -- Speed belongs to the scene; no component reference is required.
    if self.audioProxy and self.scene then
        self.scene:setCustomData("audio_speed", math.max(runtimeSpeed, 0.01))
    end
end

function AudioProxyManager:onUpdate()
    if self.audioProxy == nil then
        self:init()
    end
    if self.audioProxy == nil then
        return
    end
    local startTime = self.startTime
    local endTime = self.endTime
    local curTime = self.curTime
    if type(curTime) ~= "number" or type(startTime) ~= "number" or type(endTime) ~= "number" or endTime <= startTime then
        return
    end
    local trackDuration = math.max(endTime - startTime, 0.001)
    local trackProgress = curTime - startTime

    local effectDuration = trackDuration
    local effectProgress = trackProgress    -- 0-effectDuration

    self.gainNode.gain = self.volume or self.gainNode.gain
    for _, source in ipairs(self.audioSources) do
        local runtimeSpeed = source:getRuntimeSpeed(effectDuration)
        self:setRuntimeSpeed(runtimeSpeed)
        source:onUpdate(effectProgress, effectDuration, runtimeSpeed)
    end
end

function AudioProxyManager:onEvent(event)
    if event == nil or event.args == nil then
        return
    end
    local eventName = event.args:get(0)
    local eventValue = event.args:get(1)
    if eventName == "startTime" or eventName == "endTime" or eventName == "curTime" then
        self[eventName] = eventValue
    elseif eventName == "effects_adjust_seektime" then
        self:adjustProgress(eventValue)
    elseif eventName == "effects_adjust_volume" then
        self:adjustVolume(eventValue)
    end
end

function AudioProxyManager:adjustProgress(seekTime)
    for _, source in ipairs(self.audioSources) do
        source:stop()
        source:requestResync()
    end
end

function AudioProxyManager:adjustVolume(volume)
    if type(volume) ~= "number" then
        return
    end
    self.volume = volume * 5
    if self.gainNode then
        self.gainNode.gain = self.volume
    end
end

function AudioProxyManager:destroy()
    if self.audioProxy then
        self.audioProxy:stop()
        Amaz.AMGAudioModule.destroyAudioProxy(self.audioProxy)
        self.audioProxy = nil
        self.audioGraph = nil
        self.audioSources = {}
        self.gainNode = nil
        self.sinkNode = nil
    end
end



return AudioProxyManager