import QtQml.Models
import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import Qt5Compat.GraphicalEffects
import GeneralBiz
import FusionUI
import FunctionPanel

import VECreator
import GeneralBizUI
Rectangle{
    id: root
    radius: 4
    color: backgroundColor
    width: 26
    height: 22

    signal clicked()

    property string iconPath
    property color backgroundColor
    property bool value
    
    Image {
        id: boldImage
        source: iconPath
        sourceSize: Qt.size(width * 2, height * 2)
        width: parent.width
        height: parent.height
    }

    MouseArea{
        anchors.fill: parent
        cursorShape: Qt.PointingHandCursor
        onReleased: {
            root.clicked()
        }
    }
}

