-- Math related
function GammaToLinearSpace(value)
    if value <= 0.04045 then
        return value / 12.92
    elseif (value < 1.0) then
        return math.pow((value + 0.055)/1.055, 2.4)
    else 
        return math.pow(value, 2.4)
    end
end

function GammaToLinearSpaceColor(color)
    local lr = GammaToLinearSpace(color.x)
    local lg = GammaToLinearSpace(color.y)
    local lb = GammaToLinearSpace(color.z)
    return Amaz.Vector4f(lr, lg, lb, color.w)
end

kEplison = 0.00005

function FloatEqual(a, b)
    local delta = math.abs(a - b)
    if  delta > kEplison then
        return false
    end
    return true
end

function Exp2(x)
    return math.exp(x * 0.69314718055994530941723212145818)
end

-- Material related
function CreateEmptyMaterial(materialName)
    local emptyMaterial = Amaz.Material()
    emptyMaterial.name = materialName

    local emptyXShader = Amaz.XShader()
    emptyXShader.name = materialName

    emptyMaterial.xshader = emptyXShader

    local emptyProperties = Amaz.PropertySheet()
    emptyMaterial.properties = emptyProperties

    return emptyMaterial
end

function AddPassToMaterial(material, vertCode, fragCode, vertCode_metal, fragCode_metal, stencilMasked)
    local newPass = Amaz.Pass()

    local vs = Amaz.Shader()
    vs.type = Amaz.ShaderType.VERTEX
    vs.source = vertCode

    local fs = Amaz.Shader()
    fs.type = Amaz.ShaderType.FRAGMENT
    fs.source = fragCode

    local shaderVec = Amaz.Vector()
    shaderVec:pushBack(vs)
    shaderVec:pushBack(fs)

    local vs_metal = Amaz.Shader()
    vs_metal.type = Amaz.ShaderType.VERTEX
    vs_metal.source = vertCode_metal

    local fs_metal = Amaz.Shader()
    fs_metal.type = Amaz.ShaderType.FRAGMENT
    fs_metal.source = fragCode_metal

    local shaderVec_metal = Amaz.Vector()
    shaderVec_metal:pushBack(vs_metal)
    shaderVec_metal:pushBack(fs_metal)

    local shaderMap = Amaz.Map()
    shaderMap:insert("gles2", shaderVec)
    shaderMap:insert("metal", shaderVec_metal)

    newPass.shaders = shaderMap

    local semantics = Amaz.Map()
    semantics:insert("inPosition", Amaz.VertexAttribType.POSITION)   -- all post effect shaders must follow this tradition
    semantics:insert("inTexCoord", Amaz.VertexAttribType.TEXCOORD0)  -- all post effect shaders must follow this tradition
    newPass.semantics = semantics
    
    local depthStencilState = Amaz.DepthStencilState()
    depthStencilState.depthTestEnable = false
    
    local renderState = Amaz.RenderState()
    renderState.depthstencil = depthStencilState

    if stencilMasked ~= nil then
        depthStencilState.stencilTestEnable = true;

        local stencilOp = Amaz.StencilOpState();
        stencilOp.compareOp = Amaz.CompareOp.EQUAL;
        stencilOp.reference = 42;
        stencilOp.writeMask = 0;

        depthStencilState.stencilFront = stencilOp;
        depthStencilState.stencilBack = stencilOp;
    end

    newPass.renderState = renderState

    material.xshader.passes:pushBack(newPass)

    return newPass
end

function CreateRenderTexture(name, width, height, colorFormat)
    local rt = Amaz.RenderTexture()
    rt.name = name
    rt.builtinType = Amaz.BuiltInTextureType.NORMAL
    rt.internalFormat = Amaz.InternalFormat.RGBA8
    rt.dataType = Amaz.DataType.U8norm
    rt.depth = 1
    rt.attachment = Amaz.RenderTextureAttachment.DEPTH24
    rt.filterMag = Amaz.FilterMode.LINEAR
    rt.filterMin = Amaz.FilterMode.LINEAR
    rt.filterMipmap = Amaz.FilterMipmapMode.NONE
    rt.width = width
    rt.height = height
    rt.colorFormat = colorFormat or Amaz.PixelFormat.RGBA8Unorm
    return rt
