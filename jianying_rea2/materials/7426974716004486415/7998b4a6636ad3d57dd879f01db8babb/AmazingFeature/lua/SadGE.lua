local exports = exports or {}
local SadGE = SadGE or {}
local json = cjson.new()
SadGE.__index = SadGE

function SadGE.new(construct, ...)
    local self = setmetatable({}, SadGE)
    self.comps = {}
    self.compsdirty = true
    return self
end

local curP = 0
local p = 0
local duration = 1
local tmp1 = true

local lastFrame = 0
--[replaceChinese]pas[replaceChinese]
local hasSeqPass = false

-- buffer
local passTmpRt = nil
local prevPassRt = nil
local passRt = nil
local bufferInit = 0
-- protocol list

--region
local GEProtocolList = {}
GEProtocolList.init = function(sys)
    local width = Amaz.BuiltinObject:getInputTextureWidth()
    local height = Amaz.BuiltinObject:getInputTextureHeight()
    GEProtocolList[200] = math.floor(width)
    GEProtocolList[201] = math.floor(height)
    GEProtocolList[300] = 1 / width
    GEProtocolList[301] = 1 / height
    GEProtocolList[3007] = 0
    GEProtocolList["frame"] = 0
end
GEProtocolList.update = function(deltaTime)
    if isDebug == true then
        curP = (curP + deltaTime) % duration
        p = curP / duration
        GEProtocolList[3007] = p
    else
        curP = 0
        GEProtocolList[3007] = Amaz.Input.frameTimestamp
    end

    -- if #stringK > 0 then
    --     GEProtocolList["frame"] = math.floor((GEProtocolList[3007]) * frameCnt) + startFrame
    --     if GEProtocolList["frame"] > frameCnt - 1 then
    --         GEProtocolList["frame"] = frameCnt - 1
    --     end
    --     if GEProtocolList["frame"] < 0 then
    --         GEProtocolList["frame"] = 0
    --     end
    -- end
end
--endregion

function SadGE:constructor()
end

function SadGE:onComponentAdded(sys, comp)
    if comp:isInstanceOf("Camera") and self.cameraComp == nil and comp.entity.name == "Camera_entity" then
        self.cameraComp = comp
    end
end

function SadGE:checkOnStart(sys, index, effect, key, uniform)
    local t = uniform.type
    if t == 1 then
        if stringK[uniform.name] == nil then
            self.filterTex = sys.scene.assetMgr:SyncLoad("xshader/" .. uniform.data[1])
            self.mats[index]:setTex(uniform.name, self.filterTex)
        else
            if self.animRT[uniform.name] == nil then
                if self.height > self.width then
                    self.animRT[uniform.name] = renderTexture(uniform.name .. "AnimRt", 300, 480)
                else
                    self.animRT[uniform.name] = renderTexture(uniform.name .. "AnimRt", 480, 295)
                end
                self.animSeq[uniform.name] =
                    animCamera(sys, uniform.name, self.animRT[uniform.name], self.height > self.width)
            end
        end
    elseif t == 2 then
        if GEProtocolList[uniform.name] == nil then
            self.mats[index]:setInt(uniform.name, uniform.data[1])
        end
    elseif t == 3 then
        if GEProtocolList[uniform.name] == nil then
            self.mats[index]:setFloat(uniform.name, uniform.data[1])
        end
    elseif t == 4 then
        self.mats[index]:setVec2(uniform.name, Amaz.Vector2f(uniform.data[1], uniform.data[2]))
    elseif t >= 200 and t < 300 then
        self.mats[index]:setInt(uniform.name, GEProtocolList[t])
    elseif t == 1000 then
        if effect.passId ~= 1 then
            local rtFromPassName = effect.inputEffect[uniform.inputEffectIndex + 1]
            local prePass = self.geInfo.effect[rtFromPassName]
            if prePass.passId ~= effect.passId - 1 then
                prePass.needRt = true
                prePass.rt = renderTexture(rtFromPassName .. "exclusive", self.width, self.height)
            end
        else
            printAmazing("ERROR! passId == 1, but use tex 1000")
        end
    end
end

