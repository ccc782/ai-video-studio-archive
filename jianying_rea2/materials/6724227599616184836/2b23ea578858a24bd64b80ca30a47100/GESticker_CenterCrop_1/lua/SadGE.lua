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
local runSys = Amaz.Platform.name()
local isDebug = false

local function printAmazing(...)
    local arg = {...}
    local tag = "sadGE"
    local msg = "[" .. tag .. "]:"
    for k, v in pairs(arg) do
        msg = msg .. tostring(v) .. " "
    end

    if runSys == "Mac" and isDebug == true then
        Amaz.LOGE(tag, msg)
    elseif isDebug == true then
        EffectSdk.LOG_LEVEL(6, msg)
    end
end
local curP = 0
local p = 0
local duration = 5
local tmp1 = true --  是否读入了tmp1
local endWithExlusiveRt = false -- 结尾时是否用了独立rt

-- 是否是交叠转场
local mix = true
-- 序列帧路径
local stringK = {}
-- 是否用识别到的序列帧格式，如果是false，就直接用pathFormat而不是pathFormatK
local autoFormat = true
local pathFormatK = {}
local pathFormat = "%s00%d.png"
local lastFrame = 0
-- 区别是否有第0帧
local startFrame = 0
local frameCnt = -1

-- buffer
local reTmpRt = nil
local inputTexRt = nil
local passTmpRt = nil
local bufferInit = 0

--region
local myVMetal =
    [==[
    #include <metal_stdlib>
    #include <simd/simd.h>
    using namespace metal;
    struct main0_out {
        float2 uv0 [[user(uv0)]];
        float4 gl_Position [[position]];
    };
    struct main0_in {
        float3 attPosition [[attribute(0)]];
        float2 attUV [[attribute(1)]];
    };
    vertex main0_out main0(main0_in in [[stage_in]]) {
        main0_out out = {};
        out.gl_Position = float4(in.attPosition, 1.0);
        out.uv0 = in.attUV;
        out.gl_Position.z = (out.gl_Position.z + out.gl_Position.w) * 0.5;       // Adjust clip-space for Metal
        return out;
    }
    ]==]
local RevFMetal =
    [==[
    #include <metal_stdlib>
    #include <simd/simd.h>
    using namespace metal;
    struct main0_out {
        float4 gl_FragColor [[color(0)]];
    };
    struct main0_in {
        float2 uv0 [[user(uv0)]];
    };
    fragment main0_out main0(main0_in in [[stage_in]], texture2d<float> _MainTex [[texture(0)]], sampler _MainTexSmplr [[sampler(0)]]) {
        main0_out out = {};
        out.gl_FragColor = _MainTex.sample(_MainTexSmplr, float2(in.uv0.x, in.uv0.y));
        return out;
    }
    ]==]
local blitFMetal =
    [==[
    #include <metal_stdlib>
    #include <simd/simd.h>
    using namespace metal;
    struct main0_out {
        float4 gl_FragColor [[color(0)]];
    };
    struct main0_in {
        float2 uv0 [[user(uv0)]];
    };
    fragment main0_out main0(main0_in in [[stage_in]], texture2d<float> _InputTex [[texture(0)]], texture2d<float> _MainTex [[texture(1)]], sampler _InputTexSmplr [[sampler(0)]], sampler _MainTexSmplr [[sampler(1)]]) {
        main0_out out = {};
        float4 base = _InputTex.sample(_InputTexSmplr, in.uv0);
        float4 blend = _MainTex.sample(_MainTexSmplr, in.uv0);
        out.gl_FragColor = float4((base.xyz * (1.0 - blend.w)) + (blend.xyz * blend.w), 1.0);
        return out;
    }
    ]==]
local myV =
    [[
    precision highp float;

    attribute vec3 attPosition;
    attribute vec2 attUV;

    varying vec2 uv0;

    void main() {
        gl_Position = vec4(attPosition,1.0);
        uv0 = attUV.xy;
    }
    ]]