end

function CreateTexture2D(name, width, height, internalFormat, dataType)
    local tex = Amaz.Texture2D()
    tex.name = name
    tex.width = width
    tex.height = height
    tex.depth = 1
    tex.internalFormat = internalFormat
    tex.dataType = dataType
    tex.filterMag = Amaz.FilterMode.LINEAR
    tex.filterMin = Amaz.FilterMode.LINEAR
    tex.filterMipmap = Amaz.FilterMipmapMode.NONE
    return tex
end

kGenMaskVS = [[
attribute vec3 inPosition;
attribute vec2 inTexCoord;
varying vec2 uv;
void main() {
    gl_Position = vec4(inPosition, 1.0);
    uv = inTexCoord;
}
]]

kGenMaskVS_metal = [==[
#include <metal_stdlib>
#include <simd/simd.h>
using namespace metal;
struct main0_out {
    float2 uv [[user(locn0)]];
    float4 gl_Position [[position]];
};
struct main0_in {
    float3 inPosition [[attribute(0)]];
    float2 inTexCoord [[attribute(1)]];
};
vertex main0_out main0(main0_in in [[stage_in]]) {
    main0_out out = {};
    out.gl_Position = float4(in.inPosition, 1.0);
    out.uv = in.inTexCoord;
    out.gl_Position.z = (out.gl_Position.z + out.gl_Position.w) * 0.5;       // Adjust clip-space for Metal
    return out;
}

]==]

kGenMaskFS = [[
#ifdef GL_ES
precision mediump float;
#endif
varying vec2 uv;
uniform sampler2D _MainTex;
void main()
{
    gl_FragColor = texture2D(_MainTex, uv);
}
]]

kGenMaskFS_metal = [==[
#include <metal_stdlib>
#include <simd/simd.h>
using namespace metal;
struct main0_out {
    float4 gl_FragColor [[color(0)]];
};
struct main0_in {
    float2 uv [[user(locn0)]];
};
fragment main0_out main0(main0_in in [[stage_in]], texture2d<float> _MainTex [[texture(0)]], sampler _MainTexSmplr [[sampler(0)]]) {
    main0_out out = {};
    out.gl_FragColor = _MainTex.sample(_MainTexSmplr, in.uv);
    return out;
}

]==]

kBlendBackGroudFS = [[
#ifdef GL_ES
precision mediump float;
#endif
varying vec2 uv;
uniform sampler2D _MainTex;
uniform sampler2D backgroudTexture;
void main()
{
    vec4 bgColor = texture2D(backgroudTexture, uv).rgba;
    vec4 fgColor = texture2D(_MainTex, uv);
    gl_FragColor = vec4(bgColor * (1.0 - fgColor.a) + fgColor.rgba);
}
]]

kBlendBackGroudFS_metal = [==[
#include <metal_stdlib>
#include <simd/simd.h>
using namespace metal;
struct main0_out {
    float4 gl_FragColor [[color(0)]];
};
struct main0_in {
    float2 uv [[user(locn0)]];
};
fragment main0_out main0(main0_in in [[stage_in]], texture2d<float> backgroudTexture [[texture(0)]], texture2d<float> _MainTex [[texture(1)]], sampler backgroudTextureSmplr [[sampler(0)]], sampler _MainTexSmplr [[sampler(1)]]) {
    main0_out out = {};
    float4 _24 = _MainTex.sample(_MainTexSmplr, in.uv);
    out.gl_FragColor = (backgroudTexture.sample(backgroudTextureSmplr, in.uv) * (1.0 - _24.w)) + _24;
    return out;
}
]==]

function GetStencilMaskedMaterial()
    gMaskMaterial = CreateEmptyMaterial("Mask");

    AddPassToMaterial(gMaskMaterial,kGenMaskVS, kGenMaskFS, kGenMaskVS_metal, kGenMaskFS_metal, true);
    AddPassToMaterial(gMaskMaterial,kGenMaskVS, kBlendBackGroudFS, kGenMaskVS_metal, kBlendBackGroudFS_metal);
    
    return gMaskMaterial;
end

