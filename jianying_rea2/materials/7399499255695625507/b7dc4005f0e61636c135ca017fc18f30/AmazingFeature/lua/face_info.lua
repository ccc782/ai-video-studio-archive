local exports = exports or {}
local face_info = face_info or {}
face_info.__index = face_info

------------------------------------------------------------------
-- Tool function
function printAmazing(...)
    local arg = { ... }
    local msg = ""
    for k, v in pairs(arg) do
        msg = msg .. tostring(v) .. " "
    end
    Amaz.LOGS("mjd", msg)
end

function makeTableStr(arg)
    local msg = ""
    if type(arg) == "table" then
        for k, v in pairs(arg) do
            if type(v) == "table" then
                local tmp =  makeTableStr(v)
                msg = msg .. tostring(k) .. ":{" .. tmp .. "},"
            else
                msg = msg .. tostring(k) .. "=" .. tostring(v) .. ","
            end
        end
    end
    return msg
end

function printAmazingTable(arg)
    if type(arg) == "table" then
        local msg = makeTableStr(arg)
        printAmazing(msg) 
    else
        printAmazing(arg)
    end
end

function table_leng(t)
    local leng=0
    for k, v in pairs(t) do
      leng=leng+1
    end
    return leng
end
------------------------------------------------------------------

-- output
local FACE_INFO = "face_info"
local FACE_MESH = "face_mesh"
local FACE_COUNT_REACH_MAX = "face_count_reach_max"
local FACE_ID = "id"
local FACE_INDEX = "index"
local FACE_BBOX = "bbox"
local FACE_DIRECT = "direct"
local FACE_ENABLE_EDITOR = "face_enable_editor"

-- runtime
local MIN = math.min
local MAX = math.max
local SEGMENT_ID = "segmentId"
local LOG_TAG = "face_info.lua"

function face_info.new(construct, ...)
    local self = setmetatable({}, face_info)

    -- param
    self.maxFaceNum = 10
    self.maxDisplayNum = 5
    self.faceEnableEditor = false

    return self
end

function face_info:onStart(comp, script)
    local scene = comp.entity.scene
    local scriptSystem = scene:getSystem("ScriptSystem")
    self.tableCom = comp.entity:getComponent("TableComponent").table
    --scriptSystem:clearAllEventType()

    self.scriptProps = comp.properties
    local segmentId = self.scriptProps:get(SEGMENT_ID)
    if segmentId ~= nil then
        self.logTag = string.format('%s %s', LOG_TAG, segmentId)
    else
        self.logTag = LOG_TAG
    end
    printAmazing(self.logTag, "onStart")

    self.meshTemplate = self.tableCom:get(FACE_MESH)
    if self.meshTemplate ~= nil then
        self.meshType = Amaz.AMGBeautyMeshType.FACE145
        self.meshTool = Amaz.AMGFaceMeshUtils()
        self.meshTool:setMesh(self.meshTemplate, self.meshType)
    else
        Amaz.LOGE(self.logTag, "self.meshTemplate == nil")
    end
end

function face_info:onUpdate(comp, deltaTime)
    printAmazing(self.logTag, "onUpdate")
    self.inputWidth = Amaz.BuiltinObject:getInputTextureWidth()
    self.inputHeight = Amaz.BuiltinObject:getInputTextureHeight()
    if self.faceEnableEditor == true then
        self:updateFaceInfoBySize()
        self:updateFaceAlgoParams()
    end
    -- Amaz.LOGI("logtest",FACE_ENABLE_EDITOR)
end

function face_info:onEvent(comp, event)
    printAmazing(self.logTag, "onEvent key=", event.args:get(0))
    if event.type == Amaz.AppEventType.SetEffectIntensity then
        self:handleIntensityEvent(comp, event)
    end
end

function face_info:handleIntensityEvent(comp, event)
    local key = event.args:get(0)
    -- Amaz.LOGI("value",key)
    if key == FACE_ENABLE_EDITOR then
        
        self.faceEnableEditor = event.args:get(1)
        printAmazing(self.logTag, key, "=", self.faceEnableEditor)
    end
end