local RevF =
    [[
    precision highp float;
    varying vec2 uv0;
    uniform sampler2D _MainTex;


    void main(void)
    {
        // 什么也不做 就采样一下转化一下格式
        gl_FragColor = texture2D(_MainTex,vec2(uv0.x,uv0.y));
    }

    ]]
local blitF =
    [[
    precision highp float;
    varying vec2 uv0;
    uniform sampler2D _MainTex;
    uniform sampler2D _InputTex;

    void main(void)
    {
        vec4 base = texture2D(_InputTex,uv0);
        vec4 blend = texture2D(_MainTex,uv0);
        gl_FragColor =vec4(base.rgb*(1.0-blend.a)+blend.rgb*blend.a,1.0);
    }

    ]]
local getShaderList = function(vert, frag)
    local shaderList = Amaz.Vector()
    local vs = Amaz.Shader()
    vs.type = Amaz.ShaderType.VERTEX
    vs.source = vert
    local fs = Amaz.Shader()  
    fs.type = Amaz.ShaderType.FRAGMENT
    fs.source = frag
    shaderList:pushBack(vs)
    shaderList:pushBack(fs)
    return shaderList
end
local material = function(vert, frag, vertMetal, fragMetal)
    local blitMaterial = Amaz.Material()
    local blitXShader = Amaz.XShader()
    local blitPass = Amaz.Pass()
    local vs = Amaz.Shader()
    vs.type = Amaz.ShaderType.VERTEX
    vs.source = vert
    local fs = Amaz.Shader()
    fs.type = Amaz.ShaderType.FRAGMENT
    fs.source = frag

    local shaders = Amaz.Map()
    local shaderList = Amaz.Vector()
    shaderList:pushBack(vs)
    shaderList:pushBack(fs)
    shaders:insert("gles2", shaderList)
    shaders:insert("metal", getShaderList(vertMetal, fragMetal))

    blitPass.shaders = shaders
    local seman = Amaz.Map()
    seman:insert("attPosition", Amaz.VertexAttribType.POSITION)
    seman:insert("attUV", Amaz.VertexAttribType.TEXCOORD0)
    blitPass.semantics = seman

    -- render state
    local renderState = Amaz.RenderState()
    -- --depth state
    -- local depthStencilState = Amaz.DepthStencilState()
    -- local colorBlendState = Amaz.ColorBlendState()
    -- local colorBlendAttachmentState = Amaz.ColorBlendAttachmentState()
    -- colorBlendAttachmentState.blendEnable = true
    -- colorBlendAttachmentState.srcColorBlendFactor = Amaz.BlendFactor.SRC_ALPHA
    -- colorBlendAttachmentState.dstColorBlendFactor = Amaz.BlendFactor.ONE_MINUS_SRC_ALPHA
    -- colorBlendAttachmentState.srcAlphaBlendFactor = Amaz.BlendFactor.SRC_ALPHA
    -- colorBlendAttachmentState.dstAlphaBlendFactor = Amaz.BlendFactor.ONE_MINUS_SRC_ALPHA
    -- colorBlendAttachmentState.colorWriteMask = 15
    -- colorBlendAttachmentState.ColorBlendOp = Amaz.BlendOp.ADD
    -- colorBlendAttachmentState.AlphaBlendOp = Amaz.BlendOp.ADD
    -- colorBlendState.attachments:pushBack(colorBlendAttachmentState)

    -- depthStencilState.depthTestEnable = false
    -- renderState.depthstencil = depthStencilState
    -- renderState.colorBlend = colorBlendState
    blitPass.renderState = renderState
    -- blitPass.clearColor = Amaz.Color(1, 1, 1, 0)
    -- blitPass.clearType = Amaz.CameraClearType.COLOR

    blitXShader.passes:pushBack(blitPass)
    blitMaterial.xshader = blitXShader
    return blitMaterial
