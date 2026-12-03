-- Cache commonly used global functions and variables to reduce global lookup overhead
local exports = exports or {}
local table_insert = table.insert
local table_sort = table.sort
local math_max = math.max
local math_min = math.min

local FaceWarpXControl = FaceWarpXControl or {}
FaceWarpXControl.__index = FaceWarpXControl

-- output
local FACE_ID = "id"
local INTENSITY_TAG = "intensity"
local RESET_PARAMS = "reset_params"
local LOG_TAG = "AE_EFFECT_TAG FaceWarpXControl.lua"

local EPSC = 0.001

-- input key name map item name
local nameMap = {
    ["item_xiahexian_boundary"] = "face_adjust_XiaHeXian"
}

-- "boundary" or "organ"
local boundaryOrganMap = {
    ["item_xiahexian_boundary"] = "boundary"
}

-- Reverse nameMap to accelerate hitKey lookup
local reverseNameMap = {}
for k, v in pairs(nameMap) do
    reverseNameMap[v] = k
end

local function clamp(val, min, max)
    return math_max(math_min(val, max), min)
end

function FaceWarpXControl.new(construct, ...)
    local self = setmetatable({}, FaceWarpXControl)

    -- param
    self.maxFaceNum = 10
    self.maxDisplayNum = 5
    self.faceAdjustMaps = {}

    self.warpComps = {}
    self.warpInfosMap = {}
    self.warpInfosTableComponent = nil
    self.faceInfoBySize = {}
    self.faceInfoBySizeLast = {}
    self.assetCache = {}  -- Used to cache loaded resources

    -- dirty flags
    self.eventUpdate = true

    return self
end

function FaceWarpXControl:onStart(comp, script)
    local scene = comp.entity.scene
    self.assetMgr = scene.assetMgr

    -- disable depth rt
    local output_rt = scene:getOutputRenderTexture()
    output_rt.attachment = Amaz.RenderTextureAttachment.NONE

    -- set event type
    local curScriptSystem = scene:getSystem("ScriptSystem")
    curScriptSystem:clearAllEventType()
    curScriptSystem:addEventType(Amaz.AppEventType.SetEffectIntensity)

    -- log tag
    self.scriptProps = comp.properties
    local segmentId = self.scriptProps:get(SEGMENT_ID)
    self.logTag = segmentId and string.format('%s %s', LOG_TAG, segmentId) or LOG_TAG

    -- init comps
    local maxFaceNum = self.maxFaceNum
    for i = 0, maxFaceNum - 1 do
        local warpEntityName = "FaceWarpX_" .. i
        local warpEntity = scene:findEntityBy(warpEntityName)
        if not warpEntity then
            break
        end

        self.warpInfosMap[warpEntityName] = {}
        self.warpComps[i] = warpEntity:getComponent("FaceWarpXRenderer")
        local faceIds = Amaz.Vector()
        faceIds:pushBack(i)
        self.warpComps[i].faceIds = faceIds
        -- Amaz.LOGW(self.logTag, "i:" .. i .. " name:" .. warpEntityName)
    end

    local warpInfosTableEntity = scene:findEntityBy("SeekModeScript")
    if warpInfosTableEntity then
        self.warpInfosTableComponent = warpInfosTableEntity:getComponent("TableComponent")
    end
end