function face_info:updateFaceInfoBySize()
    self.faceInfoBySize = {}

    local result = Amaz.Algorithm.getAEAlgorithmResult()
    -- Amaz.LOGI("faceNum222",tostring(result:getFaceCount()))
    local faceCount = result:getFaceCount()
    local freidCount = result:getFreidInfoCount()
    printAmazing(self.logTag, "updateFaceInfoBySize faceCount " .. faceCount .. " freidCount " .. freidCount)
    for i = 0, self.maxFaceNum - 1 do
        local trackId = -1
        local faceSize = 0
        if i < faceCount then
            local baseInfo = result:getFaceBaseInfo(i)
            local faceId = baseInfo.ID
            local faceRect = baseInfo.rect
            for j = 0, freidCount - 1 do
                local freidInfo = result:getFreidInfo(j)
                if faceId == freidInfo.faceid then
                    trackId = freidInfo.trackid
                end
            end
            faceSize = faceRect.width * faceRect.height
        end
        table.insert(self.faceInfoBySize, {
            index = i,
            id = trackId,
            size = faceSize
        })
        printAmazing(self.logTag, "updateFaceInfoBySize add face info index " .. i .. " id " .. trackId .. " size " .. faceSize)
    end
    table.sort(self.faceInfoBySize, function(a, b)
        return a.size > b.size
    end)
end

function face_info:updateFaceAlgoParams()
    local faceAlgoParams = Amaz.Vector()
    local faceCountReachMax = false

    local result = Amaz.Algorithm.getAEAlgorithmResult()
    for i = 1, self.maxDisplayNum do
        local faceInfo = self.faceInfoBySize[i]
        local id = faceInfo.id
        local index = faceInfo.index
        if id ~= -1 then
            local baseInfo = result:getFaceBaseInfo(index)
            local algoMap = Amaz.Map()
            algoMap:set(FACE_ID, id)
            algoMap:set(FACE_INDEX, index)
            algoMap:set(FACE_BBOX, self:getFaceBBox(baseInfo))
            algoMap:set(FACE_DIRECT, self:getFaceAngle(baseInfo))
            faceAlgoParams:pushBack(algoMap)
        end
    end
    local freidCount = result:getFreidInfoCount()
    if freidCount >= self.maxDisplayNum then
        faceCountReachMax = true
    end
    self.scriptProps:set(FACE_INFO, faceAlgoParams)
    self.scriptProps:set(FACE_COUNT_REACH_MAX, faceCountReachMax)
    printAmazing(self.logTag, "updateFaceAlgoParams face algo params size " .. faceAlgoParams:size())
end

function face_info:getFaceAngle(info)
    local angle = Amaz.FloatVector()
    angle:pushBack(info.yaw)
    angle:pushBack(info.pitch)
    angle:pushBack(info.roll)
    return angle
end

function face_info:getFaceBBox(info)
    local points_array = info.points_array
    local rect = info.rect

    local min_x = rect.x * 2 - 1 -- left
    local min_y = rect.y * 2 - 1 -- bottom
    local max_x = (rect.x + rect.width) * 2 - 1 -- right
    local max_y = (rect.y + rect.height) * 2 - 1 -- top
    if points_array:size() > 0 then
        self.meshTool:updateMeshWithFaceData106(self.meshType, points_array, 0)
        local indexs = {117, 120, 123, 127, 130, 133, 136, 139, 142}
        local point, x, y
        for i = 1, 9 do
            point = self.meshTemplate:getVertex(indexs[i])
            x = point.x * 2 / self.inputWidth - 1
            y = 1 - point.y * 2 / self.inputHeight
            min_x = MIN(min_x, x)
            min_y = MIN(min_y, y)
            max_x = MAX(max_x, x)
            max_y = MAX(max_y, y)
        end
    end

    local bbox = Amaz.FloatVector()
    bbox:pushBack(MAX(min_x, -1)) -- left
    bbox:pushBack(MIN(max_y, 1)) -- top
    bbox:pushBack(MIN(max_x, 1)) -- right
    bbox:pushBack(MAX(min_y, -1)) -- bottom
    return bbox
end

exports.face_info = face_info
return exports