end

local renderTexture = function(name, width, height)
    local rt = Amaz.RenderTexture()
    rt.name = name
    -- rt.massMode = Amaz.MSAAMode.NONE
    -- rt.colorFormat = Amaz.PixelFormat.RGBA8Unorm
    -- rt.realColorFormat = Amaz.PixelFormat.RGBA8Unorm

    rt.width = width * 1
    rt.height = height * 1

    -- rt.depth = 1
    -- rt.internalFormat = Amaz.InternalFormat.RGBA8
    -- rt.dataType = Amaz.DataType.U8norm
    -- rt.builtinType = Amaz.BuiltInTextureType.NORAML

    -- rt.enableMipmap = false
    -- 去除非必要的depth texture
    rt.attachment = Amaz.RenderTextureAttachment.NONE
    -- rt.attachment = Amaz.RenderTextureAttachment.DEPTH24
    -- rt.filterMin = Amaz.FilterMode.FilterMode_LINEAR
    -- rt.filterMag = Amaz.FilterMode.FilterMode_LINEAR
    -- rt.filterMipmap = Amaz.FilterMipmapMode.FilterMode_NONE

    -- rt.wrapModeS = Amaz.WrapMode.Mirror
    rt.wrapModeT = Amaz.WrapMode.Mirror
    -- rt.wrapModeR = Amaz.WrapMode.Mirror

    rt:setShared(false)

    return rt
end

local createRectMesh = function()
    -- create Mesh
    local mesh = Amaz.Mesh()
    local pos = Amaz.VertexAttribDesc()
    pos.semantic = Amaz.VertexAttribType.POSITION
    local uv = Amaz.VertexAttribDesc()
    uv.semantic = Amaz.VertexAttribType.TEXCOORD0
    local vads = Amaz.Vector()
    vads:pushBack(pos)
    vads:pushBack(uv)
    mesh.vertexAttribs = vads
    local vertexData = {
        1.0,
        -1.0,
        0.0,
        1.0,
        1.0,
        1.0,
        1.0,
        0.0,
        1.0,
        0.0,
        -1.0,
        1.0,
        0.0,
        0.0,
        0.0,
        -1.0,
        -1.0,
        0.0,
        0.0,
        1.0
    }
    local fv = Amaz.FloatVector()
    for i = 1, table.getn(vertexData) do
        fv:pushBack(vertexData[i])
    end
    mesh.vertices = fv

    -- create SubMesh
    local subMesh = Amaz.SubMesh()
    subMesh.primitive = Amaz.Primitive.TRIANGLES
    local indexData = {
        0,
        1,
        2,
        2,
        3,
        0
    }
    local indices = Amaz.UInt16Vector()
    for i = 1, table.getn(indexData) do
        indices:pushBack(indexData[i])
    end
    subMesh.indices16 = indices
    subMesh.mesh = mesh
    mesh:addSubMesh(subMesh)
    return mesh
end

local flag1 = false

local file = function(sys, name, flag)
    local fname = sys.scene.assetMgr.rootDir
    local ftable = {}
    local flist = string.gmatch(fname, "(.-)/")
    for s in flist do
        if s ~= nil then
            table.insert(ftable, s)
        end
    end
    local newname = ""
    for i = 1, #ftable do
        newname = newname .. ftable[i] .. "/"
    end

    newname = newname .. (flag == true and "" or "xshader/") .. name
    -- printAmazing("try to open", newname)
    local text = ""
    local hasFile = false
    local myfile = io.open(newname)
    if myfile ~= nil then
        hasFile = true
        for line in io.lines(newname) do
            text = text .. line .. "\n"
        end
        myfile:close()
    end
    return text, hasFile
end

local isNumStr = function(str)
    local flag = true
    if str == nil or str == "" then
        return false
    else
        for i = 0, 9 do
            if str == tostring(i) then
                return true
            end
        end
    end
end

