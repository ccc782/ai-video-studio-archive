Ximport QtQuick
import QtQuick.Controls
import Qt5Compat.GraphicalEffects
import FusionUI

Item {
    id: root

    property var gradient: Gradient {
        GradientStop {
            color: "#3F62FF"
            position: 0
        }
        GradientStop {
            color: "#1598E1"
            position: 1
        }
    }

    property var linearGradient: LinearGradient {
        anchors.fill: parent
        end: Qt.point(height / Math.tan(20 * Math.PI / 180), height)
        gradient: root.gradient
        start: Qt.point(0, 0)
    }
    
    required property var maskItem

    Item {
        id: bgColor

        anchors.fill: parent
        visible: false

        LinearGradient {
            id: gradientItem

            anchors.fill: parent
            data: root.linearGradient
        }
    }
    Item {
        id: maskItemContainer

        anchors.fill: parent
        data: root.maskItem
        visible: false
    }
    OpacityMask {
        anchors.fill: bgColor
        maskSource: maskItemContainer
        source: bgColor
    }
}
