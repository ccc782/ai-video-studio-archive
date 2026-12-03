




---------- common/Utils.lua ----------
local Utils = {}



-- System
---@param fmt string
---@vararg any
function Utils.log (fmt, ...)
    ---#ifdef DEV
--//    local args = { ... }
--//    for i, v in ipairs(args) do
--//        local type = type(v)
--//        if type == "table" then
--//            args[i] = cjson.encode(v)
--//        elseif type == "number" then
--//            args[i] = v
--//        else
--//            args[i] = tostring(v)
--//        end
--//    end
--//    if Editor then
--//        Amaz.LOGW("MoreFive", string.format(fmt, unpack(args)))
--//    elseif EffectSdk then
--//        EffectSdk.LOG_LEVEL(8, string.format(fmt, unpack(args)))
--//    end
    ---#endif
end



-- Container
---@param src table
---@return table
function Utils.table_clone (src)
    if not src then
        return src
    end
    local dst = {}
    for k, v in pairs(src) do
        dst[k] = type(v) == "table" and Utils.clone(v) or v
    end
    return dst
end
---@param src any[]
---@param si number|nil
---@param ei number|nil
---@return any[]
function Utils.table_slice (src, si, ei)
    si = si or 1
    ei = ei or #src
    local dst = {}
    for i = si, ei do
        table.insert(dst, src[i])
    end
    return dst
end
---@vararg any[]
---@return any[]
function Utils.array_concat(...)
    local dst = {}
    for _, src in ipairs({...}) do
        for _, ele in ipairs(src) do
            table.insert(dst, ele)
        end
    end
    return dst
end
---@param src any[]
---@return any[]
function Utils.array_shuffle (src)
    local dst = {}
    if type(src) == "number" then
        for i = 1, src do
            dst[i] = i
        end
    else
        for i, v in ipairs(src) do
            dst[i] = v
        end
    end
    for n = #dst, 1, -1 do
        local i = math.floor(math.random(n))
        local v = dst[i]
        dst[i] = dst[n]
        dst[n] = v
    end
    return dst
end



-- Vec Math
local Mat3 = {}
Mat3.__index = Mat3
Mat3.__call = function (m)
    return Amaz.Matrix3x3f(m[1], m[2], m[3], m[4], m[5], m[6], m[7], m[8], m[9])
end
Mat3.__mul = function (a, b)
    return setmetatable({
        a[1]*b[1] + a[4]*b[2] + a[7]*b[3],
        a[2]*b[1] + a[5]*b[2] + a[8]*b[3],
        a[3]*b[1] + a[6]*b[2] + a[9]*b[3],
        a[1]*b[4] + a[4]*b[5] + a[7]*b[6],
        a[2]*b[4] + a[5]*b[5] + a[8]*b[6],
        a[3]*b[4] + a[6]*b[5] + a[9]*b[6],
        a[1]*b[7] + a[4]*b[8] + a[7]*b[9],
        a[2]*b[7] + a[5]*b[8] + a[8]*b[9],
        a[3]*b[7] + a[6]*b[8] + a[9]*b[9],
    }, Mat3)
end
function Mat3.identity ()
    return setmetatable({1, 0, 0, 0, 1, 0, 0, 0, 1}, Mat3)
end
function Mat3.rotate (angle)
    angle = math.rad(angle)
    local s = math.sin(angle)
    local c = math.cos(angle)
    return setmetatable({c, s, 0, -s, c, 0, 0, 0, 1}, Mat3)
end
function Mat3.translate (x, y)
    return setmetatable({1, 0, 0, 0, 1, 0, x, y, 1}, Mat3)
end
function Mat3.scale (x, y)
    y = y or x
    return setmetatable({x, 0, 0, 0, y, 0, 0, 0, 1}, Mat3)
end



-- Math
function Utils.clamp (value, min, max)
    return math.min(math.max(min, value), max)
end
function Utils.mix (x, y, a)
    return x + (y - x) * a
end
function Utils.step (edge0, edge1, value)
    return math.min(math.max(0, (value - edge0) / (edge1 - edge0)), 1)
end
function Utils.smoothstep (edge0, edge1, value)
    local t = math.min(math.max(0, (value - edge0) / (edge1 - edge0)), 1)
    return t * t * (3 - t - t)
end
function Utils.mirror (range, value)
    local round = value / range
    local roundF = 1 - math.abs(round % 2 - 1)
    local roundI = math.floor(round)
    return roundF, roundI
end
function Utils.bezier4 (q, x1, x2, x3, x4, y1, y2, y3, y4)
    local p = 1 - q
    local p2 = p * p
    local p3 = p2 * p
    local q2 = q * q
    local q3 = q2 * q
    local x = x1*p3 + 3*x2*p2*q + 3*x3*p*q2 + x4*q3
    local y = y4 and y1*p3 + 3*y2*p2*q + 3*y3*p*q2 + y4*q3
    return x, y
end
function Utils.bezier4x2y (x1, x2, x3, x4, y1, y2, y3, y4, x)
    local t_ = 0
    local _t = 1
    local bezier4 = Utils.bezier4
    repeat
        local _t_ = (t_ + _t) * 0.5
        local _x_ = bezier4(_t_, x1, x2, x3, x4)
        if _x_ > x then
            _t = _t_
        else
            t_ = _t_
        end
    until _t - t_ < 0.00001

    local t = (t_ + _t) * 0.5
    return bezier4(t, y1, y2, y3, y4)
end



-- Easing
function Utils.sineIn (t)
    return 1 - math.cos(math.pi * t * .5)
end
function Utils.sineOut (t)
    return math.sin(math.pi * t * .5)
end
function Utils.sineInOut (t)
    return -(math.cos(math.pi * t) - 1) * .5
end
function Utils.quadIn (t)
    return t * t
end
function Utils.quadOut (t)
    return (2 - t) * t
end
function Utils.quadInOut (t)
    return t < .5 and 2 * t * t or t * (4 - t - t) - 1
end
function Utils.cubicIn (t)
    return t * t * t
end
function Utils.cubicOut (t)
    t = 1 - t
    return 1 - t * t * t
end
function Utils.cubicInOut (t)
    if t < .5 then
        return 4 * t * t * t
    else
        t = 2 - t - t
        return 1 - t * t * t * .5
    end
end
function Utils.quartIn (t)
    t = t * t
    return t * t
end
function Utils.quartOut (t)
    t = 1 - t
    t = t * t
    return 1 - t * t
end
function Utils.quartInOut (t)
    if t < .5 then
        t = t * t
        return 8 * t * t
    else
        t = 2 - t - t
        t = t * t
        return 1 - t * t * .5
    end
end
function Utils.expoIn (t)
    return t ~= 0 and math.pow(2, 10 - t - 10) or 0
end
function Utils.expoOut (t)
    return t ~= 1 and 1 - math.pow(2, -10 * t) or 1
end
function Utils.expoInOut (t)
    if t == 0 then
        return 0
    elseif t == 1 then
        return 1
    elseif t < .5 then
        return math.pow(2, 20 * t - 10) * .5
    else
        return 1 - math.pow(2, -20 * t + 10) * .5
    end
end
function Utils.circIn (t) return 1 - math.sqrt(1 - t * t) end
function Utils.circOut (t)
    t = t - 1
    return math.sqrt(1 - t * t)
end
function Utils.circInOut (t)
    if t < .5 then
        return .5 - math.sqrt(1 - 4 * t * t) * .5
    else
        t = 2 - t - t
        return .5 + math.sqrt(1 - t * t) * 0.5
    end
end
function Utils.backIn (t)
    local tt = t * t
    return 2.70158 * tt * t - 1.70158 * tt
end
function Utils.backOut (t)
    t = t - 1
    local tt = t * t
    return 1 + 2.70158 * tt * t + 1.70158 * tt
end
function Utils.backInOut (t)
    if t < .5 then
        t = t + t
        return (t * t * (3.5949095 * t - 2.5949095)) * .5
    else
        t = t + t - 2
        return (t * t * (3.5949095 * t + 2.5949095) + 2) * .5
    end
end
function Utils.elasticIn (t)
    if t == 0 then
        return 0
    elseif t == 1 then
        return 1
    else
        return -math.pow(2, 10 * t - 10) * math.sin((t * 10 - 10.75) * math.pi * 2 / 3)
    end
end
function Utils.elasticOut (t)
    if t == 0 then
        return 0
    elseif t == 1 then
        return 1
    else
        return math.pow(2, -10 * t) * math.sin((t * 10 - .75) * math.pi * 2 / 3) + 1
    end
end
function Utils.elasticInOut (t)
    if t == 0 then
        return 0
    elseif t == 1 then
        return 1
    elseif t < 0.5 then
        return -(math.pow(2, 20 * t - 10) * math.sin((t * 20 - 11.125) * math.pi * 2 / 4.5)) * .5
    else
        return (math.pow(2, -20 * t + 10) * math.sin((t * 20 - 11.125) * math.pi * 2 / 4.5)) * .5 + 1
    end
end
function Utils.bounceIn (t)
    return 1 - Utils.bounceOut(1 - t)
