local isEditor = (Amaz.Macros and Amaz.Macros.EditorSDK) and true or false
local exports = exports or {}
local LumiAnimSeqFace = LumiAnimSeqFace or {}
LumiAnimSeqFace.__index = LumiAnimSeqFace
---@class LumiAnimSeqFace : ScriptComponent
---@field animSeqType string [UI(Option={"Video", "Image", "Texture"})]
-- -@field cropType string [UI(Option={"Stretch", "Fill", "Fit", "Texture Size"})]
-- -@field edgeType string [UI(Option={"Tile", "Mirror", "Clamp", "Empty"})]
---@field pivot Vector2f
---@field position Vector2f
---@field rotation double [UI(Range={0, 360}, Drag)] 
---@field scale double [UI(Range={0, 5}, Drag)]
---@field opacity double [UI(Range={0, 1}, Drag)]
---@field playMode string [UI(Option={"once", "loop"})]
---@field entityRotateType string [UI(Option={"ROTATE_DISABLE","ROTATE_AROUND_Z_AXIS", "ROTATE_AROUND_XYZ_AXIS"})]
---@field speed double [UI(Range={0.001, 10}, Drag)]
---@field seqTime number [UI(Range={0, 100}, Drag)]
---@field compScaleX double [UI(Range={0.0, 10.0}, Drag)]
---@field compScaleY double [UI(Range={0.0, 10.0}, Drag)]
---@field enableVideoAlphaBlend boolean
---@field videoFilename String
---@field maxFaceNum int [UI(Range={1, 5}, Drag)] 

---@field animSeq AnimSeq
---@field seqTex Texture
---@field InputTex Texture
---@field OutputTex Texture

local AE_EFFECT_TAG = 'AE_EFFECT_TAG LumiTag'

local animSeqTypeName = {
    "Video", "Image", "Texture",
}
setmetatable(animSeqTypeName, {__index = function(_, _) return animSeqTypeName[1] end})
local animSeqTypeIndex = {}
for index, value in ipairs(animSeqTypeName) do animSeqTypeIndex[value] = index - 1 end
setmetatable(animSeqTypeIndex, {
    __index = function(_, key)
        Amaz.LOGE(AE_EFFECT_TAG, 'Unsupported AnimSeqType: ' .. key)
        return 0
    end
})

-- local cropTypeName = {
--     "Stretch", "Fill", "Fit", "Texture Size"
-- }
-- setmetatable(cropTypeName, {__index = function(_, _) return cropTypeName[1] end})
-- local cropTypeIndex = {}
-- for index, value in ipairs(cropTypeName) do cropTypeIndex[value] = index - 1 end
-- setmetatable(cropTypeIndex, {
--     __index = function(_, key)
--         Amaz.LOGE(AE_EFFECT_TAG, "Unsupported SeqCrop Type: " .. key)
--         return 0
--     end
-- })

-- local edgeTypeName = {
--     "Tile", "Mirror", "Clamp", "Empty",
-- }
-- setmetatable(edgeTypeName, {__index = function(_, _) return edgeTypeName[1] end})
-- local edgeTypeIndex = {}
-- for index, value in ipairs(edgeTypeName) do edgeTypeIndex[value] = index - 1 end
-- setmetatable(edgeTypeIndex, {
--     __index = function(_, key)
--         Amaz.LOGE(AE_EFFECT_TAG, "Unsupported Edge Type: " .. key)
--         return 0
--     end
-- })
local entityRotateTypeName = {
    "ROTATE_DISABLE","ROTATE_AROUND_Z_AXIS", "ROTATE_AROUND_XYZ_AXIS"
}
setmetatable(entityRotateTypeName, {__index = function(_, _) return entityRotateTypeName[1] end})
local entityRotateTypeIndex = {}
for index, value in ipairs(entityRotateTypeName) do entityRotateTypeIndex[value] = index - 1 end
setmetatable(entityRotateTypeIndex, {
    __index = function(_, key)
        Amaz.LOGE(AE_EFFECT_TAG, "Unsupported Entity Rotate Type: " .. key)
        return 0
    end
})


