local LumiParamsSetter = {}
LumiParamsSetter.__index = LumiParamsSetter

function LumiParamsSetter.new(ae_tools)
    local self = setmetatable({}, LumiParamsSetter)
    self.ae_tools = ae_tools
    return self
end

local function clamp(val, min, max)
    return math.max(math.min(val, max), min)
end

function LumiParamsSetter:onEvent(lumi_obj, event)

end

function LumiParamsSetter:updateKeyFrameData(lumi_obj, startTime, endTime, curTime)
    if lumi_obj == nil then return end
    if self.ae_tools == nil then return end

    -- TODO update keyframe data
end

return LumiParamsSetter