function SadGE:onStart(sys)
    self.duration = duration
    self.passCnt = 0

    self.cmdBuf = Amaz.CommandBuffer()
    sys:addScriptListener(self.cameraComp, Amaz.CameraEvent.BEFORE_RENDER, "cameraCallBack", sys)

    GEProtocolList.init(sys)

    local geTable = file(sys, "generalEffect.json")
    self.geInfo = json.decode(geTable)

    local viewport = self.geInfo.effect[1].viewport
    self.outputTex = self.cameraComp.renderTexture
    if viewport == nil then
        viewport = {0, 0, 1, 1}
    end
    self.width = self.outputTex.width * viewport[3]
    self.height = self.outputTex.height * viewport[4]

    self.tmpTex1 = renderTexture("tmp", self.width, self.height)
    self.tmpTex2 = renderTexture("tmp2", self.width, self.height)

    self.mixMat = material2(myV, blitMeRev, mtl_myV, mtl_blitMeRev)
    self.mats = {}
    self.input = {}
    self.animRT = {}
    self.animSeq = {}
    self.block = {}
    if isDebug == true then
        self.input[0] = sys.scene.assetMgr:SyncLoad("image/1.png")
        self.input[1] = sys.scene.assetMgr:SyncLoad("image/2.png")
    else
        local input1 = Amaz.BuiltinObject.getUserTexture("#TransitionInput0")
        local input2 = Amaz.BuiltinObject.getUserTexture("#TransitionInput1")
        self.input[0] = input1
        self.input[1] = input2
    end

    self.passCnt = #self.geInfo.effect
    for index, effect in ipairs(self.geInfo.effect) do
        self.geInfo.effect[effect.name] = effect
        effect.passId = index
        printAmazing("add", effect.name)
        local vert = file(sys, effect.vertexShader)
        local frag = file(sys, effect.fragmentShader)
        local vert1 = file(sys, effect.vertexShaderMetal)
        local frag1 = file(sys, effect.fragmentShaderMetal)
        self.mats[index] = material2(vert, frag, vert1, frag1)

        for key, uniform in pairs(effect.vUniforms) do
            self:checkOnStart(sys, index, effect, key, uniform)
        end
        for key, uniform in pairs(effect.fUniforms) do
            self:checkOnStart(sys, index, effect, key, uniform)
        end
    end

    self.normMesh = createRectMesh2()
    self.model = Amaz.Matrix4x4f()
    self.model:setIdentity()
end

local function remap(a, b, x)
    return x < a and a or (x > b and b or (x - a) / (b - a))
end

local function remap01(a, b, x)
    if x < a then
        return 0
    end
    if x > b then
        return 1
    end
    return (x - a) / (b - a)
end

local function getBezierValue(controls, t)
    local ret = {}
    local xc1 = controls[1]
    local yc1 = controls[2]
    local xc2 = controls[3]
    local yc2 = controls[4]
    ret[1] = 3 * xc1 * (1 - t) * (1 - t) * t + 3 * xc2 * (1 - t) * t * t + t * t * t
    ret[2] = 3 * yc1 * (1 - t) * (1 - t) * t + 3 * yc2 * (1 - t) * t * t + t * t * t
    return ret
end

local function getBezierDerivative(controls, t)
    local ret = {}
    local xc1 = controls[1]
    local yc1 = controls[2]
    local xc2 = controls[3]
    local yc2 = controls[4]
    ret[1] = 3 * xc1 * (1 - t) * (1 - 3 * t) + 3 * xc2 * (2 - 3 * t) * t + 3 * t * t
    ret[2] = 3 * yc1 * (1 - t) * (1 - 3 * t) + 3 * yc2 * (2 - 3 * t) * t + 3 * t * t
    return ret
end

local function getBezierTfromX(controls, x)
    local ts = 0
    local te = 1
    -- divide and conque
    repeat
        local tm = (ts + te) / 2
        local value = getBezierValue(controls, tm)
        if (value[1] > x) then
            te = tm
        else
            ts = tm
        end
    until (te - ts < 0.0001)

    return (te + ts) / 2
end

