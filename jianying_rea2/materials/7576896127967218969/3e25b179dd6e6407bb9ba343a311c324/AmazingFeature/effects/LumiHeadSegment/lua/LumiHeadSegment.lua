local isEditor = (Amaz.Macros and Amaz.Macros.EditorSDK) and true or false
local exports = exports or {}
local LumiHeadSegment = LumiHeadSegment or {}
LumiHeadSegment.__index = LumiHeadSegment
---@class LumiHeadSegment : ScriptComponent
---@field maskThreshold number [UI(Range={0.0, 1.0}, Drag)]
---@field maskSmoothness number [UI(Range={0.0, 1.0}, Drag)]
---@field maskFeather number [UI(Range={0.0, 1.0}, Drag)]
---@field outputType string [UI(Option={"Segment", "Original"})]
---@field scale double [UI(Range={0.0, 10.0}, Drag)]
---@field offsetX double [UI(Range={-1.0, 1.0}, Drag)]
---@field offsetY double [UI(Range={-1.0, 1.0}, Drag)]
---@field smoothingFactor double [UI(Range={0.0, 1.0}, Drag)]
---@field compMode Bool
---@field compScaleX double [UI(Range={0.0, 10.0}, Drag)]
---@field compScaleY double [UI(Range={0.0, 10.0}, Drag)]
---@field compOffsetX double [UI(Range={-1.0, 1.0}, Drag)]
---@field compOffsetY double [UI(Range={-1.0, 1.0}, Drag)]
---@field InputTex Texture
---@field OutputTex Texture

local AE_EFFECT_TAG = 'AE_EFFECT_TAG LumiTag'

local function createRenderTexture(width, height, useRenderTexture)
    local rt
    if useRenderTexture then
        rt = Amaz.RenderTexture()
        rt.attachment = Amaz.RenderTextureAttachment.NONE
    else
        rt = Amaz.Texture2D()
    end
    rt.depth = 1
    rt.width = width
    rt.height = height
    rt.filterMag = Amaz.FilterMode.LINEAR
    rt.filterMin = Amaz.FilterMode.LINEAR
    rt.filterMipmap = Amaz.FilterMipmapMode.NONE
    return rt
end

local function updateTexSize(rt, width, height)
    if rt == nil or width <= 0 or height <= 0 then
        return
    end
    if rt.width ~= width or rt.height ~= height then
        rt.width = width
        rt.height = height
    end
end

local function setRenderTexture(cam, rt)
    if rt then
        cam.renderTexture = rt
    end
end

-- Add these fields in the LumiHeadSegment.new function
function LumiHeadSegment.new(construct, ...)
    local self = setmetatable({}, LumiHeadSegment)

    self.__lumi_type = "lumi_obj"
    self.__lumi_rt_pingpong_type = "custom"

    self.algoSlot = 0
    self.maskThreshold = 0.5
    self.maskSmoothness = 0.01
    self.maskFeather = 0.01

    self.useOrigPos = false
    self.compMode = false

    self.outputType = 'Segment'
    self.TYPE_QUERY = {
        [0] = "Segment",
        "Original",
        ["Segment"] = 0,
        ["Original"] = 1
    }

    self.scale = 1.0
    self.offsetX = 0.0
    self.offsetY = 0.0

    self.smoothingFactor = 0.2 -- Adjust this value between 0 and 1 (lower = smoother but more latency)
    self.prevCenterX = nil
    self.prevCenterY = nil
    self.prevScale = nil

    self.compScaleX = 1.0
    self.compScaleY = 1.0
    self.compOffsetX = 0.0
    self.compOffsetY = 0.0

    self.InputTex = nil
    self.OutputTex = nil

    return self
end