end
function Utils.bounceOut (t)
    local n1 = 7.5625;
    local d1 = 2.75;
    if t < 1 / d1 then
        return n1 * t * t;
    elseif t < 2 / d1 then
        t = t - 1.5 / d1
        return n1 * t * t + .75;
    elseif t < 2.5 / d1 then
        t = t - 2.25 / d1
        return n1 * t * t + .9375;
    else
        t = t - 2.625 / d1
        return n1 * t * t + .984375;
    end
end
function Utils.bounceInOut (t)
    if t < .5 then
        return (1 - Utils.bounceOut(1 - t + t)) * .5
    else
        return (1 + Utils.bounceOut(t + t - 1)) * .5
    end
end



-- Convert
---@param arr number[]
---@param si number
---@param ei number
---@return number|Vector2f|Vector3f|Vector4f
function Utils.arr2vec (arr, si, ei)
    si = si or 1
    ei = ei or #arr
    if si == ei then
        return arr[si]
    end
    local n = ei - si + 1
    if n == 3 then
        return Amaz.Vector3f(arr[si], arr[si + 1], arr[si + 2])
    elseif n == 2 then
        return Amaz.Vector2f(arr[si], arr[si + 1])
    elseif n == 4 then
        return Amaz.Vector4f(arr[si], arr[si + 1], arr[si + 2], arr[si + 3])
    end
end
function Utils.rgb2hsl (R, G, B)
    B = B or R[3]
    G = G or R[2]
    R = B and R or R[1]
    local H, S, L;
    local max = math.max(R, G, B);
    local min = math.min(R, G, B);
    local delta = max - min

    L = (max + min) * 0.5
    S = delta == 0 and 0 or 1 - math.abs(L + L - 1)

    if delta == 0 then
        H = 0
    elseif max == R then
        H = (G - B) / delta % 6
    elseif max == G then
        H = (B - R) / delta + 2
    else
        H = (R - G) / delta + 4
    end
    H = H / 6

    return {H, S, L}
end
function Utils.hsl2rgb (H, S, L)
    L = L or H[3]
    S = S or H[2]
    H = L and H or H[1]
    H = H * 360
    local R, G, B
    local C = (1 - math.abs(L + L - 1)) * S
    local X = C * (1 - math.abs((H / 60) % 2 - 1))
    local m = L - C * 0.5

    if H < 60 then
        R, G, B = C, X, 0
    elseif H < 120 then
        R, G, B = X, C, 0
    elseif H < 180 then
        R, G, B = 0, C, X
    elseif H < 240 then
        R, G, B = 0, X, C
    elseif H < 300 then
        R, G, B = X, 0, C
    else
        R, G, B = C, 0, X
    end

    R = R + m
    G = G + m
    B = B + m
    return {R, G, B}
end

---@param range number
---@param step number
---@return number, number
function Utils.solveSamples (range, step)
    local samples = math.ceil(range / step)
    step = range / (samples + 0.1)
    return samples, step
end


-- UTF-8
---@param lead number
---@return number
function Utils.ucs4_size (lead)
    if lead < 128 then
        return 1
    elseif lead < 192 then
        return 0
    elseif lead < 224 then
        return 2
    elseif lead < 240 then
        return 3
    elseif lead < 248 then
        return 4
    elseif lead < 252 then
        return 5
    else
        return 6
    end
end
---@param str string
---@return number
function Utils.utf8_len (str)
    local n = #str
    local i = 1
    local l = 0
    while i <= n do
        local bytes = Utils.ucs4_size(string.byte(str, i))
        if bytes > 0 then
            i = i + bytes
            l = l + 1
        else
            i = i + 1
        end
    end
    return l
end
---@param str string
---@param si number|nil
---@param ei number|nil
---@return string
function Utils.utf8_sub (str, si, ei)
    local n = #str
    si = si or 1
    ei = ei or n
    ei = ei - si
    local i = 1
    while i <= n and si > 1 do
        local bytes = Utils.ucs4_size(string.byte(str, i))
        i = i + (bytes > 0 and bytes or 1)
        si = si - 1
    end
    local j = i
    while j <= n and ei > 0 do
        local bytes = Utils.ucs4_size(string.byte(str, j))
        j = j + (bytes > 0 and bytes or 1)
        ei = ei - 1
    end
    return string.sub(str, i, j)
end
---@param str string
---@param cb fun(str: string, index: number, size: number): boolean
function Utils.utf8_for (str, cb)
    local n = #str
    local i = 1
    while i <= n do
        local bytes = Utils.ucs4_size(string.byte(str, i))
        if bytes > 0 then
            if cb(str, i, bytes) then
                return
            end
            i = i + bytes
        else
            i = i + 1
        end
    end
end



-- Size Fit
---@param dstSize Vector2f
---@param srcSizeOrAspect Vector2f|number
---@return Vector2f
function Utils.sizeFill (dstSize, srcSizeOrAspect)
    return dstSize:copy()
end
---@param dstSize Vector2f
---@param srcSizeOrAspect Vector2f|number
---@return Vector2f
function Utils.sizeFitX (dstSize, srcSizeOrAspect)
    srcSizeOrAspect = type(srcSizeOrAspect) == "number" and srcSizeOrAspect or srcSizeOrAspect.x / srcSizeOrAspect.y
    return Amaz.Vector2f(dstSize.x, dstSize.x / srcSizeOrAspect)
end
---@param dstSize Vector2f
---@param srcSizeOrAspect Vector2f|number
---@return Vector2f
function Utils.sizeFitY (dstSize, srcSizeOrAspect)
    srcSizeOrAspect = type(srcSizeOrAspect) == "number" and srcSizeOrAspect or srcSizeOrAspect.x / srcSizeOrAspect.y
    return Amaz.Vector2f(dstSize.y * srcSizeOrAspect, dstSize.y)
end
---@param dstSize Vector2f
---@param srcSizeOrAspect Vector2f|number
---@return Vector2f
function Utils.sizeContains (dstSize, srcSizeOrAspect)
    srcSizeOrAspect = type(srcSizeOrAspect) == "number" and srcSizeOrAspect or srcSizeOrAspect.x / srcSizeOrAspect.y
    return Amaz.Vector2f(math.min(dstSize.x, dstSize.y * srcSizeOrAspect), math.min(dstSize.x / srcSizeOrAspect, dstSize.y))
end
---@param dstSize Vector2f
---@param srcSizeOrAspect Vector2f|number
---@return Vector2f
function Utils.sizeCover (dstSize, srcSizeOrAspect)
    srcSizeOrAspect = type(srcSizeOrAspect) == "number" and srcSizeOrAspect or srcSizeOrAspect.x / srcSizeOrAspect.y
    return Amaz.Vector2f(math.max(dstSize.x, dstSize.y * srcSizeOrAspect), math.max(dstSize.x / srcSizeOrAspect, dstSize.y))
end








---------- cc/Helper.lua ----------
local Helper = {}

---@param scene Scene
---@param rootName string
---@param order number|nil
---@return number, number
function Helper.initPipeline (scene, rootName, order)
    order = order or 0
    local function setLayerRecursion (node)
        node.entity.layer = order
        for i = 0, node.children:size() - 1 do
            setLayerRecursion(node.children:get(i))
        end
    end
    local root = scene:findEntityBy(rootName)
    if not root then
        return
    end
    local nodes = root:getComponent("Transform").children
    for i = 0, nodes:size() - 1 do
        local node = nodes:get(i)
        local entity = node.entity
        local camera = entity:getComponent("Camera")
        if camera then
            entity.layer = 0
            camera.renderOrder = order
            camera.layerVisibleMask = Amaz.DynamicBitset.new(96, "0x0"):set(order, true)
            setLayerRecursion(node)
            order = order + 1
        else
            setLayerRecursion(node)
        end
    end
    return order
end


---@vararg any[]
function Helper.linkPipeline1 (...)
    local queue = {...}
    local input = table.remove(queue)
    while #queue > 0 do
        local effect = table.remove(queue)
        local output = table.remove(queue)
        if type(input) == "table" then
            for i, tex in ipairs(input) do
                effect["input"..i] = tex
            end
        else
            effect.input = input
        end
        if type(output) == "table" then
            for i, fb in ipairs(output) do
                effect["output"..i] = fb
            end
        else
            effect.output = output
        end
        input = output
    end
end







---------- common/Mat3.lua ----------

---@class Mat3
local Mat3 = {}
Mat3.__index = Mat3
Mat3.__call = function (m)
    return Amaz.Matrix3x3f(m[1], m[2], m[3], m[4], m[5], m[6], m[7], m[8], m[9])
end
Mat3.__mul = function (a, b)
    return setmetatable({
        a[1]*b[1] + a[4]*b[2] + a[7]*b[3],
        a[2]*b[1] + a[5]*b[2] + a[8]*b[3],
        a[3]*b[1] + a[6]*b[2] + a[9]*b[3],
        a[1]*b[4] + a[4]*b[5] + a[7]*b[6],
        a[2]*b[4] + a[5]*b[5] + a[8]*b[6],
        a[3]*b[4] + a[6]*b[5] + a[9]*b[6],
        a[1]*b[7] + a[4]*b[8] + a[7]*b[9],
        a[2]*b[7] + a[5]*b[8] + a[8]*b[9],
        a[3]*b[7] + a[6]*b[8] + a[9]*b[9],
    }, Mat3)
