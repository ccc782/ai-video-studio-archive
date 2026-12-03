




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






---------- common/AETools.lua ----------
local AETools = AETools or {}
AETools.__index = AETools

local function deepcopy(orig)
    local copy
    if type(orig) == "table" then
        copy = {}
        for orig_key, orig_value in next, orig, nil do
            copy[deepcopy(orig_key)] = deepcopy(orig_value)
        end
        -- setmetatable(copy, deepcopy(getmetatable(orig)))
    else
        copy = orig
    end
    return copy
end

function AETools.new(attrs)
    local self = setmetatable({}, AETools)
    self.attrs = attrs

    self:_init(100000, 0, true)

    return self
end

function AETools:_init(_min_frame, _max_frame, _auto_flag)
    local max_frame = _max_frame
    local min_frame = _min_frame
    for _,v in pairs(self.attrs) do
        for i = 1, #v do
            local content = v[i]
            if _auto_flag then
                local cur_frame_min = content[2][1]
                local cur_frame_max = content[2][2]
                max_frame = math.max(cur_frame_max, max_frame)
                min_frame = math.min(cur_frame_min, min_frame)
            end

            if content[4] ~= nil and content[5] ~= nil and (content[4][1] == 6413 or content[4][1] == 6415) and content[5][1] == 0 then
                local p0 = content[3][1]
                local totalLen = 0
                local lenInfo = {}
                lenInfo[0] = 0
                for test=1,200,1 do
                    local coord = self._cubicBezier3D(content[3][1], content[3][3], content[3][4], content[3][2], test/200)
                    local length = math.sqrt((coord[1]-p0[1])*(coord[1]-p0[1])+(coord[2]-p0[2])*(coord[2]-p0[2]))
                    p0 = coord
                    totalLen = totalLen + length
                    lenInfo[test] = totalLen
                    -- print(test/200 .. " coord: "..coord[1].." - "..coord[2])
                end
                for test=1,200,1 do
                    lenInfo[test] = lenInfo[test]/(lenInfo[200]+0.000001)
                    -- print(test/200 .. "  "..lenInfo[test])
                end
                content['lenInfo'] = lenInfo
            end
        end
    end

    self.all_frame = max_frame - min_frame
    self.min_frame = min_frame
end

function AETools:setAnimFrameRange(_min_frame, _max_frame)
    self:_init(_min_frame, _max_frame)
end

function AETools:getCurrFrameIndex(_p)
    local frame = math.floor(_p*self.all_frame)
    return frame + self.min_frame
end

function AETools:getFrameCount()
    return self.all_frame
end

function AETools._remap01(a,b,x)
    if x < a then return 0 end
    if x > b then return 1 end
    return (x-a)/(b-a)
end

function AETools._cubicBezier(p1, p2, p3, p4, t)
    return {
        p1[1]*(1.-t)*(1.-t)*(1.-t) + 3*p2[1]*(1.-t)*(1.-t)*t + 3*p3[1]*(1.-t)*t*t + p4[1]*t*t*t,
        p1[2]*(1.-t)*(1.-t)*(1.-t) + 3*p2[2]*(1.-t)*(1.-t)*t + 3*p3[2]*(1.-t)*t*t + p4[2]*t*t*t,
    }
end

function AETools._cubicBezier3D(p1, p2, p3, p4, t)
    if #p1 >= 3 then
        return {
            p1[1]*(1.-t)*(1.-t)*(1.-t) + 3*p2[1]*(1.-t)*(1.-t)*t + 3*p3[1]*(1.-t)*t*t + p4[1]*t*t*t,
            p1[2]*(1.-t)*(1.-t)*(1.-t) + 3*p2[2]*(1.-t)*(1.-t)*t + 3*p3[2]*(1.-t)*t*t + p4[2]*t*t*t,
            p1[3]*(1.-t)*(1.-t)*(1.-t) + 3*p2[3]*(1.-t)*(1.-t)*t + 3*p3[3]*(1.-t)*t*t + p4[3]*t*t*t,
        }
    else
        return {
            p1[1]*(1.-t)*(1.-t)*(1.-t) + 3*p2[1]*(1.-t)*(1.-t)*t + 3*p3[1]*(1.-t)*t*t + p4[1]*t*t*t,
            p1[2]*(1.-t)*(1.-t)*(1.-t) + 3*p2[2]*(1.-t)*(1.-t)*t + 3*p3[2]*(1.-t)*t*t + p4[2]*t*t*t,
            0,
        }
    end
