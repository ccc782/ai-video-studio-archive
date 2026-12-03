local renderChain = renderChain or {
    link = {
        {
            visible = true,
            entityName = "Pass0",
            input = {
                inputImageTexture = "INPUT0"
            },
            renderTextureType = "RenderTexture",
            outputSize = {width = 360, height = 640},
            RTShare = true
        },
        {
            visible = true,
            entityName = "Pass1",
            input = {
                inputImageTexture = "Pass0"
            },
            renderTextureType = "RenderTexture",
            outputSize = {width = 360, height = 640},
            RTShare = true
        },
        {
            visible = true,
            entityName = "Algorithm",
            input = {
                u_albedo = "Pass1"
            },
            renderTextureType = "RenderTexture",
            outputSize = {width = 360, height = 640},
            RTShare = true
        }
    },
    isUseRTShare = true
}
return renderChain
