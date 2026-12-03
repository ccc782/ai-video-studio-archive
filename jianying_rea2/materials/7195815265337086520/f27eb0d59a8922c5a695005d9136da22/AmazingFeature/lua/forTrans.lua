local exports = exports or {}
local forTrans = forTrans or {}
forTrans.__index = forTrans

function forTrans.new(construct, ...)
    local self = setmetatable({}, forTrans)
    self.comps = {}
    self.compsdirty = true
    self.key_frame_info = {}
    self.frameRate = 16
    return self
end

function forTrans:constructor()
    
end

function forTrans:onComponentAdded(sys, comp)
    
end

function forTrans:onComponentRemoved(sys, comp)
    
end

local forTrans = forTrans or {}
forTrans.__index = forTrans

function forTrans:new(frameRate)
    local self = setmetatable({}, forTrans)
    self.key_frame_info = {}
    self.frameRate = frameRate == nil and 16 or frameRate
    return self
end

function forTrans:addKeyFrameInfo(in_val, out_val, frame, val)
    local key_frame_count = #self.key_frame_info
    if key_frame_count == 0 and frame > 0 then
        self.key_frame_info[key_frame_count + 1] = {
            ["v_in"] = in_val,
            ["v_out"] = out_val,
            ["cur_frame"] = 0,
            ["value"] = val
        }
    end

    key_frame_count = #self.key_frame_info
    self.key_frame_info[key_frame_count + 1] = {
        ["v_in"] = in_val,
        ["v_out"] = out_val,
        ["cur_frame"] = frame,
        ["value"] = val
    }
    self:_updateKeyFrameInfo()
end

function forTrans._remap01(a,b,x)
    if x < a then return 0 end
    if x > b then return 1 end
    return (x-a)/(b-a)
end

function forTrans._cubicBezier(p1, p2, p3, p4, t)
    return {
        p1[1]*(1.-t)*(1.-t)*(1.-t) + 3*p2[1]*(1.-t)*(1.-t)*t + 3*p3[1]*(1.-t)*t*t + p4[1]*t*t*t,
        p1[2]*(1.-t)*(1.-t)*(1.-t) + 3*p2[2]*(1.-t)*(1.-t)*t + 3*p3[2]*(1.-t)*t*t + p4[2]*t*t*t,
    }
end

function forTrans:_cubicBezier01(_bezier_val, p)
    local x = self:_getBezier01X(_bezier_val, p)
    return self._cubicBezier(
        {0,0},
        {_bezier_val[1], _bezier_val[2]},
        {_bezier_val[3], _bezier_val[4]},
        {1,1},
        x
    )[2]
end

function forTrans:_getBezier01X(_bezier_val, x)
    local ts = 0
    local te = 1
    -- divide and conque
    repeat
        local tm = (ts+te)*0.5
        local value = self._cubicBezier(
            {0,0},
            {_bezier_val[1], _bezier_val[2]},
            {_bezier_val[3], _bezier_val[4]},
            {1,1},
            tm)
        if(value[1]>x) then
            te = tm
        else
            ts = tm
        end
    until(te-ts < 0.0001)

    return (te+ts)*0.5
end

function forTrans._mix(a, b, x)
    return a * (1-x) + b * x
end