end

function AETools:_cubicBezierSpatial(lenInfo, p1, p2, p3, p4, t)
    local p = 0
    if t <= 0 then
        p = 0
    elseif t >= 1 then
        p = 1
    else
        local ts = 0
        local te = 200
        for i=1,200,1 do
            if lenInfo[i] >= t then
                te = i
                ts = i-1
                break
            end
        end
        p = ts/200. + 0.005*(t-lenInfo[ts])/(lenInfo[te]-lenInfo[ts]+0.000001)
    end
    return self._cubicBezier3D(p1, p2, p3, p4, p)
end

function AETools:_cubicBezier01(_bezier_val, p, y_len)
    local x = self:_getBezier01X(_bezier_val, p, y_len)
    return self._cubicBezier(
        {0,0},
        {_bezier_val[1], _bezier_val[2]},
        {_bezier_val[3], _bezier_val[4]},
        {1, y_len},
        x
    )[2]
end

function AETools:_getBezier01X(_bezier_val, x, y_len)
    local ts = 0
    local te = 1
    -- divide and conque
    local times = 1
    repeat
        local tm = (ts+te)*0.5
        local value = self._cubicBezier(
            {0,0},
            {_bezier_val[1], _bezier_val[2]},
            {_bezier_val[3], _bezier_val[4]},
            {1, y_len},
            tm)
        if(value[1]>x) then
            te = tm
        else
            ts = tm
        end
        times = times +1
    until(te-ts < 0.001 and times < 50)

    return (te+ts)*0.5
end

function AETools._mix(a, b, x, type)
    if type == 1 then
        return a * (1-x) + b * x
    else
        return a + x
    end
end

