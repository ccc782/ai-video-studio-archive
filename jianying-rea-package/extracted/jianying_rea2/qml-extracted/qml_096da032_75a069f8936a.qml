<import QtQuick
import GeneralBiz
import FusionUI
import VipBiz
import VECreator

/*会员色字体*/
Text {
    id: textItem
    property string backgroudImg: ""
    font: LVFont.OverlineRegular10
    color: LVColor.White00

    layer.enabled: true
    layer.samplerName: "maskSource"
    layer.effect: ShaderEffect {
        property var colorSource: {
            if(backgroudImg.length > 0) 
                return customBg
            return CAPCUT ? ccProImageBackgroud : lvProImageBackgroud
        }
        fragmentShader: "qrc:/GeneralBizUI/resources/others/mask.frag.qsb"
    }

    Image {
        id: lvProImageBackgroud
        visible: false
        asynchronous: true
        source: "qrc:/VECreator/resources/windows/background_svip_text.png"
        layer.enabled: AppPerformanceGlobalConfig.layerVisibleOptimizeEnable ? lvProImageBackgroud.visible : true
    }
    Rectangle {
        id: ccProImageBackgroud
        visible: false
        anchors.fill: parent
        gradient: Gradient {
            orientation:Gradient.Horizontal
            GradientStop { position: 0.0; color: "#BB94FF" }
            GradientStop { position: 1.0; color: "#869FFF" }
        }
        layer.enabled: AppPerformanceGlobalConfig.layerVisibleOptimizeEnable ? ccProImageBackgroud.visible : true
    }
    
    Image {
        id: customBg
        visible: false
        asynchronous: true
        source: textItem.backgroudImg
        layer.enabled: AppPerformanceGlobalConfig.layerVisibleOptimizeEnable ? customBg.visible : true
    }
}