end
function Mat3.identity ()
    return setmetatable({1, 0, 0, 0, 1, 0, 0, 0, 1}, Mat3)
end
function Mat3.rotate (angle)
    angle = math.rad(angle)
    local s = math.sin(angle)
    local c = math.cos(angle)
    return setmetatable({c, s, 0, -s, c, 0, 0, 0, 1}, Mat3)
end
function Mat3.translate (x, y)
    return setmetatable({1, 0, 0, 0, 1, 0, x, y, 1}, Mat3)
end
function Mat3.scale (x, y)
    y = y or x
    return setmetatable({x, 0, 0, 0, y, 0, 0, 0, 1}, Mat3)
end
function Mat3:determinant ()
    return self[1] * (self[5] * self[9] - self[6] * self[8])
         + self[2] * (self[6] * self[7] - self[4] * self[9])
         + self[3] * (self[4] * self[8] - self[5] * self[7])
end
function Mat3:inverse ()
    local a1 = self[5] * self[9] - self[6] * self[8]
    local a2 = self[3] * self[8] - self[2] * self[9]
    local a3 = self[2] * self[6] - self[3] * self[5]
    local a4 = self[6] * self[7] - self[4] * self[9]
    local a5 = self[1] * self[9] - self[3] * self[7]
    local a6 = self[3] * self[4] - self[1] * self[6]
    local a7 = self[4] * self[8] - self[5] * self[7]
    local a8 = self[2] * self[7] - self[1] * self[8]
    local a9 = self[1] * self[5] - self[2] * self[4]
    local det = self[1] * a1 + self[2] * a4 + self[3] * a7
    if math.abs(det) < 0.000001 then
        return nil
    end
    det = 1.0 / det
    return setmetatable({
        a1 * det,
        a2 * det,
        a3 * det,
        a4 * det,
        a5 * det,
        a6 * det,
        a7 * det,
        a8 * det,
        a9 * det,
    }, Mat3)

end
function Mat3:transform (b)
    local a1, a2, a3 = self[1], self[2], self[3]
    local a4, a5, a6 = self[4], self[5], self[6]
    local a7, a8, a9 = self[7], self[8], self[9]
    self[1] = a1*b[1] + a4*b[2] + a7*b[3]
    self[2] = a2*b[1] + a5*b[2] + a8*b[3]
    self[3] = a3*b[1] + a6*b[2] + a9*b[3]
    self[4] = a1*b[4] + a4*b[5] + a7*b[6]
    self[5] = a2*b[4] + a5*b[5] + a8*b[6]
    self[6] = a3*b[4] + a6*b[5] + a9*b[6]
    self[7] = a1*b[7] + a4*b[8] + a7*b[9]
    self[8] = a2*b[7] + a5*b[8] + a8*b[9]
    self[9] = a3*b[7] + a6*b[8] + a9*b[9]
    return self
end
function Mat3:transformVector (v)
    local x = self[1]*v.x + self[4]*v.y
    local y = self[2]*v.x + self[5]*v.y
    return Amaz.Vector2f(x, y)
end
function Mat3:transformPoint (p)
    local x = self[1]*p.x + self[4]*p.y + self[7]
    local y = self[2]*p.x + self[5]*p.y + self[8]
    return Amaz.Vector2f(x, y)
end
function Mat3:toMaterial (material, varName)
    material:setVec3(varName.."_1", Amaz.Vector3f(self[1], self[2], self[3]))
    material:setVec3(varName.."_2", Amaz.Vector3f(self[4], self[5], self[6]))
    material:setVec3(varName.."_3", Amaz.Vector3f(self[7], self[8], self[9]))
    return self
end






---------- common/AEAdapter.lua ----------


---@class AEAdapter
local AEAdapter = {}
AEAdapter.__index = AEAdapter


function AEAdapter:new ()
    local self = setmetatable({}, AEAdapter)
    self._tracks = {}
    return self
end


---@param layerName string
---@param layerData table<string, table>
function AEAdapter:addKeyframes (layerName, layerData)
    for trackName, trackData in pairs(layerData) do
        local trackPath = layerName.."/"..trackName
        trackData.from_ae = true
        self._tracks[trackPath] = trackData
    end
end


---@param layerName string
---@param layerData table
function AEAdapter:addFrames (layerName, layerData)
    local fps = layerData.frameRate
    layerData = layerData.layer0
    for attrName, attrData in pairs(layerData) do
        if type(attrData) == "table" then
            local trackPath = layerName.."."..attrName
            attrData.fps = fps
            self._tracks[trackPath] = attrData
        end
    end
end


---@param layerName string
---@param layerData table
function AEAdapter:addAnimations (layerName, layerData)
    for attrName, attrData in pairs(layerData) do
        local trackPath = layerName..":"..attrName
        self._tracks[trackPath] = attrData
    end
end


---@param path string
---@param time number
---@return number|number[]
function AEAdapter:get (path, time)
    local track = self._tracks[path]
    if not track then
        return
    end

    if track.fps then
        return self:_solveFrame(track, time * track.fps)
    elseif track.from_ae then
        return self:_solveKeyframe(track, time)
    else
        return self:_solveAnimation(track, time)
    end
end
---@param path string
---@param time number
---@param delta number|nil
---@return number|number[]
function AEAdapter:getVelocity (path, time, delta)
    delta = delta or 0.001
    local v0 = self:get(path, time - delta)
    local v1 = self:get(path, time + delta)
    delta = delta + delta
    local v = {}
    for i = 1, #v0 do
        v[i] = (v1[i] - v0[i]) / delta
    end
    return v
end


---@param layers table[]
---@return Matrix4x4f
function AEAdapter.makeTransform3D (layers)
    local matrix = Amaz.Matrix4x4f()
    local temp = Amaz.Matrix4x4f()
    for _, layer in ipairs(layers) do
        local translate = Amaz.Vector3f(layer.x or 0, layer.y or 0, layer.z or 0)
        local scale = Amaz.Vector3f(layer.sx or 1, layer.sy or 1, layer.sz or 1)
        local rotate = Amaz.Quaternionf(0, 0, 0, 1)
        if layers.rx then
            rotate = rotate * Amaz.Quaternionf.axisAngleToQuaternion(Amaz.Vector3f(1, 0, 0), layer.rx)
        end
        if layers.ry then
            rotate = rotate * Amaz.Quaternionf.axisAngleToQuaternion(Amaz.Vector3f(0, 1, 0), layer.ry)
        end
        if layers.ry then
            rotate = rotate * Amaz.Quaternionf.axisAngleToQuaternion(Amaz.Vector3f(0, 0, 1), layer.rz)
        end
        temp:setTRS(translate, rotate, scale)
        matrix = matrix * temp
    end
    return matrix
end