local isSeqName = function(str)
    local formatCnt = 0
    local reStr = ""
    -- -5  .png
    local reverseStr = string.reverse(string.sub(str, 0, -5))
    local len = reverseStr.len(reverseStr)

    for i = 1, len do
        local char = string.sub(reverseStr, i, i)
        if isNumStr(char) == true then
            formatCnt = formatCnt + 1
        else
            local reReverse = string.sub(reverseStr, i)
            reStr = string.reverse(reReverse)
            break
        end
    end
    return formatCnt > 0, formatCnt, reStr
end

-- protocol list
local GEProtocolList = {}
GEProtocolList.init = function(sys)
    local width = Amaz.BuiltinObject:getInputTextureWidth()
    local height = Amaz.BuiltinObject:getInputTextureHeight()
    GEProtocolList[103] = sys.scene:getInputTexture()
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

    GEProtocolList["frame"] = math.floor((GEProtocolList[3007]) * frameCnt) + startFrame
    if GEProtocolList["frame"] > frameCnt - 1 then
        GEProtocolList["frame"] = frameCnt - 1
    end
    if GEProtocolList["frame"] < 0 then
        GEProtocolList["frame"] = 0
    end
    if (GEProtocolList["frame"] ~= lastFrame) then
        lastFrame = GEProtocolList["frame"]
    end
end
--endregion

function SadGE:constructor()
end

function SadGE:onComponentAdded(sys, comp)
    if comp:isInstanceOf("Camera") and self.cameraComp == nil and comp.entity.name == "Camera_entity" then
        self.cameraComp = comp
    end
end

function SadGE:onComponentRemoved(sys, comp)
end

function SadGE:checkOnStart(sys, index, effect, key, uniform)
    local t = uniform.type
    if t == 1 then
        if stringK[uniform.name] == nil then
            local isSeq, formatCnt, reStr = isSeqName(uniform.data[1])
            if isSeq == false then
            else
                stringK[1] = 1
                stringK[uniform.name] = reStr
                pathFormatK[uniform.name] = "%s%0" .. tostring(formatCnt) .. "d.png"
                -- 获取帧数
                if frameCnt == -1 then
                    local j = 0
                    local curPath =
                        string.format(
                        autoFormat == true and pathFormatK[uniform.name] or pathFormat,
                        stringK[uniform.name],
                        j
                    )
                    if file(sys, curPath)[2] == false then
                        j = 1
                    end
                    startFrame = j
                    printAmazing("seq start from", startFrame)
                    curPath =
                        string.format(
                        autoFormat == true and pathFormatK[uniform.name] or pathFormat,
                        stringK[uniform.name],
                        j
                    )
                    while file(sys, curPath) ~= "" do
                        j = j + 1
                        curPath =
                            string.format(
                            autoFormat == true and pathFormatK[uniform.name] or pathFormat,
                            stringK[uniform.name],
                            j
                        )
                    end
                    frameCnt = j - 1
                    printAmazing("get seq cnt", frameCnt)
                end
                printAmazing(
                    "get seq",
                    uniform.name,
                    stringK[uniform.name],
                    autoFormat == true and pathFormatK[uniform.name] or pathFormat
                )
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
    elseif t == 100 then
        self.mats[index]:setTex(uniform.name, self.input[0])
    elseif t == 103 then
        self.mats[index]:setTex(uniform.name, self.input[uniform.inputTextureIndex])
    elseif t >= 200 and t < 300 then
        self.mats[index]:setInt(uniform.name, GEProtocolList[t])
    elseif t == 1000 then
        if effect.passId ~= 1 then
            local rtFromPassName = effect.inputEffect[uniform.inputEffectIndex + 1]
            local prePass = self.geInfo.effect[rtFromPassName]
            if prePass.passId ~= effect.passId - 1 then
                prePass.needRt = true
                printAmazing("pass", prePass.passId, "need exclusive RT")
                prePass.rt = renderTexture(rtFromPassName, self.width, self.height)
            else
                printAmazing("pass", prePass.passId, "doesn't need exclusive RT")
            end
        end
    elseif t == 3007 then
        self.mats[index]:setFloat(uniform.name, GEProtocolList[t])
    end