local playModeName = {
    "once", "loop"
}
setmetatable(playModeName, {__index = function(_, _) return playModeName[1] end})
local playModeIndex = {}
for index, value in ipairs(playModeName) do playModeIndex[value] = index - 1 end
setmetatable(playModeIndex, {
    __index = function(_, key)
        Amaz.LOGE(AE_EFFECT_TAG, "Unsupported Play Mode: " .. key)
        return 0
    end
})

function LumiAnimSeqFace.new(construct, ...)
    local self = setmetatable({}, LumiAnimSeqFace)

    self.AEPlugin = false
    self.seqTime = 0.0
    self.globalRotation = 0.0
    self.globalScale = 1.0
    self.globalOpacity = 1.0
    self.globalSpeed = 1.0
    self.entityRotateType = "ROTATE_AROUND_XYZ_AXIS"

    self.paramInitInfo = {
        {'specify', false},
        {'animSeqType', 'Texture'},
        {'cropType', 'Stretch'},
        {'edgeType', 'Empty'},
        {'pivot', Amaz.Vector2f(0.5, 0.5)},
        {'position', Amaz.Vector2f(0.5, 0.5)},
        {'rotation', 0},
        {'scale', 1.0},
        {'opacity', 1.0},
        {'playMode', 'loop'},
        {'speed', 1.0},
        -- Video seq
        {'videoFilename', ''},
        {'enableVideoAlphaBlend', false},
        -- Image seq
        {'animSeq', nil},
        -- Texture
        {'seqTex', nil},
    }

    -- self.multiAspect = {
    --     ['5.8'] = 1.125 / 2.436, -- 0.4618
    --     ['9_16'] = 9 / 16, -- 0.5625
    --     ['3_4'] = 3 / 4, -- 0.75
    --     ['1_1'] = 1,
    --     ['4_3'] = 4 / 3, -- 1.3333
    --     ['16_9'] = 16 / 9, -- 1.7778
    --     ['1.85_1'] = 1.85,
    --     ['2_1'] = 2,
    --     ['2.35_1'] = 2.35,
    -- }

    for i = 1, #self.paramInitInfo do
        self[self.paramInitInfo[i][1]] = self.paramInitInfo[i][2]
    end

    -- for key, _ in pairs(self.multiAspect) do
    --     for i = 1, #self.paramInitInfo do
    --         self[self.paramInitInfo[i][1] .. '_' .. key] = self.paramInitInfo[i][2]
    --     end
    -- end

    self.needUpdateSize = true
    self.InputTex = nil
    self.OutputTex = nil
    self.maxFaceNum = 1
    self.material = {}
    self.trans = {}
    self.videoAnim = {}
    self.seqAnim = {}
    self.aniEntity = {}
    self.faceEntity = {}
    self.compScaleX = 1
    self.compScaleY = 1

    return self
end

function LumiAnimSeqFace:onStart(comp)
    self.entity = comp.entity
    self.TAG = AE_EFFECT_TAG .. ' ' .. self.entity.name
    self.camera = self.entity:searchEntity("AnimSeqCamera"):getComponent("Camera")
    for i=1,5 do
        self.faceEntity[i] = self.entity:searchEntity('Entity_'..i):getComponent('FaceCapture')
        self.aniEntity[i] = self.entity:searchEntity('AnimSeqPass'..i)
        self.material[i] = self.entity:searchEntity('AnimSeqPass'..i):getComponent('Sprite2DRenderer').material
        self.trans[i] = self.entity:searchEntity("AnimSeqPass"..i):getComponent("Transform")
        self.videoAnim[i] = self.entity:searchEntity("AnimSeqPass"..i):getComponent("VideoAnimSeq")
        self.seqAnim[i] = self.entity:searchEntity("AnimSeqPass"..i):getComponent("AnimSeqComponent")
    end
end