---@param screenSize Vector2f
---@param layers table[]
---@return Mat3
function AEAdapter.makeTransform2D (screenSize, layers)
    local last = layers[#layers]
    local matrix = Mat3.scale(1/last.w, 1/last.h)
    for i = #layers, 1, -1 do
        local layer = layers[i]
        if layer.ax or layer.ay then
            matrix:transform(Mat3.translate(layer.ax and layer.ax * layer.w or 0, layer.ay and layer.ay * layer.h or 0))
        end
        if layer.r then
            matrix:transform(Mat3.rotate(-layer.r))
        end
        if layer.s then
            matrix:transform(Mat3.scale(1/layer.s, 1/layer.s))
        elseif layer.sx or layer.sy then
            matrix:transform(Mat3.scale(layer.sx and 1/layer.sx or 1, layer.sy and 1/layer.sy or 1))
        end
        if layer.x or layer.y then
            matrix:transform(Mat3.translate(layer.x and -layer.x or 0, layer.y and -layer.y or 0))
        end
    end
    matrix:transform(Mat3.scale(screenSize.x, screenSize.y))
    return matrix
end


function AEAdapter:_solveFrame (track, frame)
    if #track > 0 then
        local v = self._interpolateFrame(track, frame)
        return type(v) == "number" and {v} or v
    else
        local x = self._interpolateFrame(track.x, frame)
        local y = self._interpolateFrame(track.y, frame)
        return {x, y}
    end
end
function AEAdapter._interpolateFrame (array, frame)
    local n = #array
    local t, k0, k1

    if frame <= 0 then
        k0 = array[1]
        k1 = array[1]
        t = 0
    elseif frame >= n - 1 then
        k0 = array[n]
        k1 = array[n]
        t = 0
    else
        local i = math.floor(frame)
        k0 = array[i + 1]
        k1 = array[i + 2]
        t = frame - i
    end

    if type(k0) == "table" then
        local x = k0.x + (k1.x - k0.x) * t
        local y = k0.y + (k1.y - k0.y) * t
        return {x, y}
    else
        return k0 + (k1 - k0) * t
    end
end


function AEAdapter:_solveKeyframe (track, time)
    local K = track.k
    local N = #K
    if time <= K[1][1] then
        return Utils.table_slice(K[1], 2)
    elseif time >= K[N][1] then
        return Utils.table_slice(K[N], 2)
    end

    local interpolator = track.spatial and self._interpolateVector or self._interpolateScalar
    for i = 2, N do
        if time < K[i][1] then
            return interpolator(K[i - 1], K[i], track.s[i - 1], time)
        end
    end
    return Utils.table_slice(K[N], 2)
end
function AEAdapter._interpolateScalar (K0, K1, S, T)
    if S.hold then
        return Utils.table_slice(K0, 2)
    end
    local O = S.o
    local I = S.i
    local y = {}
    for i = 1, #K0 - 1 do
        local x1 = K0[1]
        local x2 = O[i][1]
        local x3 = I[i][1]
        local x4 = K1[1]
        local y1 = K0[i + 1]
        local y2 = O[i][2]
        local y3 = I[i][2]
        local y4 = K1[i + 1]
        y[i] = Utils.bezier4x2y(x1, x2, x3, x4, y1, y2, y3, y4, T)
    end
    return y
end
function AEAdapter._interpolateVector (K0, K1, S, T)
    if S.hold then
        return Utils.table_slice(K0, 2)
    end
    local O = S.o
    local I = S.i
    local P = S.p
    local L = P[1]

    local x1 = K0[1]
    local x2 = O[1]
    local x3 = I[1]
    local x4 = K1[1]
    local y1 = 0
    local y2 = O[2]
    local y3 = I[2]
    local y4 = L[#L]
    local l = Utils.bezier4x2y(x1, x2, x3, x4, y1, y2, y3, y4, T)

    local si = 1
    local ei = #L - 1
    local i = si
    while si < ei do
        i = math.floor((si + ei) * 0.5)
        if l < L[i] then
            ei = i
        elseif l > L[i + 1] then
            si = i + 1
        else
            break
        end
    end

    local t = Utils.step(L[i], L[i + 1], l)
    local v = {}
    for j = 2, #K0 do
        local v0 = P[j][i]
        local v1 = P[j][i + 1]
        v[j - 1] = v0 + (v1 - v0) * t
    end
    return v
end


function AEAdapter:_solveAnimation (track, time)
    local N = #track
    if time <= track[1][1] then
        return track[1][3]
    elseif time >= track[N][2] then
        return track[N][4]
    end

    for i = 1, N do
        local frag = track[i]
        if time <= frag[2] then
            local x = Utils.step(frag[1], frag[2], time)
            local m = frag[5]
            local y = type(m) == "function" and m(x) or Utils.bezier4x2y(0, m[1], m[3], 1, 0, m[2], m[4], 1, x)
            local v0 = frag[3]
            local v1 = frag[4]
            local v = {}
            for j = 1, #v0 do
                v[j] = Utils.mix(v0[j], v1[j], y)
            end
            return v
        end
    end
    return track[N][4]
end







---------- AE.lua ----------

local AE_E = {
    ["ADBE Exposure2-0003_4"] = {
        ["d"] = 1,
        ["k"] = {
            {
                0.83333333333333,
                0
            },
            {
                1.06666666666667,
                0.5
            },
            {
                1.16666666666667,
                0
            },
            {
                1.2,
                0
            },
            {
                1.3,
                1.28131621591489
            },
            {
                1.6,
                0
            }
        },
        ["s"] = {
            {
                ["o"] = {
                    {
                        1.06666666666667,
                        0
                    }
                },
                ["i"] = {
                    {
                        1.055,
                        -0.16304024369794
                    }
                }
            },
            {
                ["o"] = {
                    {
                        1.0842813255368,
                        1.90424173389531
                    }
                },
                ["i"] = {
                    {
                        1.13333333366667,
                        0
                    }
                }
            },
            {
                ["o"] = {
                    {
                        1.17777777766667,
                        0
                    }
                },
                ["i"] = {
                    {
                        1.188888889,
                        0
                    }
                }
            },
            {
                ["o"] = {
                    {
                        1.233333333,
                        0
                    }
                },
                ["i"] = {
                    {
                        1.26589335918427,
                        1.28131621591489
                    }
                }
            },
            {
                ["o"] = {
                    {
                        1.35662939448492,
                        0.33881854399312
                    }
                },
                ["i"] = {
                    {
                        1.42762677669425,
                        0
                    }
                }
            }
        }
    },
    ["ADBE IE-6bef21f3d8718ceb19fdaaf-0001_26"] = {
        ["d"] = 1,
        ["k"] = {
            {
                0.83333333333333,
                0
            },
            {
                1,
                0
            },
            {
                1.06666666666667,
                9.14826574277198
            },
            {
                1.16666666666667,
                0.44698795180723
            },
            {
                1.2,
                0.6
            },
            {
                1.23333333333333,
                0
            },
            {
                1.3,
                30
            },
            {
                1.6,
                0
            }
        },
        ["s"] = {
            {
                ["o"] = {
                    {
                        0.88888888826676,
                        0
                    }
                },
                ["i"] = {
                    {
                        0.94444444453352,
                        0
                    }
                }
            },
            {
                ["o"] = {
                    {
                        1.02135694169209,
                        3.32183723193687
                    }
                },
                ["i"] = {
                    {
                        1.04114629589526,
                        8.44407874235104
                    }
                }
            },
            {
                ["o"] = {
                    {
                        1.09359526193499,
                        3.32004940216041
                    }
                },
                ["i"] = {
                    {
                        1.13198589394034,
                        0.52549505743657
                    }
                }
            },
            {
                ["o"] = {
                    {
                        1.18056534433961,
                        0.4155254188127
                    }
                },
                ["i"] = {
                    {
                        1.18553075303714,
                        0.67821749455099
                    }
                }
            },
            {
                ["o"] = {
                    {
                        1.21250109135314,
                        0.53242191198304
                    }
                },
                ["i"] = {
                    {
                        1.22222222233333,
                        0
                    }
                }
            },
            {
                ["o"] = {
                    {
                        1.24333333333333,
                        18.2745637800887
                    }
                },
                ["i"] = {
                    {
                        1.26334579288108,
                        25.1587506928315
                    }
                }
            },
            {
                ["o"] = {
                    {
                        1.31345647335052,
                        14.786376159394
                    }
                },
                ["i"] = {
                    {
                        1.3,
                        0
                    }
                }
            }
        }
    },
    ["ADBE IE-6bef21f3d8718ceb19fdaaf-0003_28"] = {
        ["d"] = 1,
        ["k"] = {
            {
                0.83333333333333,
                0.9
            },
            {
                1,
                0.79909169959341
            },
            {
                1.13333333333333,
                0.77402242979839
            },
            {
                1.2,
                0.8
            },
            {
                1.3,
                0.5
            }
        },
        ["s"] = {
            {
                ["o"] = {
                    {
                        0.95602518320084,
                        0.9
                    }
                },
                ["i"] = {
                    {
                        0.98250533342361,
                        0.83884001526322
                    }
                }
            },
            {
                ["o"] = {
                    {
                        1.0711194160304,
                        0.6543810287658
                    }
                },
                ["i"] = {
                    {
                        1.04887129731572,
                        0.94251755711088
                    }
                }
            },
            {
                ["o"] = {
                    {
                        1.15501417477926,
                        0.77364186204367
                    }
                },
                ["i"] = {
                    {
                        1.16496002838029,
                        0.86443749627998
                    }
                }
            },
            {
                ["o"] = {
                    {
                        1.22318935657351,
                        0.7573554426882
                    }
                },
                ["i"] = {
                    {
                        1.25527633159008,
                        0.50075746364516
                    }
                }
            }
        }
    },
    ["ADBE IE-6bef21f3d8718ceb19fdaaf-0005_30"] = {
        ["d"] = 1,
        ["k"] = {
            {
                0.83333333333333,
                1
            },
            {
                1.06666666666667,
                10
            },
            {
                1.2,
                1
            },
            {
                1.3,
                10
            },
            {
                1.6,
                10
            }
        },
        ["s"] = {
            {
                ["o"] = {
                    {
                        1.06666666666667,
                        1
                    }
                },
                ["i"] = {
                    {
                        0.98888888966667,
                        10
                    }
                }
            },
            {
                ["o"] = {
                    {
                        1.18882769964067,
                        10
                    }
                },
                ["i"] = {
                    {
                        1.155555556,
                        1
                    }
                }
            },
            {
                ["o"] = {
                    {
                        1.3,
                        1.0045037665473
                    }
                },
                ["i"] = {
                    {
                        1.25999666883105,
                        10
                    }
                }
            },
            {
                ["o"] = {
                    {
                        1.399999999,
                        10
                    }
                },
                ["i"] = {
                    {
                        1.500000001,
                        10
                    }
                }
            }
        }
    },
    ["ADBE IE-6bef21f3d8718ceb19fdaaf-0008_33"] = {
        ["d"] = 1,
        ["k"] = {
            {
                0.83333333333333,
                1
            },
            {
                1.3,
                1.14
            }
        },
        ["s"] = {
            {
                ["o"] = {
                    {
                        1.3,
                        1
                    }
                },
                ["i"] = {
                    {
                        1.21598754349603,
                        1.14
                    }
                }
            }
        }
    },
    ["ADBE IE-6bef21f3d8718ceb19fdaaf-0009_34"] = {
        ["d"] = 1,
        ["k"] = {
            {
                0.83333333333333,
                1
            },
            {
                1.3,
                1.45
            }
        },
        ["s"] = {
            {
                ["o"] = {
                    {
                        1.3,
                        1
                    }
                },
                ["i"] = {
                    {
                        1.20946250382318,
                        1.45
                    }
                }
            }
        }
    },
    ["ADBE IE-6bef21f3d8718ceb19fdaaf-0010_35"] = {
        ["d"] = 1,
        ["k"] = {
            {
                0.83333333333333,
                1
            },
            {
                1.3,
                1.29
            }
        },
        ["s"] = {
            {
                ["o"] = {
                    {
                        1.3,
                        1
                    }
                },
                ["i"] = {
                    {
                        1.20306168023004,
                        1.29
                    }
                }
            }
        }
    }
}


local AE_R = {
    ["ADBE IE-92959d1fb849aa97f8ff858-0001_2"] = {
        ["d"] = 1,
        ["k"] = {
            {
                0.83333333333333,
                -99.2665249528248
            },
            {
                1.33186848958333,
                0.41148216461292
            },
            {
                1.83186848958333,
                -99.2665249528248
            }
        },
        ["s"] = {
            {
                ["o"] = {
                    {
                        1.30728471107791,
                        -99.2665249528248
                    }
                },
                ["i"] = {
                    {
                        1.32186848958333,
                        -99.365527548822
                    }
                }
            },
            {
                ["o"] = {
                    {
                        1.36786270507119,
                        -84.9036089218225
                    }
                },
                ["i"] = {
                    {
                        1.33186848958333,
                        -99.2665249528248
                    }
                }
            }
        }
    },
    ["ADBE IE-f27e10b94d011bf31c57ec1-0002_25"] = {
        ["d"] = 1,
        ["k"] = {
            {
                0.83333333333333,
                0
            },
            {
                1,
                0.38433734939759
            },
            {
                1.03333333333333,
                6
            },
            {
                1.06666666666667,
                0.27951807228916
            },
            {
                1.13333333333333,
                0.24517645704004
            },
            {
                1.3,
                10
            },
            {
                1.76858723958333,
                0
            }
        },
        ["s"] = {
            {
                ["o"] = {
                    {
                        0.98049088380776,
                        0
                    }
                },
                ["i"] = {
                    {
                        0.99,
                        0.01006356946189
                    }
                }
            },
            {
                ["o"] = {
                    {
                        1.01373083004588,
                        0.89824631569017
                    }
                },
                ["i"] = {
                    {
                        1.02589787974853,
                        4.73267743834219
                    }
                }
            },
            {
                ["o"] = {
                    {
                        1.0402874484575,
                        4.33713302407546
                    }
                },
                ["i"] = {
                    {
                        1.05567902106253,
                        0.37271275423712
                    }
                }
            },
            {
                ["o"] = {
                    {
                        1.10091317207579,
                        -0.01095290706519
                    }
                },
                ["i"] = {
                    {
                        1.10723740546938,
                        -0.02697647128898
                    }
                }
            },
            {
                ["o"] = {
                    {
                        1.18797967709645,
                        0.81508002801631
                    }
                },
                ["i"] = {
                    {
                        1.16536711101996,
                        10
                    }
                }
            },
            {
                ["o"] = {
                    {
                        1.35130625639054,
                        10
                    }
                },
                ["i"] = {
                    {
                        1.42591669589736,
                        0.05268649286759
                    }
                }
            }
        }
    }
}

local AE_G = {
    ["ADBE IE-92959d1fb849aa97f8ff858-0001_2"] = {
        ["d"] = 1,
        ["k"] = {
            {
                0.83287760416667,
                -100
            },
            {
                1.33333333333333,
                0
            },
            {
                1.83333333333333,
                -100
            }
        },
        ["s"] = {
            {
                ["o"] = {
                    {
                        1.30865484748662,
                        -100
                    }
                },
                ["i"] = {
                    {
                        1.32329480901077,
                        -100.099322407079
                    }
                }
            },
            {
                ["o"] = {
                    {
                        1.36932754882119,
                        -85.5906870067333
                    }
                },
                ["i"] = {
                    {
                        1.33333333333333,
                        -100
                    }
                }
            }
        }
    },
    ["ADBE IE-f27e10b94d011bf31c57ec1-0002_25"] = {
        ["d"] = 1,
        ["k"] = {
            {
                0.83333333333333,
                0
            },
            {
                1,
                0.38433734939759
            },
            {
                1.03333333333333,
                6
            },
            {
                1.06666666666667,
                0.27951807228916
            },
            {
                1.13333333333333,
                0.24517645704004
            },
            {
                1.3,
                10
            },
            {
                1.76858723958333,
                0
            }
        },
        ["s"] = {
            {
                ["o"] = {
                    {
                        0.98049088380776,
                        0
                    }
                },
                ["i"] = {
                    {
                        0.99,
                        0.01006356946189
                    }
                }
            },
            {
                ["o"] = {
                    {
                        1.01373083004588,
                        0.89824631569017
                    }
                },
                ["i"] = {
                    {
                        1.02589787974853,
                        4.73267743834219
                    }
                }
            },
            {
                ["o"] = {
                    {
                        1.0402874484575,
                        4.33713302407546
                    }
                },
                ["i"] = {
                    {
                        1.05567902106253,
                        0.37271275423712
                    }
                }
            },
            {
                ["o"] = {
                    {
                        1.10091317207579,
                        -0.01095290706519
                    }
                },
                ["i"] = {
                    {
                        1.10723740546938,
                        -0.02697647128898
                    }
                }
            },
            {
                ["o"] = {
                    {
                        1.18797967709645,
                        0.81508002801631
                    }
                },
                ["i"] = {
                    {
                        1.16536711101996,
                        10
                    }
                }
            },
            {
                ["o"] = {
                    {
                        1.35130625639054,
                        10
                    }
                },
                ["i"] = {
                    {
                        1.42591669589736,
                        0.05268649286759
                    }
                }
            }
        }
    }
}

local AE_B = {
    ["ADBE IE-92959d1fb849aa97f8ff858-0001_2"] = {
        ["d"] = 1,
        ["k"] = {
            {
                0.83479817708333,
                -100
            },
            {
                1.33333333333333,
                0
            },
            {
                1.83248697916667,
                -100
            }
        },
        ["s"] = {
            {
                ["o"] = {
                    {
                        1.30874955482791,
                        -100
                    }
                },
                ["i"] = {
                    {
                        1.32333333333333,
                        -100.099322407079
                    }
                }
            },
            {
                ["o"] = {
                    {
                        1.36926662111268,
                        -85.5906870067333
                    }
                },
                ["i"] = {
                    {
                        1.33333333333333,
                        -100
                    }
                }
            }
        }
    },
    ["ADBE IE-f27e10b94d011bf31c57ec1-0002_25"] = {
        ["d"] = 1,
        ["k"] = {
            {
                0.83333333333333,
                0
            },
            {
                1,
                0.38433734939759
            },
            {
                1.03333333333333,
                6
            },
            {
                1.06666666666667,
                0.27951807228916
            },
            {
                1.13333333333333,
                0.24517645704004
            },
            {
                1.3,
                10
            },
            {
                1.76858723958333,
                0
            }
        },
        ["s"] = {
            {
                ["o"] = {
                    {
                        0.98049088380776,
                        0
                    }
                },
                ["i"] = {
                    {
                        0.99,
                        0.01006356946189
                    }
                }
            },
            {
                ["o"] = {
                    {
                        1.01373083004588,
                        0.89824631569017
                    }
                },
                ["i"] = {
                    {
                        1.02589787974853,
                        4.73267743834219
                    }
                }
            },
            {
                ["o"] = {
                    {
                        1.0402874484575,
                        4.33713302407546
                    }
                },
                ["i"] = {
                    {
                        1.05567902106253,
                        0.37271275423712
                    }
                }
            },
            {
                ["o"] = {
                    {
                        1.10091317207579,
                        -0.01095290706519
                    }
                },
                ["i"] = {
                    {
                        1.10723740546938,
                        -0.02697647128898
                    }
                }
            },
            {
                ["o"] = {
                    {
                        1.18797967709645,
                        0.81508002801631
                    }
                },
                ["i"] = {
                    {
                        1.16536711101996,
                        10
                    }
                }
            },
            {
                ["o"] = {
                    {
                        1.35130625639054,
                        10
                    }
                },
                ["i"] = {
                    {
                        1.42591669589736,
                        0.05268649286759
                    }
                }
            }
        }
    }
}


local AE = {
    R = AE_R,
    G = AE_G,
    B = AE_B,
    E = AE_E,
}





---------- common/Class.lua ----------

---@class Class
local Class = {}
Class.__index = function () return nil end
Class.__newindex = function (obj, key, val) rawset(obj, key, val) end


function Class:extend ()

    local cls = setmetatable({
        super = self,
        getters = {},
        setters = {},
    }, {__index = self})

    cls.__index = function (obj, key)
        local ret = rawget(cls, key)
        if ret then return ret end
        local get = cls.getters[key]
        return get and get(obj) or self.__index(obj, key)
    end

    cls.__newindex = function (obj, key, val)
        local set = cls.setters[key]
        if set then
            set(obj, val)
        else
            self.__newindex(obj, key, val)
        end
    end

    return cls
end

function Class:new (...)
    local obj = setmetatable({}, self)
    if self.constructor then
        self.constructor(obj, ...)
    end
    return obj
end

function Class:isBaseOf (cls)
    while cls and cls ~= self do
        cls = cls.super
    end
    return cls == self
end

function Class:isInstance (obj)
    return self:isBaseOf(getmetatable(obj))
end







---------- effect/AE_Displacement/AEDisplacement.lua ----------

---@class AEDisplacement
---@field input Texture2D
---@field output RenderTexture
---@field size number [0, 1]
---@field quantity number
---@field complexity number
---@field evolution number
---@field cycle number
---@field offset Vector2f [0, 1]
---@field type number []
---@field fix_type number []
local AEDisplacement = Class:extend()
AEDisplacement.Type = {
    Turbulence = 0, Horizontal = 1, Vertical = 2, Cross = 3
}
AEDisplacement.FixType = {
    None = 0, All = 1, Horizontal = 2, Vertical = 3, Left = 4, Right = 5, Top = 6, Bottom = 7,
    LockAll = 8, LockHorizontal = 9, LockVertical = 10, LockLeft = 11, LockRight = 12, LockTop = 13, LockBottom = 14,
}


---@param scene Scene
---@param pipeline string
function AEDisplacement:constructor (scene, pipeline)
    local root = scene:findEntityBy(pipeline)

    self.mat = root:searchEntity("displacement"):getComponent("MeshRenderer").material
    self.out = root:searchEntity("camera_displacement"):getComponent("Camera")

    self.size = 0
    self.quantity = 0
    self.complexity = 0
    self.evolution = 0
    self.cycle = 100
    self.offset = Amaz.Vector2f(0, 0)
    self.type = self.Type.Turbulence
    self.fixType = self.FixType.All
end

function AEDisplacement:layout (rw, rh, vw, vh)
end

function AEDisplacement:update ()
    self.mat:setFloat("u_Contrast", self.size)
    self.mat:setVec2("u_Scale", Amaz.Vector2f(self.quantity, self.quantity))
    self.mat:setFloat("u_Complexity", self.complexity)
    self.mat:setFloat("u_Evolution", math.abs(self.evolution)/36)
    self.mat:setFloat("u_Cycle", math.max(2, math.floor(self.cycle+0.5)))
    self.mat:setFloat("u_type", self.type);
    self.mat:setFloat("u_fix_type", self.fixType);
    self.mat:setVec2("u_Offset", self.offset)
end


AEDisplacement.getters.input = function (self)
    return self.mat:getTex("inputImageTexture")
end
AEDisplacement.setters.input = function (self, v)
    self.mat:setTex("inputImageTexture", v)
end


AEDisplacement.getters.output = function (self)
    return self.out.renderTexture
end
AEDisplacement.setters.output = function (self, v)
    self.out.renderTexture = v
end







---------- effect/AE_GaussianBlur/AEGaussianBlur.lua ----------


---@class AEGaussianBlur
---@field input Texture2D
---@field output RenderTexture
---@field type number
---@field steps number
---@field intensity number
local AEGaussianBlur = Class:extend()
AEGaussianBlur.Type = {
    Both = 0, Horizontal = 1, Vertical = 2,
}


---@param scene Scene
---@param pipeline string
function AEGaussianBlur:constructor (scene, pipeline)
    local root = scene:findEntityBy(pipeline)
    self.matH = root:searchEntity("BlurX"):getComponent("MeshRenderer").material
    self.matV = root:searchEntity("BlurY"):getComponent("MeshRenderer").material
    self.rt = root:searchEntity("Camera_BlurX"):getComponent("Camera").renderTexture
    self.out = root:searchEntity("Camera_BlurY"):getComponent("Camera")

    self.type = self.Type.Both
    self.steps = 2.5
    self.intensity = 0
end

function AEGaussianBlur:layout (rw, rh, vw, vh)
    self.rt.width = rw
    self.rt.height = rh
end

function AEGaussianBlur:update ()
    local intensity = math.max(self.intensity, 0.0)
    self.matH:setInt("GLOWSAMPLE", math.floor(intensity))
    self.matV:setInt("GLOWSAMPLE", math.floor(intensity))
    self.matH:setFloat("u_Steps", self.steps)
    self.matV:setFloat("u_Steps", self.steps)
    if self.type == self.Type.Horizontal then
        self.matV:setInt("GLOWSAMPLE", 0)
    elseif self.type == self.Type.Vertical then
        self.matH:setInt("GLOWSAMPLE", 0)
    end
end


AEGaussianBlur.getters.input = function (self)
    return self.matH:getTex("u_InputTex")
end
AEGaussianBlur.setters.input = function (self, v)
    self.matH:setTex("u_InputTex", v)
end


AEGaussianBlur.getters.output = function (self)
    return self.out.renderTexture
end
AEGaussianBlur.setters.output = function (self, v)
    self.out.renderTexture = v
end







---------- effect/AE_Exposure/AEExposure.lua ----------


---@class AEExposure
---@field input Texture2D
---@field output RenderTexture
---@field intensity number
---@field offset number
---@field gamma number
local AEExposure = Class:extend()


---@param scene Scene
---@param pipeline string
function AEExposure:constructor (scene, pipeline)
    local root = scene:findEntityBy(pipeline)
    self.shader = root:searchEntity("ExposureLighten"):getComponent("MeshRenderer").material
    self.camera = root:searchEntity("Camera_ExposureLighten"):getComponent("Camera")
end

function AEExposure:layout (rw, rh, vw, vh)
end

function AEExposure:update ()
end


AEExposure.getters.input = function (self)
    return self.shader:getTex("u_InputTex")
end
AEExposure.setters.input = function (self, v)
    self.shader:setTex("u_InputTex", v)
end


AEExposure.getters.output = function (self)
    return self.camera.renderTexture
end
AEExposure.setters.output = function (self, v)
    Amaz.LOGD(self.camera.entity.name, ""..v.depth)
    self.camera.renderTexture = v
end


AEExposure.getters.intensity = function (self)
    return self.shader:getFloat("u_Intensity")
end
AEExposure.setters.intensity = function (self, v)
    self.shader:setFloat("u_Intensity", v)
end


AEExposure.getters.offset = function (self)
    return self.shader:getFloat("u_Offset")
end

AEExposure.setters.offset = function (self, v)
    self.shader:setFloat("u_Offset", v)
end


AEExposure.getters.gamma = function (self)
    return self.blend:getFloat("u_GrayscaleCorrect")
end
AEExposure.setters.gamma = function (self, v)
    self.blend:setFloat("u_GrayscaleCorrect", v)
end







---------- effect/AE_SGlow/AESGlow.lua ----------

---@class AESGlow
---@field input Texture2D
---@field output RenderTexture
---@field brightness number [0, 50]
---@field threshold number [0, 1]
---@field thresholdAddColor Vector3f
---@field glowColor Vector3f
---@field glowWidth number [0, 1]
---@field widthX number [0, 5]
---@field widthY number [0, 5]
---@field widthR number [0, 5]
---@field widthG number [0, 5]
---@field widthB number [0, 5]
---@field combine number [Screen, Add, Mult, Difference, Overlay]
---@field edgeMode number [Transparent, Reflect]
---@field glowFromAlpha number [0, 1]
---@field glowUnderSource number [0, 1]
---@field sourceOpacity number [0, 1]
---@field bgTexture Texture2D
---@field lightBackground number [0, 1]
---@field bgBrightness number [0, 1]
---@field quality number [0, 1]
local AESGlow = Class:extend()
AESGlow.Combine = {
    Screen = 0, Add = 1, Mult = 2, Difference = 3, Overlay = 4
}
AESGlow.EdgeMode = {
    Transparent = 0, Reflect = 1
}


---@param scene Scene
---@param pipeline string
function AESGlow:constructor (scene, pipeline)
    local root = scene:findEntityBy(pipeline)

    self.matMask = root:searchEntity("adjustGlowMask"):getComponent("MeshRenderer").material
    self.matBlurH1 = root:searchEntity("adjustGlowBlurH1"):getComponent("MeshRenderer").material
    self.matBlurV1 = root:searchEntity("adjustGlowBlurV1"):getComponent("MeshRenderer").material
    self.matBlurH2 = root:searchEntity("adjustGlowBlurH2"):getComponent("MeshRenderer").material
    self.matBlurV2 = root:searchEntity("adjustGlowBlurV2"):getComponent("MeshRenderer").material
    self.matBlend = root:searchEntity("adjustGlowBlend"):getComponent("MeshRenderer").material
    self.outCamera = root:searchEntity("camera_adjustGlowBlend"):getComponent("Camera")
    self.rt0 = root:searchEntity("camera_adjustGlowBlurH1"):getComponent("Camera").renderTexture
    self.rt1 = root:searchEntity("camera_adjustGlowBlurV1"):getComponent("Camera").renderTexture
    self.rt2 = root:searchEntity("camera_adjustGlowBlurV2"):getComponent("Camera").renderTexture

    self.threshold = 0.5
    self.thresholdAddColor = Amaz.Vector3f(0, 0, 0)
    self.glowWidth = 0.1
    self.widthX = 1.
    self.widthY = 1.
    self.widthR = 1.
    self.widthG = 1.2
    self.widthB = 1.4
    self.brightness = 2.
    self.glowColor = Amaz.Vector3f(1, 1, 1)
    self.combine = self.Combine.Screen
    self.edgeMode = self.EdgeMode.Reflect
    self.glowFromAlpha = 0.
    self.glowUnderSource = 0.
    self.sourceOpacity = 1.
    self.bgTexture = nil
    self.lightBackground = 0.0
    self.bgBrightness = 1.0
    self.quality = 0.2
end

---@param rw number
---@param rh number
function AESGlow:layout (rw, rh, vw, vh)
    if vw > 360 then
        self.h = vh / vw * 360
        self.w = 360
    else
        self.w = vw
        self.h = vh
    end
    self.rt0.width = self.w
    self.rt0.height = self.h
    self.rt1.width = self.w
    self.rt1.height = self.h
    self.rt2.width = self.w
    self.rt2.height = self.h
end

function AESGlow:update ()
    self.matMask:setFloat("glowFromAlpha", self.glowFromAlpha)
    self.matMask:setFloat("threshold", self.threshold)
    self.matMask:setVec3("color", self.thresholdAddColor)

    local w = self.w
    local radius = self.glowWidth * w
    local widthXR = (radius * self.widthX * self.widthR)
    local widthXG = (radius * self.widthX * self.widthG)
    local widthXB = (radius * self.widthX * self.widthB)
    local widthYR = (radius * self.widthY * self.widthR)
    local widthYG = (radius * self.widthY * self.widthG)
    local widthYB = (radius * self.widthY * self.widthB)
    local colorRadiusX = Amaz.Vector3f(widthXR, widthXG, widthXB)
    local colorRadiusY = Amaz.Vector3f(widthYR, widthYG, widthYB)
    self.matBlurH1:setVec3("ColorRadius", colorRadiusX)
    self.matBlurV1:setVec3("ColorRadius", colorRadiusY)
    self.matBlurH1:setFloat("MaxRadius", 10+math.floor(100*self.quality)) -- w / 2
    self.matBlurV1:setFloat("MaxRadius", 10+math.floor(100*self.quality)) -- h / 2
    self.matBlurH2:setVec3("ColorRadius", colorRadiusX)
    self.matBlurV2:setVec3("ColorRadius", colorRadiusY)
    self.matBlurH2:setFloat("MaxRadius", 10+100*self.quality) -- w / 2
    self.matBlurV2:setFloat("MaxRadius", 10+100*self.quality) -- h / 2
    local colorSigmaX = colorRadiusX / 2.4
    local colorSigmaY = colorRadiusY / 2.4
    colorSigmaX.x = math.pow(colorSigmaX.x, 2) * 2.0
    colorSigmaX.y = math.pow(colorSigmaX.y, 2) * 2.0
    colorSigmaX.z = math.pow(colorSigmaX.z, 2) * 2.0
    colorSigmaY.x = math.pow(colorSigmaY.x, 2) * 2.0
    colorSigmaY.y = math.pow(colorSigmaY.y, 2) * 2.0
    colorSigmaY.z = math.pow(colorSigmaY.z, 2) * 2.0
    self.matBlurH1:setVec3("ColorSigma", colorSigmaX)
    self.matBlurV1:setVec3("ColorSigma", colorSigmaY)
    self.matBlurH1:setFloat("threshold", self.threshold)
    self.matBlurV1:setFloat("threshold", self.threshold)
    self.matBlurH1:setInt("edgeMode", self.edgeMode)
    self.matBlurV1:setInt("edgeMode", self.edgeMode)
    self.matBlurH2:setVec3("ColorSigma", colorSigmaX)
    self.matBlurV2:setVec3("ColorSigma", colorSigmaY)
    self.matBlurH2:setFloat("threshold", self.threshold)
    self.matBlurV2:setFloat("threshold", self.threshold)
    self.matBlurH2:setInt("edgeMode", self.edgeMode)
    self.matBlurV2:setInt("edgeMode", self.edgeMode)
    self.matBlend:setFloat("brightness", self.brightness)
    self.matBlend:setFloat("threshold", self.threshold)
    self.matBlend:setVec3("GlowColor", self.glowColor)
    self.matBlend:setInt("combine", self.combine)
    self.matBlend:setFloat("glowUnderSource", self.glowUnderSource)
    self.matBlend:setFloat("sourceOpacity", self.sourceOpacity)
    if self.bgTexture then
        self.matBlend:setInt("hasBgTex", 1)
        self.matBlend:setTex("bgTexture", self.bgTexture)
        self.matBlend:setVec2("bgTextureSize", Amaz.Vector2f(self.bgTexture.width, self.bgTexture.height))
    else
        self.matBlend:setInt("hasBgTex", 0)
    end
    self.matBlend:setFloat("lightBackground", self.lightBackground)
    self.matBlend:setFloat("bgBrightness", self.bgBrightness)
end


AESGlow.getters.input = function (self)
    return self.matMask:getTex("inputTexture")
end
AESGlow.setters.input = function (self, v)
    self.matMask:setTex("inputTexture", v)
    self.matBlend:setTex("inputTexture", v)
end


AESGlow.getters.output = function (self)
    return self.outCamera.renderTexture
end
AESGlow.setters.output = function (self, v)
    self.outCamera.renderTexture = v
end







---------- TRMain.lua ----------


local TRMain = {}
TRMain.__index = TRMain
function TRMain.new ()
    local self =  setmetatable({}, TRMain)
    self.TIME_S = 26/30
    self.TIME_E = 54/30
    self.TIMING = 39/30
    self.AE = AE
    return self
end

function TRMain:create (env, scene)
    local order = 0
    order = Helper.initPipeline(scene, "@Selector", order)
    order = Helper.initPipeline(scene, "@DisplacementR", order)
    order = Helper.initPipeline(scene, "@GaussianBlurR", order)
    order = Helper.initPipeline(scene, "@DisplacementG", order)
    order = Helper.initPipeline(scene, "@GaussianBlurG", order)
    order = Helper.initPipeline(scene, "@DisplacementB", order)
    order = Helper.initPipeline(scene, "@GaussianBlurB", order)
    order = Helper.initPipeline(scene, "@BlendRGB", order)
    order = Helper.initPipeline(scene, "@Exposure", order)
    order = Helper.initPipeline(scene, "@SGlow", order)

    self.rtR = scene.assetMgr:SyncLoad("rt/rtR.rt")
    self.rtG = scene.assetMgr:SyncLoad("rt/rtG.rt")
    self.rtB = scene.assetMgr:SyncLoad("rt/rtB.rt")
    self.rtTmp0 = scene.assetMgr:SyncLoad("rt/rtTmp0.rt")
    self.rtTmp1 = scene.assetMgr:SyncLoad("rt/rtTmp1.rt")

    self.selector = scene:findEntityBy("selector"):getComponent("MeshRenderer").material

    self.displacementR = AEDisplacement:new(scene, "@DisplacementR")
    self.displacementR.quantity = 1
    self.displacementR.complexity = 1
    self.displacementR.evolution = 19

    self.gaussianBlurR = AEGaussianBlur:new(scene, "@GaussianBlurR")
    self.gaussianBlurR.type = self.gaussianBlurR.Type.Both
    self.gaussianBlurR.steps = 1

    self.displacementG = AEDisplacement:new(scene, "@DisplacementG")
    self.displacementG.quantity = 1
    self.displacementG.complexity = 1
    self.displacementG.evolution = 9

    self.gaussianBlurG = AEGaussianBlur:new(scene, "@GaussianBlurG")
    self.gaussianBlurG.type = self.gaussianBlurG.Type.Both
    self.gaussianBlurG.steps = 1

    self.displacementB = AEDisplacement:new(scene, "@DisplacementB")
    self.displacementB.quantity = 1
    self.displacementB.complexity = 1
    self.displacementB.evolution = 3

    self.gaussianBlurB = AEGaussianBlur:new(scene, "@GaussianBlurB")
    self.gaussianBlurB.type = self.gaussianBlurB.Type.Both
    self.gaussianBlurB.steps = 1

    self.blendRGB = scene:findEntityBy("blendRGB"):getComponent("MeshRenderer").material
    self.exposure = AEExposure:new(scene, "@Exposure")
    self.sGlow = AESGlow:new(scene, "@SGlow")
    self.sGlow.widthX = 1
    self.sGlow.widthY = 1
    self.sGlow.quality = 0.2

    self.displacementR.input = self.rtTmp0
    self.displacementR.output = self.rtTmp1
    self.gaussianBlurR.input = self.rtTmp1
    self.gaussianBlurR.output = self.rtR

    self.displacementG.input = self.rtTmp0
    self.displacementG.output = self.rtTmp1
    self.gaussianBlurG.input = self.rtTmp1
    self.gaussianBlurG.output = self.rtG

    self.displacementB.input = self.rtTmp0
    self.displacementB.output = self.rtTmp1
    self.gaussianBlurB.input = self.rtTmp1
    self.gaussianBlurB.output = self.rtB

    self.exposure.input = self.rtTmp0
    self.exposure.output = self.rtTmp1
    self.sGlow.input = self.rtTmp1

    self.ae = AEAdapter:new()
    self.ae:addKeyframes("R", self.AE.R)
    self.ae:addKeyframes("G", self.AE.G)
    self.ae:addKeyframes("B", self.AE.B)
    self.ae:addKeyframes("E", self.AE.E)
end

function TRMain:layout (env, w, h)
    self.rtR.width = w
    self.rtR.height = h
    self.rtG.width = w
    self.rtG.height = h
    self.rtB.width = w
    self.rtB.height = h

    self.rtTmp0.width = w
    self.rtTmp0.height = h
    self.rtTmp1.width = w
    self.rtTmp1.height = h

    self.displacementR:layout(w, h, w, h)
    self.gaussianBlurR:layout(w, h, w, h)
    self.displacementG:layout(w, h, w, h)
    self.gaussianBlurG:layout(w, h, w, h)
    self.displacementB:layout(w, h, w, h)
    self.gaussianBlurB:layout(w, h, w, h)
    self.exposure:layout(w, h, w, h)
    self.sGlow:layout(w, h, w, h)
end

function TRMain:update (env, tex0, tex1, t)

    local elapsed = Utils.mix(self.TIME_S, self.TIME_E, t)
    local inputTex = elapsed < self.TIMING and tex0 or tex1

    self.selector:setTex("u_tex", inputTex)

    self.displacementR.size = self.ae:get("R/ADBE IE-92959d1fb849aa97f8ff858-0001_2", elapsed)[1] * 0.01
    self.gaussianBlurR.intensity = self.ae:get("R/ADBE IE-f27e10b94d011bf31c57ec1-0002_25", elapsed)[1]

    self.displacementG.size = self.ae:get("G/ADBE IE-92959d1fb849aa97f8ff858-0001_2", elapsed)[1] * 0.01
    self.gaussianBlurG.intensity = self.ae:get("G/ADBE IE-f27e10b94d011bf31c57ec1-0002_25", elapsed)[1]

    self.displacementB.size = self.ae:get("B/ADBE IE-92959d1fb849aa97f8ff858-0001_2", elapsed)[1] * 0.01
    self.gaussianBlurB.intensity = self.ae:get("B/ADBE IE-f27e10b94d011bf31c57ec1-0002_25", elapsed)[1]

    self.exposure.intensity = self.ae:get("E/ADBE Exposure2-0003_4", elapsed)[1]
    self.sGlow.brightness = self.ae:get("E/ADBE IE-6bef21f3d8718ceb19fdaaf-0001_26", elapsed)[1]
    self.sGlow.threshold = self.ae:get("E/ADBE IE-6bef21f3d8718ceb19fdaaf-0003_28", elapsed)[1]
    self.sGlow.glowWidth = self.ae:get("E/ADBE IE-6bef21f3d8718ceb19fdaaf-0005_30", elapsed)[1] * 0.01
    self.sGlow.widthR = self.ae:get("E/ADBE IE-6bef21f3d8718ceb19fdaaf-0008_33", elapsed)[1]
    self.sGlow.widthG = self.ae:get("E/ADBE IE-6bef21f3d8718ceb19fdaaf-0009_34", elapsed)[1]
    self.sGlow.widthB = self.ae:get("E/ADBE IE-6bef21f3d8718ceb19fdaaf-0010_35", elapsed)[1]

    self.displacementR:update()
    self.gaussianBlurR:update()
    self.displacementG:update()
    self.gaussianBlurG:update()
    self.displacementB:update()
    self.gaussianBlurB:update()
    self.exposure:update()
    self.sGlow:update()
end

function TRMain:tr (x)
    return ((self.RENDER_RATIO - 1) * 0.5 + x) / self.RENDER_RATIO
end






---------- TREntry.lua ----------

local TransitionScript = TransitionScript or {}
TransitionScript.__index = TransitionScript

function TransitionScript.new ()
    local self = setmetatable({}, TransitionScript)
    self.w = 0
    self.h = 0
    self.t = 0
    self.main = TRMain.new(self)
    return self
end

function TransitionScript:onStart (comp)
    -- AudioCodeInserted:onStart
    -- =========================
    if comp.entity.scene:getLaunchMode() == "AUDIO" then
        local AudioProxyManager = includeRelativePath("AudioProxyManager")
        self.audioProxyManager = AudioProxyManager.new(comp.entity.scene, comp.entity)
        self.audioProxyManager:onStart()
        return
    end
    -- ===========END===========
    self.scene = comp.entity.scene
    self.w, self.h = self:_solveTex()

    self.main:create(self, self.scene)
    self.main:layout(self, self.w, self.h)
    self.main:update(self, self.tex0, self.tex1, 0)
end

function TransitionScript:onUpdate (comp, dt)
    -- AudioCodeInserted:onUpdate
    -- =========================
    if comp.entity.scene:getLaunchMode() == "AUDIO" then
        if self.audioProxyManager then
            self.audioProxyManager:onUpdate()
        end
        return
    end
    -- ===========END===========
    local w, h = self:_solveTex()
    if w ~= self.w or h ~= self.h then
        self.w = w
        self.h = h
        self.main:layout(self, w, h)
    end
    ---#ifdef DEV
--//    self.main:update(self, self.tex0, self.tex1, self.t)

    ---#else
        self.main:update(self, self.tex0, self.tex1, Amaz.Input.frameTimestamp)
    ---#endif
end

---#ifdef DEV
--//function TransitionScript:onEvent (comp, event)
--//    if event.type == Amaz.EventType.TOUCH then
--//        local touch = event.args:get(0)
--//        if touch.type == Amaz.TouchType.TOUCH_BEGAN or touch.type == Amaz.TouchType.TOUCH_MOVED then
--//            self.t = touch.x
--//        end
--//    end
--//end
---#endif


function TransitionScript:_solveTex ()
    ---#ifdef DEV
--//    if self.__ignore == nil then
--//        self.__ignore = 1
--//    end
--//    if self.__ignore > 0 then
--//        self.__ignore = 0
--//        local w = Amaz.BuiltinObject.getInputTextureWidth()
--//        local h = Amaz.BuiltinObject.getInputTextureHeight()
--//        local asset = self.scene.assetMgr
--//        if w/h < (9/16 + 3/4) * 0.5 then
--//            self.tex0 = asset:SyncLoad("dev/720x1280_100.png")
--//            self.tex1 = asset:SyncLoad("dev/720x1280_101.png")
--//        elseif w/h < (3/4 + 1/1) * 0.5 then
--//            self.tex0 = asset:SyncLoad("dev/720x960_000.png")
--//            self.tex1 = asset:SyncLoad("dev/720x960_001.png")
--//        elseif w/h < (1/1 + 4/3) * 0.5 then
--//            self.tex0 = asset:SyncLoad("dev/720x720_000.png")
--//            self.tex1 = asset:SyncLoad("dev/720x720_001.png")
--//        elseif w/h < (4/3 + 16/9) * 0.5 then
--//            self.tex0 = asset:SyncLoad("dev/960x720_000.png")
--//            self.tex1 = asset:SyncLoad("dev/960x720_001.png")
--//        else
--//            self.tex0 = asset:SyncLoad("dev/1280x720_000.png")
--//            self.tex1 = asset:SyncLoad("dev/1280x720_001.png")
--//        end
--//        if self.tex0 and self.tex1 and self.tex0.width > 1 and self.tex0.height > 1 and self.tex1.width > 1 and self.tex1.height > 1 then
--//            self.__ignore = 1
--//        end
--//    end
    ---#else
        self.tex0 = Amaz.BuiltinObject.getUserTexture("#TransitionInput0")
        self.tex1 = Amaz.BuiltinObject.getUserTexture("#TransitionInput1")
    ---#endif

    if not self.tex0 or not self.tex1 then
        self.tex0 = self.scene.assetMgr:SyncLoad("share://input.texture")
        self.tex1 = self.tex0
    end
    return self.tex0.width, self.tex0.height
end

local exports = exports or {}
function TransitionScript:onEvent(comp, event)
    -- AudioCodeInserted:onEvent
    -- =========================
    if comp.entity.scene:getLaunchMode() == "AUDIO" then
        if self.audioProxyManager then
            self.audioProxyManager:onEvent(event)
        end
        return
    end
    -- ===========END===========
end
function TransitionScript:onDestroy()
    -- AudioCodeInserted:onDestroy
    -- =========================
    if self.audioProxyManager then
        self.audioProxyManager:destroy()
        self.audioProxyManager = nil
    end
    -- ===========END===========
end
exports.TransitionScript = TransitionScript
return exports