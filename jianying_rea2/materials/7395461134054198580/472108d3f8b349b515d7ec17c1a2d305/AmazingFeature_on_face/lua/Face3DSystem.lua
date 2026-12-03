local exports = exports or {}
local Face3DSystem = Face3DSystem or {}
Face3DSystem.__index = Face3DSystem
function Face3DSystem.new(construct, ...)
    local self = setmetatable({}, Face3DSystem)
    self.faceEntity = {}
    self.faceComp = {}
    self.faceidComp ={}
    self.facemash ={}
    return self
end

function Face3DSystem:onStart(sys) end

function Face3DSystem:onComponentAdded(sys, comp)
   
    if (comp:isInstanceOf("MeshRenderer")) and string.sub(comp.entity.name, 1, 4) == "face" then
        -- local faceID = comp.table:get("FaceID")
        -- if faceID ~= nil then
            table.insert(self.faceEntity,comp.entity)
            table.insert(self.faceComp, comp)
            -- table.insert(self.faceidComp,faceID)
        -- end
    end
    -- if comp:isInstanceOf("TableComponent")  and string.sub(comp.entity.name, 1, 4) == "face"  then
    --     local meshComp = comp.entity:getComponent("MeshRenderer")
    --         table.insert(self.facemash,meshComp)
        
    -- end

end

function Face3DSystem:onComponentRemoved(sys, comp)
    
    if comp:isInstanceOf("MeshRenderer") and string.sub(comp.entity.name, 1, 4) == "face" then
        table.remove(self.faceEntity)
        table.remove(self.faceComp)
    end

end
local function InitfaceParameter(faceComp)
    for i= 1,#faceComp do
        local face3DMesh = faceComp[i].mesh
        if face3DMesh.clearAfterUpload == true then 
            face3DMesh.clearAfterUpload = false 
        end 
    end 
end
function Face3DSystem:onUpdate(sys, deltaTime)

    -- for i= 1,#self.facemash do
        
    --     self.facemash[i].materials:get(0).properties:setFloat("intensity",i * 1.0)
    -- end
   
    local result = Amaz.Algorithm.getAEAlgorithmResult()
    local faceCount = result:getFaceCount()
    for i = 1, #self.faceEntity do
        self.faceEntity[i].visible = false
    end
    local facemax = math.min(#self.faceEntity,faceCount)
    for i= 1,facemax do
            -- self.facemash[i].materials:get(0).properties:setFloat("intensity",i * 1.0)

            local faceComp = self.faceComp[i]
            local face3DMesh = self.faceComp[i].mesh
            local faceMeshInfo = result:getFaceMeshInfo(i-1)
            --local faceBaseInfo = result:getFaceBaseInfo(i - 1)
            if faceMeshInfo == nil then 
                return 
            end
            local faceMVP = faceMeshInfo.mvp
            local faceModel = faceMeshInfo.modelMatrix
            local facePos = faceMeshInfo.vertexes
            local faceNormals = faceMeshInfo.normals
            self.faceEntity[i].visible = true
            faceComp.props:setMatrix("u_Model", faceModel)
            faceComp.props:setMatrix("u_MVP", faceMVP)
            -- mesh render < material < xshader
            
            face3DMesh:setVertexArray(facePos)
            face3DMesh:setNormalArray(faceNormals)
            
       
    end
end

function Face3DSystem:onEvent(sys, event)
     if ("effects_adjust_texture" == event.args:get(0)) then
         local intensity = event.args:get(1)
         self.faceComp[1].material:setFloat("intensity", intensity)
         self.faceComp[2].material:setFloat("intensity", intensity)
         self.faceComp[3].material:setFloat("intensity", intensity)
     end
end

exports.Face3DSystem = Face3DSystem

return exports