function FaceWarpXControl:onUpdate(comp, deltaTime)
    local faceUpdate = self:updateFaceInfoBySize()
    -- local faceUpdate = self:isFaceInfoBySizeUpdated()
    -- Amaz.LOGW(self.logTag, "onUpdate warpNeedUpdate:" .. tostring(self.eventUpdate) .. " faceUpdate:" .. tostring(faceUpdate))

    if not self.eventUpdate and not faceUpdate then
        return
    end

    local maxDisplayNum = self.maxDisplayNum
    local maxFaceNum = self.maxFaceNum
    local faceInfoBySize = self.faceInfoBySize
    local warpComps = self.warpComps

    for i = 1, maxDisplayNum do
        local faceInfo = faceInfoBySize[i]

        local id = faceInfo.id
        local index = faceInfo.index
        local warpComp = warpComps[index]
        -- Amaz.LOGW(self.logTag, "i:" .. i .. " id:" .. id .. " index:" .. index)

        local isAllZero = true
        if id ~= -1 then
            local sliders = warpComp.sliders
            local has = sliders.has  -- Cache the has method
            for k, v in pairs(nameMap) do
                if has(sliders, k) then
                    local intensity = self:getValue(id, v, 0.0)
                    sliders:set(k, intensity)
                    -- Amaz.LOGW(self.logTag, "k:" .. k .. " v:" .. v .. " intensity:" .. intensity .. " type:" .. boundaryOrganMap[k])

                    local warpType = boundaryOrganMap[k]
                    if warpType then
                        self:loadWarpInfo(warpComp, k, intensity, warpType)
                    end

                    if intensity ~= 0.0 then
                        isAllZero = false
                    end
                end
            end
            warpComp.sliders = sliders
        end

        
        warpComp.entity.visible = not isAllZero
        self.eventUpdate = false
        -- Amaz.LOGW(self.logTag, "i:" .. i .. " id:" .. id .. " index:" .. index .. " visible:" .. tostring(warpComp.entity.visible))
    end
end

function FaceWarpXControl:onEvent(comp, event)
    if event.type == Amaz.AppEventType.SetEffectIntensity then
        self:handleIntensityEvent(comp, event)
    end
end

function FaceWarpXControl:hitKey(key)
    return reverseNameMap[key] ~= nil
end

function FaceWarpXControl:handleIntensityEvent(comp, event)
    local argsGet = event.args.get
    local key = argsGet(event.args, 0)

    if key == RESET_PARAMS then
        self.faceAdjustMaps = {}
        self.eventUpdate = true
    elseif self:hitKey(key) then
        self.faceAdjustMaps[key] = argsGet(event.args, 1)
        self.eventUpdate = true
    end
end

function FaceWarpXControl:loadWarpInfo(comp, key, intensity, warpType)
    if not self.warpInfosTableComponent then
        return
    end

    local table = self.warpInfosTableComponent.table
    -- Cache the has and get methods
    local tableHas = table.has
    local tableGet = table.get
    if not tableHas(table, key) then
        return
    end

    local url = tableGet(table, key)
    local entityWarpInfos = self.warpInfosMap[comp.entity.name]

    if not entityWarpInfos[key] and intensity ~= 0.0 then
        if not self.assetCache[url] then
            self.assetCache[url] = self.assetMgr:SyncLoad(url)
        end
        local warpInfo = self.assetCache[url]
        local newWarpInfo = Amaz.FaceWarpXWarpInfo()
        newWarpInfo.type = warpInfo.type
        newWarpInfo.offsets = warpInfo.offsets
        newWarpInfo.positions = warpInfo.positions

        -- Amaz.LOGW(self.logTag, "name:" .. comp.entity.name .. " key:" .. key .. " Load:" .. url)

        local warpInfos = warpType == "boundary" and comp.boundaryWarpInfos or comp.organWarpInfos
        warpInfos:pushBack(newWarpInfo)
        if warpType == "boundary" then
            comp.boundaryWarpInfos = warpInfos
        else
            comp.organWarpInfos = warpInfos
        end

        entityWarpInfos[key] = newWarpInfo
    end
end