function LumiAnimSeqFace:setEffectAttr(key, value, comp)
    local function _setEffectAttr(_key, _value, _force)
        if _force or self[_key] ~= nil then
            self[_key] = _value
            if comp and comp.properties ~= nil then
                comp.properties:set(_key, _value)
            end
        end
    end

    if key == 'animSeqType' then
        local type = animSeqTypeName[value + 1]
        _setEffectAttr(key, type)
    elseif key == 'entityRotateType' then
        local type = entityRotateTypeName[value + 1]
        _setEffectAttr(key, type)
    elseif key == 'playMode' then
        local type = playModeName[value + 1]
        _setEffectAttr(key, type)
    elseif key == 'seqTex'
        or key == 'animSeq'
    then
        _setEffectAttr(key, value, true)
    else
        _setEffectAttr(key, value)
    end
end

function LumiAnimSeqFace:afterAnimSeqSystemUpdate(comp)
    if self.animSeqType == "Image" then
        for i=1,5 do
            if self.needUpdateSize and self.material[i] then
                local seqTex = self.material[i]:getTex("u_seqTexture")
                self.material[i]:setVec2("u_seqTexSize", Amaz.Vector2f(seqTex.width, seqTex.height))
                seqTex = nil
                self.needUpdateSize = false
            end
        end
    end
end