function forTrans:_updateKeyFrameInfo()
    if self.key_frame_info and #self.key_frame_info > 0 then
        self.finish_frame_time = self.key_frame_info[#self.key_frame_info]["cur_frame"]
    end
end

function forTrans._getDiff(val1, val2)
    local res = nil
    if type(val1) == "table" then
        res = {}
        for i = 1, #val1 do
            res[i] = math.abs(val1-val2)
        end
    else
        res = math.abs(val1-val2)
    end
    return res
end

function forTrans:_getSingleCurPartVal(val1, val2, duration, info1, info2, part_progress)
    local diff = val2-val1
    if(math.abs(diff) < 0.001) then return val2 end

    local average = diff/duration + 0.0001

    local x1 = info1[2]/100
    local y1 = x1*info1[1]/average
    local x2 = 1-info2[2]/100
    local y2 = 1-(1-x2)*info2[1]/average

    if val1 > val2 then
        -- Amaz.LOGI("lrc >>>", ">>>>")
        x1 = info1[2]/100
        y1 = -x1*info1[1]/average
        x2 = info2[2]/100
        y2 = 1+x2*info2[1]/average
        x2 = 1-x2
        if(x1 < 0.0002)then y1 = 0 end
        if(y2 < 0.0002)then y2 = 0 end
    end
    local bezier_val = {x1, y1, x2, y2}
    -- Amaz.LOGI("lrc x1", x1)
    -- Amaz.LOGI("lrc y1", y1)
    -- Amaz.LOGI("lrc x2", x2)
    -- Amaz.LOGI("lrc y2", y2)
    local progress = self:_cubicBezier01(bezier_val, part_progress)

    local res = self._mix(val1, val2, progress)
    return res
end


function forTrans:getCurPartVal(_progress, hard_cut)
    
    local part_id, part_progress = self:_getCurPart(_progress)

    local frame1 = self.key_frame_info[part_id-1]
    local frame2 = self.key_frame_info[part_id]

    if hard_cut == true then
        return frame1["value"]
    end

    local info1 = frame1["v_out"]
    local info2 = frame2["v_in"]

    info1[2] = info1[2] < 0.011 and 0 or info1[2]
    info2[2] = info2[2] < 0.011 and 0 or info2[2]

    local duration = (frame2["cur_frame"]-frame1["cur_frame"])/self.frameRate

    local res = nil
    if type(frame1["value"]) == "table" then
        res = {}
        for i = 1, #frame1["value"] do
            -- Amaz.LOGI("============= lrc frame1 ", i.." =============")
            res[i] = self:_getSingleCurPartVal(frame1["value"][i], frame2["value"][i], duration, info1, info2, part_progress)
        end
    else
        res = self:_getSingleCurPartVal(frame1["value"], frame2["value"], duration, info1, info2, part_progress)
    end

    return res

end

function forTrans:_getCurPart(progress)
    if progress > 0.999 then
        return #self.key_frame_info, 1
    end

    for i = 1, #self.key_frame_info do
        local info = self.key_frame_info[i]
        if progress < info["cur_frame"]/self.finish_frame_time then
            return i, self._remap01(
                self.key_frame_info[i-1]["cur_frame"]/self.finish_frame_time,
                self.key_frame_info[i]["cur_frame"]/self.finish_frame_time,
                progress
            )
        end
    end
end

function forTrans:clear()
    self.key_frame_info = {}
    self:_updateKeyFrameInfo()
end

function forTrans:test()
    Amaz.LOGI("lrc "..tostring(self.key_frame_info), tostring(#self.key_frame_info))
end

local ae_attribute_1 = {
	["Fractal_Noise_1"]={
		[1]={{0, 0.01, }, {7200, 0.01, }, 6, 289.285714285714, }, 
		[2]={{7200, 0.01, }, {0, 0.01, }, 8, 1009.28571428571, }, 
		[3]={{7200, 0.01, }, {0, 0.01, }, 29, 1009.28571428571, }, 
	}, 
	["Motion_Blur_1_2"]={
		[1]={{0, 38, }, {0, 37, }, 5, 0, }, 
		[2]={{0, 38, }, {0, 37, }, 8, 25, }, 
		[3]={{0, 38, }, {0, 37, }, 29, 25, }, 
	}, 
	["Motion_Blur_1_1"]={
		[1]={{0, 38, }, {0, 47.8646154403686, }, 5, 0, }, 
		[2]={{0, 65.5736898183823, }, {0, 37, }, 8, 35, }, 
		[3]={{0, 65.5736898183823, }, {0, 37, }, 29, 35, }, 
	}, 
    ["Displacement_Map_X_1"]={
		[1]={{0, 38, }, {0, 64.702659368515, }, 5, 0, }, 
		[2]={{0, 65.8993844985962, }, {0, 37, }, 8, -110, }, 
		[3]={{0, 65.8993844985962, }, {0, 37, }, 29, -110, }, 
	}, 
	["Displacement_Map_Y_1"]={
		[1]={{0, 38, }, {-469.741348511282, 58.3164985179901, }, 5, 0, }, 
		[2]={{-69.742374478106, 59.8282043933868, }, {0, 37, }, 8, -110, }, 
		[3]={{-69.742374478106, 59.8282043933868, }, {0, 37, }, 29, -110, }, 
	}, 
}

local ae_attribute_2 = {
	["Position_X"]={
		[1]={{0, 16.666666667, }, {0, 33.333333, }, 8, 699.493815537335, }, 
		[2]={{0, 33.333333, }, {0, 33.333333, }, 9, 505.493815537335, }, 
		[3]={{0, 33.333333, }, {0, 33.333333, }, 10, 643.493815537335, }, 
		[4]={{-1897.16832875737, 30, }, {-1897.16832875737, 29.7104395461303, }, 11, 599.993497053714, }, 
		[5]={{134.182938925183, 38.8287322366791, }, {134.182938925183, 32.6250608533656, }, 12, 492.157882432045, }, 
		[6]={{-103.869555728447, 33.8390909791517, }, {-103.869555728447, 21.2256626928406, }, 14, 595.224443556659, }, 
		[7]={{61.9185864598748, 60.9149200503062, }, {61.9185864598748, 18.0074143409729, }, 17, 539.493815537335, }, 
		[8]={{0, 40.1536155405139, }, {0, 16.666666667, }, 28, 540, }, 
		[9]={{0, 40.1536155405139, }, {0, 16.666666667, }, 29, 540, }, 
	}, 
	["Position_Y"]={
		[1]={{0, 16.666666667, }, {0, 33.333333, }, 8, 727.956954007613, }, 
		[2]={{0, 33.333333, }, {0, 33.333333, }, 9, 492.956954007614, }, 
		[3]={{0, 33.333333, }, {0, 33.333333, }, 10, 582.930867051092, }, 
		[4]={{-405.883232117078, 36.2022237623291, }, {-405.883232117078, 31.9860245005346, }, 11, 480.377823572831, }, 
		[5]={{-163.100975569885, 34.9902732947075, }, {-163.100975569885, 36.7769078939721, }, 12, 576.956954007613, }, 
		[6]={{0, 33.333333, }, {0, 33.333333, }, 14, 517.850867051092, }, 
		[7]={{47.034966208537, 63.3788329551696, }, {47.034966208537, 13.6391150951385, }, 17, 539.956954007613, }, 
		[8]={{0, 39.7565413179492, }, {0, 16.666666667, }, 28, 539.956954007613, }, 
		[9]={{0, 39.7565413179492, }, {0, 16.666666667, }, 29, 539.956954007613, }, 
	}, 
	["Motion_Blur_2_1"]={
		[1]={{0, 0.01, }, {577.139622011886, 0.01, }, 10, 12, }, 
		[2]={{577.139622011886, 0.01, }, {622.860377988115, 0.01, }, 11, 31.2379874003962, }, 
		[3]={{622.860377988115, 0.01, }, {-810.000000000001, 0.01, }, 12, 52, }, 
		[4]={{-810.000000000001, 0.01, }, {-750, 0.01, }, 13, 25, }, 
		[5]={{-750, 0.01, }, {0, 0.01, }, 14, 0, }, 
		[6]={{-750, 0.01, }, {0, 0.01, }, 28, 0, }, 
		[7]={{-750, 0.01, }, {0, 0.01, }, 29, 0, }, 
	}, 
	["Motion_Blur_2_2"]={
		[1]={{0, 0.01, }, {-750, 0.01, }, 13, 40, }, 
		[2]={{-750, 0.01, }, {-90, 0.01, }, 14, 15, }, 
		[3]={{-90, 0.01, }, {0, 0.01, }, 19, 0, }, 
		[4]={{-90, 0.01, }, {0, 0.01, }, 28, 0, }, 
		[5]={{-90, 0.01, }, {0, 0.01, }, 29, 0, }, 
	}, 
	["Motion_Blur_2_3"]={
		[1]={{0, 0.01, }, {-100, 0.01, }, 16, 10, }, 
		[2]={{-100, 0.01, }, {0, 0.01, }, 19, 0, }, 
		[3]={{-100, 0.01, }, {0, 0.01, }, 28, 0, }, 
		[4]={{-100, 0.01, }, {0, 0.01, }, 29, 0, }, 
	}, 
	["Displacement_Map_X"]={
		[1]={{0, 38, }, {0, 30.0517655525397, }, 9, 40, }, 
		[2]={{-4.74112222352288, 35.6827419833939, }, {9.45050573980426, 48.4809670554023, }, 10, 80, }, 
		[3]={{-344.879635928157, 26.5539833666432, }, {-344.879635928157, 63.276674367261, }, 11, 75, }, 
		[4]={{0, 62.8609146042143, }, {0, 57.3395570617286, }, 12, -20, }, 
		[5]={{-0.14180815206471, 45.6058368173148, }, {-0.14180815206471, 30.8019817461758, }, 13, 25, }, 
		[6]={{0, 46.3933109647217, }, {0, 16.666666667, }, 29, 0, }, 
	}, 
	["Displacement_Map_Y"]={
		[1]={{0, 38, }, {0, 30.0517655525397, }, 9, 40, }, 
		[2]={{-4.74112222352288, 35.6827419833939, }, {9.45050573980426, 48.4809670554023, }, 10, 80, }, 
		[3]={{-318.707658932531, 27.9540439960897, }, {-318.707658932531, 70.2416559231997, }, 11, 75, }, 
		[4]={{0, 62.8609146042143, }, {0, 57.3395570617286, }, 12, -20, }, 
		[5]={{-0.14180815206471, 45.6058368173148, }, {-0.14180815206471, 30.8019817461758, }, 13, 25, }, 
		[6]={{0, 39.7879078394356, }, {0, 16.666666667, }, 29, 0, }, 
	}, 
	["Fractal_Noise_Scale"]={
		[1]={{0, 43, }, {11912.2563017254, 2.72727272727273, }, 10, 150, }, 
		[2]={{0, 75.1884314444932, }, {0, 16.666666667, }, 29, 350, }, 
	}, 
	["Fractal_Noise_Evolution"]={
		[1]={{0, 33.333333, }, {201209.076862326, 1.66666666666667, }, 10, 289.285714285714, }, 
		[2]={{0, 68.5771369879072, }, {0, 16.666666667, }, 29, 2128.28571428571, }, 
	}, 
}

local ae_attribute = {
	["Exposure"]={
		[1]={{0, 53, }, {0, 50.8740019798279, }, 5, 0, }, 
		[2]={{0, 80.3159117698669, }, {0, 32.1457166169819, }, 10, 0.8, }, 
		[3]={{-0.01116297327859, 84.3999727368355, }, {0, 16.666666667, }, 29, 0, }, 
	}, 
	["GrayFactor_Correction"]={
		[1]={{0, 53, }, {0, 49.8050791025162, }, 5, 1, }, 
		[2]={{0, 80.3197652101517, }, {0, 31.8370555325558, }, 10, 1.3, }, 
		[3]={{-0.0026362227965, 83.1991477608681, }, {0, 16.666666667, }, 29, 1, }, 
	}, 
}



local _self = {}

function forTrans:onStart(sys)
    self.width = Amaz.BuiltinObject:getInputTextureWidth()
    self.height = Amaz.BuiltinObject:getInputTextureHeight()
    self.mat = sys.scene:findEntityBy("Entity"):getComponent("MeshRenderer").material

    for _name, info_list in pairs(ae_attribute_1) do
        local tool = forTrans:new(30)
        for i = 1, #info_list do
            tool:addKeyFrameInfo(info_list[i][1], info_list[i][2], info_list[i][3], info_list[i][4])
        end
        if _self["inTable"] == nil then
            _self["inTable"] = {}
        end
        _self["inTable"][_name] = tool
    end
    for _name, info_list in pairs(ae_attribute_2) do
        local tool = forTrans:new(30)
        for i = 1, #info_list do
            tool:addKeyFrameInfo(info_list[i][1], info_list[i][2], info_list[i][3], info_list[i][4])
        end
        if _self["outTable"] == nil then
            _self["outTable"] = {}
        end
        _self["outTable"][_name] = tool
    end
    for _name, info_list in pairs(ae_attribute) do
        local tool = forTrans:new(30)
        for i = 1, #info_list do
            tool:addKeyFrameInfo(info_list[i][1], info_list[i][2], info_list[i][3], info_list[i][4])
        end
        if _self["allTable"] == nil then
            _self["allTable"] = {}
        end
        _self["allTable"][_name] = tool
    end
end

function forTrans:onUpdate(sys,deltaTime)
    self.mat:setInt("inputHeight",self.height)
    self.mat:setInt("inputWidth",self.width)
    self.input1 = Amaz.BuiltinObject.getUserTexture("#TransitionInput0")
    self.input2 = Amaz.BuiltinObject.getUserTexture("#TransitionInput1")
    -- self.mat:setTex("inputImageTexture1",self.input1)
    -- self.mat:setTex("inputImageTexture2",self.input2)
    -- self.mat:setTex("inputImageTexture1",sys.scene.assetMgr:SyncLoad("share://input.texture"))
    -- self.mat:setTex("inputImageTexture2",sys.scene.assetMgr:SyncLoad("share://input.texture"))
    self.mat:setTex("u_InputTex1",self.input1)
    self.mat:setTex("u_InputTex2",self.input2)
    -- self.mat:setTex("u_InputTex1",sys.scene.assetMgr:SyncLoad("share://input.texture"))
    -- self.mat:setTex("u_InputTex2",sys.scene.assetMgr:SyncLoad("share://input.texture"))
    
    local curTime = Amaz.Input.frameTimestamp

    -- self.mat:setFloat("iTime",curTime)
    -- self.mat:setFloat("u_curtime",curTime)
    -- self.mat2:setFloat("u_curtime",curTime)
    -- curTime = self.mat:getFloat("u_curtime")

    
    local w = self.width
    local h = self.height
    local progress = curTime
    self.mat:setVec2("u_ScreenParams",Amaz.Vector2f(w,h))
    -- thisFeature:setUniformVec2("Fractal_Noise", 1, "u_ScreenParams", w, h)
    -- thisFeature:setUniformVec2("Warp", 1, "u_ScreenParams", w, h)
    -- thisFeature:setUniformVec2("MotionBlur", 1, "u_ScreenParams", w, h)
    self.mat:setFloat("u_Contrast",200)
    if (progress < 9 / 29) then
        self.mat:setFloat("u_Flag",0)
        -- thisFeature:setUniformFloat("Switch", 1, "u_Flag", 0.0)
        local evolution = _self.inTable.Fractal_Noise_1:getCurPartVal(progress)
        local warpXAmount = _self.inTable.Displacement_Map_X_1:getCurPartVal(progress)
        local warpYAmount = _self.inTable.Displacement_Map_Y_1:getCurPartVal(progress)
        self.mat:setFloat("u_Evolution",evolution)
        self.mat:setFloat("u_Rotate",-121)
        self.mat:setVec2("u_Scale",Amaz.Vector2f(233.3333333, 233.3333333))
        self.mat:setVec2("u_Offset",Amaz.Vector2f(0.0, 0.0))
        self.mat:setVec2("u_Amount",Amaz.Vector2f(warpXAmount, warpYAmount))
        -- thisFeature:setUniformFloat("Fractal_Noise", 1, "u_Evolution", evolution)
        -- thisFeature:setUniformFloat("Fractal_Noise", 1, "u_Rotate", -121)
        -- thisFeature:setUniformVec2("Fractal_Noise", 1, "u_Scale", 233.3333333, 233.3333333)
        -- thisFeature:setUniformVec2("Fractal_Noise", 1, "u_Offset", 0.0, 0.0)
        -- thisFeature:setUniformVec2("Switch", 1, "u_Offset", 0.0, 0.0)
        -- thisFeature:setUniformVec2("Warp", 1, "u_Amount", warpXAmount, warpYAmount)
        if progress < 8 / 29 then
            local motionBlurAmount1 = _self.inTable.Motion_Blur_1_1:getCurPartVal(progress)
            self.mat:setFloat("u_Angle",46)
            self.mat:setFloat("u_Strength",motionBlurAmount1)
            -- thisFeature:setUniformFloat("MotionBlur", 1, "u_Angle", 46)
            -- thisFeature:setUniformFloat("MotionBlur", 1, "u_Strength", motionBlurAmount1)
        else
            local motionBlurAmount2 = _self.inTable.Motion_Blur_1_2:getCurPartVal(progress)
            self.mat:setFloat("u_Angle",107)
            self.mat:setFloat("u_Strength",motionBlurAmount2*2)
            -- thisFeature:setUniformFloat("MotionBlur", 1, "u_Angle", 107)
            -- thisFeature:setUniformFloat("MotionBlur", 1, "u_Strength", motionBlurAmount2 * 2)
        end
    else
        self.mat:setFloat("u_Flag",1)
        -- thisFeature:setUniformFloat("Switch", 1, "u_Flag", 1.0)
        local evolution = _self.outTable.Fractal_Noise_Evolution:getCurPartVal(progress)
        local scale = _self.outTable.Fractal_Noise_Scale:getCurPartVal(progress) * 720/1080
        local warpXAmount = _self.outTable.Displacement_Map_X:getCurPartVal(progress)
        local warpYAmount = _self.outTable.Displacement_Map_Y:getCurPartVal(progress)
        local positionX = (_self.outTable.Position_X:getCurPartVal(progress) - 540) / 1080
        local positionY = (_self.outTable.Position_Y:getCurPartVal(progress) - 540) / 1080
        self.mat:setFloat("u_Evolution",evolution)
        self.mat:setFloat("u_Rotate",471)
        self.mat:setVec2("u_Scale",Amaz.Vector2f(scale, scale))
        self.mat:setVec2("u_Offset",Amaz.Vector2f(positionX, positionY))
        self.mat:setVec2("u_Amount",Amaz.Vector2f(warpXAmount, warpYAmount))
        -- thisFeature:setUniformVec2("Fractal_Noise", 1, "u_Scale", scale, scale)
        -- thisFeature:setUniformFloat("Fractal_Noise", 1, "u_Evolution", evolution)
        -- thisFeature:setUniformFloat("Fractal_Noise", 1, "u_Rotate", 471)
        -- thisFeature:setUniformVec2("Warp", 1, "u_Amount", warpXAmount, warpYAmount)
        -- thisFeature:setUniformVec2("Switch", 1, "u_Offset", positionX, positionY)
        -- thisFeature:setUniformVec2("Fractal_Noise", 1, "u_Offset", positionX, positionY)
        if progress < 10 / 29 then
            self.mat:setFloat("u_Angle",-60)
            self.mat:setFloat("u_Strength",120)
            -- thisFeature:setUniformFloat("MotionBlur", 1, "u_Angle", -60)
            -- thisFeature:setUniformFloat("MotionBlur", 1, "u_Strength", 120)
        elseif progress < 12 / 29 then
            local motionBlurAmount = _self.outTable.Motion_Blur_2_1:getCurPartVal(progress)
            self.mat:setFloat("u_Angle",106)
            self.mat:setFloat("u_Strength",motionBlurAmount)
            -- thisFeature:setUniformFloat("MotionBlur", 1, "u_Angle", 106)
            -- thisFeature:setUniformFloat("MotionBlur", 1, "u_Strength", motionBlurAmount)
        elseif progress < 15 / 29 then
            local motionBlurAmount = _self.outTable.Motion_Blur_2_2:getCurPartVal(progress)
            self.mat:setFloat("u_Angle",217)
            self.mat:setFloat("u_Strength",motionBlurAmount)
            -- thisFeature:setUniformFloat("MotionBlur", 1, "u_Angle", 217)
            -- thisFeature:setUniformFloat("MotionBlur", 1, "u_Strength", motionBlurAmount)
        else
            local motionBlurAmount = _self.outTable.Motion_Blur_2_3:getCurPartVal(progress)
            self.mat:setFloat("u_Angle",-52)
            self.mat:setFloat("u_Strength",motionBlurAmount)
            -- thisFeature:setUniformFloat("MotionBlur", 1, "u_Angle", -52)
            -- thisFeature:setUniformFloat("MotionBlur", 1, "u_Strength", motionBlurAmount)
        end
    end
    local exposure = _self.allTable.Exposure:getCurPartVal(progress)
    local grayfactor_correction = _self.allTable.GrayFactor_Correction:getCurPartVal(progress)
    self.mat:setFloat("u_Exposure",exposure)
    self.mat:setFloat("u_GrayCorrection",grayfactor_correction)
    -- thisFeature:setUniformFloat("Warp", 1, "u_Exposure", exposure)
    -- thisFeature:setUniformFloat("Warp", 1, "u_GrayCorrection", grayfactor_correction)
    
end

exports.forTrans = forTrans
return exports