function FaceWarpXControl:updateFaceInfoBySize()
    local faceInfoBySize = self.faceInfoBySize
    local faceInfoBySizeLast = {}
    local len = #faceInfoBySize

    -- Store both id and index to compare update state
    local currentInfo = {}
    local lastInfo = {}

    -- Remove the table.create call and use an empty table directly
    for i = 1, len do
        local info = faceInfoBySize[i]
        faceInfoBySizeLast[i] = {
            index = info.index,
            id = info.id,
            size = info.size
        }
        if info.id ~= -1 then
            table_insert(lastInfo, {id = info.id, index = info.index})
        end
    end
    self.faceInfoBySizeLast = faceInfoBySizeLast

    self.faceInfoBySize = {}

    local result = Amaz.Algorithm.getAEAlgorithmResult()
    local faceCount = result:getFaceCount()
    local freidCount = result:getFreidInfoCount()
    local maxFaceNum = self.maxFaceNum

    for i = 0, maxFaceNum - 1 do
        local trackId = -1
        local faceSize = 0
        if i < faceCount then
            local baseInfo = result:getFaceBaseInfo(i)
            local faceId = baseInfo.ID
            local faceRect = baseInfo.rect
            faceSize = faceRect.width * faceRect.height
            for j = 0, freidCount - 1 do
                local freidInfo = result:getFreidInfo(j)
                if faceId == freidInfo.faceid then
                    trackId = freidInfo.trackid
                    break
                end
            end
        end
        table_insert(self.faceInfoBySize, {
            index = i,
            id = trackId,
            size = faceSize
        })
        if trackId ~= -1 then
            table_insert(currentInfo, {id = trackId, index = i})
        end
    end

    table_sort(self.faceInfoBySize, function(a, b)
        return a.size > b.size
    end)

    -- Output the content of self.faceInfoBySize
    -- self:printFaceInfoBySize()
    if #currentInfo ~= #lastInfo then
        return true
    end

    -- Define a sorting function, sort by id first, then by index
    local function compare(a, b)
        if a.id == b.id then
            return a.index < b.index
        end
        return a.id < b.id
    end

    table_sort(currentInfo, compare)
    table_sort(lastInfo, compare)

    for i = 1, #currentInfo do
        if currentInfo[i].id ~= lastInfo[i].id or currentInfo[i].index ~= lastInfo[i].index then
            return true
        end
    end

    return false
end

function FaceWarpXControl:printFaceInfoBySize()
    for i, info in ipairs(self.faceInfoBySize) do
        -- Amaz.LOGW(self.logTag, string.format("Index %d: index = %d, id = %d, size = %.2f", i, info.index, info.id, info.size))
    end
end

function FaceWarpXControl:getValue(id, key, default)
    local vec = self.faceAdjustMaps[key]
    if not vec then
        return default
    end

    local get = vec.get
    local size = vec:size()
    for i = 0, size - 1 do
        local inputMap = get(vec, i)
        local mapGet = inputMap.get
        local mapHas = inputMap.has
        if id == mapGet(inputMap, FACE_ID) and mapHas(inputMap, INTENSITY_TAG) then
            return mapGet(inputMap, INTENSITY_TAG)
        elseif -1 == mapGet(inputMap, FACE_ID) and mapHas(inputMap, INTENSITY_TAG) then
            default = mapGet(inputMap, INTENSITY_TAG)
        end
    end

    return default
end

function FaceWarpXControl:isFaceInfoBySizeUpdated()
    local faceInfoBySize = self.faceInfoBySize
    local faceInfoBySizeLast = self.faceInfoBySizeLast
    local lenCurrent = #faceInfoBySize
    local lenLast = #faceInfoBySizeLast

    if lenCurrent ~= lenLast then
        return true
    end

    -- Store both id and index
    local currentInfo = {}
    local lastInfo = {}

    for i = 1, lenCurrent do
        local infoCurrent = faceInfoBySize[i]
        local infoLast = faceInfoBySizeLast[i]

        if infoCurrent.id ~= -1 then
            table_insert(currentInfo, {id = infoCurrent.id, index = infoCurrent.index})
        end
        if infoLast.id ~= -1 then
            table_insert(lastInfo, {id = infoLast.id, index = infoLast.index})
        end
    end

    if #currentInfo ~= #lastInfo then
        return true
    end

    -- Define a sorting function, sort by id first, then by index
    local function compare(a, b)
        if a.id == b.id then
            return a.index < b.index
        end
        return a.id < b.id
    end

    table_sort(currentInfo, compare)
    table_sort(lastInfo, compare)

    for i = 1, #currentInfo do
        if currentInfo[i].id ~= lastInfo[i].id or currentInfo[i].index ~= lastInfo[i].index then
            return true
        end
    end

    return false
end

exports.FaceWarpXControl = FaceWarpXControl
return exports