local exports = exports or {}
local slimbody = slimbody or {}
slimbody.__index = slimbody

-- input
local BODY_ID = "id"
local BODY_ADJUST_INTENSITY = "slim_intensity"
local RESET_PARAMS = "reset_params"

-- runtime
local ABS = math.abs
local EPSC_MIN = 0.01
local EPSC_MAX = 0.1
local CURRENT_TIME = "curTime"
local VIDEO_FLIP_X = "video_flip_x"
local VIDEO_FLIP_Y = "video_flip_y"
local SEGMENT_ID = "segmentId"
local LOG_TAG = "AE_EFFECT_TAG slimbody.lua"

local SlimBodyMap = {
    SwanNeck = {
        -- 天鹅颈
        type = Amaz.NsItemType.SWAN_NECK,
        min_ratio = 0.0,
        --- ori 0.55, swan neck 0.55 * 0.7 （12.12）
        max_ratio = 0.385
    },
    SlimArm = {
        -- 瘦手臂
        type = Amaz.NsItemType.SLIM_ARM,
        min_ratio = 0.0,
        --- ori 1.0, slim arm 1.0 * 1.0 (11.13)
        max_ratio = 0.6
    },
    
    SlimBody = {
        -- 瘦身
        type = Amaz.NsItemType.SLIM_BODY,
        min_ratio = 0.0,
        --- ori 0.6, slim body 0.6 * 0.35 (11.13)
        max_ratio = 0.21
    },
    SlimWaist = {
        -- 瘦腰
        type = Amaz.NsItemType.SLIM_WAIST,
        min_ratio = 0.0,
        --- ori 0.5, slim waist 0.5 * 0.7 (11.13)
        max_ratio = 0.25
    },
    LongLeg = {
        -- 长腿
        type = Amaz.NsItemType.STRETCH_LEG,
        min_ratio = 0.0,
        --- ori 0.35, slim leg 0.35 * 0.25 (11.13)
        max_ratio = 0.0875
    },
    SmallHead = {
        -- 小头
        type = Amaz.NsItemType.SMALL_HEAD,
        min_ratio = 0.0,
        --- ori 0.2, slim head 0.2 * 0.75 (11.13)
        max_ratio = 0.1
    },
    SlimLeg = {
        -- 瘦腿
        type = Amaz.NsItemType.SLIM_LEG,
        min_ratio = 0.0,
        --- ori 1.0, slim leg 1.0 * 1.2 (11.13)
        max_ratio = 0.5
    },
    WidenShoulder = {
        -- 宽肩
        type = Amaz.NsItemType.WIDEN_SHOULDER,
        min_ratio = 0.0,
        --- ori 2.0, widen shoulder 2.0 * 0.15 (12.10)
        max_ratio = -0.4
    },
    SlimBreast = {
        -- 丰胸
        type = Amaz.NsItemType.SLIM_BREAST,
        min_ratio = 0.0,
        --- ori 1.1, beauty breast 1.1 * 0.7 (11.22)
        max_ratio = -0.165
    },
}

function slimbody.new(construct, ...)
    local self = setmetatable({}, slimbody)
    self.currTime = -1
    self.inputWidth = -1
    self.inputHeight = -1
    self.intensityDirty = true
    self.intensityMap = {}
    for key, _ in pairs(SlimBodyMap) do
        self.intensityMap[key] = 0
    end

    return self
end

function slimbody:onStart(comp, script)

    local scene = comp.entity.scene
    local curScriptSystem = scene:getSystem("ScriptSystem")
    curScriptSystem:clearAllEventType()
    curScriptSystem:addEventType(Amaz.AppEventType.SetEffectIntensity)
    curScriptSystem:addEventType(Amaz.AppEventType.COMPAT_BEF)
    

    self.scriptProps = comp.properties
    local segmentId = self.scriptProps:get(SEGMENT_ID)
    if segmentId ~= nil then
        self.logTag = string.format('%s %s', LOG_TAG, segmentId)
    else
        self.logTag = LOG_TAG
    end

    self.slimbodyEntity = comp.entity
    self.slimbodyComp = self.slimbodyEntity:getComponent("NsComponent")

    self.slimbodyComp.xtStrategy = Amaz.NsAutoBodyStrategy.ONE_CLICK_BODY_JY
    self.slimbodyComp.inputType = Amaz.NsInputType.VEDIO
    -- 设置平滑开关
    local items = self.slimbodyComp.items
    local itemsCount = items:size()
    for i = 0, itemsCount - 1 do
        local item = items:get(i)
        item.needSmooth = true
        items:set(i, item)
    end
    self.slimbodyComp.items = items