function LumiHeadSegment:setEffectAttr(key, value, comp)
    local function _setEffectAttr(_key, _value)
        self[_key] = _value
        if comp and comp.properties ~= nil then
            comp.properties:set(_key, _value)
        end
    end

    if key == 'outputType' then
        value = math.max(0, math.min(value, #self.TYPE_QUERY))
        value = self.TYPE_QUERY[value]
        _setEffectAttr(key, value)
    else
        _setEffectAttr(key, value)
    end
end

function LumiHeadSegment:onStart(comp)
    self.entity = comp.entity
    self.TAG = AE_EFFECT_TAG .. ' ' .. self.entity.name
    Amaz.LOGI(self.TAG, 'onStart')

    self.camMask = self.entity:searchEntity("CameraMask"):getComponent("Camera")
    self.rendMask = self.entity:searchEntity("PassMask"):getComponent("MeshRenderer")
    self.matMask = self.rendMask.material

    self.camBlit = self.entity:searchEntity("CameraBlit"):getComponent("Camera")
    self.camBlitXform = self.entity:searchEntity("CameraBlit"):getComponent("Transform")
    self.blitPass = self.entity:searchEntity("PassBlit")
    self.blitRenderer = self.blitPass:getComponent("MeshRenderer")
    self.blitXform = self.blitPass:getComponent("Transform")
    self.matBlit = self.blitRenderer.material

    self.camComp = self.entity:searchEntity("CameraComp"):getComponent("Camera")
    self.matComp = self.entity:searchEntity("PassComp"):getComponent("MeshRenderer").material

    local w, h = self.OutputTex.width, self.OutputTex.height
    self.tex = createRenderTexture(w, h, false)
    self.midTex = createRenderTexture(w, h, true)
    self.blitTex = createRenderTexture(w, h, true)
    self.matMask:setTex('u_mask', self.tex)
end

function LumiHeadSegment:onUpdate(comp, deltaTime)
    local w, h = self.OutputTex.width, self.OutputTex.height
    local aspect = w / h
    updateTexSize(self.midTex, w, h)
    setRenderTexture(self.camMask, self.midTex)

    self.matMask:setTex("u_inputTexture", self.InputTex)
    self.matMask:setFloat("u_threshold", self.maskThreshold)
    self.matMask:setFloat("u_smoothness", self.maskSmoothness)
    self.matMask:setFloat("u_feather", self.maskFeather)

    self.matBlit:setInt('u_outputType', self.TYPE_QUERY[self.outputType]);
    self.matBlit:setTex("u_headTex", self.midTex)
    self.matBlit:setTex("u_inputTex", self.InputTex)

    local alg = Amaz.Algorithm.getAEAlgorithmResult()
    local graphName = self.entity.scene:getEffectName() or "AE2Effect"
    local algoNodeName_face = (self.algoSlot == 0) and 'face_0' or 'face_1'
    local headSegCount = alg:getHeadSegInfoCount()
    local faceRes = alg:getAlgorithmInfo(graphName, algoNodeName_face, 'face')
    local faceInfo = faceRes:getFaceBaseInfo(0)

    if headSegCount > 0 then
        self.camMask.entity.visible = true
        self.camBlit.entity.visible = true
        local headSegInfo = alg:getHeadSegInfo(0)
        local mask_w = headSegInfo.width
        local mask_h = headSegInfo.height
        local src_w = headSegInfo.srcWidth
        local src_h = headSegInfo.srcHeight

        local warp_mat = headSegInfo.matrix
        local m00 = warp_mat:get(0)
        local m01 = warp_mat:get(1)
        local m02 = warp_mat:get(2)
        local m10 = warp_mat:get(3)
        local m11 = warp_mat:get(4)
        local m12 = warp_mat:get(5)

        local modelMatrix = Amaz.Matrix4x4f(m00, m10, 0.0, 0.0, m01, m11, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, m02, m12, 0.0,
            1.0)
        modelMatrix:Invert_Full()
        local preTransform = Amaz.Matrix4x4f()
        preTransform:SetScale(Amaz.Vector3f(mask_w / 2.0, mask_h / 2.0, 1.0))
        preTransform:translate(Amaz.Vector3f(1.0, 1.0, 0.0))

        local mat0 = Amaz.Matrix4x4f()
        modelMatrix:multiplyMatrices4x4(preTransform, mat0)

        local postTransform = Amaz.Matrix4x4f()
        postTransform:SetTranslate(Amaz.Vector3f(-1.0, 1.0, 0.0))
        postTransform:scale(Amaz.Vector3f(2.0 / src_w, -2.0 / src_h, 1.0))

        local MVP = Amaz.Matrix4x4f()
        postTransform:multiplyMatrices4x4(mat0, MVP)
        self.matMask:setMat4('u_MVP', MVP)

        local tex = self.matMask:getTex("u_mask")
        local mask = headSegInfo.alpha
        if mask and tex then
            tex:storage(mask)
        end

        if faceInfo then
            local center_x, center_y
            local rect = faceInfo.rect
            local points = faceInfo.points_array
            local nosePoint = points:get(46)
            local leftPoint = points:get(1) -- Left side of face
            local rightPoint = points:get(31) -- Right side of face

            -- Calculate target position and scale
            local cam_x, cam_y
            local targetScale, face_size
            if self.useOrigPos then
                -- Apply affine transformation
                center_x = self.offsetX
                center_y = self.offsetY
                cam_x = center_x
                cam_y = center_y

                targetScale = self.scale
                face_size = math.max(w, h)
            else
                -- Existing positioning logic
                local face_width = math.abs(rightPoint.x - leftPoint.x)
                local side_ratio = face_width / rect.width
                local is_side_facing = side_ratio < 1.2
                local rect_center_x = rect.x + rect.width * 0.5

                if is_side_facing then
                    center_x = rect_center_x
                else
                    local nose_offset_x = nosePoint.x - rect_center_x
                    local adjustment_factor = 0.3 * (1.0 - math.max(0, (0.6 - side_ratio) / 0.6))
                    center_x = rect_center_x + (nose_offset_x * adjustment_factor)
                end
                center_y = rect.y + rect.height * 0.5

                -- Apply stabilization
                if self.prevCenterX == nil then
                    self.prevCenterX = center_x
                    self.prevCenterY = center_y
                end

                -- Smooth the position using exponential smoothing
                center_x = self.prevCenterX + self.smoothingFactor * (center_x - self.prevCenterX)
                center_y = self.prevCenterY + self.smoothingFactor * (center_y - self.prevCenterY)

                -- Store current values for next frame
                self.prevCenterX = center_x
                self.prevCenterY = center_y

                cam_x = (center_x * 2.0 - 1.0) + self.offsetX
                cam_y = (center_y * 2.0 - 1.0) + self.offsetY
                face_size = math.max(rect.width, rect.height)
                local currentScale = math.max(0., 0.9 / face_size) * self.scale

                -- Apply scale smoothing
                if self.prevScale == nil then
                    self.prevScale = currentScale
                end
                targetScale = self.prevScale + self.smoothingFactor * (currentScale - self.prevScale)
                self.prevScale = targetScale
            end

            local targetPos = Amaz.Vector3f(cam_x * aspect, cam_y, 0)

            -- Apply smoothed values
            self.camBlit.orthoScale = 1. / targetScale
            self.camBlitXform.localPosition = targetPos
            self.blitXform.localPosition = Amaz.Vector3f(-targetPos.x, -targetPos.y, -0.1)
            self.blitXform.localScale = Amaz.Vector3f(1.0 * aspect, 1.0, 1.0)
        end

        if self.compMode then
            if headSegCount > 0 then
                local top = faceInfo.points_array:get(16)
                self.matComp:setTex("u_headTex", self.blitTex)
                self.matComp:setTex("u_inputTex", self.InputTex)
                self.matComp:setInt("u_comp", self.compMode and 1 or 0)
                self.matComp:setVec2("u_scale", Amaz.Vector2f(self.compScaleX, self.compScaleY))
                self.matComp:setVec2("u_offset", Amaz.Vector2f(top.x - self.compOffsetX, top.y - self.compOffsetY))
            end
            self.textureMode = false
            self.useOrigPos = true
            self.camComp.entity.visible = true
            self.scale = 1.0
            self.offsetX = 0.0
            self.offsetY = 0.0
            updateTexSize(self.blitTex, w, h)
            setRenderTexture(self.camBlit, self.blitTex)
            setRenderTexture(self.camComp, self.OutputTex)
        else -- Texture Mode
            self.camComp.entity.visible = false
            self.textureMode = true
            self.useOrigPos = false
            self.compMode = false
            setRenderTexture(self.camBlit, self.OutputTex)
        end
    else
        self.camMask.entity.visible = false
        self.camBlit.entity.visible = false
        self.camComp.entity.visible = true
        setRenderTexture(self.camComp, self.OutputTex)
        self.matComp:setTex("u_inputTex", self.InputTex)
        self.matComp:setInt('u_comp', 2)
    end
end

exports.LumiHeadSegment = LumiHeadSegment
return exports