end

function SadGE:onStart(sys)
    -- AudioCodeInserted:onStart
    -- =========================
    if sys.scene:getLaunchMode() == "AUDIO" then
        local AudioProxyManager = includeRelativePath("AudioProxyManager")
        self.audioProxyManager = AudioProxyManager.new(sys.scene, nil)
        self.audioProxyManager:onStart()
        return
    end
    -- ===========END===========
    self.duration = duration
    self.passCnt = 0
    bufferInit = 0
    self.cmdBuf = Amaz.CommandBuffer()
    -- self.cmdBuf2 = Amaz.CommandBuffer()

    sys:addScriptListener(self.cameraComp, Amaz.CameraEvent.BEFORE_RENDER, "cameraCallBack", sys)
    sys:addScriptListener(self.cameraComp, Amaz.CameraEvent.AFTER_RENDER, "cameraCallBack", sys)

    self.revMat = material(myV, RevF, myVMetal, RevFMetal)
    self.resultMat = material(myV, blitF, myVMetal, blitFMetal)

    GEProtocolList.init(sys)
    self.mats = {}
    local geTable = file(sys, "generalEffect.json")
    self.geInfo = json.decode(geTable)
    local content = file(sys, "../extra.json", true)
    self.isOverlap = json.decode(content).transition.isOverlap

    local viewport = self.geInfo.effect[1].viewport
    -- self.cameraComp.viewport = Amaz.Rect(viewport[1], viewport[2], viewport[3], viewport[4])
    self.outputTex = self.cameraComp.renderTexture
    if viewport == nil then
        viewport = {0, 0, 1, 1}
    end
    self.width = self.outputTex.width * viewport[3]
    self.height = self.outputTex.height * viewport[4]
    printAmazing(self.width)
    -- self.width = Amaz.BuiltinObject:getInputTextureWidth()
    -- self.height = Amaz.BuiltinObject:getInputTextureHeight()

    self.tmpTex1 = renderTexture("tmp", self.width, self.height)
    self.tmpTex2 = renderTexture("tmp2", self.width, self.height)
    self.resultRtTmp1 = renderTexture("result", self.width, self.height)
    self.resultRtTmp2 = renderTexture("result", self.width, self.height)

    self.animRT = {}
    self.inputRevRT = {}
    self.input = {}
    self.input[0] = renderTexture("rev0", self.width, self.height)
    self.input[1] = renderTexture("rev1", self.width, self.height)
    if isDebug == true then
        self.inputRevRT[0] = sys.scene.assetMgr:SyncLoad("image/1.png")
        self.inputRevRT[1] = sys.scene.assetMgr:SyncLoad("image/2.png")
    else
    end

    -- 摸查各pass情况
    for index, effect in ipairs(self.geInfo.effect) do
        self.passCnt = self.passCnt + 1
        self.geInfo.effect[effect.name] = effect
        self.geInfo.effect[effect.name].passId = index
        printAmazing("add", effect.name, self.geInfo.effect[effect.name].name)
        local vert = file(sys, effect.vertexShader)
        local frag = file(sys, effect.fragmentShader)
        local vertMetal = file(sys, effect.vertexShaderMetal)
        local fragMetal = file(sys, effect.fragmentShaderMetal)
        self.mats[index] = material(vert, frag, vertMetal, fragMetal)

        for key, uniform in pairs(effect.vUniforms) do
            self:checkOnStart(sys, index, effect, key, uniform)
        end
        for key, uniform in pairs(effect.fUniforms) do
            self:checkOnStart(sys, index, effect, key, uniform)
        end
    end

    if isDebug then
        for index, effect in ipairs(self.geInfo.effect) do
            if effect.needRt == true then
                printAmazing("pass", index, effect.name, "need exclusive RT")
            else
                printAmazing("pass", index, effect.name, "needn't exclusive RT")
            end
        end
    end

    -- self.cmdBuf:setRenderTexture(self.outputTex)
    self.quadMesh = createRectMesh()
    self.model = Amaz.Matrix4x4f()
    self.model:setIdentity()
    self.model = self.model:setFromToRotation(Amaz.Vector3f(0, 0, 0), Amaz.Vector3f(0, 10, 0))