function AETools:GetVal(_name, _progress)
    local content = self.attrs[_name]
    if content == nil then
        return nil
    end

    local cur_frame = _progress * self.all_frame + self.min_frame

    for i = 1, #content do
        local info = content[i]
        local start_frame = info[2][1]
        local end_frame = info[2][2]
        if cur_frame >= start_frame and cur_frame < end_frame then
            local cur_progress = self._remap01(start_frame, end_frame, cur_frame)
            local bezier = info[1]
            local value_range = info[3]
            local y_len = 1
            if (value_range[2][1] == value_range[1][1] and info[5] and info[5][1]==0 and #(value_range[1])==1) then
                y_len = 0
            end

            if #bezier > 4 then
                -- currently scale attrs contains more than 4 bezier values
                local res = {}
                for k = 1, 3 do
                    local cur_bezier = {bezier[k], bezier[k+3], bezier[k+3*2], bezier[k+3*3]}
                    local p = self:_cubicBezier01(cur_bezier, cur_progress, y_len)
                    res[k] = self._mix(value_range[1][k], value_range[2][k], p, y_len)
                end
                return res

            else
                local p = self:_cubicBezier01(bezier, cur_progress, y_len)
                if info[4] ~= nil and info[5] ~= nil and (info[4][1] == 6413 or info[4][1] == 6415) and info[5] and info[5][1] == 0 then
                    local coord = self:_cubicBezierSpatial(info['lenInfo'],
                                                            value_range[1], 
                                                            value_range[3], 
                                                            value_range[4], 
                                                            value_range[2], 
                                                            p)
                    return coord
                end

                if type(value_range[1]) == "table" then
                    local res = {}
                    for j = 1, #value_range[1] do
                        res[j] = self._mix(value_range[1][j], value_range[2][j], p, y_len)
                    end
                    return res
                end
                return self._mix(value_range[1], value_range[2], p, y_len)
            end
        end
    end

    local first_info = content[1]
    local start_frame = first_info[2][1]
    if cur_frame<start_frame then
        return deepcopy(first_info[3][1])
    end

    local last_info = content[#content]
    local end_frame = last_info[2][2]
    if cur_frame>=end_frame then
        return deepcopy(last_info[3][2])
    end

    return nil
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
            camera.layerVisibleMask = Amaz.DynamicBitset.new(64, "0x0"):set(order, true)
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
	["Position_A"]={
		{{0.166667, 0.166667, 0.666667, 1, }, {19, 24, }, {{360, 640, 0, }, {395, 640, 0, }, {360, 640, 0, }, {395, 640, 0, }, }, {6413, }, {0, }, },
		{{0.333333, 0, 0.843157, 1, }, {24, 27, }, {{395, 640, 0, }, {360, 640, 0, }, {395, 640, 0, }, {360, 640, 0, }, }, {6413, }, {0, }, },
		{{1, 0, 0.881052, 1, }, {27, 31, }, {{360, 640, 0, }, {-219.12250325, 640, 0, }, {360, 640, 0, }, {-219.12250325, 640, 0, }, }, {6413, }, {0, }, },
	},
	["Position_B"]={
		{{0.092672, 0, 0, 1, }, {32, 39, }, {{927.87749675, 640, 0, }, {360, 640, 0, }, {927.87749675, 640, 0, }, {360, 640, 0, }, }, {6413, }, {0, }, },
	},

	["Blur1"]={
		{{1, 2.24e-7, 0.925071759, 0.999999992, }, {21, 31, }, {{0, }, {100, }, }, {6417, }, {0, }, },
		{{0.33333333, 0, 0.66666667, 0, }, {31, 35, }, {{100, }, {100, }, }, {6417, }, {0, }, },
		{{0.0001, 0, 0.083612314, 1.000000047, }, {35, 39, }, {{100, }, {0, }, }, {6417, }, {0, }, },
	},
	["Blur2"]={
		{{1, 0.000004472, 0.925071759, 0.999999847, }, {21, 31, }, {{0, }, {5, }, }, {6417, }, {0, }, },
		{{0.333333332, 0, 0.66666667, 0, }, {31, 35, }, {{5, }, {5, }, }, {6417, }, {0, }, },
		{{0.0001, 0, 0.083612314, 1.000000938, }, {35, 39, }, {{5, }, {0, }, }, {6417, }, {0, }, },
	},
	["Exposure"]={
		{{0.166666667, 0.166666667, 0.833333333, 0.833333333, }, {21, 32, }, {{0, }, {0.5, }, }, {6417, }, {1, }, },
		{{0.166666667, 0.166666667, 0.833333333, 0.833333333, }, {32, 43, }, {{0.5, }, {0, }, }, {6417, }, {1, }, },
	},
}







---------- TRMain.lua ----------


local TRMain = {}
TRMain.__index = TRMain
function TRMain.new ()
    local self =  setmetatable({}, TRMain)
    self.AE = AE
    self.EXPAND = Amaz.Vector2f(1.6, 1.1)
    return self
end

function TRMain:create (env, scene)
    local order = 0
    order = Helper.initPipeline(scene, "@Pipeline1", order)
    order = Helper.initPipeline(scene, "Gaussian_Blur_Root1", order)
    order = Helper.initPipeline(scene, "Gaussian_Blur_Root2", order)
    order = Helper.initPipeline(scene, "Exposure_Root", order)
    order = Helper.initPipeline(scene, "@Pipeline2", order)

    self.rt0 = scene.assetMgr:SyncLoad("rt/rt0.rt")
    self.rt1 = scene.assetMgr:SyncLoad("rt/rt1.rt")

    self.scale = scene:findEntityBy("scaleWipe"):getComponent("MeshRenderer").material
    self.motion = scene:findEntityBy("motion"):getComponent("MeshRenderer").material
    self.crop = scene:findEntityBy("crop"):getComponent("MeshRenderer").material

    self.blur1Comp = scene:findEntityBy("Gaussian_Blur_Root1"):getComponent("ScriptComponent")
    self.blur2Comp = scene:findEntityBy("Gaussian_Blur_Root2"):getComponent("ScriptComponent")
    self.exposureComp = scene:findEntityBy("Exposure_Root"):getComponent("ScriptComponent")

    self.ae = AETools.new(self.AE)
    self.ae:setAnimFrameRange(19, 43)
end

function TRMain:layout (env, w, h)
    local ew = w * self.EXPAND.x
    local eh = h * self.EXPAND.y
    self.rt0.width = ew
    self.rt0.height = eh
    self.rt1.width = ew
    self.rt1.height = eh

    local s = w / 2
    local vw = w / s
    local vh = h / s
    self.w1 = vw
    self.h1 = vh
    self.scale:setVec2("u_screenSize", Amaz.Vector2f(vw, vh))

    s = math.min(w, h) / 720
    vw = w / s
    vh = h / s
    ew = ew / s
    eh = eh / s
    self.w = vw
    self.h = vh
    self.ew = ew
    self.eh = eh
    self.motion:setVec2("u_screenSize", Amaz.Vector2f(ew, eh))
    self.motion:setVec2("u_spriteSize", Amaz.Vector2f(vw, vh))
    self.crop:setVec2("u_screenSize", Amaz.Vector2f(vw, vh))
    self.crop:setVec2("u_spriteSize", Amaz.Vector2f(ew, eh))
end

function TRMain:update (env, tex0, tex1, progress)
    local useA = progress < Utils.step(19, 43, 32)
    self.scale:setTex("_MainTex", useA and tex0 or tex1)
    self.motion:setTex("u_tex1", useA and tex0 or tex1)

    if useA then
        self.scale:setVec2("u_center", Amaz.Vector2f(self.w1 * 0, self.h1 * 0.5))
        self.scale:setFloat("u_direction", 0)

        local x1 = self.ae:GetVal("Position_A", progress)[1] / 720
        local x2 = x1 + 1
        self.motion:setVec2("u_position1", self:tr(x1, 0.5))
        self.motion:setVec2("u_position2", self:tr(x2, 0.5))
    else
        self.scale:setVec2("u_center", Amaz.Vector2f(self.w1 * 1, self.h1 * 0.5))
        self.scale:setFloat("u_direction", 180)

        local x1 = self.ae:GetVal("Position_B", progress)[1] / 720
        local x2 = x1 - 1
        self.motion:setVec2("u_position1", self:tr(x1, 0.5))
        self.motion:setVec2("u_position2", self:tr(x2, 0.5))
    end

    if not self.blur1 then
        self.blur1 = Helper.getLuaObject(self.blur1Comp)
    end
    if self.blur1 then
        self.blur1.intensity = self.ae:GetVal("Blur1", progress)[1] * 0.5 * 0.7
    end

    if not self.blur2 then
        self.blur2 = Helper.getLuaObject(self.blur2Comp)
    end
    if self.blur2 then
        self.blur2.intensity = self.ae:GetVal("Blur2", progress)[1] * 0.5 * 0.7
    end

    if not self.exposure then
        self.exposure = Helper.getLuaObject(self.exposureComp)
    end
    if self.exposure then
        self.exposure.exposure = self.ae:GetVal("Exposure", progress)[1]
    end
end

function TRMain:tr (x, y)
    local expand = self.EXPAND
    local L = 0.5 - expand.x * 0.5
    local R = 0.5 + expand.x * 0.5
    local B = 0.5 - expand.y * 0.5
    local T = 0.5 + expand.y * 0.5
    x = (x - L) / (R - L)
    y = (y - B) / (T - B)
    return Amaz.Vector2f(x, y)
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
--//    --if self.__ignore == nil then
--//    --    self.__ignore = 1
--//    --end
--//    --if self.__ignore > 0 then
--//    --    self.__ignore = 0
--//    --    local w = Amaz.BuiltinObject.getInputTextureWidth()
--//    --    local h = Amaz.BuiltinObject.getInputTextureHeight()
--//    --    local asset = self.scene.assetMgr
--//    --    if w/h < (9/16 + 3/4) * 0.5 then
--//    --        self.tex0 = asset:SyncLoad("dev/720x1280_100.png")
--//    --        self.tex1 = asset:SyncLoad("dev/720x1280_101.png")
--//    --    elseif w/h < (3/4 + 1/1) * 0.5 then
--//    --        self.tex0 = asset:SyncLoad("dev/720x960_000.png")
--//    --        self.tex1 = asset:SyncLoad("dev/720x960_001.png")
--//    --    elseif w/h < (1/1 + 4/3) * 0.5 then
--//    --        self.tex0 = asset:SyncLoad("dev/720x720_000.png")
--//    --        self.tex1 = asset:SyncLoad("dev/720x720_001.png")
--//    --    elseif w/h < (4/3 + 16/9) * 0.5 then
--//    --        self.tex0 = asset:SyncLoad("dev/960x720_000.png")
--//    --        self.tex1 = asset:SyncLoad("dev/960x720_001.png")
--//    --    else
--//    --        self.tex0 = asset:SyncLoad("dev/1280x720_000.png")
--//    --        self.tex1 = asset:SyncLoad("dev/1280x720_001.png")
--//    --    end
--//    --    if self.tex0 and self.tex1 and self.tex0.width > 1 and self.tex0.height > 1 and self.tex1.width > 1 and self.tex1.height > 1 then
--//    --        self.__ignore = 1
--//    --    end
--//    --end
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