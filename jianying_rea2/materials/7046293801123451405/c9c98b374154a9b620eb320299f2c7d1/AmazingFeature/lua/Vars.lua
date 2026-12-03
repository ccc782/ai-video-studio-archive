_G.frameCnt = 15
_G.startFrame = 0
_G.considerTemplate = false
_G.templateDividingTime = 0.98

_G.aNewSeq = function(path, format, width, height)
    local re = {}
    re.path = path
    re.format = format
    re.width = width
    re.height = height
    return re
end

_G.stringK = {}
stringK[1] = aNewSeq("", "")
stringK["blendTexture"] = aNewSeq("resource1/texture/11_", "%s%05d.png", 480, 270)
