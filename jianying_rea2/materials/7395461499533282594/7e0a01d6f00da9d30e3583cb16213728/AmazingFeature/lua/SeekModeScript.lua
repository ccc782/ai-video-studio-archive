--@input float curTime = 0.0{"widget":"slider","min":0,"max":10}
--@input float faceLength = 3.0{"widget":"slider","min":0,"max":10}
--@input float mspeed = 0.054{"widget":"slider","min":0,"max":1.5}
--@input float edgeR = 1.26{"widget":"slider","min":1,"max":2}
local exports = exports or {}
local SeekModeScript = SeekModeScript or {}
SeekModeScript.__index = SeekModeScript
local effects_adjust_speed =1.0


local faceLength = 3.0
local mspeed = 0.6
local edgeR =1.26
local controls = {0.04,0.83,0.0,0.91}

local function getBezierXYfromT(controls, t)
    local p1x = controls[1]
    local p1y = controls[2]
    local p2x = controls[3]
    local p2y = controls[4]
    local res = {}
    res[1] = 0 + 3*p1x*t*(1-t)*(1-t) + 3*p2x*t*t*(1-t) + t*t*t
    res[2] = 0 + 3*p1y*t*(1-t)*(1-t) + 3*p2y*t*t*(1-t) + t*t*t
    return res
end

local function getBezierYfromX(controls, x)
    --get t from x 
    local left = 0
    local right = 1
    local mid = (left+right)/2
    repeat
        mid = (left+right)/2
        local value = getBezierXYfromT(controls, mid)[1]
        if(value < x) then
            left = mid
        else
            right = mid
        end
    until(right-left < 0.0001)
    --get y from t, now mid is the t that i need
    return getBezierXYfromT(controls, mid)[2]
end

local function lerp(a, b, k)
    return a + k*(b-a)
end


function SeekModeScript.new(construct, ...)
    local self = setmetatable({}, SeekModeScript)
    if construct and SeekModeScript.constructor then SeekModeScript.constructor(self, ...) end
    self.startTime = 0.0
    self.endTime = 10.0  
    self.curTime = 0.0
    self.width = 0
    self.height = 0
    return self
end

function SeekModeScript:onStart(comp)

    self.tableCom = comp.entity.scene:findEntityBy("Table"):getComponent("TableComponent").table

    self.props    = comp.entity:getComponent("ScriptComponent").properties
    
    self.pass0mat = comp.entity.scene:findEntityBy("Pass0"):getComponent("MeshRenderer").material
    
    self.pass1mat = comp.entity.scene:findEntityBy("Pass1"):getComponent("MeshRenderer").material
    
    --"Transform"、"AnimSeqComponent"

    self.pass1mat:setFloat("intensity", 0.5)
end

function SeekModeScript:onUpdate(comp, detalTime)

    self.curTime =self.curTime + detalTime
    self:seekToTime(comp, self.curTime - self.startTime)
end

function SeekModeScript:seekToTime(comp, time)
    -- faceLength = self.props:get("faceLength")
    -- mspeed = self.props:get("mspeed")
    -- edgeR = self.props:get("edgeR")
     
    local bezierY = getBezierYfromX(controls, mspeed*time)
    self.pass0mat:setFloat("timek", bezierY        *effects_adjust_speed)

    self.pass1mat:setFloat("timek", bezierY        *effects_adjust_speed)

    self.pass0mat:setFloat("edgeR", edgeR)


    local h = Amaz.BuiltinObject:getInputTextureHeight()
    local w = Amaz.BuiltinObject:getInputTextureWidth()
    self.pass0mat:setFloat("ratio", w/h)


	local result =  Amaz.Algorithm.getAEAlgorithmResult()
	if result ~= nil then
   		local faceinfo = result:getFaceBaseInfo(0)
		if faceinfo ~= nil then
            
            self.pass0mat:setInt("flag", 1)

            local points_array = faceinfo.points_array

            --set center
            local centerpt = nil
            local centerx = nil
            local centery = nil

            -- if faceinfo.yaw > 0.3 then --right
            --     centerpt = points_array:get(61)  
            -- else 
            --     if faceinfo.yaw < -0.3 then --left
            --         centerpt = points_array:get(52)  
            --     else --mid
            --     centerpt = points_array:get(44)  
            --     end
            -- end
            local lpt = points_array:get(52) 
            local mpt = points_array:get(44) 
            local rpt = points_array:get(61) 

            if faceinfo.yaw < 0.0 then --left
                centerx = lerp(mpt.x,lpt.x, math.abs(faceinfo.yaw)/0.5) 
                centery = lerp(mpt.y,lpt.y, math.abs(faceinfo.yaw)/0.5) 
            else --right
                centerx = lerp(mpt.x,rpt.x, math.abs(faceinfo.yaw)/0.5) 
                centery = lerp(mpt.y,rpt.y, math.abs(faceinfo.yaw)/0.5) 
            end

        
            self.pass0mat:setVec2("pos", Amaz.Vector2f(centerx, centery))
            self.pass1mat:setVec2("pos", Amaz.Vector2f(centerx, centery))

            --face length
            local pt16 = points_array:get(16)  
            local pt43 = points_array:get(43)  
            self.pass0mat:setFloat("diameter", faceLength*(pt43.y-pt16.y))

        else
            self.pass0mat:setInt("flag", 0)
        end
	end
end


function SeekModeScript:onEvent(sys, event)
    if "effects_adjust_speed" == event.args:get(0) then
        local intensity = event.args:get(1)
        effects_adjust_speed = 1.55*intensity+0.45
    end
    if "effects_adjust_range" == event.args:get(0) then
        local intensity = event.args:get(1)
        faceLength = 2.0*intensity+2.0
    end
    if "effects_adjust_intensity" == event.args:get(0) then
        local intensity = event.args:get(1)
        self.pass1mat:setFloat("intensity", intensity)
    end
end




exports.SeekModeScript = SeekModeScript
return exports






