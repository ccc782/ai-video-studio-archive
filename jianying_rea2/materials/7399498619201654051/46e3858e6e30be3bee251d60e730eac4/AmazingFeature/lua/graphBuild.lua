local exports = exports or {}
local graphBuild = graphBuild or {}

---@class graphBuild : ScriptComponent
----@field inputTexture Texture  [UI(Type="Texture")]
graphBuild.__index = graphBuild

function graphBuild.new(construct, ...)
    local o = setmetatable({}, graphBuild)
    o.renderChain = includeRelativePath("renderChain.lua")
    o.Utils = includeRelativePath("Utils.lua")
    o.RTCounter = {}
    return o
end

function graphBuild:init(comp)
    local entities = comp.entity.scene.entities
    local link = self.renderChain.link
    for i = 1, #link do
        local entity = comp.entity.scene:findEntityBy(link[i].entityName)
        if entity then
            entity.visible = link[i].visible
        else
            Amaz.LOGE("link","can't find entity:" .. link[i].entityName)
        end
        local renderer = entity:getComponent("MeshRenderer") 
        and entity:getComponent("MeshRenderer") or entity:getComponent("Sprite2DRenderer")
        if renderer then
            link[i].material = renderer.material
        else
            Amaz.LOGE("link","can't find render:" .. link[i].entityName)
        end
    end
    self.Utils.buildRenderChain(self, comp)
end

function graphBuild:onStart(comp, sys)
    self:init(comp)
end

function graphBuild:onUpdate(comp)
    -- self.Utils.setMaterialProp(self, comp)
end

-- function graphBuild:onEvent(comp, event)
--     if event.type == Amaz.EventType.TOUCH then
--         local pointer = event.args:get(0)
--         local type = pointer.type
--         if type == Amaz.TouchType.TOUCH_ENDED then
--             -- self:init(comp)
--             if Amaz.Platform.name() ~= "Android" and Amaz.Platform.name() ~= "iOS" then
--                 local path = comp.entity.scene.assetMgr.rootDir
--                 local link = self.renderChain.link
--                 for i = 1, #link do
--                     local RTIndex = link[i].renderTextureIndex
--                     if RTIndex ~= 1 then
--                         if link[i].visible then
--                             Amaz.LOGE("RenderTex", "saveToFile:" .. path .. "rt/__tmp_rt_" .. RTIndex - 1 .. ".png")
--                             local rt = self.RTCounter[RTIndex].rt
--                             rt:saveToFile(path .. "rt/__tmp_rt_" .. RTIndex - 1 .. ".png")
--                         end
--                     end
--                 end
--             end
--         end
--     end
-- end

exports.graphBuild = graphBuild
return exports