local function bezier(controls)
    return function(t, b, c, d)
        t = t / d
        local tvalue = getBezierTfromX(controls, t)
        local value = getBezierValue(controls, tvalue)
        return b + c * value[2]
    end
end

local function scaleBezier1(in_val, dst, res)
    local pow_val = math.pow(dst, in_val)
    local val = (pow_val - 1) / (dst - 1)
    val = bezier({0., 0, 0.9, 1})(val, 0, 1, 1)
    local res = res
    val = val * (dst - res) + res
    return val
    -- local val = bezier({0.,0,0.85,1})(in_val, 0, 1, 1)
    -- if dst > 1 then
    --     return (dst-1) * val + 1
    -- else
    --     return 1 - (1-dst) * val
    -- end
end

local function scaleBezier2(in_val, dst, res)
    local pow_val = math.pow(dst, in_val)
    local val = (pow_val - 1) / (dst - 1)
    val = bezier({0., 0, 0.9, 1})(val, 0, 1, 1)
    local res = res
    val = val * (dst - res) + res
    return val
    -- local val = bezier({0.,0,0.85,1})(in_val, 0, 1, 1)
    -- if dst > 1 then
    --     return (dst-1) * val + 1
    -- else
    --     return 1 - (1-dst) * val
    -- end
end

--- MV suanfa
local clipIdx2rids = {
    1,
    2,
    2,
    3,
    3,
    4,
    4,
    5
}
local function getRidsByClipIdx(idx)
    return {clipIdx2rids[2 * idx + 1], clipIdx2rids[2 * idx + 2]}
end
local function getGeFeatureWithPath(this, geFeaturePath)
    local feature = this:getFeature(geFeaturePath)
    return EffectSdk.castGeneralEffectFeature(feature)
end

local globalTimerID = 3214349
local GEPath = "GEBack/"

local relativeTimeStamp = 0.0
local startTimeStamp = 0.0
local endTimeStamp = 0.0

function SadGE:onUpdate(sys, deltaTime)
    GEProtocolList.update(deltaTime)

    local firstClip = 0.3
    local secondClip = 0.7
    local frame = 10
    local progress = GEProtocolList[3007]

    GEProtocolList["frame"] = 5
    if self.height > self.width then
        GEProtocolList["frame"] = 15
    end

    local space = 0.1
    local first_point = firstClip
    local second_point = secondClip

    local line_intensity = 10
    local block_intensity = 0.5

    if progress > first_point - space and progress < first_point + space then
        local val = remap01(first_point - space, first_point + space, progress)
        val = math.sin(math.pi * val) * 0.5 + 0.5
        GEProtocolList["line_intensity"] = val * line_intensity
        if progress < first_point then
            GEProtocolList["block_intensity"] = block_intensity
        else
            GEProtocolList["block_intensity"] = 0
        end
    elseif progress > second_point - space and progress < second_point + space then
        local val = remap01(second_point - space, second_point + space, progress)
        val = math.sin(math.pi * val) * 0.5 + 0.5
        GEProtocolList["line_intensity"] = val * line_intensity
        GEProtocolList["block_intensity"] = block_intensity
    else
        GEProtocolList["line_intensity"] = 0
        GEProtocolList["block_intensity"] = 0
    end
end

