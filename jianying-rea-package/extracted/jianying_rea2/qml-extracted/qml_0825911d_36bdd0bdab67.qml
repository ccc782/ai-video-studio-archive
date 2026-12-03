7import QtQuick
import VECreator

Rectangle {
    required property Item target
    required property real controlDistance
    required property real controlRadiusPercentage
    readonly property real controlLength: controlRadiusPercentage * controlDistance
    property alias source: icon.source
    signal updateCornerRadius(real radiusPer)
    signal endCornerRadiusUpdate()
    width: 16
    height: width
    anchors.bottom: target.top
    anchors.bottomMargin: controlLength
    anchors.right: target.left
    anchors.rightMargin: controlLength
    radius: width/2
    Image {
        id: icon
        anchors.fill: parent
        sourceSize: Qt.size(width*2, height*2)
    }
    MouseArea {
        anchors.fill: parent
        hoverEnabled: false
        property point mousePressPos
        property real originLength: 0
        onPressed: {
            mousePressPos = mapToItem(target,Qt.point(mouseX, mouseY))
            originLength = parent.controlLength
        }
        onReleased: {
            endCornerRadiusUpdate()
        }
        onPositionChanged: {
            let newPos = mapToItem(target,Qt.point(mouseX, mouseY))
            let offset = mousePressPos.x - newPos.x
            let targetOffset = Math.max(0, Math.min(originLength + offset, controlDistance))
            if (!floatEqual(targetOffset, parent.controlLength)) {
                updateCornerRadius(targetOffset / controlDistance)
            }
        }
        function floatEqual(a, b) {
            return Math.abs(a - b) < 1e-5
        }
    }
}
