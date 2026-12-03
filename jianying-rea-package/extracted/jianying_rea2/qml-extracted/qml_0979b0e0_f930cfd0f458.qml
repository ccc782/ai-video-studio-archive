Vimport QtQuick
import GeneralBizUI
import FusionUI
import QtQuick.Controls
import QtQuick.Shapes
import Qt.labs.platform
import Qt5Compat.GraphicalEffects

Rectangle {
    id: root
    property int size: 32
    color: LVColor.Alpha50B
    anchors.centerIn: parent
    width: root.size
    height: root.size
    radius: root.width / 2
    rotation: 0

    Image {
        source: "qrc:/VipBiz/vip_ad_view/resources/loading.svg"
        width: root.size
        height: root.size
        smooth: true
        antialiasing: true
        sourceSize: Qt.size(width * 2, height * 2)

        NumberAnimation {
            running: root.visible
            loops: Animation.Infinite
            target: root
            from: 0
            to: 360
            property: "rotation"
            duration: 1000
        }
    }
}