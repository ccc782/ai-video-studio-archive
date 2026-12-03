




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
        dst[k] = type(v) == "table" and Utils.table_clone(v) or v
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
function Utils.step0 (edge0, edge1, value)
    return (value - edge0) / (edge1 - edge0)
end
function Utils.linearstep (edge0, edge1, value)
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
function Utils.bezier4 (q, x1, x2, x3, x4, y1, y2, y3, y4, z1, z2, z3, z4)
    local p = 1 - q
    local p2 = p * p
    local p3 = p2 * p
    local q2 = q * q
    local q3 = q2 * q
    local x = x1*p3 + 3*x2*p2*q + 3*x3*p*q2 + x4*q3
    local y = y4 and y1*p3 + 3*y2*p2*q + 3*y3*p*q2 + y4*q3 or 0
    local z = z4 and z1*p3 + 3*z2*p2*q + 3*z3*p*q2 + z4*q3 or 0
    return x, y, z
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
    until _t - t_ < 0.0078125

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



-- Vector Math
---@param screenSize Vector2f|nil
---@param layers table[]
---@return Mat3
function Utils.uvTransform (screenSize, layers)
    local matrix = Amaz.Matrix4x4f()
    if screenSize then
        local last = layers[#layers]
        matrix:setScale(Amaz.Vector3f(1/last.w, 1/last.h, 1))
    else
        matrix:setIdentity()
    end
    for i = #layers, 1, -1 do
        local layer = layers[i]
        if layer.ax or layer.ay then
            local dx = layer.ax and layer.ax * layer.w or 0
            local dy = layer.ay and layer.ay * layer.h or 0
            matrix:translate(Amaz.Vector3f(dx, dy, 0))
        end
        if layer.r then
            local rotate = Amaz.Matrix4x4f()
            rotate:setTR(Amaz.Vector3f(0, 0, 0), Amaz.Quaternionf.eulerToQuaternion(Amaz.Vector3f(0, 0, -math.rad(layer.r))))
            matrix = matrix * rotate
        end
        if layer.s then
            matrix:scale(Amaz.Vector3f(1/layer.s, 1/layer.s, 1))
        elseif layer.sx or layer.sy then
            matrix:scale(Amaz.Vector3f(1/layer.sx, 1/layer.sy, 1))
        end
        if layer.x or layer.y then
            local x = layer.x and -layer.x or 0
            local y = layer.y and -layer.y or 0
            matrix:translate(Amaz.Vector3f(x, y, 0))
        end
    end
    if screenSize then
        matrix:scale(Amaz.Vector3f(screenSize.x, screenSize.y, 1))
    end
    return matrix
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
    B = B or R.z
    G = G or R.y
    R = B and R or R.x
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

    if B then
        return H, S, L
    else
        return Amaz.Vector3f(H, S, L)
    end
end
function Utils.hsl2rgb (H, S, L)
    L = L or H.z
    S = S or H.y
    H = L and H or H.x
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

    if L then
        return R, G, B
    else
        return Amaz.Vector3f(R, G, B)
    end
end
function Utils.hueShift (R, G, B, shift)
    local H, S, L = Utils.rgb2hsl(R, G, B)
    H = H + shift
    R, G, B = Utils.hsl2rgb(H, S, L)
    return Amaz.Vector3f(R, G, B)
end



---@param range number
---@param step number
---@return number, number
function Utils.solveSamples (range, step)
    local samples = math.ceil(range / step)
    step = range / (samples + 0.1)
    return samples, step
end



-- String
function Utils.startswith (str, prefix)
    local n0 = string.len(str)
    local n1 = string.len(prefix)
    return n0 >= n1 and string.sub(str, 1, n1) == prefix
end
function Utils.endswith (str, suffix)
    local n0 = string.len(str)
    local n1 = string.len(suffix)
    return n0 > n1 and string.sub(str, n0 - n1 + 1, n0) == suffix
end
function Utils.trim (str, mode)
    local si = 1
    local ei = #str
    mode = mode or 0
    if mode >= 0 then
        while si <= ei and string.byte(str, si) <= 32 do
            si = si + 1
        end
    end
    if mode <= 0 then
        while ei > si and string.byte(str, ei) <= 32 do
            ei = ei - 1
        end
    end
    if si ~= 1 or ei ~= #str then
        return string.sub(str, si, ei)
    else
        return str
    end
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
        local code = string.byte(str, i)
        local bytes = Utils.ucs4_size(code)
        if bytes > 0 then
            if cb(i, bytes, code) then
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
---@param maxBits number|nil
---@return number, number
function Helper.initPipeline (scene, rootName, order, maxBits)
    maxBits = maxBits or 64
    order = order or 0
    local function setLayerRecursion (parent, lastOrder)
        local entity = parent.entity
        local camera = entity:getComponent("Camera")
        if camera then
            lastOrder = lastOrder + 1
            entity.layer = 0
            camera.renderOrder = lastOrder
            camera.layerVisibleMask = Amaz.DynamicBitset.new(maxBits, "0x0"):set(lastOrder, true)
        else
            entity.layer = lastOrder
        end
        for i = 0, parent.children:size() - 1 do
            local child =  parent.children:get(i)
            lastOrder = setLayerRecursion(child, lastOrder)
        end
        return lastOrder
    end
    return setLayerRecursion(scene:findEntityBy(rootName):getComponent("Transform"), order)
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


---@param
---@return
function Helper.getLuaObject (comp)
    local script = comp:getScript()
    if script then
        return Amaz.ScriptUtils.getLuaObj(script)
    end
end






---------- AE.lua ----------
local AE = {

    ["ADBE Position_3"] = {
        v = true,
        d = 3,
        k = {
            {0.5, 540, 540, 0},
            {0.66666666666667, 540, 500.090619816204, 0},
            {0.86666666666667, 540, 579.622031204049, 0},
            {1.06666666666667, 540, 540, 0}
        },
        s = {
            {c = {0.52777777777833, 6.65156336409899, 0.63888888888833, 33.2578168196968, 16.666666667, 239.456281102774, 16.666666667, 239.456281102774}, p1 = {540, 539.827628910542, 0}, p2 = {540, 500.029404504915, 0}},
            {c = {0.70000000000067, 13.2552352315726, 0.83333333333267, 66.2761761562725, 16.666666667, 397.657056939225, 16.666666667, 397.657056939225}, p1 = {540, 500.122532802393, 0}, p2 = {540, 558.761034957711, 0}},
            {c = {0.90000000000067, 7.41373564695287, 1.03333333333267, 37.0687812026914, 16.666666667, 222.412069404138, 16.666666667, 222.412069404138}, p1 = {540, 593.975189201181, 0}, p2 = {540, 540.066693291068, 0}}
        }
    },
    ["ADBE Position_0_4"] = {
        d = 1,
        k = {
            {0.5, 540},
            {1.06666666666667, 540}
        },
        s = {
            {c = {{0.688888887, 540, 0.8777777798634, 540}}}
        }
    },
    ["ADBE Position_1_5"] = {
        d = 1,
        k = {
            {0.5, 540},
            {0.66666666666667, 500.090619816204},
            {0.86666666666667, 579.622031204049},
            {1.06666666666667, 540}
        },
        s = {
            {c = {{0.54807841724122, 539.827628917748, 0.56721596886113, 500.029404505975}}},
            {c = {{0.71851266585356, 500.122532804191, 0.78335114888555, 558.761035031367}}},
            {c = {{0.9239909078316, 593.975189023763, 0.99006210836377, 540.066693287979}}}
        }
    },
    ["ADBE Scale_7"] = {
        d = 3,
        k = {
            {0.5, 100, 100, 100},
            {0.73333333333333, 104, 104, 100},
            {1.06666666666667, 100, 100, 100}
        },
        s = {
            {c = {{0.73333333333333, 99.9043997256464, 0.65555555633333, 104}, {0.73333333333333, 99.9043997256464, 0.65555555633333, 104}, {0.577777777, 100, 0.65555555633333, 100}}},
            {c = {{0.77432542001027, 103.988879759111, 0.76169705237132, 100}, {0.77432542001027, 103.988879759111, 0.76169705237132, 100}, {0.84444444333333, 100, 0.95555555666667, 100}}}
        }
    },


    ["ADBE Position_13"] = {
        v = true,
        d = 3,
        k = {
            {0.5, 0, 0, 0},
            {0.83333333333333, 1075, 0, 0}
        },
        s = {
            {c = {0.83333333333333, 0, 0.8333, 1075, 100, 0, 0.01, 0}, p1 = {0, 0, 0}, p2 = {1075, 0, 0}}
        }
    },
    ["ADBE Opacity_22"] = {
        d = 1,
        k = {
            {0.73333333333333, 100},
            {0.83333333333333, 0}
        },
        s = {
            {c = {{0.76666666633333, 100, 0.80000000033333, 0}}}
        }
    },


    ["ADBE Position_14"] = {
        v = true,
        d = 3,
        k = {
            {0.73333333333333, -1082, 0, 0},
            {1.06666666666667, 0, 0, 0}
        },
        s = {
            {c = {0.74095761620204, 0, 0.73333333333333, 1079.74183984654, 2.28728486061096, 0, 100, 6.77448046036636}, p1 = {-1082, 0, 0}, p2 = {0, 0, 0}}
        }
    },


    ["LightOpacity1"] = {
        d = 1,
        k = {
            {0.5, 0},
            {1, 100}
        },
        s = {
            {c = {{0.583333333335, 16.666666667, 0.916666666665, 83.333333333}}}
        }
    },

    ["LightOpacity2"] = {
        d = 1,
        k = {
            {0.86666666666667, 100},
            {1.06666666666667, 0}
        },
        s = {
            {c = {{0.90000000000067, 83.333333333, 1.03333333333267, 16.666666667}}}
        }
    },

    ["FOV"] = {
        d = 1,
        k = {
            {0.5, 0},
            {0.73333333333333, 27},
            {1.06666666666667, 0}
        },
        s = {
            {c = {{0.66279615503767, -0.03250468185323, 0.65555555633333, 27}}},
            {c = {{0.82420201058009, 26.9818567125025, 0.81385842805288, 0.06099103633816}}}
        }
    },

    ["ADBE IE-54ebc873811258829eb04f0-0003_4"] = {
        d = 1,
        k = {
            {0.5, 0},
            {0.73333333333333, -16},
            {1.06666666666667, 0}
        },
        s = {
            {c = {{0.577777777, 0, 0.65555555633333, -16}}},
            {c = {{0.84444444333333, -16, 0.95555555666667, 0}}}
        }
    }









}







---------- common/Mat3.lua ----------

---@class Mat3
local Mat3 = {}
Mat3.__index = Mat3
Mat3.__call = function (m)
    return Amaz.Matrix3x3f(m[1], m[2], m[3], m[4], m[5], m[6], m[7], m[8], m[9])
end
Mat3.__mul = function (a, b)
    if type(b) == "table" then
        return a:mulMatrix(b)
    elseif b.z == 0 then
        return a:mulVector(b)
    else
        return a:mulPoint(b)
    end
end
function Mat3.identity ()
    return setmetatable({1, 0, 0, 0, 1, 0, 0, 0, 1}, Mat3)
end
function Mat3.rotate (angle)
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
function Mat3.skewX (r)
    local t = math.tan(r)
    return setmetatable({1, t, 0, 0, 1, 0, 0, 0, 1}, Mat3)
end
function Mat3.skewY (r)
    local t = math.tan(r)
    return setmetatable({1, 0, 0, t, 1, 0, 0, 0, 1}, Mat3)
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
function Mat3:mulMatrix (b)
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
function Mat3:mulVector (v)
    local x = self[1]*v.x + self[4]*v.y
    local y = self[2]*v.x + self[5]*v.y
    return Amaz.Vector2f(x, y)
end
function Mat3:mulPoint (p)
    local x = self[1]*p.x + self[4]*p.y + self[7]
    local y = self[2]*p.x + self[5]*p.y + self[8]
    return Amaz.Vector2f(x, y)
end
function Mat3:mulScalar (s)
    return setmetatable({self[1]*s, self[2]*s, self[3]*s, self[4]*s, self[5]*s, self[6]*s, self[7]*s, self[8]*s, self[9]*s}, Mat3)
end
function Mat3:toMaterial (material, varName)
    local arr = Amaz.Vec3Vector()
    arr:pushBack(Amaz.Vector3f(self[1], self[2], self[3]))
    arr:pushBack(Amaz.Vector3f(self[4], self[5], self[6]))
    arr:pushBack(Amaz.Vector3f(self[7], self[8], self[9]))
    material:setVec3Vector(varName, arr)
    return self
end
function Mat3.toMaterialVector (material, varName, matrices)
    local arr = Amaz.Vec3Vector()
    for _, mat in ipairs(matrices) do
        arr:pushBack(Amaz.Vector3f(mat[1], mat[2], mat[3]))
        arr:pushBack(Amaz.Vector3f(mat[4], mat[5], mat[6]))
        arr:pushBack(Amaz.Vector3f(mat[7], mat[8], mat[9]))
    end
    material:setVec3Vector(varName, arr)
end


---@param screenSize Vector2f|nil
---@param layers table[]
---@return Mat3
function Mat3.makeTransform (screenSize, layers)
    local matrix
    if screenSize then
        local last = layers[#layers]
        matrix = Mat3.scale(1/last.w, 1/last.h)
    else
        matrix = Mat3.identity()
    end
    for i = #layers, 1, -1 do
        local layer = layers[i]
        if layer.ax or layer.ay then
            matrix:mulMatrix(Mat3.translate(layer.ax and layer.ax * layer.w or 0, layer.ay and layer.ay * layer.h or 0))
        end
        if layer.ky then
            matrix:mulMatrix(Mat3.skewY(math.rad(-layer.ky)))
        end
        if layer.kx then
            matrix:mulMatrix(Mat3.skewX(math.rad(-layer.kx)))
        end
        if layer.r then
            matrix:mulMatrix(Mat3.rotate(math.rad(-layer.r)))
        end
        if layer.s then
            matrix:mulMatrix(Mat3.scale(1/layer.s, 1/layer.s))
        elseif layer.sx or layer.sy then
            matrix:mulMatrix(Mat3.scale(layer.sx and 1/layer.sx or 1, layer.sy and 1/layer.sy or 1))
        end
        if layer.x or layer.y then
            matrix:mulMatrix(Mat3.translate(layer.x and -layer.x or 0, layer.y and -layer.y or 0))
        end
    end
    if screenSize then
        matrix:mulMatrix(Mat3.scale(screenSize.x, screenSize.y))
    end
    return matrix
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
        if trackData.v then
            AEAdapter._solveBezierLength(trackData)
        end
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
        if k0.z then
            local z = k0.z + (k1.z - k0.z) * t
            return {x, y, z}
        else
            return {x, y}
        end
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

    local interpolator = track.v and self._interpolateVector or self._interpolateScalar
    for i = 2, N do
        if time < K[i][1] then
            return interpolator(K[i - 1], K[i], track.s[i - 1], time)
        end
    end
    return Utils.table_slice(K[N], 2)
end
function AEAdapter._interpolateScalar (K0, K1, S, T)
    if S.h then
        return Utils.table_slice(K0, 2)
    end
    local C = S.c
    local y = {}
    for i = 1, #K0 - 1 do
        local x1 = K0[1]
        local x2 = C[i][1]
        local x3 = C[i][3]
        local x4 = K1[1]
        local y1 = K0[i + 1]
        local y2 = C[i][2]
        local y3 = C[i][4]
        local y4 = K1[i + 1]
        y[i] = Utils.bezier4x2y(x1, x2, x3, x4, y1, y2, y3, y4, T)
    end
    return y
end
function AEAdapter._interpolateVector (K0, K1, S, T)
    if S.h then
        return Utils.table_slice(K0, 2)
    end

    local C = S.c
    local P1 = S.p1
    local P2 = S.p2
    local L = S.l

    local t1 = K0[1]
    local t2 = C[1]
    local t3 = C[3]
    local t4 = K1[1]
    local l1 = 0
    local l2 = C[2]
    local l3 = C[4]
    local l4 = L[#L]
    local l = Utils.bezier4x2y(t1, t2, t3, t4, l1, l2, l3, l4, T)
    l = math.min(l, L[#L])

    local si = 1
    local ei = #L
    while si < ei - 1 do
        local i = math.floor((si + ei) * 0.5)
        if l < L[i] then
            ei = i
        else
            si = i
        end
    end

    local t = Utils.step(L[si], L[ei], l)
    t = ((si-1) + t) / (#L-1)

    local x1 = K0[2]
    local x2 = P1[1]
    local x3 = P2[1]
    local x4 = K1[2]
    local y1 = K0[3]
    local y2 = P1[2]
    local y3 = P2[2]
    local y4 = K1[3]
    local z1, z2, z3, z4
    if K0[4] then
        z1 = K0[4]
        z2 = P1[3]
        z3 = P2[3]
        z4 = K1[4]
    end
    local x, y, z = Utils.bezier4(t, x1, x2, x3, x4, y1, y2, y3, y4, z1, z2, z3, z4)
    return {x, y, z}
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

function AEAdapter._splitBezierCurve (segments, K0, P1, P2, K3)
    local L = {0}
    local x0, y0, z0 = K0[2], K0[3], K0[4]
    for i = 1, segments do
        local t = i / segments
        local x1, y1, z1 = Utils.bezier4(t, K0[2], P1[1], P2[1], K3[2], K0[3], P1[2], P2[2], K3[3], K0[4], P1[3], P2[3], K3[4])
        local dx = x1 - x0
        local dy = y1 - y0
        local dz = z0 and z1 - z0 or 0
        local dL = math.sqrt(dx*dx + dy*dy + dz*dz)
        table.insert(L, L[#L] + dL)
        x0, y0, z0 = x1, y1, z1
    end
    return L
end
function AEAdapter._solveBezierLength (track)
    for i, s in ipairs(track.s) do
        if not s.h then
            local k0 = track.k[i]
            local k3 = track.k[i+1]
            s.l = AEAdapter._splitBezierCurve(128, k0, s.p1, s.p2, k3)
        end
    end
end







---------- TRMain.lua ----------

local MAX_RADIUS = 20
local FADE_HALF_RANGE = 0.25

local TRMain = {}
TRMain.__index = TRMain
function TRMain.new (env)
    local self = setmetatable({}, TRMain)
    self.KEY_FRAMES = 80
    self.AE = AE
    return self
end


function TRMain:create (env, scene)
    Helper.initPipeline(scene, "TransitionScript")
    self.ae = AEAdapter:new()
    self.ae:addKeyframes("", self.AE)
    self.DURATION = 17 / 30
    self.scene = scene
    --Helper.initPipeline(scene, "@Pipeline")

    --self.shape0 = scene:findEntityBy("shape0"):getComponent("MeshRenderer").material
    --self.shape1 = scene:findEntityBy("shape1"):getComponent("MeshRenderer").material
    --self.blend = scene:findEntityBy("blend"):getComponent("MeshRenderer").material
    --self.bx = scene:findEntityBy("bx"):getComponent("MeshRenderer").material
    --self.by = scene:findEntityBy("by"):getComponent("MeshRenderer").material
    --self.camera0 = scene:findEntityBy("camera_shape0")
    --self.camera1 = scene:findEntityBy("camera_shape1")
    --self.rt0 = self.camera0:getComponent("Camera").renderTexture
    --self.rt1 = self.camera1:getComponent("Camera").renderTexture

    self.blend0 = scene:findEntityBy("Blend0"):getComponent("MeshRenderer").material
    self.blend1 = scene:findEntityBy("Blend1"):getComponent("MeshRenderer").material

    self.motion = scene:findEntityBy("Motion"):getComponent("MeshRenderer").material
    self.LumiOpticsCompensation = scene:findEntityBy("LumiOpticsCompensation"):getComponent("ScriptComponent")
    self.LumiWarp = scene:findEntityBy("LumiWarp"):getComponent("ScriptComponent")
    self.rt1 = scene.assetMgr:SyncLoad("rt/rt1.rt")
    self.rt2 = scene.assetMgr:SyncLoad("rt/rt2.rt")
end

function TRMain:layout (env, w, h)

    local s = math.min(w, h) / 1080
    w = w / s
    h = h / s
    self.screenSize = Amaz.Vector2f(w, h);
    self.w = w
    self.h = h

    self.motion:setVec2("u_screen_size", self.screenSize)
    self.motion:setVec2("u_sprite_size", self.screenSize)
end

function TRMain:update (env, tex0, tex1, t, duration)
    local elapsed = Utils.mix(15 / 30, 32 / 30, t);

    local pecent = Utils.mix(1.0, 0.75, Utils.step(0.05, 0.15, t) * Utils.step(0.95, 0.85, t) )
    self.rt1.pecentX = pecent
    self.rt1.pecentY = pecent
    self.rt2.pecentX = pecent
    self.rt2.pecentY = pecent

    if not self.LumiOpticsCompensationTool then
        self.LumiOpticsCompensationTool = Helper.getLuaObject(self.LumiOpticsCompensation)
    end

    if not self.LumiWarpTool then
        self.LumiWarpTool = Helper.getLuaObject(self.LumiWarp)
    end

    if self.LumiWarpTool then
        self.LumiWarpTool.bend = self.ae:get("/ADBE IE-54ebc873811258829eb04f0-0003_4", elapsed)[1]
    end

    if self.LumiOpticsCompensationTool then
        self.LumiOpticsCompensationTool.fov = self.ae:get("/FOV", elapsed)[1]
    end


    self.blend0:setTex("u_base", tex0)
    self.blend1:setTex("u_base", tex1)

    local texIndex = math.ceil(Utils.mix(0, 78.00001, t))
    local lightTex = self.scene.assetMgr:SyncLoad("image/xy/xy_00" .. texIndex .. ".png")
    self.blend0:setTex("u_src0", lightTex)
    self.blend1:setTex("u_src0", lightTex)

    local lightOpacity0 = self.ae:get("/LightOpacity1", elapsed)[1] / 100
    local lightOpacity1 = self.ae:get("/LightOpacity2", elapsed)[1] / 100
    self.blend0:setFloat("u_opacity0", lightOpacity0)
    self.blend1:setFloat("u_opacity0", lightOpacity1)


    local time = Utils.mix(0.5, 3, Utils.step(0.05,0.15, t))

    local progress0 = elapsed -- (0.75 / 30)
    local progress1 = progress0 + (time / 30)
    local matrices0 = {}
    local matrices1 = {}
    local opacity1 = Amaz.FloatVector()
    for i = 0, self.KEY_FRAMES do
        elapsed = Utils.mix(progress0, progress1, i/self.KEY_FRAMES)
        --local r0 = -self.ae:GetVal("rotate0", elapsed)[1]
        --local x0 = self.w * 0.5
        --local y0 = self.h * 0.5
        --local p, x1, y1
        local xx = (self.ae:get("/ADBE Position_3", elapsed)[1] / 1080) * self.w
        local yy = (1 - (self.ae:get("/ADBE Position_1_5", elapsed)[1] / 1080)) * self.h
        local ss = self.ae:get("/ADBE Scale_7", elapsed)[1] / 100

        local tex1Move = self.ae:get("/ADBE Position_13", elapsed)
        local xx1 = (tex1Move[1] / 1080) * self.w
        local yy1 = (1 - (tex1Move[2] / 1080)) * self.h

        local tex2Move = self.ae:get("/ADBE Position_14", elapsed)
        local xx2 = (tex2Move[1] / 1080) * self.w
        local yy2 = (1 - (tex2Move[2] / 1080)) * self.h

        table.insert(matrices0, Mat3.makeTransform(nil, {
            {x = 0, y = self.h},
            {x = xx, y = yy, s = ss},
            {x = xx1, y = yy1},
            {w = self.w, h = self.h, ax = 0.5, ay = 0.5},
        }))

        table.insert(matrices1, Mat3.makeTransform(nil, {
            {x = 0, y = self.h},
            {x = xx, y = yy},
            {x = xx2, y = yy2},
            {w = self.w, h = self.h, ax = 0.5, ay = 0.5},
        }))

        local o1 = self.ae:get("/ADBE Opacity_22", elapsed)[1] / 100
        opacity1:pushBack(o1)
    end
    Mat3.toMaterialVector(self.motion, "u_matrices0", matrices0)
    Mat3.toMaterialVector(self.motion, "u_matrices1", matrices1)

    self.motion:setFloatVector("u_opacity1", opacity1)


end







---------- TREntry.lua ----------

local TransitionScript = TransitionScript or {}
TransitionScript.__index = TransitionScript

function TransitionScript.new ()
    local self = setmetatable({}, TransitionScript)
    self.w = 0
    self.h = 0
    self.t = 0
    self.duration = 1
    self.main = TRMain.new(self)
    return self
end

function TransitionScript:onStart (comp)
    self.scene = comp.entity.scene
    self.w, self.h = self:_solveTex()

    self.main:create(self, self.scene)
    self.main:layout(self, self.w, self.h)
    --self.main:update(self, self.tex0, self.tex1, 0, self.duration)
end

function TransitionScript:onUpdate (comp, dt)
    local w, h = self:_solveTex()
    if w ~= self.w or h ~= self.h then
        self.w = w
        self.h = h
        self.main:layout(self, w, h)
    end
    ---#ifdef DEV
--//    self.main:update(self, self.tex0, self.tex1, self.t, self.duration)

    ---#else
    local duration = Amaz.BuiltinObject.getUserStringValue("transition_duration")
    if duration and duration ~= "" then
        duration = tonumber(duration)
    else
        duration = self.duration
    end
    self.main:update(self, self.tex0, self.tex1, Amaz.Input.frameTimestamp, duration)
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
--//            self.tex0 = asset:SyncLoad("dev/720x1280_000.png")
--//            self.tex1 = asset:SyncLoad("dev/720x1280_001.png")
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
exports.TransitionScript = TransitionScript
return exports
