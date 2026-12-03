uimport QtQuick
import QtQuick.Controls
import VECreator
/**************************************************************************
*   @fileName      VEDragArea.qml
*   @projectName   JianyingPro & CapCut
*   @date          2022-10-17
*   @author        linyang.yl
*   @brief         用于控制VETree宽度拖拽的MouseArea
*   @copyright     Copyright © 2022 Bytedance All rights reserved.
**************************************************************************/

Item {
    id: root
    property var controlItem: null
    property real maximumWidth: 0
    property real minimumWidth: 0
    property int threshold: 1

    MouseArea {
        anchors.fill: parent
        anchors.margins: -2
        hoverEnabled: true
        property real prevX: 0
        property real lastX: 0
        onContainsMouseChanged: {
            cursorShape = Qt.SizeHorCursor
        }

        onPressedChanged: {
            if (containsPress) {
                prevX = mouseX
            }
        }
    
        onPositionChanged: (mouse) => {
            if (!pressed) {
                return;
            }
            if (Math.abs(lastX - mouseX) < threshold) {
                return
            }
            let newWidth = controlItem.width + mouseX - prevX
            if (newWidth < minimumWidth) {
                newWidth = minimumWidth
                return
            }
            if (newWidth > maximumWidth) {
                newWidth = maximumWidth
                return
            }
            lastX = mouseX
            controlItem.width = Math.floor(newWidth)
        }
    }
}
