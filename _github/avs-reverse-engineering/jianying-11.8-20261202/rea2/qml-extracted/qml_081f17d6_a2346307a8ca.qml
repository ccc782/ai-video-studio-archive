{import QtQuick
import QtQuick.Controls
import FusionUI
import VECreator

ListView {
    id: root
    property alias horizontalScrollbar: horizontalScrollbar
    property alias verticalScrollbar: verticalScrollbar
    property alias horizontalScrollbarVisible: horizontalScrollbar.visible
    property alias verticalScrollBarVisible: verticalScrollbar.visible
    property alias lvCursorShape: listViewMouseArea.cursorShape
    property alias lvCurrentIndex: root.currentIndex
    property alias contentItem: root.contentItem
    property bool customWheelHandle: false
    // 如果使用此类型内部的MouseArea，将无法收到onmovementstarted/ended事件。
    // 跳变问题已经修复，理论上可以完全废弃此类内部的listViewMouseArea
    // https://code.byted.org/faceu/Qt6/commit/3ac8c894cb7f0c7d3cc9464f0c2ce8acdb59a7b2
    property bool disableMouseWheelHandling: vePlatform.isOhos()? false : true

    boundsBehavior: Flickable.StopAtBounds
    boundsMovement: Flickable.StopAtBounds

    onContentYChanged: {
        verticalScrollbar.active = true
        verticalScrollbarHideTimer.stop()
        verticalScrollbarHideTimer.start()
    }

    MouseArea {
        id: listViewMouseArea
        anchors.fill: parent
        visible: enabled
        enabled: !disableMouseWheelHandling && ((root.interactive && (LVSystemInfo.isOSX12 || LVSystemInfo.isOhos)) || customWheelHandle)
        onWheel: {
            let delta = wheel.pixelDelta.y * 0.75
            if (delta === 0) {
                delta = wheel.angleDelta.y * 0.75
            }

            if (root.atYBeginning) {
                if (delta > 0) {
                    return
                }
            } else if (root.atYEnd) {
                if (delta < 0) {
                    return
                }
            }

            let newContentY = Math.max(root.contentY - delta, 0 - (root.headerItem?.height ?? 0))
            let maxContentY = root.contentHeight - root.height
            if (newContentY > maxContentY) {
                newContentY = maxContentY
            }
            root.contentY = newContentY
        }
        propagateComposedEvents: true
        preventStealing: true
        onClicked: mouse.accepted = false
        onPressed: mouse.accepted = false
        onPressAndHold: mouse.accepted = false
        onReleased: mouse.accepted = false
        onDoubleClicked: mouse.accepted = false
    }


    ScrollBar.vertical: ScrollBar {
        id: verticalScrollbar
        visible: true
    }

    ScrollBar.horizontal: ScrollBar {
        id: horizontalScrollbar
        visible: false
    }

    Timer {
        id: verticalScrollbarHideTimer
        interval: 200
        repeat: false
        onTriggered: {
            verticalScrollbar.active = false
            verticalScrollbarHideTimer.stop()
        }
    }
}
