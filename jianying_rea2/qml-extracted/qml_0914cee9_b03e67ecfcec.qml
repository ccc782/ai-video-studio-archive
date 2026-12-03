mimport QtQuick
import QtQuick.Layouts
import QtQuick.Controls
import QtQuick.Shapes
import Qt.labs.platform
import Qt5Compat.GraphicalEffects
import FusionUI
import HomeScene
import VECreator
import MaterialPanel
import AIModel
import GeneralBiz
import GeneralBizUI


Rectangle{
    id: root
    width: 114
    height: 114

    radius: 8

    color: Qt.rgba(255, 255, 255, 0.06)

    property bool selected: false

    Image{
        visible: failed
        width: 20
        height: 20
        sourceSize: Qt.size(20, 20)
        source: "qrc:/AIModel/resources/failed_big.svg"
        anchors.centerIn: parent
    }

    Image {
        id: loading_image

        visible: loading
        source: "qrc:/MaterialPanel/resource/Base/loading.svg"
        width: 18
        height: 18
        anchors.centerIn: parent
        sourceSize: Qt.size(width * 2, height * 2)


        NumberAnimation {
            target: loading_image
            property: "rotation"
            duration: 1000
            loops: Animation.Infinite
            from: 0
            to: 360
            running: true
        }
    }

    Loader{
        id: imageLoader
        width: 114
        height: 114
        anchors.centerIn: parent
        active: success
        visible: active
        sourceComponent: Image{
            source: VEUtils.toFilePath(cover)
            fillMode: Image.PreserveAspectCrop

            layer.enabled: AppPerformanceGlobalConfig.layerVisibleOptimizeEnable ? imageLoader.visible : true
            layer.effect: OpacityMask {
                maskSource: Rectangle{
                    width: imageLoader.width
                    height: imageLoader.height
                    radius: 8
                }
            }
            Rectangle{
                id: cnt
                anchors.left: parent.left
                anchors.leftMargin: 6
                anchors.bottom: parent.bottom
                anchors.bottomMargin: 6
                color: Qt.rgba(0, 0, 0, 0.3)
                border.width: 0.5
                border.color: Qt.rgba(255, 255, 255, 0.2)
                radius: 4
                width: 10 + cntText.contentWidth
                height: 20
                Text{
                    id: cntText
                    anchors.centerIn: parent
                    horizontalAlignment: Text.AlignHCenter
                    verticalAlignment: Text.AlignVCenter
                    color: "#FFFFFF"
                    font: LVFont.SubtitleSemibold12
                    text: count
                }
            }
        }
    }
    
    QUIShapeRectangle {
        id: borderRect
        anchors.fill: parent
        radius: root.radius
        visible: selected
        color: LVColor.Clear
        borderColor: LVColor.Main_Solid_Default
        borderWidth: 3
    }
}