end

function slimbody:onUpdate(comp, deltaTime)
    -- Amaz.LOGE(self.logTag, "[zhw debug][dsFaceu] slimbody:onUpdate " )
    -- 视频模式通过deltaTime判断模式，对齐之前逻辑
    local currTime = self.scriptProps:get(CURRENT_TIME)
    local deltaTime = ABS(currTime - self.currTime)
    self.currTime = currTime

    local currWidth = Amaz.BuiltinObject:getInputTextureWidth()
    local currHeight = Amaz.BuiltinObject:getInputTextureHeight()
    local deltaWidth = ABS(currWidth - self.inputWidth)
    local deltaHeight = ABS(currHeight - self.inputHeight)
    self.inputWidth = currWidth
    self.inputHeight = currHeight
    if deltaTime > EPSC_MAX or deltaWidth > 0 or deltaHeight > 0 then
        self.slimbodyComp.inputType = Amaz.NsInputType.IMAGE
    elseif deltaTime > EPSC_MIN then
        self.slimbodyComp.inputType = Amaz.NsInputType.VIDEO
    else
        self.slimbodyComp.inputType = Amaz.NsInputType.NOCHANGE
    end

    if self.intensityDirty then
        self:updateItems(comp, deltaTime)
        self.intensityDirty = false
    end
end

function slimbody:onEvent(comp, event)
    if event.type == Amaz.AppEventType.SetEffectIntensity or event.type == Amaz.AppEventType.COMPAT_BEF  then
        self:handleIntensityEvent(comp, event.args)
    end
end

function slimbody:updateItems(comp, deltaTime)

    -- Amaz.LOGE(self.logTag, "[zhw debug][dsFaceu] updateItems enter")
    local items = self.slimbodyComp.items
    local itemsCount = items:size()
    for key, info in pairs(SlimBodyMap) do
        local itemType = info.type
        local itemIntensity = self.intensityMap[key]

        for i = 0, itemsCount - 1 do
            local item = items:get(i)
            if item.type == itemType then
                if itemIntensity > 0 then
                    item.intensity = info.max_ratio * itemIntensity
                else
                    item.intensity = info.min_ratio * itemIntensity
                end

                -- Amaz.LOGE(self.logTag, "[ant-check][dsFaceu] updateItem: key " .. key .. " itemType:".. itemType .. " intensity:" .. itemIntensity .. " item.intensity:" .. item.intensity)
                items:set(i, item)
            end
        end
    end
    self.slimbodyComp.items = items
end

function slimbody:handleIntensityEvent(comp, args)
    local inputKey = args:get(0)
    local inputValue = args:get(1)

    if inputKey == RESET_PARAMS then
        self.currTime = -1
        self.intensityDirty = true
        for key, _ in pairs(self.intensityMap) do
            self.intensityMap[key] = 0
        end
    elseif inputKey == VIDEO_FLIP_X or inputKey == VIDEO_FLIP_Y then
        self.inputWidth = -1
        self.inputHeight = -1
    elseif inputKey == BODY_ADJUST_INTENSITY then
        local inputIntensity = 0
        local inputMap = inputValue:get(0)
        if inputMap then
                inputIntensity = inputMap:get("intensity")
        end
        for key, _ in pairs(self.intensityMap) do
            self.intensityMap[key] = inputIntensity
            self.intensityDirty = true
            -- Amaz.LOGE(self.logTag, "[ant-check] value:"..tostring(inputIntensity))
        end
    end
end

exports.slimbody = slimbody
return exports