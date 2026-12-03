local exports = exports or {}
local BachAlgorithm = BachAlgorithm or {}
BachAlgorithm.__index = BachAlgorithm

------------------------------------------------------------------
-- Tool function
function printAmazing(...)
    local arg = { ... }
    local msg = ""
    for k, v in pairs(arg) do
        msg = msg .. tostring(v) .. " "
    end
    --Amaz.LOGS("mjd", msg)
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

local function remap(dmin, dmax, value)
    return value * (dmax - dmin) + dmin
end

local FACE_ID = "id"
local INTENSITY_TAG = "intensity"
local EPSC = 0.001
local Item_All = "face_adjust_mosaic"
local RESET_PARAMS = "reset_params"
local LOG_TAG = "AE_EFFECT_TAG BachAlgorithm.lua"


function BachAlgorithm.new(construct, ...)
    local self = setmetatable({}, BachAlgorithm)
    self.comps = {}
    self.compsdirty = true

    self.maxFaceNum = 10
    self.maxDisplayNum = 5
    self.faceAdjustMaps = {}
    self.faceInfoBySize = {}
    self.intensityKeys = {
        Item_All
    }
    self.effects_adjust_range = 0.0
    self.effects_adjust_size = 0.0
    self.face_disable = nil
    self.Algorithm = nil
    return self
end

function BachAlgorithm:constructor()
end

function BachAlgorithm:onComponentAdded(sys, comp)
    if comp:isInstanceOf("MeshRenderer") and comp.entity.name == "Algorithm" then
        self.meshRenderer = comp
    end
end

function BachAlgorithm:onComponentRemoved(sys, comp)
    if comp:isInstanceOf("MeshRenderer") and comp.entity.name == "Algorithm" then
        self.meshRenderer = nil
    end
end

function BachAlgorithm:onStart(sys)
    self.Algorithm = sys.scene:findEntityBy("Algorithm"):getComponent("MeshRenderer").material
    
    self.logTag = LOG_TAG
    printAmazing(self.logTag, "onStart")
end

function BachAlgorithm:onUpdate(sys, deltaTime)
    printAmazing(self.logTag, "onUpdate")
    if self.meshRenderer == nil then
        return
    end
    
    -- disable the all
    self.meshRenderer.enabled = false

    -- get face info by size order
    self:updateFaceInfoBySize()

    -- draw every face submesh
    local result = Amaz.Algorithm.getAEAlgorithmResult()
    if (result == nil) then
        return
    end

    -- check intensity
    if math.abs(self.effects_adjust_range) < EPSC or math.abs(self.effects_adjust_size) < EPSC then
        printAmazing(self.logTag, "all intensity <=0 return")
        return
    end
    self.Algorithm:setFloat("grid_num", self.effects_adjust_size)

    -- draw mesh data
    local vertex = Amaz.Vec3Vector()
    local uvArray = Amaz.Vec2Vector()
    local indices = Amaz.UInt16Vector()
    local seat = 0
    
    for i = 1, self.maxFaceNum do
        local faceInfo = self.faceInfoBySize[i]
        local id = faceInfo.id
        local index = faceInfo.index

        local state = false
        -- check trackid, if id ~= -1, use event value
        if id ~= -1 and i <= self.maxDisplayNum then
            state = self:getState(id, true)
        end

        printAmazing(self.logTag, "process", "i=", i, "index=", index, "id=", id, "state=", state)
        if state then
            local faceInfo = result:getFaceBaseInfo(index)
            if faceInfo then
                local face_rect = faceInfo.rect
                local tableSize = self.effects_adjust_range
                local left = face_rect.x - face_rect.width * (tableSize - 1.0) / 2
                local bottom = face_rect.y + face_rect.height * 0.1 - face_rect.height * (tableSize - 1.0) / 2
                local right = face_rect.x + face_rect.width + face_rect.width * (tableSize - 1.0) / 2
                local top = face_rect.y + face_rect.height * 1.1 + face_rect.height * (tableSize - 1.0) / 2
    
                local square = {{x = 0, y = 0}, {x = 0, y = 0}, {x = 0, y = 0}, {x = 0, y = 0}}
                local squareUV = {{x = 0, y = 0}, {x = 0, y = 1}, {x = 1, y = 1}, {x = 1, y = 0}}
                square[1].x = left
                square[1].y = bottom
                square[2].x = left
                square[2].y = top
                square[3].x = right
                square[3].y = top
                square[4].x = right
                square[4].y = bottom
                --printAmazing(self.logTag, "square index=", index, "left=", left, "bottom=", bottom, "right=", right, "top=", top)
    
                for j = 1, 4 do
                    vertex:pushBack(Amaz.Vector3f(square[j].x, square[j].y, 0))
                    uvArray:pushBack(Amaz.Vector2f(squareUV[j].x, squareUV[j].y))
                end
                indice = {0, 2, 1, 0, 3, 2}
                for j = 1, #indice do
                    indices:pushBack(4*seat + indice[j])
                end
                seat = seat + 1

                self.meshRenderer.enabled = true
                printAmazing(self.logTag, "good", "i=", i, "index=", index, "id=", id)    
            end
        end
    end

    if self.meshRenderer.enabled == true then
        --local material = self.meshRenderer.material
        local mesh = self.meshRenderer.mesh
        local submeshes = mesh.submeshes
        submeshes:clear()
        mesh:setVertexArray(vertex)
        mesh:setUvArray(0, uvArray)
    
        local submesh = Amaz.SubMesh()
        submesh.indices16 = indices
        submesh.mesh = mesh
        submesh.primitive = Amaz.Primitive.TRIANGLES
        submeshes:pushBack(submesh)
    
        mesh.submeshes = submeshes
    end
