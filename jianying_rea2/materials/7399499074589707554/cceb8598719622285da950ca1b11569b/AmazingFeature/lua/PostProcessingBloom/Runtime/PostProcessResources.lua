PostProcessResources = ScriptableObject()

function PostProcessResources : ctor()
    self.shaders = {}
    self.textures = {}

    -- load Bloom
    local bloom_shader = BloomShader.new()
    self.shaders["Bloom"]  = bloom_shader
end

function PostProcessResources : setTextureByName(name, texture)
    self.textures[name] = texture
end

function PostProcessResources : getTextureByName(name)
    return self.textures[name]
end

function PostProcessResources : getShaders(name)
    return self.shaders[name]
end