function LumiAnimSeqFace:onUpdate(comp, deltaTime)
    if self.OutputTex then
        self.camera.renderTexture = self.OutputTex
    end
    local result = Amaz.Algorithm.getAEAlgorithmResult()
    local faceCount = math.min(result:getFaceCount(),self.maxFaceNum)
    if(math.abs(self.compScaleX-1.)>0.001 or math.abs(self.compScaleY-1.)>0.001) then
        faceCount = math.min(faceCount,1)
    end
    local faceInfo = result:getFaceBaseInfo(0)

    for i=1,5 do
        self.aniEntity[i].visible = false
    end
    -- self.center = faceInfo.points_array:get(16)
    for i=1,faceCount do
        self.center = result:getFaceBaseInfo(0).points_array:get(16)
        -- "ROTATE_DISABLE","ROTATE_AROUND_Z_AXIS", "ROTATE_AROUND_XYZ_AXIS"  
        if(self.entityRotateType=="ROTATE_DISABLE") then
            self.faceEntity[i].entityRotateType = 0
        elseif(self.entityRotateType=="ROTATE_AROUND_Z_AXIS") then
            self.faceEntity[i].entityRotateType = 1
        else
            self.faceEntity[i].entityRotateType = 2
        end
        self.aniEntity[i].visible = true
        local w = self.camera.renderTexture.width
        local h = self.camera.renderTexture.height

        self.trans[i].localScale = Amaz.Vector3f(1,1,1.0)
        self.trans[i].localEulerAngle = Amaz.Vector3f(0, 0, 0)
        self.trans[i].localPosition=Amaz.Vector3f(8.*(self.position.x-0.5),8.*(self.position.y-0.5),1.0)

        if self.AEPlugin then
            self.animSeqType = 'Texture'
            self.material[i]:setInt('AEPlugin', 1)
        else
            self.material[i]:setInt('AEPlugin', 0)
        end

        self.material[i]:setTex("u_inputTexture", self.InputTex)
        -- self.material[i]:setInt('u_cropType', cropTypeIndex[self.cropType])
        -- self.material[i]:setInt('u_edgeType', edgeTypeIndex[self.edgeType])
        self.material[i]:setFloat('u_scale', self.scale)
        self.material[i]:setFloat('u_angle', math.rad(self.rotation))
        self.material[i]:setFloat('u_opacity', self.opacity * self.globalOpacity)
        self.material[i]:setVec2('u_pivot', Amaz.Vector2f(self.pivot.x, self.pivot.y))
        self.material[i]:setVec2('u_center', Amaz.Vector2f(self.center.x, self.center.y))
        self.material[i]:setVec2('u_compScale', Amaz.Vector2f(self.compScaleX, self.compScaleY))
        
        -- self.material[i]:setVec2('u_pivot', self.pivot - Amaz.Vector2f(0.5, 0.5))
        -- self.material[i]:setVec2('u_position', self.position - Amaz.Vector2f(0.5, 0.5))
        -- self.material[i]:setFloat('u_rotation', math.rad(self.rotation + self.globalRotation))

        local playMode = Amaz.PlayMode.loop
        if self.playMode == 'once' then
            playMode = Amaz.PlayMode.once
        end

        local speed = self.speed * self.globalSpeed

        if self.animSeqType == "Video" then
            self.videoAnim[i].enabled = true
            self.seqAnim[i].enabled = false

            if not isEditor then
                self.videoAnim[i].enableFixedSeekMode = true
            end
            if self.videoAnim[i].videoFilename ~= self.videoFilename then
                self.videoAnim[i].videoFilename = self.videoFilename
            end
            if self.videoAnim[i].enableAlphaBlend ~= self.enableVideoAlphaBlend then
                self.videoAnim[i].enableAlphaBlend = self.enableVideoAlphaBlend
            end
            if self.videoAnim[i].playmode ~= playMode then
                self.videoAnim[i].playmode = playMode
            end
            if self.videoAnim[i].speed ~= speed then
                self.videoAnim[i].speed = speed
            end
            local frames = self.videoAnim[i]:getFrameCount()
            local duration = self.videoAnim[i]:getDuration()
            local videoFps = frames / duration * 1000
            self.videoAnim[i]:seekToTime(self.seqTime + 0.5 / videoFps)
            local videoSize = self.videoAnim[i]:getVideoSize()
            if self.enableVideoAlphaBlend then
                videoSize.x = videoSize.x / 2
            end
            self.material[i]:setVec2("u_seqTexSize", videoSize)
            self.material[i]:setInt('u_convertAlpha', 0)
            self.material[i]:setInt('u_yFlip', 1)
            self.material[i]:setInt("u_texFlag", 0)
        elseif self.animSeqType == "Image" then
            self.videoAnim[i].enabled = false
            self.seqAnim[i].enabled = true

            if self.seqAnim[i].animSeq ~= self.animSeq then
                self.seqAnim[i].animSeq = self.animSeq
                self.needUpdateSize = true
            end
            if self.seqAnim[i].playmode ~= playMode then
                self.seqAnim[i].playmode = playMode
            end
            if self.seqAnim[i].speed ~= speed then
                self.seqAnim[i].speed = speed
            end
            self.seqAnim[i]:seekToTime(self.seqTime + 0.5 / self.animSeq.fps)
            self.material[i]:setInt('u_convertAlpha', 0)
            self.material[i]:setInt('u_yFlip', 1)
            local seqTex = self.material[i]:getTex("u_seqTexture")
            self.material[i]:setInt("u_texFlag", 0)
            self.material[i]:setVec2("u_seqTexSize", Amaz.Vector2f(seqTex.width, seqTex.height))
        elseif self.animSeqType == "Texture" then
            self.videoAnim[i].enabled = false
            self.seqAnim[i].enabled = false

            if self.seqTex then
                self.material[i]:setTex("u_seqTexture", self.seqTex)
                local videoSize = Amaz.Vector2f(self.seqTex.width, self.seqTex.height)
                if self.enableVideoAlphaBlend then
                    videoSize.x = videoSize.x / 2
                end
                self.material[i]:setVec2("u_seqTexSize", videoSize)
                self.material[i]:setInt("u_convertAlpha", self.enableVideoAlphaBlend and 1 or 0)
            else
                self.material[i]:setVec2('u_scale', Amaz.Vector2f(0, 0))
            end
            self.material[i]:setInt('u_yFlip', 0)
            self.material[i]:setInt("u_texFlag", 1)
        end
    end 
end

exports.LumiAnimSeqFace = LumiAnimSeqFace
return exports