end

function BachAlgorithm:onEvent(sys, event)
    local key = event.args:get(0)
    printAmazing(self.logTag, "onEvent key=", key)

    if "effects_adjust_range" == key then
        local intensity = event.args:get(1)
        self.effects_adjust_range = remap(1, 2, intensity)
        printAmazing(self.logTag, "effects_adjust_range=", intensity)
    end

    if "effects_adjust_size" == key then
        local intensity = event.args:get(1)
        self.effects_adjust_size = 50 - 30 * intensity
        printAmazing(self.logTag, "effects_adjust_size=", intensity)
    end
    
    if "face_disable" == key then
        self.face_disable = event.args:get(1)
        local disableSize = self.face_disable:size()
        local strOutput = ""
        for i = 0, disableSize-1 do
            if i > 0 then
                strOutput = strOutput .. ","
            end
            strOutput = strOutput .. self.face_disable:get(i)
        end
        printAmazing(self.logTag, "face_disable=", strOutput)
    end

    if key == RESET_PARAMS then
        self.effects_adjust_range = 0.0
        self.effects_adjust_size = 0.0
        self.face_disable = nil
    end
end

function BachAlgorithm:hitKey(key)
    for i = 1, #self.intensityKeys do
        if key == self.intensityKeys[i] then
            return true
        end
    end
    return false
end

function BachAlgorithm:handleIntensityEvent(sys, event)
    local key = event.args:get(0)
    printAmazing(self.logTag, "key=", key)

    if key == RESET_PARAMS then
        self.faceAdjustMaps = {}
    elseif self:hitKey(key) then
        self.faceAdjustMaps[key] = event.args:get(1)

        -- log
        local strOutput = key .. ";"
        local vec = self.faceAdjustMaps[key]
        local inputSize = vec:size()
        for i = 0, inputSize-1 do
            if i > 0 then
                strOutput = strOutput .. ";"
            end
            local inputMap = vec:get(i)
            local keys = inputMap:getVectorKeys()
            for j = 0, keys:size()-1 do
                if j > 0 then
                    strOutput = strOutput .. ","
            end
                strOutput = strOutput .. keys:get(j) .. "=" .. inputMap:get(keys:get(j))
            end
        end
        printAmazing(self.logTag, strOutput)
        -- log
    end
end

function BachAlgorithm:getValue(id, key, default)
    local vec = self.faceAdjustMaps[key]
    if vec == nil then
        return default
    end
    local intensity = default
    local inputSize = vec:size()
    local hit = false
    local val = default
    for i = 0, inputSize - 1 do
        local inputMap = vec:get(i)
        if id == inputMap:get(FACE_ID) and inputMap:has(INTENSITY_TAG) then
            intensity = inputMap:get(INTENSITY_TAG)
            hit = true
        elseif -1 == inputMap:get(FACE_ID) and inputMap:has(INTENSITY_TAG) then
            val = inputMap:get(INTENSITY_TAG)
        end
    end

    if hit == false then
        intensity = val
    end

    return intensity
end

function BachAlgorithm:getState(id, default)
    if self.face_disable == nil then
        return default
    end
    local disableSize = self.face_disable:size()
    for i = 0, disableSize-1 do
        if id == self.face_disable:get(i)  then
            return false
        end
    end
    return default
end

function BachAlgorithm:updateFaceInfoBySize()
    self.faceInfoBySize = {}

    local result = Amaz.Algorithm.getAEAlgorithmResult()
    local faceCount = result:getFaceCount()
    local freidCount = result:getFreidInfoCount()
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
    end

    table.sort(self.faceInfoBySize, function(a, b)
        return a.size > b.size
    end)

    printAmazing(self.logTag, "faceInfoSize=", makeTableStr(self.faceInfoBySize))
end

exports.BachAlgorithm = BachAlgorithm
return exports