function SadGE:checkOnCallback(sys, index, effect, key, uniform)
    local t = uniform.type
    if t == 1 then
        if self.animRT[uniform.name] ~= nil then
            hasSeqPass = true
            self.animSeq[uniform.name].frameIndex = GEProtocolList["frame"]
            self.mats[index]:setTex(uniform.name, self.animRT[uniform.name])
        end
    elseif t == 2 then
        if GEProtocolList[uniform.name] ~= nil then
            self.mats[index]:setInt(uniform.name, GEProtocolList[uniform.name])
        end
    elseif t == 3 then
        if GEProtocolList[uniform.name] ~= nil then
            self.mats[index]:setFloat(uniform.name, GEProtocolList[uniform.name])
        end
    elseif t == 4 then
        if GEProtocolList[uniform.name] ~= nil then
            self.mats[index]:setVec2(
                uniform.name,
                Amaz.Vector2f(GEProtocolList[uniform.name][1], GEProtocolList[uniform.name][2])
            )
        end
    elseif t == 100 then
        if considerTemplate == true then
            if GEProtocolList[3007] > templateDividingTime then
                self.mats[index]:setTex(uniform.name, self.input[1])
            else
                self.mats[index]:setTex(uniform.name, self.input[0])
            end
        else
            self.mats[index]:setTex(uniform.name, self.input[0])
        end
    elseif t == 103 then
        if considerTemplate == true then
            if GEProtocolList[3007] > templateDividingTime then
                self.mats[index]:setTex(uniform.name, self.input[1])
            else
                self.mats[index]:setTex(uniform.name, self.input[0])
            end
        else
            self.mats[index]:setTex(uniform.name, self.input[uniform.inputTextureIndex])
        end
    elseif t == 1000 then
        local rtFromPassName = effect.inputEffect[uniform.inputEffectIndex + 1]
        local prevRt
        if self.geInfo.effect[rtFromPassName].needRt == nil then
            prevRt = tmp1 == true and self.tmpTex1 or self.tmpTex2
        else
            prevRt = self.geInfo.effect[rtFromPassName].rt
        end
        self.mats[index]:setTex(uniform.name, prevRt)
    elseif t == 3007 then
        self.mats[index]:setFloat(uniform.name, GEProtocolList[t])
    end
end
function SadGE:cameraCallBack(sys, camera, eventType)
    if eventType == Amaz.CameraEvent.BEFORE_RENDER then
        tmp1 = true
        local input1 = Amaz.BuiltinObject.getUserTexture("#TransitionInput0")
        local input2 = Amaz.BuiltinObject.getUserTexture("#TransitionInput1")

        if input1 and input2 then
            self.input[0] = input1
            self.input[1] = input2
        end

        for index, effect in ipairs(self.geInfo.effect) do
            hasSeqPass = false
            for key, uniform in pairs(effect.vUniforms) do
                self:checkOnCallback(sys, index, effect, key, uniform)
            end
            for key, uniform in pairs(effect.fUniforms) do
                self:checkOnCallback(sys, index, effect, key, uniform)
            end

            if effect.passId == self.passCnt then
                passRt = self.outputTex
            else
                passRt = (effect.needRt == nil and (tmp1 == true and self.tmpTex2 or self.tmpTex1) or effect.rt)
            end
            if self.block[effect.name] == nil then
                self.block[effect.name] = Amaz.MaterialPropertyBlock()
            end
            if passTmpRt == nil then
                passTmpRt = renderTexture("passTmp", self.width, self.height)
            end
            if hasSeqPass == true then
                if index == 1 then
                    if considerTemplate == true then
                        if GEProtocolList[3007] > templateDividingTime then
                            printAmazing(1)
                            prevPassRt = self.input[1]
                        else
                            printAmazing(0)
                            prevPassRt = self.input[0]
                        end
                    else
                        prevPassRt = self.input[0]
                    end
                else
                    local prevPass = self.geInfo.effect[index - 1]
                    prevPassRt =
                        (prevPass.needRt == nil and (tmp1 == true and self.tmpTex1 or self.tmpTex2) or effect.rt)
                end
                self.block[effect.name]:setTexture("_PassTex", passTmpRt)
                self.block[effect.name]:setTexture("_BaseTex", prevPassRt)
            end

            if bufferInit == 0 then
                if hasSeqPass == false then
                    self.cmdBuf:setRenderTexture(passRt)
                    self.cmdBuf:drawMesh(self.normMesh, self.model, self.mats[index], 0, 0, nil)
                else
                    self.cmdBuf:setRenderTexture(passTmpRt)
                    self.cmdBuf:drawMesh(self.normMesh, self.model, self.mats[index], 0, 0, nil)
                    self.cmdBuf:setRenderTexture(passRt)
                    self.cmdBuf:drawMesh(self.normMesh, self.model, self.mixMat, 0, 0, self.block[effect.name])
                end
            end
            tmp1 = not tmp1
        end
        if bufferInit == 0 then
            bufferInit = 1
        end
        sys.scene:commitCommandBuffer(self.cmdBuf)
    end
end

exports.SadGE = SadGE
return exports
