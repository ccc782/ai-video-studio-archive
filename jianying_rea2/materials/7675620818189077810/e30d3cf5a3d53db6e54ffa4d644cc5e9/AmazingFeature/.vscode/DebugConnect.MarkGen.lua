
function script_path()
   local str = debug.getinfo(2, "S").source:sub(2)
   return str:match("(.*/)")
end


require("socket")

--local foloerPath = "/Users/bytedance/Downloads/2f74757f212019e24e88feca58c733a8/AmazingFeature/.vscode/" --- 
foloerPath = script_path()
print("current dir: "..foloerPath)

package.path = package.path..";"..foloerPath.."?.lua"
luaPanda = require("LuaPanda")

print("before luaPanda start")
luaPanda.start("10.84.188.55", 7005)
print("after luaPanda start")