end
local time = 0

function SadGE:onUpdate(sys, deltaTime)
    -- AudioCodeInserted:onUpdate
    -- =========================
    if sys.scene:getLaunchMode() == "AUDIO" then
        if self.audioProxyManager then
            self.audioProxyManager:onUpdate()
        end
        return
    end
    -- ===========END===========
    GEProtocolList.update(deltaTime)
    local progress = GEProtocolList[3007]
end

function SadGE:checkOnCallback(sys, index, effect, key, uniform)
    local t = uniform.type
    if t == 1 then
        if stringK[uniform.name] ~= nil then
            local curPath =
                string.format(
                autoFormat == true and pathFormatK[uniform.name] or pathFormat,
                stringK[uniform.name],
                GEProtocolList["frame"]
            )
            self.geInfo.effect[index].fUniforms[key].data[1] = curPath
            self.mats[index]:setTex(uniform.name, sys.scene.assetMgr:SyncLoad("xshader/" .. uniform.data[1]))
        else
            local tex = sys.scene.assetMgr:SyncLoad("xshader/" .. uniform.data[1])
            self.mats[index]:setTex(uniform.name, tex)
        end
    elseif t == 2 then
        if GEProtocolList[uniform.name] ~= nil then
            printAmazing(uniform.name, "has a specific value", GEProtocolList[uniform.name])
            self.mats[index]:setInt(uniform.name, GEProtocolList[uniform.name])
        else
            -- self.mats[index]:setInt(uniform.name, uniform.data[1])
        end
    elseif t == 3 then
        if GEProtocolList[uniform.name] ~= nil then
            printAmazing(uniform.name, "has a specific value", GEProtocolList[uniform.name])
            self.mats[index]:setFloat(uniform.name, GEProtocolList[uniform.name])
        else
            -- self.mats[index]:setFloat(uniform.name, uniform.data[1])
        end
    elseif t == 4 then
        self.mats[index]:setVec2(uniform.name, Amaz.Vector2f(uniform.data[1], uniform.data[2]))
    elseif t == 100 then
        self.mats[index]:setTex(uniform.name, self.input[0])
    elseif t == 103 then
        self.mats[index]:setTex(uniform.name, self.input[uniform.inputTextureIndex])
    elseif t >= 200 and t < 300 then
        -- self.mats[index]:setInt(uniform.name, GEProtocolList[t])
    elseif t == 1000 then
        local rtFromPassName = effect.inputEffect[uniform.inputEffectIndex + 1]
        if self.geInfo.effect[rtFromPassName].needRt == nil then
            self.mats[index]:setTex(uniform.name, tmp1 == true and self.tmpTex1 or self.tmpTex2)
        else
            self.mats[index]:setTex(uniform.name, self.geInfo.effect[rtFromPassName].rt)
        end
    elseif t == 3007 then
        self.mats[index]:setFloat(uniform.name, GEProtocolList[t])
    end
end

