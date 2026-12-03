--Script Component
local exports = exports or {}
local PostProcessLayer = PostProcessLayer or {}
PostProcessLayer.__index = PostProcessLayer

function PostProcessLayer:importBuitinEffects(path)
    --Bloom
    includeAbsolutePath(path .. "PostProcessingBloom/Shaders/Bloom.shader")
    includeAbsolutePath(path .. "PostProcessingBloom/Runtime/Effects/BloomRenderer")
    includeAbsolutePath(path .. "PostProcessingBloom/Runtime/Effects/Bloom")
end

function PostProcessLayer:importFramework(path)
    includeAbsolutePath(path .. "PostProcessingBloom/Base/Utils")
    includeAbsolutePath(path .. "PostProcessingBloom/Base/ScriptableObject")
    includeAbsolutePath(path .. "PostProcessingBloom/Shaders/Base.shader")
    includeAbsolutePath(path .. "PostProcessingBloom/Runtime/PostProcessResources")
    includeAbsolutePath(path .. "PostProcessingBloom/Runtime/PostProcessSettings")
    includeAbsolutePath(path .. "PostProcessingBloom/Runtime/PostProcessRenderContext")
    includeAbsolutePath(path .. "PostProcessingBloom/Runtime/PostProcessEffectRenderer")
end

function PostProcessLayer:import(path)
    self:importFramework(path)
    self:importBuitinEffects(path)
end

function PostProcessLayer.new(construct, ...)
    local self = setmetatable({}, PostProcessLayer)
    self.comps = {}
    self.compsdirty = true
    self.context = nil
    self.effects = {}

    self.enabled = false

    self.srcCopy = nil
    self.dstCopy = nil
    self.commands1 = Amaz.CommandBuffer()
    self.commands2 = Amaz.CommandBuffer()

    self.maskMaterial = nil
    return self
end

function PostProcessLayer:constructor()
end

function PostProcessLayer:onStart(comp, sys)
    local scene = comp.entity.scene
    local assetMgr = scene.assetMgr
    local rootDir = assetMgr.rootDir
    self:import(rootDir.."lua/")
    
    -- Create PostProcess Render Context
    self.context = PostProcessRenderContext.new()
    --load resources
    if Amaz.Platform.name() == "Android" or Amaz.Platform.name() == "iOS" then
        local internalLut2D = assetMgr:SyncLoad(rootDir.."lua/PostProcessingBloom/Textures/ppInternalLut2D.png")
        self.context:getResources():setTextureByName("internalLut2D", internalLut2D)
    end
    

    --find depth camera
    local depthCamEnt = scene:findEntityBy("DepthCamera")
    if depthCamEnt ~= nil then
        local depthCam = depthCamEnt:getComponent("Camera")
        self.context:getResources():setTextureByName("depthTex", depthCam.renderTexture)
    end

    local camera = comp.entity:getComponent("Camera")
    if camera then
        sys:addScriptListener(camera, Amaz.CameraEvent.RENDER_IMAGE_EFFECTS, "renderImageEffects", sys)

        local clearType = camera.clearType;
        if clearType == Amaz.CameraClearType.DEPTH then
            camera.clearType = Amaz.CameraClearType.DEPTH_STENCIL
        elseif clearType == Amaz.CameraClearType.COLOR_DEPTH then
            camera.clearType = Amaz.CameraClearType.COLOR_DEPTH_STENCIL
        end

        self.maskMaterial = GetStencilMaskedMaterial();

        local colorFormat = Amaz.PixelFormat.RGBA8Unorm;
        if (camera.renderTexture.realColorFormat == Amaz.PixelFormat.RGBA16Sfloat or camera.renderTexture.realColorFormat == Amaz.PixelFormat.RGBA32Sfloat) then
            colorFormat = camera.renderTexture.colorFormat;
        end

        self.srcCopy = CreateRenderTexture("srcCopy", camera.renderTexture.width, camera.renderTexture.height, colorFormat);
        self.commands1:blit(camera.renderTexture, self.srcCopy);

        self.commands1:setRenderTexture(camera.renderTexture);
        self.commands1:clearRenderTexture(true, false, Amaz.Color(0, 0, 0, 0), 1.0);
        self.commands1:setRenderTexture(nil);
        self.commands1:blitWithMaterial(self.srcCopy, camera.renderTexture, self.maskMaterial, 0)

        self.dstCopy = CreateRenderTexture("dstCopy", camera.renderTexture.width, camera.renderTexture.height, colorFormat);
        self.commands2:blit(camera.renderTexture, self.dstCopy);
        
        self.maskMaterial:setTex("backgroudTexture", self.srcCopy)
        self.commands2:blitWithMaterial(self.dstCopy, camera.renderTexture, self.maskMaterial, 1)

        self.camera = camera
        self.context:setCamera(camera)
        self.context:setSource(camera.renderTexture)
        self.context:setDestination(camera.renderTexture)
        self.context:setScreenWidth(camera.renderTexture.width)
        self.context:setScreenHeight(camera.renderTexture.height)
        -- PostProcessingBloom Stack
        self.effects["Bloom"] = Bloom.new()

        self.enabled = true
    end
end

function PostProcessLayer:onUpdate(comp, deltaTime)
    self.effects["Bloom"]:update(comp.properties) 
end

function PostProcessLayer:renderImageEffects(sys, camera, eventType)
    if eventType == Amaz.CameraEvent.RENDER_IMAGE_EFFECTS and self.enabled then

        camera.entity.scene:commitCommandBuffer(self.commands1);

        self.effects["Bloom"]:render(camera.entity.scene, self.context)

        camera.entity.scene:commitCommandBuffer(self.commands2);

    end
end

function PostProcessLayer:onEnable()
    self.enabled = true;
end

function PostProcessLayer:onDisable()
    self.enabled = false;
end

exports.PostProcessLayer = PostProcessLayer
return exports
