PostProcessRenderContext = ScriptableObject()

function PostProcessRenderContext : ctor()
    self.camera = nil
    self.source = nil
    self.destination = nil
    self.commands = nil
    self.width = 720
    self.height = 1280
    self.resources = PostProcessResources.new()
end

function PostProcessRenderContext:getResources()
    return self.resources
end

function PostProcessRenderContext:setCamera(camera)
    self.camera = camera
end

function PostProcessRenderContext:getCamera()
    return self.camera
end

function PostProcessRenderContext:setSource(renderTexture)
    self.source = renderTexture
end

function PostProcessRenderContext:getSource()
    return self.source
end

function PostProcessRenderContext:setDestination(renderTexture)
    self.destination = renderTexture
end

function PostProcessRenderContext:getDestination()
    return self.destination
end

function PostProcessRenderContext:setScreenWidth(width)
    self.width = width
end

function PostProcessRenderContext:getScreenWidth()
    return self.width
end

function PostProcessRenderContext:setScreenHeight(height)
    self.height = height
end

function PostProcessRenderContext:getScreenHeight(height)
    return self.height
end

function PostProcessRenderContext:setCommandBuffer(commands)
    self.commands = commands
end

function PostProcessRenderContext:getCommandBuffer()
    return self.commands
end