function SadGE:cameraCallBack(sys, camera, eventType)
    if eventType == Amaz.CameraEvent.BEFORE_RENDER then
    elseif eventType == Amaz.CameraEvent.AFTER_RENDER then
        tmp1 = true
        -- if #self.input == 0 or self.input == nil then
        local input1 = Amaz.BuiltinObject.getUserTexture("#TransitionInput0")
        local input2 = Amaz.BuiltinObject.getUserTexture("#TransitionInput1")

        if input1 and input2 then
            self.inputRevRT[0] = input1
            -- self.input[0].wrapModeT = Amaz.WrapMode.Mirror
            self.inputRevRT[1] = input2
        -- self.input[1].wrapModeT = Amaz.WrapMode.Mirror
        end
        -- end
        if bufferInit == 0 then
            -- 建buffer
            local block1 = Amaz.MaterialPropertyBlock()
            local block2 = Amaz.MaterialPropertyBlock()
            block1:setTexture("_MainTex", self.inputRevRT[0])
            block2:setTexture("_MainTex", self.inputRevRT[1])
            -- revMat：解决纹理的UV问题
            self.cmdBuf:setRenderTexture(self.input[0])
            self.cmdBuf:drawMesh(self.quadMesh, self.model, self.revMat, 0, 0, block1)
            self.cmdBuf:setRenderTexture(self.input[1])
            self.cmdBuf:drawMesh(self.quadMesh, self.model, self.revMat, 0, 0, block2)
        end
        -- collectgarbage("collect")
        for index, effect in ipairs(self.geInfo.effect) do
            -- 一个pass
            -- 设置uniform
            for key, uniform in pairs(effect.vUniforms) do
                self:checkOnCallback(sys, index, effect, key, uniform)
            end
            for key, uniform in pairs(effect.fUniforms) do
                self:checkOnCallback(sys, index, effect, key, uniform)
            end

            -- end

            if effect.needRt == nil then
                -- tmp1==true 说明读入的是tmp1，那么写出就要用2
                passTmpRt = (tmp1 == true and self.tmpTex2 or self.tmpTex1)
                tmp1 = not tmp1
            else
                passTmpRt = effect.rt
            end
            if bufferInit == 0 then
                self.cmdBuf:setRenderTexture(passTmpRt)
                self.cmdBuf:drawMesh(self.quadMesh, self.model, self.mats[index], 0, 0, nil)

                if self.isOverlap == false and #stringK > 0 then
                    -- 如果是交叠转场就不用做pass之间的混合，shader里面会对两张图做计算
                    -- 不是交叠转场，对每个pass，和之前的结果混合
                    -- 非交叠转场，也没有序列帧，不可能有透明度计算
                    if math.fmod(effect.passId, 2) == 0 then
                        reTmpRt = self.resultRtTmp1
                        inputTexRt = self.resultRtTmp2
                    else
                        reTmpRt = self.resultRtTmp2
                        inputTexRt = self.resultRtTmp1
                    end
                    self.resultMat:setTex("_InputTex", inputTexRt)
                    self.cmdBuf:blitWithMaterial(passTmpRt, reTmpRt, self.resultMat, 0)
                else
                end
            end
            -- 一个pass结束
        end
        if bufferInit == 0 then
            -- self.cmdBuf:blitWithMaterial(self.outputTex, passTmpRt, self.mats[index], 0)
            if self.isOverlap == false and #stringK > 0 then
                self.cmdBuf:blit(reTmpRt, self.outputTex)
            else
                self.cmdBuf:blit(passTmpRt, self.outputTex)
            end
        end
        if bufferInit == 0 then
            bufferInit = 1
        end
        sys.scene:commitCommandBuffer(self.cmdBuf)
    end
end

function SadGE:onEvent(sys, event)
    -- AudioCodeInserted:onEvent
    -- =========================
    if sys.scene:getLaunchMode() == "AUDIO" then
        if self.audioProxyManager then
            self.audioProxyManager:onEvent(event)
        end
        return
    end
    -- ===========END===========
end
function SadGE:onDestroy(sys)
    -- AudioCodeInserted:onDestroy
    -- =========================
    if self.audioProxyManager then
        self.audioProxyManager:destroy()
        self.audioProxyManager = nil
    end
    -- ===========END===========
end
exports.SadGE = SadGE
return exports